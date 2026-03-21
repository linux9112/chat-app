import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { ArrowLeft, Send, Edit2, Trash2, Reply, Eye, MoreVertical, Key, ArrowUpRight } from 'lucide-react'
import CustomModal from './CustomModal'
import StatusViewer from './StatusViewer'

export default function ChatScreen({ currentUser, otherUser, onBack, onStatusClick }) {
    const cacheKey = `chat_cache_${currentUser.id}_${otherUser.id}`
    const [messages, setMessages] = useState(() => {
        const cached = localStorage.getItem(cacheKey)
        return cached ? JSON.parse(cached) : []
    })
    const isInitialMount = useRef(true)
    const [text, setText] = useState('')
    const [savedName, setSavedName] = useState('')
    const bottomRef = useRef(null)
    const inputRef = useRef(null)

    const [activeMessage, setActiveMessage] = useState(null)
    const [modalConfig, setModalConfig] = useState({ isOpen: false })
    const [showTopMenu, setShowTopMenu] = useState(false)
    const [activeStoryStatuses, setActiveStoryStatuses] = useState(null)

    const [otherUserPresence, setOtherUserPresence] = useState({ isOnline: false, lastSeen: null })
    const [isOtherUserTyping, setIsOtherUserTyping] = useState(false)
    const [isOtherUserTypingStatus, setIsOtherUserTypingStatus] = useState(false)
    const [hasUnseenStatus, setHasUnseenStatus] = useState(false)

    const typingTimeoutRef = useRef(null)
    const isTypingRef = useRef(false)

    const popupTypingTimeoutRef = useRef(null)
    const isPopupTypingRef = useRef(false)

    const handlePopupTyping = () => {
        if (!isPopupTypingRef.current) {
            isPopupTypingRef.current = true
            supabase.from('users').update({ is_typing_status: true }).eq('id', currentUser.id).then(() => {})
        }
        if (popupTypingTimeoutRef.current) clearTimeout(popupTypingTimeoutRef.current)
        popupTypingTimeoutRef.current = setTimeout(() => {
            isPopupTypingRef.current = false
            supabase.from('users').update({ is_typing_status: false }).eq('id', currentUser.id).then(() => {})
        }, 1200)
    }

    const handlePopupStopTyping = () => {
        if (popupTypingTimeoutRef.current) clearTimeout(popupTypingTimeoutRef.current)
        if (isPopupTypingRef.current) {
            isPopupTypingRef.current = false
            supabase.from('users').update({ is_typing_status: false }).eq('id', currentUser.id).then(() => {})
        }
    }

    const stopTyping = async () => {
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
        if (isTypingRef.current) {
            isTypingRef.current = false
            await supabase.from('users').update({
                is_typing: false
            }).eq('id', currentUser.id)
        }
    }

    useEffect(() => {
        return () => {
            stopTyping()
            handlePopupStopTyping()
        }
    }, [])

    useEffect(() => {
        if (messages.length > 0) {
            const cacheMsgs = messages.slice(-1000)
            localStorage.setItem(cacheKey, JSON.stringify(cacheMsgs))
        }
    }, [messages, cacheKey])

    useEffect(() => {
        async function loadData() {
            const { data: ct } = await supabase.from('contacts').select('saved_name')
                .eq('user_id', currentUser.id).eq('contact_user_id', otherUser.id).maybeSingle()
            setSavedName(ct && ct.saved_name ? ct.saved_name : otherUser.username)

            const { data: msgs } = await supabase.from('messages').select('*')
                .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${otherUser.id}),and(sender_id.eq.${otherUser.id},receiver_id.eq.${currentUser.id})`)
                .order('created_at', { ascending: false })
                .limit(1000)

            if (msgs) {
                const chronological = msgs.reverse()
                setMessages(chronological)
                markMessagesAsSeen(chronological)
            }

            const { data: uPresence } = await supabase.from('users').select('is_online, last_seen').eq('id', otherUser.id).maybeSingle()
            if (uPresence) {
                setOtherUserPresence({ isOnline: uPresence.is_online, lastSeen: uPresence.last_seen })
            }
        }
        loadData()

        const channel = supabase.channel('chatscreen_msgs')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    const newMsg = payload.new
                    if ((newMsg.sender_id === currentUser.id && newMsg.receiver_id === otherUser.id) ||
                        (newMsg.sender_id === otherUser.id && newMsg.receiver_id === currentUser.id)) {
                        setMessages(prev => {
                            if (prev.find(m => m.id === newMsg.id)) return prev
                            const next = [...prev, newMsg]
                            return next.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
                        })
                        if (newMsg.receiver_id === currentUser.id) markSingleMessageSeen(newMsg.id)
                    }
                } else if (payload.eventType === 'UPDATE') {
                    setMessages(prev => prev.map(m => m.id === payload.new.id ? payload.new : m))
                } else if (payload.eventType === 'DELETE') {
                    setMessages(prev => prev.filter(m => m.id !== payload.old.id))
                }
            })
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users', filter: `id=eq.${otherUser.id}` }, (payload) => {
                setOtherUserPresence(prev => ({
                    isOnline: payload.new.is_online !== undefined ? payload.new.is_online : prev.isOnline,
                    lastSeen: payload.new.last_seen !== undefined ? payload.new.last_seen : prev.lastSeen
                }))
                if (payload.new.is_typing !== undefined) {
                    setIsOtherUserTyping(payload.new.is_typing)
                }
                if (payload.new.is_typing_status !== undefined) {
                    setIsOtherUserTypingStatus(payload.new.is_typing_status)
                }
            })
            .subscribe()

        const handleFocus = async () => {
            if (!document.hidden) {
                const { data: uPresence } = await supabase.from('users').select('is_online, last_seen').eq('id', otherUser.id).maybeSingle()
                if (uPresence) {
                    setOtherUserPresence({ isOnline: uPresence.is_online, lastSeen: uPresence.last_seen })
                }
            }
        }
        window.addEventListener('visibilitychange', handleFocus)

        const fetchUnseenStatus = async () => {
            const { count } = await supabase
                .from('status')
                .select('*', { count: 'exact', head: true })
                .eq('sender_id', otherUser.id)
                .eq('is_seen', false)
            setHasUnseenStatus(count && count > 0)
        }
        fetchUnseenStatus()

        const statusChannel = supabase.channel('chatscreen_status')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'status', filter: `sender_id=eq.${otherUser.id}` }, () => {
                fetchUnseenStatus()
            })
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
            supabase.removeChannel(statusChannel)
            window.removeEventListener('visibilitychange', handleFocus)
        }
    }, [currentUser.id, otherUser.id])

    useEffect(() => {
        if (isInitialMount.current) {
            bottomRef.current?.scrollIntoView({ behavior: 'auto' })
            if (messages.length > 0) {
                isInitialMount.current = false
            }
        } else {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
        }
    }, [messages])

    const markMessagesAsSeen = async (msgs) => {
        const unseen = msgs.filter(m => m.receiver_id === currentUser.id && m.status !== 'seen').map(m => m.id)
        if (unseen.length > 0) {
            await supabase.from('messages').update({ status: 'seen' }).in('id', unseen)
        }
    }

    const markSingleMessageSeen = async (id) => {
        await supabase.from('messages').update({ status: 'seen' }).eq('id', id)
    }

    const handleSend = async (e) => {
        e.preventDefault()
        if (!text.trim()) return

        if (modalConfig.isEditing) {
            await supabase.from('messages').update({ text: text.trim() }).eq('id', modalConfig.editMessageId)
            setModalConfig({ isOpen: false })
        } else {
            await supabase.from('messages').insert({
                text: text.trim(), sender_id: currentUser.id, receiver_id: otherUser.id, status: 'sent', created_at: new Date().toISOString()
            })
        }
        setText('')
        stopTyping()
        
        setTimeout(() => {
            if (inputRef.current) {
                inputRef.current.focus()
            }
            if (bottomRef.current) {
                bottomRef.current.scrollIntoView({ behavior: 'smooth' })
            }
        }, 50)
    }

    const formatTime = (isoString) => isoString ? new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
    
    const formatDateLabel = (isoString) => {
        if (!isoString) return ''
        const date = new Date(isoString)
        const today = new Date()
        const yesterday = new Date(today)
        yesterday.setDate(yesterday.getDate() - 1)

        if (date.toDateString() === today.toDateString()) {
            return 'Today'
        } else if (date.toDateString() === yesterday.toDateString()) {
            return 'Yesterday'
        } else {
            return date.toLocaleDateString('default', { day: 'numeric', month: 'long', year: 'numeric' })
        }
    }

    const isSameDay = (d1, d2) => {
        if (!d1 || !d2) return false;
        return new Date(d1).toDateString() === new Date(d2).toDateString();
    }

    const renderTicks = (msg) => {
        if (msg.sender_id !== currentUser.id) return null
        if (msg.status === 'sent') return <span className="tick tick-sent" style={{ marginRight: '4px' }}>✓</span>
        if (msg.status === 'delivered') return <span className="tick tick-delivered" style={{ marginRight: '4px' }}>✓✓</span>
        if (msg.status === 'seen') return <span className="tick tick-seen" style={{ color: '#53bdeb', marginRight: '4px' }}>✓✓</span>
    }

    const openEdit = () => {
        const timeDiff = new Date() - new Date(activeMessage.created_at)
        if (timeDiff > 15 * 60 * 1000) {
            setModalConfig({ isOpen: true, type: 'alert', title: 'Action Denied', message: 'Can only edit within 15 minutes.' })
            setActiveMessage(null)
            return
        }
        setModalConfig({ isEditing: true, editMessageId: activeMessage.id, isOpen: false })
        setText(activeMessage.text)
        setActiveMessage(null)
    }

    const confirmDelete = () => {
        const msg = activeMessage
        setModalConfig({
            isOpen: true, type: 'confirm', title: 'Delete message?', message: 'This message will be completely removed.',
            onConfirm: async () => {
                await supabase.from('messages').delete().eq('id', msg.id)
                setModalConfig({ isOpen: false })
            },
            onClose: () => setModalConfig({ isOpen: false })
        })
        setActiveMessage(null)
    }

    const handleStatusReplyIconClick = (msg) => {
        setModalConfig({
            isOpen: true, type: 'prompt', title: 'Post to Status', message: `Share to status: "${msg.text}"`, initialValue: '',
            onChange: handlePopupTyping,
            onConfirm: async (val) => {
                handlePopupStopTyping()
                if (val !== null) {
                    await supabase.from('status').insert({
                        type: 'reply',
                        original_message: msg.text,
                        reply_text: val.trim(),
                        sender_id: currentUser.id,
                        is_seen: false,
                        created_at: new Date().toISOString()
                    })
                }
                setModalConfig({ isOpen: false })
            },
            onClose: () => {
                handlePopupStopTyping()
                setModalConfig({ isOpen: false })
            }
        })
    }

    const handleEyeClick = async () => {
        const { data, error } = await supabase.from('status')
            .select('*')
            .eq('sender_id', otherUser.id)
            .order('created_at', { ascending: true })

        if (data && data.length > 0) {
            setActiveStoryStatuses(data)
        } else {
            setModalConfig({ isOpen: true, type: 'alert', title: 'Status', message: 'No status available' })
        }
    }

    const promptReplyStatus = () => {
        const msg = activeMessage
        setModalConfig({
            isOpen: true, type: 'prompt', title: 'Reply in Status', message: `Quoting: "${msg.text}"`, initialValue: '',
            onChange: handlePopupTyping,
            onConfirm: async (val) => {
                handlePopupStopTyping()
                if (val && val.trim()) {
                    await supabase.from('status').insert({
                        type: 'reply',
                        original_message: msg.text,
                        reply_text: val.trim(),
                        sender_id: currentUser.id,
                        created_at: new Date().toISOString()
                    })
                }
                setModalConfig({ isOpen: false })
            },
            onClose: () => {
                handlePopupStopTyping()
                setModalConfig({ isOpen: false })
            }
        })
        setActiveMessage(null)
    }

    const promptChangePassword = () => {
        setShowTopMenu(false)
        setModalConfig({
            isOpen: true, type: 'prompt', title: 'Change Password', message: 'Enter your new password:', initialValue: '',
            onConfirm: async (val) => {
                if (val) {
                    await supabase.from('users').update({ password: val }).eq('id', currentUser.id)
                }
                setModalConfig({ isOpen: false })
            },
            onClose: () => setModalConfig({ isOpen: false })
        })
    }

    return (
        <div className="chat-screen">
            <div className="top-bar" style={{ zIndex: 50 }}>
                <div className="top-bar-left" style={{ gap: '15px' }}>
                    <ArrowLeft size={24} onClick={onBack} style={{ cursor: 'pointer' }} />
                    <div className="avatar" style={{ width: 36, height: 36 }}>
                        <span className="avatar-initial">{savedName.charAt(0).toUpperCase()}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <div className="user-name" style={{ lineHeight: '1.2' }}>{savedName}</div>
                        {isOtherUserTyping ? (
                            <span style={{ color: '#25D366', fontStyle: 'italic', fontSize: '0.8rem' }}>typing...</span>
                        ) : isOtherUserTypingStatus ? (
                            <span style={{ color: '#25D366', fontStyle: 'italic', fontSize: '0.8rem' }}>typing a status...</span>
                        ) : otherUserPresence.isOnline ? (
                            <span style={{ color: '#25D366', fontSize: '0.8rem' }}>Online</span>
                        ) : otherUserPresence.lastSeen ? (
                            <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem' }}>Last seen {formatTime(otherUserPresence.lastSeen)}</span>
                        ) : null}
                    </div>
                </div>
                <div className="top-bar-right" style={{ position: 'relative' }}>
                    <button className="icon-btn" onClick={handleEyeClick} style={{ position: 'relative' }}>
                        <Eye size={22} />
                        {hasUnseenStatus && (
                            <div style={{ position: 'absolute', top: '4px', right: '4px', width: '8px', height: '8px', backgroundColor: '#25D366', borderRadius: '50%' }}></div>
                        )}
                    </button>
                    <button className="icon-btn" onClick={() => setShowTopMenu(!showTopMenu)}><MoreVertical size={22} /></button>

                    {showTopMenu && (
                        <div className="context-menu" style={{ position: 'absolute', top: '100%', right: '0', zIndex: 100, minWidth: '180px' }}>
                            <div className="context-menu-item" onClick={promptChangePassword}><Key size={18} /> Change Password</div>
                        </div>
                    )}
                </div>
            </div>

            <div className="chat-messages-container message-list-container" onClick={() => setShowTopMenu(false)}>
                {messages.map((msg, index) => {
                    const isOwn = msg.sender_id === currentUser.id
                    const showDate = index === 0 || !isSameDay(messages[index - 1].created_at, msg.created_at)

                    return (
                        <div key={msg.id}>
                            {showDate && (
                                <div style={{ display: 'flex', justifyContent: 'center', margin: '15px 0' }}>
                                    <span style={{ backgroundColor: 'rgba(255, 255, 255, 0.1)', color: 'rgba(255, 255, 255, 0.8)', padding: '5px 12px', borderRadius: '10px', fontSize: '0.85rem' }}>
                                        {formatDateLabel(msg.created_at)}
                                    </span>
                                </div>
                            )}
                            <div className={`message-wrapper ${isOwn ? 'own-message' : 'other-message'}`}>
                                <div
                                    className="message-bubble"
                                    onTouchStart={() => { window.pressTimer = setTimeout(() => setActiveMessage(msg), 600) }}
                                    onTouchEnd={() => clearTimeout(window.pressTimer)}
                                    onMouseDown={() => { window.pressTimer = setTimeout(() => setActiveMessage(msg), 600) }}
                                    onMouseUp={() => clearTimeout(window.pressTimer)}
                                    onMouseLeave={() => clearTimeout(window.pressTimer)}
                                    style={{ background: isOwn ? 'var(--bg-own-msg)' : 'var(--bg-other-msg)' }}
                                >
                                    {msg.original_message ? (
                                        <>
                                            <div className="message-reply-preview">
                                                <span>{msg.original_message}</span>
                                            </div>
                                            <div className="message-text">{msg.text}</div>
                                        </>
                                    ) : (
                                        <div className="message-text">{msg.text}</div>
                                    )}
                                    <div className="message-meta" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <div
                                            onClick={(e) => { e.stopPropagation(); handleStatusReplyIconClick(msg); }}
                                            style={{ cursor: 'pointer', opacity: 0.7 }}
                                            title="Share to Status"
                                        >
                                            <ArrowUpRight size={14} />
                                        </div>
                                        <span className="message-time">{formatTime(msg.created_at)}</span>
                                        {renderTicks(msg)}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                })}
                <div ref={bottomRef} />
            </div>

            <form className="message-input-form" onSubmit={handleSend} onClick={() => setShowTopMenu(false)} autoComplete="off">
                <input
                    ref={inputRef}
                    type="text"
                    name="chat_message_input_xyz123"
                    className="message-input"
                    placeholder="Type a message"
                    value={text}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    inputMode="text"
                    onChange={e => {
                        setText(e.target.value)
                        if (!isTypingRef.current) {
                            isTypingRef.current = true
                            supabase.from('users').update({
                                is_typing: true
                            }).eq('id', currentUser.id).then(() => { }) // fire and forget
                        }
                        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
                        typingTimeoutRef.current = setTimeout(() => {
                            isTypingRef.current = false
                            supabase.from('users').update({
                                is_typing: false
                            }).eq('id', currentUser.id).then(() => { })
                        }, 2000)
                    }}
                />
                <button type="submit" className="send-btn" disabled={!text.trim()}>
                    <Send size={20} />
                </button>
            </form>

            {activeMessage && (
                <div className="context-menu-overlay" onClick={() => setActiveMessage(null)}>
                    <div className="context-menu" onClick={e => e.stopPropagation()}>
                        <div className="context-menu-item" onClick={promptReplyStatus}><Reply size={18} /> Reply in Status</div>
                        {activeMessage.sender_id === currentUser.id && (
                            <>
                                <div className="context-menu-item" onClick={openEdit}><Edit2 size={18} /> Edit</div>
                                <div className="context-menu-item" onClick={confirmDelete} style={{ color: '#ef4444' }}><Trash2 size={18} /> Delete</div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {modalConfig.isOpen && (
                <CustomModal
                    isOpen={modalConfig.isOpen}
                    type={modalConfig.type}
                    title={modalConfig.title}
                    message={modalConfig.message}
                    initialValue={modalConfig.initialValue}
                    onChange={modalConfig.onChange}
                    onConfirm={modalConfig.onConfirm || (() => setModalConfig({ isOpen: false }))}
                    onClose={modalConfig.onClose || (() => setModalConfig({ isOpen: false }))}
                />
            )}

            {activeStoryStatuses && (
                <StatusViewer
                    statuses={activeStoryStatuses}
                    currentUser={currentUser}
                    onClose={() => setActiveStoryStatuses(null)}
                    senderName={savedName}
                    targetUser={otherUser}
                />
            )}
        </div>
    )
}

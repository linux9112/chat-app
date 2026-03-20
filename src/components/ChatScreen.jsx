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

    const [activeMessage, setActiveMessage] = useState(null)
    const [modalConfig, setModalConfig] = useState({ isOpen: false })
    const [showTopMenu, setShowTopMenu] = useState(false)
    const [activeStoryStatuses, setActiveStoryStatuses] = useState(null)

    useEffect(() => {
        if (messages.length > 0) {
            const cacheMsgs = messages.slice(-100)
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
                .limit(100)

            if (msgs) {
                const chronological = msgs.reverse()
                setMessages(chronological)
                markMessagesAsSeen(chronological)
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
                            return [...prev, newMsg]
                        })
                        if (newMsg.receiver_id === currentUser.id) markSingleMessageSeen(newMsg.id)
                    }
                } else if (payload.eventType === 'UPDATE') {
                    setMessages(prev => prev.map(m => m.id === payload.new.id ? payload.new : m))
                } else if (payload.eventType === 'DELETE') {
                    setMessages(prev => prev.filter(m => m.id !== payload.old.id))
                }
            }).subscribe()

        return () => supabase.removeChannel(channel)
    }, [currentUser, otherUser])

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
    }

    const formatTime = (isoString) => isoString ? new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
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
            onConfirm: async (val) => {
                if (val !== null) {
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
            onClose: () => setModalConfig({ isOpen: false })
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
            onConfirm: async (val) => {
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
            onClose: () => setModalConfig({ isOpen: false })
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
                    <div className="user-name">{savedName}</div>
                </div>
                <div className="top-bar-right" style={{ position: 'relative' }}>
                    <button className="icon-btn" onClick={handleEyeClick}><Eye size={22} /></button>
                    <button className="icon-btn" onClick={() => setShowTopMenu(!showTopMenu)}><MoreVertical size={22} /></button>

                    {showTopMenu && (
                        <div className="context-menu" style={{ position: 'absolute', top: '100%', right: '0', zIndex: 100, minWidth: '180px' }}>
                            <div className="context-menu-item" onClick={promptChangePassword}><Key size={18} /> Change Password</div>
                        </div>
                    )}
                </div>
            </div>

            <div className="chat-messages-container message-list-container" onClick={() => setShowTopMenu(false)}>
                {messages.map(msg => {
                    const isOwn = msg.sender_id === currentUser.id
                    return (
                        <div key={msg.id} className={`message-wrapper ${isOwn ? 'own-message' : 'other-message'}`}>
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
                    )
                })}
                <div ref={bottomRef} />
            </div>

            <form className="message-input-form" onSubmit={handleSend} onClick={() => setShowTopMenu(false)}>
                <input
                    type="text"
                    className="message-input"
                    placeholder="Type a message"
                    value={text}
                    onChange={e => setText(e.target.value)}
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

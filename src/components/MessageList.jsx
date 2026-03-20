import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

export default function MessageList({ currentUser, otherUser, savedName }) {
    const [messages, setMessages] = useState([])
    const bottomRef = useRef(null)

    const [pressedMessage, setPressedMessage] = useState(null)
    const pressTimer = useRef(null)

    useEffect(() => {
        async function fetchMessages() {
            const { data, error } = await supabase
                .from('messages')
                .select('*')
                .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${otherUser.id}),and(sender_id.eq.${otherUser.id},receiver_id.eq.${currentUser.id})`)
                .order('created_at', { ascending: true })

            if (data) {
                setMessages(data)
                markMessagesAsSeen(data)
            }
        }
        fetchMessages()

        const channel = supabase.channel('messages_channel')
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'messages',
            }, (payload) => {
                const newMsg = payload.new
                if ((newMsg.sender_id === currentUser.id && newMsg.receiver_id === otherUser.id) ||
                    (newMsg.sender_id === otherUser.id && newMsg.receiver_id === currentUser.id)) {
                    setMessages(prev => {
                        if (prev.find(m => m.id === newMsg.id)) return prev
                        return [...prev, newMsg]
                    })
                    if (newMsg.receiver_id === currentUser.id) {
                        markSingleMessageSeen(newMsg.id)
                    }
                }
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'messages'
            }, (payload) => {
                const updatedMsg = payload.new
                if ((updatedMsg.sender_id === currentUser.id && updatedMsg.receiver_id === otherUser.id) ||
                    (updatedMsg.sender_id === otherUser.id && updatedMsg.receiver_id === currentUser.id)) {
                    setMessages(prev => prev.map(m => m.id === updatedMsg.id ? updatedMsg : m))
                }
            })
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [currentUser, otherUser])

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    const markMessagesAsSeen = async (msgs) => {
        const unseenIds = msgs
            .filter(m => m.receiver_id === currentUser.id && m.status !== 'seen')
            .map(m => m.id)

        if (unseenIds.length > 0) {
            await supabase
                .from('messages')
                .update({ status: 'seen' })
                .in('id', unseenIds)
        }
    }

    const markSingleMessageSeen = async (msgId) => {
        await supabase
            .from('messages')
            .update({ status: 'seen' })
            .eq('id', msgId)
    }

    const handleTouchStart = (msg) => {
        pressTimer.current = setTimeout(() => {
            setPressedMessage(msg)
        }, 600)
    }

    const handleTouchEnd = () => {
        if (pressTimer.current) {
            clearTimeout(pressTimer.current)
        }
    }

    const handleMouseDown = (msg) => handleTouchStart(msg)
    const handleMouseUp = () => handleTouchEnd()

    const formatTime = (isoString) => {
        if (!isoString) return ''
        const date = new Date(isoString)
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }

    const renderTicks = (status) => {
        if (status === 'sent') return <span className="tick tick-sent">✓</span>
        if (status === 'delivered') return <span className="tick tick-delivered">✓✓</span>
        if (status === 'seen') return <span className="tick tick-seen">✓✓</span>
        return null
    }

    return (
        <div className="message-list-container">
            {messages.length === 0 && <div className="empty-chat">Messages between you and {savedName}</div>}
            {messages.map((msg) => {
                const isOwn = msg.sender_id === currentUser.id
                return (
                    <div
                        key={msg.id}
                        className={`message-wrapper ${isOwn ? 'own-message' : 'other-message'}`}
                        onTouchStart={() => handleTouchStart(msg)}
                        onTouchEnd={handleTouchEnd}
                        onMouseDown={() => handleMouseDown(msg)}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseUp}
                    >
                        <div className="message-bubble">
                            <div className="message-text">{msg.text}</div>
                            <div className="message-meta">
                                <span className="message-time">{formatTime(msg.created_at)}</span>
                                {isOwn && renderTicks(msg.status)}
                            </div>
                        </div>
                    </div>
                )
            })}
            <div ref={bottomRef} />

            {pressedMessage && (
                <ReplyStatusModal
                    message={pressedMessage}
                    onClose={() => setPressedMessage(null)}
                    currentUser={currentUser}
                />
            )}
        </div>
    )
}

function ReplyStatusModal({ message, onClose, currentUser }) {
    const [replyText, setReplyText] = useState('')

    const handleReply = async () => {
        if (!replyText.trim()) return

        await supabase
            .from('status')
            .insert({
                type: 'reply',
                original_message: message.text,
                reply_text: replyText.trim(),
                sender_id: currentUser.id,
                created_at: new Date().toISOString()
            })
        onClose()
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <h3 style={{ marginBottom: '10px', color: 'var(--text-main)' }}>Reply in Status</h3>
                <div className="original-msg-preview">"{message.text}"</div>
                <input
                    autoFocus
                    className="input-field"
                    style={{ width: '100%', marginTop: '10px' }}
                    placeholder="Type your status reply..."
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                />
                <div style={{ display: 'flex', gap: '10px', marginTop: '15px', justifyContent: 'flex-end' }}>
                    <button className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" onClick={handleReply}>Post Status</button>
                </div>
            </div>
        </div>
    )
}

import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { ArrowLeft, Send, Trash2 } from 'lucide-react'
import CustomModal from './CustomModal'

export default function StatusViewer({ statuses, currentUser, onClose, senderName, targetUser, onReplySubmit }) {
    const [currentIndex, setCurrentIndex] = useState(0)
    const [replyText, setReplyText] = useState('')
    const [isPaused, setIsPaused] = useState(false)
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

    const activeStatus = statuses[currentIndex]
    const isOwn = activeStatus.sender_id === currentUser.id

    useEffect(() => {
        if (!isOwn && activeStatus && activeStatus.is_seen === false) {
            supabase.from('status').update({ is_seen: true }).eq('id', activeStatus.id).then(() => {
                activeStatus.is_seen = true
            })
        }
    }, [activeStatus, isOwn])

    const getDynamicStyle = (text) => {
        const len = text ? text.length : 0;
        if (len < 30) return { fontSize: '2.8rem', fontWeight: 'bold', lineHeight: '1.2' };
        if (len < 80) return { fontSize: '2.0rem', fontWeight: 'bold', lineHeight: '1.3' };
        if (len < 150) return { fontSize: '1.5rem', fontWeight: '500', lineHeight: '1.4' };
        return { fontSize: '1.2rem', fontWeight: 'normal', lineHeight: '1.5' };
    }


    const handleDelete = async () => {
        await supabase.from('status').delete().eq('id', activeStatus.id)
        setShowDeleteConfirm(false)
        setIsPaused(false)
        onClose()
    }

    useEffect(() => {
        if (isPaused) return

        const timer = setTimeout(() => {
            handleNext()
        }, 4500)
        return () => clearTimeout(timer)
    }, [currentIndex, isPaused, statuses])

    const handleNext = () => {
        if (currentIndex < statuses.length - 1) {
            setCurrentIndex(prev => prev + 1)
        } else {
            onClose()
        }
    }

    const handlePrev = () => {
        if (currentIndex > 0) {
            setCurrentIndex(prev => prev - 1)
        }
    }

    const handleReply = async (e) => {
        e.preventDefault()
        if (!replyText.trim()) return

        try {
            const { error } = await supabase.from('messages').insert({
                text: replyText.trim(),
                original_message: activeStatus.reply_text || activeStatus.original_message,
                sender_id: currentUser.id,
                receiver_id: activeStatus.sender_id,
                status: 'sent',
                created_at: new Date().toISOString()
            })

            if (error) {
                console.error("Supabase Insert Error:", error)
                alert("Error sending reply: " + error.message)
                return
            }

            const { error: deleteError } = await supabase.from('status').delete().eq('id', activeStatus.id)
            if (deleteError) {
                console.error("Error deleting status after reply:", deleteError)
            }

            setReplyText('')
            console.log("Reply successfully inserted to messages.");

            if (onReplySubmit && targetUser) {
                onReplySubmit(targetUser)
            } else {
                console.warn("Target user not found for redirection. Closing viewer.");
                setIsPaused(false)
                onClose()
            }
        } catch (err) {
            console.error("Exception in handleReply:", err)
            alert("Unexpected error: " + err.message)
        }
    }

    const formatTime = (isoString) => isoString ? new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''

    return (
        <div className="status-viewer-fullscreen" style={{ background: 'linear-gradient(180deg, #112d2d, #0b141a)', zIndex: 150 }}>

            {/* Progress Bars */}
            <div className="story-progress-container">
                {statuses.map((s, idx) => {
                    let progressClass = 'story-progress-empty'
                    if (idx < currentIndex) progressClass = 'story-progress-filled'
                    if (idx === currentIndex && !isPaused) progressClass = 'story-progress-animating'
                    if (idx === currentIndex && isPaused) progressClass = 'story-progress-paused'

                    return (
                        <div key={s.id} className="story-progress-bar">
                            <div className={`story-progress-thumb ${progressClass}`}></div>
                        </div>
                    )
                })}
            </div>

            {/* Top Bar */}
            <div className="status-viewer-top" style={{ background: 'transparent', paddingTop: '10px' }}>
                <ArrowLeft size={28} onClick={onClose} style={{ cursor: 'pointer', color: 'white', zIndex: 20 }} />
                <div className="status-viewer-header" style={{ marginLeft: '10px', display: 'flex', flexDirection: 'column', zIndex: 20 }}>
                    <span className="status-sender-name" style={{ fontSize: '1.2rem', color: 'white' }}>{senderName}</span>
                    <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem' }}>{formatTime(activeStatus.created_at)}</span>
                </div>
                {isOwn && (
                    <div style={{ zIndex: 20, padding: '10px', cursor: 'pointer' }} onClick={() => { setIsPaused(true); setShowDeleteConfirm(true); }}>
                        <Trash2 size={24} color="white" />
                    </div>
                )}
            </div>

            {/* Story Tap Zones & Content */}
            <div className="status-viewer-content" style={{ padding: '30px', position: 'relative', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>

                <div className="story-tap-left"
                    onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                    onPointerDown={() => setIsPaused(true)}
                    onPointerUp={() => setIsPaused(false)}
                    onPointerLeave={() => setIsPaused(false)}
                />
                <div className="story-tap-right"
                    onClick={(e) => { e.stopPropagation(); handleNext(); }}
                    onPointerDown={() => setIsPaused(true)}
                    onPointerUp={() => setIsPaused(false)}
                    onPointerLeave={() => setIsPaused(false)}
                />

                <div className="status-main-display" style={{ pointerEvents: 'none', width: '100%', padding: '20px', maxWidth: '85%', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '20px' }}>
                    {activeStatus.type === 'reply' && activeStatus.original_message && (
                        <div style={{ background: 'rgba(0,0,0,0.4)', padding: '15px', borderRadius: '10px', borderLeft: '4px solid var(--accent)', fontSize: '1.2rem', color: 'rgba(255,255,255,0.9)', textAlign: 'left', width: '100%' }}>
                            <div style={{ color: 'var(--accent)', fontSize: '0.9rem', marginBottom: '5px', fontWeight: 'bold' }}>Shared Message</div>
                            {activeStatus.original_message}
                        </div>
                    )}
                    {activeStatus.reply_text && (
                        <div className="status-main-text" style={{ ...getDynamicStyle(activeStatus.reply_text), color: '#fff', textShadow: '0 2px 5px rgba(0,0,0,0.6)', transition: 'all 0.3s ease', textAlign: 'center', wordWrap: 'break-word', whiteSpace: 'pre-wrap', width: '100%' }}>
                            {activeStatus.reply_text}
                        </div>
                    )}
                    {!activeStatus.reply_text && activeStatus.type !== 'reply' && (
                        <div className="status-main-text" style={{ ...getDynamicStyle(activeStatus.original_message), color: '#fff', textShadow: '0 2px 5px rgba(0,0,0,0.6)', transition: 'all 0.3s ease', textAlign: 'center', wordWrap: 'break-word', whiteSpace: 'pre-wrap', width: '100%' }}>
                            {activeStatus.original_message}
                        </div>
                    )}
                </div>
            </div>

            {/* Reply Bottom Bar */}
            {!isOwn && (
                <form className="status-reply-bar" onSubmit={handleReply} style={{ zIndex: 20 }} autoComplete="off">
                    <input
                        type="text"
                        name="status_reply_input_xyz987"
                        placeholder="Reply..."
                        value={replyText}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        inputMode="text"
                        onFocus={() => setIsPaused(true)}
                        onBlur={() => setIsPaused(false)}
                        onChange={e => setReplyText(e.target.value)}
                        className="status-reply-input"
                        style={{ background: 'rgba(255,255,255,0.1)', color: 'white' }}
                    />
                    <button type="submit" className="status-send-btn" disabled={!replyText.trim()}>
                        <Send size={18} />
                    </button>
                </form>
            )}

            <CustomModal
                isOpen={showDeleteConfirm}
                type="confirm"
                title="Delete Status"
                message="Are you sure you want to delete this status?"
                onClose={() => { setShowDeleteConfirm(false); setIsPaused(false); }}
                onConfirm={handleDelete}
            />
        </div>
    )
}

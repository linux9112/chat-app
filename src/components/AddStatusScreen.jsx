import { useState, useRef, useEffect } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AddStatusScreen({ currentUser, onClose }) {
    const [text, setText] = useState('')
    const typingTimeoutRef = useRef(null)
    const isTypingRef = useRef(false)

    const getDynamicStyle = (text) => {
        const len = text ? text.length : 0;
        if (len < 30) return { fontSize: '2.8rem', fontWeight: 'bold', lineHeight: '1.2' };
        if (len < 80) return { fontSize: '2.0rem', fontWeight: 'bold', lineHeight: '1.3' };
        if (len < 150) return { fontSize: '1.5rem', fontWeight: '500', lineHeight: '1.4' };
        return { fontSize: '1.2rem', fontWeight: 'normal', lineHeight: '1.5' };
    }

    const stopTypingStatus = async () => {
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
        if (isTypingRef.current) {
            isTypingRef.current = false
            await supabase.from('users').update({
                is_typing_status: false
            }).eq('id', currentUser.id)
        }
    }

    useEffect(() => {
        return () => {
            stopTypingStatus()
        }
    }, [])

    const handleSend = async () => {
        if (!text.trim()) return
        await supabase.from('status').insert({
            sender_id: currentUser.id,
            original_message: text.trim(),
            type: 'text',
            is_seen: false,
            created_at: new Date().toISOString()
        })
        onClose()
    }

    return (
        <div className="status-viewer-fullscreen" style={{ background: 'linear-gradient(135deg, #0b141a, #005c4b)', zIndex: 200 }}>
            <div className="status-viewer-top" style={{ justifyContent: 'space-between', background: 'transparent' }}>
                <ArrowLeft size={28} onClick={onClose} style={{ cursor: 'pointer', color: 'white' }} />
            </div>

            <div className="status-viewer-content" style={{ alignItems: 'center', justifyContent: 'center' }}>
                <textarea
                    autoFocus
                    placeholder="Type a status"
                    value={text}
                    onChange={e => {
                        setText(e.target.value)
                        if (!isTypingRef.current) {
                            isTypingRef.current = true
                            supabase.from('users').update({
                                is_typing_status: true
                            }).eq('id', currentUser.id).then(() => { })
                        }
                        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
                        typingTimeoutRef.current = setTimeout(() => {
                            isTypingRef.current = false
                            supabase.from('users').update({
                                is_typing_status: false
                            }).eq('id', currentUser.id).then(() => { })
                        }, 2000)
                    }}
                    className="add-status-textarea"
                    style={{ ...getDynamicStyle(text), transition: 'all 0.3s ease', textAlign: 'center', width: '100%', height: '50vh', background: 'transparent', border: 'none', color: 'white', resize: 'none', outline: 'none', padding: '20px', boxSizing: 'border-box' }}
                />
            </div>

            <div className="status-reply-bar" style={{ justifyContent: 'flex-end', background: 'transparent', padding: '20px' }}>
                <button className="status-send-btn" style={{ width: 55, height: 55 }} onClick={handleSend} disabled={!text.trim()}>
                    <Send size={24} />
                </button>
            </div>
        </div>
    )
}

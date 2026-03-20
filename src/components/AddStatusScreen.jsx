import { useState } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AddStatusScreen({ currentUser, onClose }) {
    const [text, setText] = useState('')

    const handleSend = async () => {
        if (!text.trim()) return
        await supabase.from('status').insert({
            sender_id: currentUser.id,
            original_message: text.trim(),
            type: 'text',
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
                    onChange={e => setText(e.target.value)}
                    className="add-status-textarea"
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

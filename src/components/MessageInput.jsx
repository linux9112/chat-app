import { useState } from 'react'
import { Send } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function MessageInput({ currentUser, otherUser }) {
    const [text, setText] = useState('')

    const handleSend = async (e) => {
        e.preventDefault()
        if (!text.trim() || !otherUser) return

        const messageText = text.trim()
        setText('')

        const { error } = await supabase
            .from('messages')
            .insert({
                text: messageText,
                sender_id: currentUser.id,
                receiver_id: otherUser.id,
                status: 'sent',
                created_at: new Date().toISOString()
            })

        if (error) {
            console.error("Error sending message:", error)
        }
    }

    return (
        <form className="message-input-form" onSubmit={handleSend}>
            <input
                type="text"
                className="message-input"
                placeholder="Type a message"
                value={text}
                onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="send-btn" disabled={!text.trim()}>
                <Send size={20} />
            </button>
        </form>
    )
}

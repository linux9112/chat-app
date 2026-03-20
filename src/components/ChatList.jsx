import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { Search, MessageCircle, LogOut } from 'lucide-react'

export default function ChatList({ currentUser, onSelectChat, onLogout }) {
    const [chats, setChats] = useState([])

    useEffect(() => {
        async function loadChats() {
            const { data: users } = await supabase
                .from('users')
                .select('*')
                .neq('id', currentUser.id)

            if (!users) return

            const { data: contacts } = await supabase
                .from('contacts')
                .select('*')
                .eq('user_id', currentUser.id)

            const newChats = []
            for (const u of users) {
                let savedName = u.username
                if (contacts) {
                    const c = contacts.find(c => c.contact_user_id === u.id)
                    if (c && c.saved_name) savedName = c.saved_name
                }

                const { data: msgs } = await supabase
                    .from('messages')
                    .select('*')
                    .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${u.id}),and(sender_id.eq.${u.id},receiver_id.eq.${currentUser.id})`)
                    .order('created_at', { ascending: false })
                    .limit(1)

                newChats.push({
                    user: u,
                    savedName,
                    lastMessage: msgs && msgs.length > 0 ? msgs[0] : null
                })
            }
            setChats(newChats)
        }

        loadChats()

        const channel = supabase.channel('chatlist_updates')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
                loadChats()
            })
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, () => {
                loadChats()
            })
            .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, () => {
                loadChats()
            })
            .subscribe()

        return () => supabase.removeChannel(channel)
    }, [currentUser])

    const formatTime = (isoString) => {
        if (!isoString) return ''
        const d = new Date(isoString)
        if (d.toDateString() === new Date().toDateString()) {
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
        return d.toLocaleDateString()
    }

    const renderTicks = (msg) => {
        if (msg.sender_id !== currentUser.id) return null
        if (msg.status === 'sent') return <span className="tick tick-sent" style={{ marginRight: '4px' }}>✓</span>
        if (msg.status === 'delivered') return <span className="tick tick-delivered" style={{ marginRight: '4px' }}>✓✓</span>
        if (msg.status === 'seen') return <span className="tick tick-seen" style={{ color: '#53bdeb', marginRight: '4px' }}>✓✓</span>
        return null
    }

    return (
        <div className="chat-list-screen">
            <div className="top-bar">
                <div className="user-name" style={{ fontSize: '1.4rem' }}>Private Chat</div>
                <div className="top-bar-right">
                    <button className="icon-btn"><Search size={22} /></button>
                    <button className="icon-btn" onClick={onLogout} title="Logout"><LogOut size={22} /></button>
                </div>
            </div>

            <div className="search-bar-container">
                <div className="search-input-wrapper">
                    <Search size={18} className="search-icon" />
                    <input type="text" placeholder="Search" className="search-input-field" />
                </div>
            </div>

            <div className="chats-container">
                {chats.map(chat => (
                    <div key={chat.user.id} className="chat-list-item" onClick={() => onSelectChat(chat.user)}>
                        <div className="avatar">
                            <span className="avatar-initial">{chat.savedName.charAt(0).toUpperCase()}</span>
                        </div>
                        <div className="chat-item-content">
                            <div className="chat-item-top">
                                <span className="chat-name">{chat.savedName}</span>
                                <span className="chat-time">{chat.lastMessage ? formatTime(chat.lastMessage.created_at) : ''}</span>
                            </div>
                            <div className="chat-item-bottom" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                <div style={{ display: 'flex', alignItems: 'center', overflow: 'hidden', flex: 1 }}>
                                    {chat.lastMessage && renderTicks(chat.lastMessage)}
                                    <span className="last-message-text" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {chat.lastMessage ? chat.lastMessage.text : 'Tap to start chatting'}
                                    </span>
                                </div>
                                {chat.lastMessage && chat.lastMessage.receiver_id === currentUser.id && chat.lastMessage.status !== 'seen' && (
                                    <div style={{
                                        width: '10px',
                                        height: '10px',
                                        backgroundColor: '#25D366',
                                        borderRadius: '50%',
                                        flexShrink: 0,
                                        marginLeft: '8px'
                                    }}></div>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <button className="fab" title="New Chat">
                <MessageCircle size={24} />
            </button>
        </div>
    )
}

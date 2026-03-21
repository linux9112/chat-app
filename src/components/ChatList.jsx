import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { Search, MessageCircle, LogOut } from 'lucide-react'

export default function ChatList({ currentUser, onSelectChat, onLogout }) {
    const [chats, setChats] = useState([])
    const [typingUsers, setTypingUsers] = useState({})
    const [unseenStatusUsers, setUnseenStatusUsers] = useState([])

    const loadUnseenStatuses = async (users) => {
        if (!users || users.length === 0) return
        const userIds = users.filter(u => u.id !== currentUser.id).map(u => u.id)
        if (userIds.length === 0) return
        
        const { data: statuses } = await supabase
            .from('status')
            .select('sender_id')
            .in('sender_id', userIds)
            .eq('is_seen', false)
            
        if (statuses) {
            const unseenIds = [...new Set(statuses.map(s => s.sender_id))]
            setUnseenStatusUsers(unseenIds)
        }
    }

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
            loadUnseenStatuses(users)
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

        const statusChannel = supabase.channel('chatlist_unseen_status')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'status' }, () => {
                loadUnseenStatuses(chats.map(c => c.user))
            })
            .subscribe()

        return () => {
             supabase.removeChannel(channel)
             supabase.removeChannel(statusChannel)
        }
    }, [currentUser, chats])

    useEffect(() => {
        if (chats.length === 0) return

        const userIds = chats.map(c => c.user.id).join(',')
        const filterStr = `id=in.(${userIds})`

        const typingChannel = supabase.channel('chatlist_users')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users', filter: filterStr }, (payload) => {
                setTypingUsers(prev => ({ ...prev, [payload.new.id]: payload.new }))
            })
            .subscribe()

        return () => {
            supabase.removeChannel(typingChannel)
        }
    }, [chats])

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
                        <div className="avatar" style={{ position: 'relative' }}>
                            <span className="avatar-initial">{chat.savedName.charAt(0).toUpperCase()}</span>
                            {unseenStatusUsers.includes(chat.user.id) && (
                                <div style={{ position: 'absolute', top: 0, right: 0, width: '12px', height: '12px', backgroundColor: '#25D366', borderRadius: '50%', border: '2px solid var(--bg-main)' }}></div>
                            )}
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
                                        {typingUsers[chat.user.id]?.is_typing_status || chat.user?.is_typing_status ? (
                                            <span style={{ color: '#25D366', fontStyle: 'italic' }}>typing a status...</span>
                                        ) : typingUsers[chat.user.id]?.is_typing || chat.user?.is_typing ? (
                                            <span style={{ color: '#25D366', fontStyle: 'italic' }}>typing...</span>
                                        ) : (
                                            chat.lastMessage ? chat.lastMessage.text : 'Tap to start chatting'
                                        )}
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

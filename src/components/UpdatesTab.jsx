import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { Plus, MoreVertical } from 'lucide-react'
import StatusViewer from './StatusViewer'
import AddStatusScreen from './AddStatusScreen'

export default function UpdatesTab({ currentUser, onNavigateToChat }) {
    const [groupedStatuses, setGroupedStatuses] = useState([])
    const [myStatuses, setMyStatuses] = useState([])
    const [activeStoryGroup, setActiveStoryGroup] = useState(null)

    const [isAddingStatus, setIsAddingStatus] = useState(false)
    const [contacts, setContacts] = useState([])
    const [allUsers, setAllUsers] = useState([])
    const [typingUsers, setTypingUsers] = useState({})

    useEffect(() => {
        async function fetchData() {
            const { data: u } = await supabase.from('users').select('*')
            if (u) setAllUsers(u)

            const { data: st, error } = await supabase
                .from('status')
                .select('*')
                .order('created_at', { ascending: true })

            if (st) {
                const mine = st.filter(s => s.sender_id === currentUser.id)
                setMyStatuses(mine)

                const others = st.filter(s => s.sender_id !== currentUser.id)
                const groups = {}
                others.forEach(s => {
                    if (!groups[s.sender_id]) groups[s.sender_id] = []
                    groups[s.sender_id].push(s)
                })

                const groupedArray = Object.keys(groups).map(senderId => ({
                    senderId,
                    statuses: groups[senderId],
                    latestTime: new Date(groups[senderId][groups[senderId].length - 1].created_at)
                })).sort((a, b) => b.latestTime - a.latestTime)

                setGroupedStatuses(groupedArray)
            }

            const { data: ct } = await supabase.from('contacts').select('*').eq('user_id', currentUser.id)
            if (ct) setContacts(ct)
        }
        fetchData()

        const channel = supabase.channel('updates_tab')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users' }, (payload) => {
                if (payload.new && payload.new.id !== currentUser.id) {
                    setTypingUsers(prev => ({ ...prev, [payload.new.id]: payload.new }))
                }
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'status' }, () => {
                fetchData()
            }).subscribe()

        return () => supabase.removeChannel(channel)
    }, [currentUser])

    const getUserObj = (senderId) => {
        return allUsers.find(u => u.id === senderId)
    }

    const getSenderName = (senderId) => {
        const c = contacts.find(c => c.contact_user_id === senderId)
        if (c && c.saved_name) return c.saved_name
        const u = getUserObj(senderId)
        return u ? u.username : 'Unknown'
    }

    const handleMyStatusClick = () => {
        if (myStatuses.length > 0) {
            setActiveStoryGroup({ senderId: currentUser.id, statuses: myStatuses, isMe: true })
        } else {
            setIsAddingStatus(true)
        }
    }

    return (
        <div className="updates-tab-screen">
            <div className="top-bar">
                <div className="user-name" style={{ fontSize: '1.4rem' }}>Updates</div>
                <div className="top-bar-right">
                    <button className="icon-btn"><MoreVertical size={22} /></button>
                </div>
            </div>

            <div className="updates-container">
                <div className="status-section-title">Status</div>

                <div className="add-status-card" onClick={handleMyStatusClick}>
                    <div className="avatar" style={{ position: 'relative' }}>
                        <span className="avatar-initial" style={{ background: 'var(--bg-chat)' }}>
                            {currentUser.username.charAt(0).toUpperCase()}
                        </span>
                        {myStatuses.length === 0 && (
                            <div className="add-status-badge">
                                <Plus size={14} color="white" />
                            </div>
                        )}
                    </div>
                    <div className="status-info">
                        <div className="status-name">My status</div>
                        <div className="status-time">
                            {myStatuses.length > 0 ? "Tap to view your status" : "Tap to add status"}
                        </div>
                    </div>
                    <div onClick={(e) => { e.stopPropagation(); setIsAddingStatus(true); }} style={{ padding: '10px', zIndex: 10 }}>
                        <div style={{ background: 'var(--bg-input)', borderRadius: '50%', padding: '6px', cursor: 'pointer' }}>
                            <Plus size={20} color="var(--accent)" />
                        </div>
                    </div>
                </div>

                <div className="status-section-title" style={{ marginTop: '15px' }}>Recent updates</div>

                {/* Floating Typing Indicators for users who don't have a recent status */}
                {Object.values(typingUsers).filter(t => t.is_typing_status && !groupedStatuses.find(g => g.senderId === t.id)).map(t => (
                    <div key={`typing-${t.id}`} className="status-list-item">
                         <div className="avatar">
                              <span className="avatar-initial">{getSenderName(t.id).charAt(0).toUpperCase()}</span>
                         </div>
                         <div className="status-info">
                              <div className="chat-item-top">
                                  <div className="status-name">{getSenderName(t.id)}</div>
                              </div>
                              <div className="last-message-text">
                                  <span style={{ color: '#25D366', fontStyle: 'italic' }}>typing a status...</span>
                              </div>
                         </div>
                    </div>
                ))}

                {groupedStatuses.length === 0 && !Object.values(typingUsers).find(t => t.is_typing_status) ? (
                    <div className="empty-chat" style={{ marginTop: '20px', color: 'var(--text-muted)' }}>
                        No status yet
                    </div>
                ) : (
                    groupedStatuses.map(group => {
                        const latest = group.statuses[group.statuses.length - 1]
                        const textPreview = latest.reply_text || latest.original_message || ''

                        return (
                            <div key={group.senderId} className="status-list-item" onClick={() => setActiveStoryGroup({ senderId: group.senderId, statuses: group.statuses, isMe: false })}>
                                <div className="avatar status-ring">
                                    <span className="avatar-initial">
                                        {getSenderName(group.senderId).charAt(0).toUpperCase()}
                                    </span>
                                </div>
                                <div className="status-info">
                                    <div className="chat-item-top">
                                        <div className="status-name">{getSenderName(group.senderId)}</div>
                                        <div className="status-time">{new Date(latest.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                                    </div>
                                    <div className="last-message-text">
                                        {typingUsers[group.senderId]?.is_typing_status ? (
                                            <span style={{ color: '#25D366', fontStyle: 'italic' }}>typing a status...</span>
                                        ) : textPreview}
                                    </div>
                                </div>
                            </div>
                        )
                    })
                )}
            </div>

            {isAddingStatus && <AddStatusScreen currentUser={currentUser} onClose={() => setIsAddingStatus(false)} />}

            {activeStoryGroup && (
                <StatusViewer
                    statuses={activeStoryGroup.statuses}
                    currentUser={currentUser}
                    onClose={() => setActiveStoryGroup(null)}
                    senderName={activeStoryGroup.isMe ? 'My Status' : getSenderName(activeStoryGroup.senderId)}
                    targetUser={getUserObj(activeStoryGroup.senderId) || { id: activeStoryGroup.senderId, username: getSenderName(activeStoryGroup.senderId) }}
                    onReplySubmit={(user) => {
                        setActiveStoryGroup(null)
                        if (onNavigateToChat) onNavigateToChat(user)
                    }}
                />
            )}
        </div>
    )
}

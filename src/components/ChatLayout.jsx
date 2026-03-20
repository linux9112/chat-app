import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import TopBar from './TopBar'
import MessageInput from './MessageInput'
import MessageList from './MessageList'
import StatusViewer from './StatusViewer'

export default function ChatLayout({ currentUser, onLogout }) {
    const [otherUser, setOtherUser] = useState(null)
    const [savedName, setSavedName] = useState('')
    const [showStatus, setShowStatus] = useState(false)

    useEffect(() => {
        async function fetchOtherUser() {
            const { data: users, error: uErr } = await supabase
                .from('users')
                .select('*')
                .neq('id', currentUser.id)
                .limit(1)

            if (uErr) console.error("Error fetching other user:", uErr)

            if (users && users.length > 0) {
                const other = users[0]
                setOtherUser(other)

                const { data: contact, error: cErr } = await supabase
                    .from('contacts')
                    .select('saved_name')
                    .eq('user_id', currentUser.id)
                    .eq('contact_user_id', other.id)
                    .maybeSingle()

                if (cErr) console.error("Error fetching contact:", cErr)

                if (contact && contact.saved_name) {
                    setSavedName(contact.saved_name)
                } else {
                    setSavedName(other.username)
                }
            }
        }
        fetchOtherUser()
    }, [currentUser])

    if (!otherUser) {
        return <div style={{ color: 'var(--text-main)', padding: '2rem' }}>Loading chat...</div>
    }

    return (
        <div className="layout-wrapper" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <TopBar
                currentUser={currentUser}
                name={savedName}
                onToggleStatus={() => setShowStatus(!showStatus)}
                onLogout={onLogout}
            />

            {showStatus ? (
                <StatusViewer
                    onClose={() => setShowStatus(false)}
                    currentUser={currentUser}
                    otherUser={otherUser}
                    savedName={savedName}
                />
            ) : (
                <>
                    <MessageList currentUser={currentUser} otherUser={otherUser} savedName={savedName} />
                    <MessageInput currentUser={currentUser} otherUser={otherUser} />
                </>
            )}
            <NotificationListener currentUser={currentUser} otherUser={otherUser} savedName={savedName} />
        </div>
    )
}

function NotificationListener({ currentUser, otherUser, savedName }) {
    const [toast, setToast] = useState(null)

    useEffect(() => {
        let timeoutId
        const showToast = (msg) => {
            setToast(msg)
            if (timeoutId) clearTimeout(timeoutId)
            timeoutId = setTimeout(() => setToast(null), 3500)
        }

        const channel = supabase.channel('notify_channel')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
                if (payload.new.receiver_id === currentUser.id && payload.new.sender_id === otherUser.id) {
                    showToast(`New message from ${savedName}`)
                }
            })
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'status' }, (payload) => {
                if (payload.new.sender_id === otherUser.id) {
                    showToast(`${savedName} posted a new status`)
                }
            }).subscribe()

        return () => {
            supabase.removeChannel(channel)
            if (timeoutId) clearTimeout(timeoutId)
        }
    }, [currentUser, otherUser, savedName])

    if (!toast) return null

    return (
        <div className="toast-notification">
            {toast}
        </div>
    )
}

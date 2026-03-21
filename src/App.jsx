import { useState, useEffect, useRef } from 'react'
import { supabase, supabaseUrl, supabaseKey } from './lib/supabase'
import Login from './components/Login'
import ChatList from './components/ChatList'
import ChatScreen from './components/ChatScreen'
import UpdatesTab from './components/UpdatesTab'
import BottomNav from './components/BottomNav'

function App() {
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('chats')
  const [activeChatUser, setActiveChatUser] = useState(null)
  const presenceDebounceRef = useRef(null)

  useEffect(() => {
    const savedUser = localStorage.getItem('chat_user')
    if (savedUser) {
      setUser(JSON.parse(savedUser))
    }
  }, [])

  useEffect(() => {
    window.history.pushState(null, '', window.location.href)

    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href)
      setActiveChatUser(null)
      setActiveTab('chats')
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Online / Offline Presence Tracking
  useEffect(() => {
    if (!user) return

    const setOnlineStatus = async (isOnline) => {
      try {
        await supabase
          .from('users')
          .update({
            is_online: isOnline,
            last_seen: isOnline ? null : new Date().toISOString()
          })
          .eq('id', user.id)
      } catch (err) {
        console.error("Presence update error:", err)
      }
    }

    // Set online on mount
    setOnlineStatus(true)

    const handleVisibilityChange = () => {
      if (presenceDebounceRef.current) {
        clearTimeout(presenceDebounceRef.current)
      }

      presenceDebounceRef.current = setTimeout(() => {
        if (document.hidden) {
          setOnlineStatus(false)
        } else {
          setOnlineStatus(true)
        }
      }, 1000) // 1sec strict debounce
    }

    const setOfflineNow = () => {
        try {
            fetch(`${supabaseUrl}/rest/v1/users?id=eq.${user.id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': supabaseKey,
                    'Authorization': `Bearer ${supabaseKey}`,
                    'Prefer': 'return=minimal'
                },
                body: JSON.stringify({ is_online: false, last_seen: new Date().toISOString() }),
                keepalive: true
            })
        } catch (e) {
            console.error('Keepalive fetch failed', e)
        }
        setOnlineStatus(false)
    }

    window.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('beforeunload', setOfflineNow)
    window.addEventListener('pagehide', setOfflineNow)

    // Failsafe heartbeat
    const heartbeat = setInterval(() => {
        if (!document.hidden) {
            setOnlineStatus(true)
        }
    }, 45000)

    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('beforeunload', setOfflineNow)
      window.removeEventListener('pagehide', setOfflineNow)
      clearInterval(heartbeat)
      if (presenceDebounceRef.current) clearTimeout(presenceDebounceRef.current)
      setOnlineStatus(false)
    }
  }, [user])

  const handleLogin = (loggedInUser) => {
    localStorage.setItem('chat_user', JSON.stringify(loggedInUser))
    setUser(loggedInUser)
  }

  const handleLogout = async () => {
    if (user) {
        await supabase.from('users').update({ is_online: false, last_seen: new Date().toISOString() }).eq('id', user.id)
    }
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('chat_cache_')) {
        localStorage.removeItem(key)
      }
    })
    localStorage.removeItem('chat_user')
    setUser(null)
    setActiveChatUser(null)
    setActiveTab('chats')
  }

  if (!user) {
    return (
      <div className="app-container">
        <Login onLogin={handleLogin} />
      </div>
    )
  }

  return (
    <div className="app-container">
      {activeChatUser ? (
        <ChatScreen
          currentUser={user}
          otherUser={activeChatUser}
          onBack={() => setActiveChatUser(null)}
          onStatusClick={() => { setActiveChatUser(null); setActiveTab('updates'); }}
        />
      ) : (
        <div className="main-tabs-wrapper">
          {activeTab === 'chats' ? (
            <ChatList
              currentUser={user}
              onSelectChat={(u) => setActiveChatUser(u)}
              onLogout={handleLogout}
            />
          ) : (
            <UpdatesTab
              currentUser={user}
              onNavigateToChat={(u) => { setActiveTab('chats'); setActiveChatUser(u); }}
            />
          )}
          <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
        </div>
      )}
      <NotificationListener currentUser={user} />
    </div>
  )
}

function NotificationListener({ currentUser }) {
  const [toast, setToast] = useState(null)

  useEffect(() => {
    let timeoutId
    const showToast = (msg) => {
      setToast(msg)
      if (timeoutId) clearTimeout(timeoutId)
      timeoutId = setTimeout(() => setToast(null), 3500)
    }

    const channel = supabase.channel('global_notify')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        if (payload.new.receiver_id === currentUser.id) {
          showToast(`New message received!`)
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'status' }, (payload) => {
        if (payload.new.sender_id !== currentUser.id) {
          showToast(`A new status was posted!`)
        }
      }).subscribe()

    return () => {
      supabase.removeChannel(channel)
      if (timeoutId) clearTimeout(timeoutId)
    }
  }, [currentUser])

  if (!toast) return null

  return (
    <div className="toast-notification" style={{ top: '80px' }}>
      {toast}
    </div>
  )
}

export default App

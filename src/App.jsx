import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import Login from './components/Login'
import ChatList from './components/ChatList'
import ChatScreen from './components/ChatScreen'
import UpdatesTab from './components/UpdatesTab'
import BottomNav from './components/BottomNav'

function App() {
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('chats')
  const [activeChatUser, setActiveChatUser] = useState(null)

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

  const handleLogin = (loggedInUser) => {
    localStorage.setItem('chat_user', JSON.stringify(loggedInUser))
    setUser(loggedInUser)
  }

  const handleLogout = () => {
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

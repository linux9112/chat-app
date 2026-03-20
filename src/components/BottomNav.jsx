import { MessageCircle, CircleDashed } from 'lucide-react'

export default function BottomNav({ activeTab, onTabChange }) {
    return (
        <div className="bottom-nav">
            <div
                className={`nav-item ${activeTab === 'chats' ? 'active' : ''}`}
                onClick={() => onTabChange('chats')}
            >
                <MessageCircle size={24} />
                <span>Chats</span>
            </div>
            <div
                className={`nav-item ${activeTab === 'updates' ? 'active' : ''}`}
                onClick={() => onTabChange('updates')}
            >
                <CircleDashed size={24} />
                <span>Updates</span>
            </div>
        </div>
    )
}

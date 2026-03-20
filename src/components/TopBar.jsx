import { useState } from 'react'
import { LogOut, Eye, Key } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function TopBar({ name, onToggleStatus, onLogout, currentUser }) {
    const [showPasswordModal, setShowPasswordModal] = useState(false)
    const [newPassword, setNewPassword] = useState('')

    const handleChangePassword = async () => {
        if (!newPassword.trim()) return
        const { error } = await supabase.from('users').update({ password: newPassword }).eq('id', currentUser.id)
        if (!error) {
            alert('Password updated successfully')
        } else {
            alert('Error updating password')
        }
        setShowPasswordModal(false)
        setNewPassword('')
    }

    return (
        <div className="top-bar">
            <div className="top-bar-left">
                <div className="avatar"></div>
                <div className="user-name">{name || 'Loading...'}</div>
            </div>
            <div className="top-bar-right">
                <button className="icon-btn" onClick={() => setShowPasswordModal(true)} title="Change Password">
                    <Key size={20} />
                </button>
                <button className="icon-btn" onClick={onToggleStatus} title="Status View">
                    <Eye size={20} /> <span className="status-text">Status</span>
                </button>
                <button className="icon-btn" onClick={onLogout} title="Logout">
                    <LogOut size={20} />
                </button>
            </div>

            {showPasswordModal && (
                <div className="modal-overlay" onClick={() => setShowPasswordModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <h3 style={{ marginBottom: '10px', color: 'var(--text-main)' }}>Change Password</h3>
                        <input
                            className="input-field"
                            type="password"
                            style={{ width: '100%', marginTop: '10px' }}
                            placeholder="New password..."
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                        />
                        <div style={{ display: 'flex', gap: '10px', marginTop: '15px', justifyContent: 'flex-end' }}>
                            <button className="btn-secondary" onClick={() => setShowPasswordModal(false)}>Cancel</button>
                            <button className="btn-primary" onClick={handleChangePassword}>Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

import { useState, useEffect } from 'react'

export default function CustomModal({ isOpen, type, title, message, initialValue = '', onConfirm, onClose }) {
    const [inputValue, setInputValue] = useState(initialValue)

    useEffect(() => {
        setInputValue(initialValue)
    }, [initialValue, isOpen])

    if (!isOpen) return null

    const handleConfirm = () => {
        if (type === 'prompt') {
            if (onConfirm) onConfirm(inputValue)
            else onClose()
        } else {
            if (onConfirm) onConfirm()
            else onClose()
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 300 }}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <h3 style={{ marginBottom: '10px', color: 'var(--text-main)', fontSize: '1.2rem' }}>{title}</h3>
                {message && <div style={{ marginBottom: '20px', color: 'var(--text-muted)', fontSize: '0.95rem' }}>{message}</div>}

                {type === 'prompt' && (
                    <input
                        autoFocus
                        className="glass-input"
                        style={{ width: '100%', marginBottom: '20px' }}
                        value={inputValue}
                        placeholder="Type here..."
                        onChange={e => setInputValue(e.target.value)}
                    />
                )}

                <div style={{ display: 'flex', gap: '15px', justifyContent: 'flex-end' }}>
                    {type !== 'alert' && <button className="btn-secondary" onClick={onClose}>Cancel</button>}
                    <button className="btn-primary" style={{ padding: '0.6rem 1.2rem', borderRadius: '8px' }} onClick={handleConfirm}>Ok</button>
                </div>
            </div>
        </div>
    )
}

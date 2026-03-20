import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { User, Lock } from 'lucide-react'

export default function Login({ onLogin }) {
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .eq('username', username)
                .eq('password', password)
                .single()

            if (error || !data) {
                setError('Invalid username or password')
                setLoading(false)
                return
            }

            onLogin(data)
        } catch (err) {
            setError('An error occurred during login')
        }
        setLoading(false)
    }

    return (
        <div className="login-wrapper">
            <form className="glass-login-box" onSubmit={handleSubmit}>
                {error && <div className="login-error">{error}</div>}

                <div className="input-group">
                    <User className="input-icon" size={18} />
                    <input
                        className="glass-input"
                        type="text"
                        placeholder="Username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                    />
                </div>

                <div className="input-group">
                    <Lock className="input-icon" size={18} />
                    <input
                        className="glass-input"
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                </div>

                <button className="glass-btn-primary" type="submit" disabled={loading}>
                    {loading ? 'Logging in...' : 'Login'}
                </button>
            </form>
        </div>
    )
}

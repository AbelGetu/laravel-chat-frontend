import { useState } from 'react';
import api from '../api';

export default function Join({ onJoin }) {
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    async function handleJoin(e) {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const { data } = await api.post('/join', { username: name });
            onJoin(data.username);
        } catch (err) {
            setError(err.response?.data?.message ?? 'Could not join. Try again.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="join-screen">
            <h1>💬 LiveChat</h1>
            <p>No account needed — just pick a name</p>
            <form onSubmit={handleJoin}>
                <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Your username"
                    minLength={2}
                    maxLength={20}
                    required
                />
                <button type="submit" disabled={loading}>
                    {loading ? 'Joining…' : 'Join chat →'}
                </button>
                {error && <p className="error">{error}</p>}
            </form>
        </div>
    );
}
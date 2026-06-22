import { useEffect, useRef, useState, useCallback } from 'react';
import { getEcho, destroyEcho } from '../echo';
import api from '../api';

const TYPING_TIMEOUT = 2000;

export default function Chat({ username, onLeave }) {
    const [messages, setMessages] = useState(() => [{
        id: crypto.randomUUID(),
        type: 'system',
        text: `You joined as ${username}`,
    }]);
    const [input, setInput] = useState('');
    const [typingUsers, setTypingUsers] = useState(new Set());
    const [onlineCount, setOnlineCount] = useState(1);
    const [connected, setConnected] = useState(false);
    const bottomRef = useRef(null);
    const typingTimerRef = useRef(null);
    const isTypingRef = useRef(false);
    const subscribedRef = useRef(false);

    useEffect(() => {
        // Guard: if already subscribed (StrictMode double-mount), skip
        if (subscribedRef.current) return;
        subscribedRef.current = true;

        const echo = getEcho();
        const pusher = echo.connector.pusher;

        function subscribe() {
            console.log('[Echo] subscribing to chat channel');

            const channel = echo.channel('chat');

            channel.listenToAll((event, data) => {
                console.log('[Echo raw]', event, data);
            });

            channel
                .listen('.message.sent', (data) => {
                    setMessages(prev => [...prev, {
                        id: crypto.randomUUID(),
                        type: 'message',
                        username: data.username,
                        text: data.message,
                        timestamp: data.timestamp,
                        isOwn: data.username === username,
                    }]);
                })
                .listen('.user.typing', (data) => {
                    if (data.username === username) return;
                    setTypingUsers(prev => {
                        const next = new Set(prev);
                        data.isTyping ? next.add(data.username) : next.delete(data.username);
                        return next;
                    });
                })
                .listen('.user.joined', (data) => {
                    setOnlineCount(c => c + 1);
                    if (data.username !== username) {
                        setMessages(prev => [...prev, {
                            id: crypto.randomUUID(),
                            type: 'system',
                            text: `${data.username} joined the chat`,
                        }]);
                    }
                })
                .listen('.user.left', (data) => {
                    setOnlineCount(c => Math.max(1, c - 1));
                    setMessages(prev => [...prev, {
                        id: crypto.randomUUID(),
                        type: 'system',
                        text: `${data.username} left the chat`,
                    }]);
                });

            setConnected(true);
        }

        pusher.connection.bind('state_change', ({ current }) => {
            console.log('[Pusher] state ->', current);
            if (current === 'connected') subscribe();
            if (current === 'disconnected') setConnected(false);
        });

        // Already connected by the time this runs
        if (pusher.connection.state === 'connected') {
            subscribe();
        }

        return () => {
            // Only truly clean up when the component is fully gone,
            // not on StrictMode's fake unmount
            // We use subscribedRef to prevent re-subscribing,
            // and only destroy Echo when user actually leaves (handleLeave)
        };
    }, [username]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, typingUsers]);

    const stopTyping = useCallback(async () => {
        if (!isTypingRef.current) return;
        isTypingRef.current = false;
        clearTimeout(typingTimerRef.current);
        await api.post('/typing', { username, isTyping: false }).catch(() => { });
    }, [username]);

    async function sendMessage(e) {
        e.preventDefault();
        if (!input.trim()) return;
        const text = input.trim();
        setInput('');
        stopTyping();
        await api.post('/message', { username, message: text }).catch(console.error);
    }

    async function handleInputChange(e) {
        setInput(e.target.value);
        if (!isTypingRef.current) {
            isTypingRef.current = true;
            await api.post('/typing', { username, isTyping: true }).catch(() => { });
        }
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(stopTyping, TYPING_TIMEOUT);
    }

    async function handleLeave() {
        await stopTyping();
        await api.post('/leave', { username }).catch(() => { });
        destroyEcho();         // fully disconnect WebSocket
        subscribedRef.current = false;
        onLeave();
    }

    const typingList = [...typingUsers];

    return (
        <div className="chat-container">
            <header className="chat-header">
                <div className="chat-title">
                    <span className={`status-dot ${connected ? 'online' : 'offline'}`} />
                    <h2>LiveChat</h2>
                </div>
                <div className="chat-meta">
                    <span>{onlineCount} online</span>
                    <button onClick={handleLeave} className="leave-btn">Leave</button>
                </div>
            </header>

            <div className="messages">
                {messages.map(msg =>
                    msg.type === 'system'
                        ? <div key={msg.id} className="system-msg">{msg.text}</div>
                        : (
                            <div key={msg.id} className={`message ${msg.isOwn ? 'own' : 'other'}`}>
                                {!msg.isOwn && <span className="msg-username">{msg.username}</span>}
                                <div className="bubble">{msg.text}</div>
                                <span className="msg-time">
                                    {new Date(msg.timestamp).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </span>
                            </div>
                        )
                )}

                {typingList.length > 0 && (
                    <div className="typing-indicator">
                        <span className="dots"><span /><span /><span /></span>
                        {typingList.length === 1
                            ? `${typingList[0]} is typing…`
                            : `${typingList.slice(0, -1).join(', ')} and ${typingList.at(-1)} are typing…`
                        }
                    </div>
                )}

                <div ref={bottomRef} />
            </div>

            <form className="input-row" onSubmit={sendMessage}>
                <input
                    value={input}
                    onChange={handleInputChange}
                    placeholder="Type a message…"
                    autoFocus
                />
                <button type="submit" disabled={!input.trim()}>Send</button>
            </form>
        </div>
    );
}
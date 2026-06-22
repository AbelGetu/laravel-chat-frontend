import { useState } from 'react';
import Join from './components/Join';
import Chat from './components/Chat';

export default function App() {
  const [username, setUsername] = useState(null);

  return username
    ? <Chat username={username} onLeave={() => setUsername(null)} />
    : <Join onJoin={setUsername} />;
}
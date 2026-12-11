import { useState } from 'react';
import { useParams } from 'react-router-dom';
import JoinForm from './JoinForm';
import Play from './Play';

const tokenKey = (code: string) => `quiz:token:${code}`;

export default function PlayerPage() {
  const { code = '' } = useParams();
  // key: другой код — другая игра, состояние начинается заново
  return <PlayerGame key={code} code={code} />;
}

function PlayerGame({ code }: { code: string }) {
  const [token, setToken] = useState(() => localStorage.getItem(tokenKey(code)));
  const [notice, setNotice] = useState('');

  if (!token) {
    return (
      <JoinForm
        code={code} notice={notice}
        onJoin={(t) => { localStorage.setItem(tokenKey(code), t); setToken(t); }}
      />
    );
  }
  return (
    <Play
      token={token}
      onLost={() => {
        localStorage.removeItem(tokenKey(code));
        setNotice('Игра началась заново, или под твоим именем вошли с другого устройства. Войди ещё раз');
        setToken(null);
      }}
    />
  );
}

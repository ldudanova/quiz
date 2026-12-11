import { useCallback, useState, type FormEvent } from 'react';
import { errorText, rpc } from '../lib/api';
import { AVATARS } from '../lib/format';
import type { LobbyState } from '../lib/types';
import { useLive } from '../lib/useLive';
import { ErrorText, inputCls, primaryBtn } from '../components/ui';

export default function JoinForm({ code, notice, onJoin }: { code: string; notice: string; onJoin: (token: string) => void }) {
  const load = useCallback(() => rpc<LobbyState | null>('quiz_lobby', { p_code: code }), [code]);
  const { data: lobby, error: offline } = useLive(load, 3000);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (lobby === undefined) return <p className="p-8 text-center">{offline || 'Загрузка…'}</p>;
  if (lobby === null) return <p className="p-8 text-center">Игры с кодом {code} нет. Проверь ссылку или спроси ведущего.</p>;

  const taken = new Set(lobby.players.map((p) => p.avatar));

  async function join(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onJoin(await rpc<string>('quiz_join', { p_code: code, p_name: name, p_avatar: avatar }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="mt-4 mb-6 text-center text-3xl text-balance">{lobby.title}</h1>
      {notice && <p className="mb-4 rounded-xl bg-gold/20 px-4 py-3">{notice}</p>}
      <form onSubmit={join} className="space-y-6">
        <label className="block">
          <span className="mb-1.5 block font-medium">Как тебя зовут?</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" />
        </label>
        <fieldset>
          <legend className="mb-1.5 font-medium">Выбери аватарку</legend>
          <div className="grid grid-cols-6 gap-2">
            {AVATARS.map((a) => (
              <button
                key={a} type="button" aria-pressed={avatar === a} aria-label={taken.has(a) ? `${a}, занята` : a}
                disabled={taken.has(a)} onClick={() => setAvatar(a)}
                className={`aspect-square rounded-xl border-2 text-3xl disabled:opacity-20 ${
                  avatar === a ? 'border-gold bg-gold/25' : 'border-navy/10 bg-white'}`}
              >
                {a}
              </button>
            ))}
          </div>
        </fieldset>
        <ErrorText>{error}</ErrorText>
        <button className={`${primaryBtn} w-full text-lg`} disabled={busy || !name.trim() || !avatar}>Играть</button>
      </form>
    </main>
  );
}

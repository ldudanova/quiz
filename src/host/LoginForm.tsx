import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/api';
import { ErrorText, inputCls, primaryBtn } from '../components/ui';

function loginError(code: string | undefined, message: string): string {
  if (code === 'invalid_credentials') return 'Почта или пароль не подходят';
  if (code === 'over_request_rate_limit') return 'Слишком много попыток. Подожди пару минут';
  return message;
}

export default function LoginForm({ onDemo }: { onDemo: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setError(loginError(error.code, error.message));
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-sm p-5 pt-16">
      <h1 className="mb-2 text-center text-3xl">Вход для ведущего</h1>
      <p className="mb-6 text-center text-navy/70">Участникам входить не нужно, им хватит ссылки или кода игры.</p>
      {!supabase ? <button className={`${primaryBtn} w-full`} onClick={onDemo}>Войти в демо</button> : (
        <form onSubmit={signIn} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block font-medium">Почта</span>
            <input type="email" required autoComplete="username" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block font-medium">Пароль</span>
            <input type="password" required autoComplete="current-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <ErrorText>{error}</ErrorText>
          <button className={`${primaryBtn} w-full`} disabled={busy}>Войти</button>
        </form>
      )}
    </main>
  );
}

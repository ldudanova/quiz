import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { demoHost, supabase } from '../lib/api';
import LoginForm from './LoginForm';

/** Пускает к экранам ведущего только после входа */
export default function HostGate() {
  // undefined — ещё не знаем
  const [loggedIn, setLoggedIn] = useState<boolean | undefined>(() => (supabase ? undefined : demoHost.get()));

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setLoggedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setLoggedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function signOut() {
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
    else { demoHost.set(false); setLoggedIn(false); }
  }

  if (loggedIn === undefined) return <p className="p-8 text-center">Загрузка…</p>;
  if (!loggedIn) return <LoginForm onDemo={() => { demoHost.set(true); setLoggedIn(true); }} />;
  return (
    <div className="mx-auto max-w-3xl p-3 pb-12 sm:p-5">
      <header className="mb-4 flex items-center justify-between">
        <Link to="/host" className="font-display text-lg font-semibold">Мои квизы</Link>
        <button onClick={signOut} className="px-2 py-1 text-sm text-navy/70 underline">Выйти</button>
      </header>
      <Outlet />
    </div>
  );
}

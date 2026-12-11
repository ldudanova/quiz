import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { inputCls, primaryBtn } from '../components/ui';

export default function EnterCodePage() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-5">
      <h1 className="mb-6 text-center text-4xl">Квиз</h1>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); navigate(`/${code}`); }}>
        <label className="block">
          <span className="mb-1.5 block font-medium">Код игры от ведущего</span>
          <input
            className={`${inputCls} text-center text-2xl tracking-[0.3em]`} inputMode="numeric" autoComplete="off"
            placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </label>
        <button className={`${primaryBtn} w-full`} disabled={code.length !== 6}>Войти в игру</button>
      </form>
      <Link to="/host" className="mt-8 text-center text-navy/70 underline">Я ведущий</Link>
    </main>
  );
}

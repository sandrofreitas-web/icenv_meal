import { FormEvent, useState } from 'react';
import { apiRequest, ensurePreLoginCsrf, setCsrfToken } from '../api/client';
import type { MealUser } from '../types';

export default function LoginPage({ onSuccess }: { onSuccess: (u: MealUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await ensurePreLoginCsrf();
      const res = await apiRequest<{ user: MealUser; csrf_token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCsrfToken(res.csrf_token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao entrar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-stone-100">
      <div className="w-full max-w-sm bg-white border border-stone-200 rounded-lg p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-stone-900">Portal da Liderança — ICENV</h1>
        <p className="text-xs text-stone-500 mt-1 mb-5">Acesso restrito aos membros da Mesa Administrativa Local.</p>

        {error && (
          <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded p-2.5">
            {error}
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-stone-300 rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Senha</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-stone-300 rounded px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-stone-900 text-white rounded py-2 text-sm font-medium hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}

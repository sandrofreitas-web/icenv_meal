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
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 bg-surface-alt">
      <div className="w-full max-w-sm bg-white border border-outline-variant rounded-2xl overflow-hidden ambient-shadow">
        <div className="bg-primary px-6 py-7 text-white text-center border-b-4 border-secondary">
          <img
            src="/brand/icenv-logo-simplificada-horizontal-branco.png"
            alt="Igreja Cristã Evangélica Nova Vida"
            className="h-10 mx-auto object-contain mb-3"
          />
          <h1 className="font-display text-3xl font-bold tracking-tight leading-tight">
            Portal da Liderança
          </h1>
          <p className="text-[13px] text-accent mt-1">
            Mesa Administrativa Local (MEAL)
          </p>
        </div>

        <div className="p-6">
          <p className="text-[13px] text-neutral-dark mb-5 text-center leading-relaxed">
            Acesso restrito aos membros da Mesa Administrativa, Presbitério, Secretaria e Tesouraria.
          </p>

          {error && (
            <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg p-3">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[13px] font-medium text-primary mb-1.5">
                E-mail institucional
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2.5 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-[13px] font-medium text-primary mb-1.5">
                Senha
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2.5 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] bg-primary text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-primary-container active:bg-secondary disabled:opacity-50 transition-colors cursor-pointer"
            >
              {busy ? 'Entrando...' : 'Entrar no portal'}
            </button>
          </form>
        </div>
      </div>

      <p className="mt-5 text-[13px] text-neutral-dark text-center">
        Tradição ICEB, Santa Teresinha, São Paulo
      </p>
    </div>
  );
}

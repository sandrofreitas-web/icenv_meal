import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest, ensurePreLoginCsrf } from '../api/client';

export default function AcceptTokenPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 10) {
      setError('A senha deve ter no mínimo 10 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas não conferem.');
      return;
    }
    try {
      await ensurePreLoginCsrf();
      await apiRequest('/api/auth/accept-token', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token inválido ou expirado.');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 bg-surface-alt">
      <div className="w-full max-w-sm bg-white border border-outline-variant rounded-2xl overflow-hidden ambient-shadow">
        <div className="bg-primary px-6 py-5 text-white border-b-4 border-secondary">
          <h1 className="font-display text-3xl font-bold tracking-tight leading-tight">Definir senha</h1>
          <p className="text-[13px] text-accent mt-1">Crie sua senha de acesso ao Portal da Liderança.</p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg p-3">
              {error}
            </div>
          )}
          {done ? (
            <div className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-4">
              Senha salva. Redirecionando para o login...
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block text-[13px] font-medium text-primary mb-1.5">
                  Nova senha (mín. 10 caracteres)
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2.5 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-[13px] font-medium text-primary mb-1.5">
                  Confirmar senha
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2.5 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] bg-primary text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer"
              >
                Salvar senha
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

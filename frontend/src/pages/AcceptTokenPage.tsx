import { FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest, ensurePreLoginCsrf } from '../api/client';
import FeedbackBanner from '../components/ui/FeedbackBanner';

export default function AcceptTokenPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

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
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-surface-alt">
      <div className="w-full max-w-sm bg-white border border-outline-variant rounded-2xl overflow-hidden shadow-md">
        <div className="bg-primary px-6 py-6 text-white border-b-4 border-secondary">
          <h1 className="font-display text-3xl font-bold tracking-[-0.025em] leading-tight">
            Definir senha
          </h1>
          <p className="type-meta text-accent-light mt-1">
            Crie sua senha pessoal de acesso ao Portal da Liderança.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <FeedbackBanner kind="error" message={error} />

          {done ? (
            <FeedbackBanner
              kind="success"
              message="Senha salva com sucesso. Redirecionando para o login..."
            />
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="new-password" className="block type-meta font-medium text-primary mb-1.5">
                  Nova senha (mínimo 10 caracteres)
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="block type-meta font-medium text-primary mb-1.5">
                  Confirmar nova senha
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="field-input"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] bg-primary text-white rounded-lg py-2.5 type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Salvando...' : 'Salvar senha'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

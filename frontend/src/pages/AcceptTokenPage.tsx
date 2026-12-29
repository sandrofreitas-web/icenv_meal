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
    <div className="min-h-screen flex items-center justify-center px-4 bg-stone-100">
      <div className="w-full max-w-sm bg-white border border-stone-200 rounded-lg p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Definir senha</h1>
        <p className="text-xs text-stone-500 mt-1 mb-4">Crie sua senha de acesso ao Portal da Liderança.</p>
        {error && <div className="mb-3 text-sm bg-red-50 border border-red-200 text-red-800 rounded p-2">{error}</div>}
        {done ? (
          <div className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded p-3">
            Senha salva. Redirecionando para o login...
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input
              type="password"
              required
              minLength={10}
              placeholder="Nova senha (mín. 10 caracteres)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-stone-300 rounded px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={10}
              placeholder="Confirmar senha"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full border border-stone-300 rounded px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full bg-stone-900 text-white rounded py-2 text-sm cursor-pointer">
              Salvar senha
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

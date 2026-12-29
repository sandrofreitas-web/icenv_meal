import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealRole, MealUser } from '../types';

export default function LeadershipAdminPage() {
  const [users, setUsers] = useState<MealUser[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MealRole>('MEMBRO_MEAL');
  const [inviteUrl, setInviteUrl] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const res = await apiRequest<{ users: MealUser[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao listar liderança.');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInviteUrl('');
    try {
      const res = await apiRequest<{ invite_url: string }>('/api/users/invite', {
        method: 'POST',
        body: JSON.stringify({ name, email, role, mandate_end: '2027-12-31' }),
      });
      setInviteUrl(res.invite_url);
      setName('');
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao convidar.');
    }
  }

  async function toggleActive(u: MealUser) {
    setError('');
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: u.active ? false : true }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar status.');
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold">Gestão da Liderança (Biênio)</h2>

      {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}
      {inviteUrl && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded p-3 text-xs break-all">
          Link de convite gerado (válido por 72 h): <strong>{inviteUrl}</strong>
        </div>
      )}

      <form onSubmit={invite} className="bg-white border border-stone-200 rounded-lg p-4 grid gap-2 md:grid-cols-4">
        <input
          type="text"
          required
          placeholder="Nome completo"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <input
          type="email"
          required
          placeholder="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as MealRole)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        >
          <option value="MEMBRO_MEAL">Membro da MEAL</option>
          <option value="TESOUREIRO">Tesoureiro</option>
          <option value="PRESBITERIO">Presbitério</option>
          <option value="SECRETARIA">Secretaria</option>
        </select>
        <button className="bg-stone-900 text-white rounded px-4 py-2 text-sm cursor-pointer">Convidar</button>
      </form>

      <div className="bg-white border border-stone-200 rounded-lg divide-y divide-stone-100">
        {users.map((u) => (
          <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium">{u.name}</div>
              <div className="text-xs text-stone-500">
                {u.email} · {u.role} · Mandato até {u.mandate_end || 'não definido'}
              </div>
            </div>
            <button onClick={() => toggleActive(u)} className="text-xs underline cursor-pointer">
              {u.active ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

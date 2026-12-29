import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealRole, MealUser } from '../types';

const ROLE_LABELS: Record<MealRole, string> = {
  MEMBRO_MEAL: 'Membro da MEAL',
  TESOUREIRO: 'Tesoureiro',
  PRESBITERIO: 'Presbitério',
  SECRETARIA: 'Secretaria',
};

export default function LeadershipAdminPage() {
  const [users, setUsers] = useState<MealUser[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MealRole>('MEMBRO_MEAL');
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState(false);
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
    setCopied(false);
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

  async function copyInvite() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
          Gestão da Liderança
        </h2>
        <p className="text-[13px] text-neutral-dark mt-0.5">
          Convites e vigência de mandatos do biênio da Mesa Administrativa.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">
          {error}
        </div>
      )}

      {inviteUrl && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl p-4 space-y-2.5">
          <div className="text-[13px] font-medium">
            Link de convite gerado (válido por 72 h):
          </div>
          <div className="text-[13px] break-all bg-white/80 rounded-lg p-2.5 tabular-nums">
            {inviteUrl}
          </div>
          <button
            type="button"
            onClick={copyInvite}
            className="min-h-[40px] px-4 rounded-lg bg-emerald-800 text-white text-[13px] font-medium cursor-pointer"
          >
            {copied ? 'Link copiado' : 'Copiar link de convite'}
          </button>
        </div>
      )}

      <form
        onSubmit={invite}
        className="bg-white border border-outline-variant rounded-xl p-4 grid gap-3 md:grid-cols-4 ambient-shadow"
      >
        <div>
          <label htmlFor="lead-name" className="block text-xs font-medium text-primary mb-1">
            Nome completo
          </label>
          <input
            id="lead-name"
            type="text"
            required
            placeholder="Nome do irmão/irmã"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
          />
        </div>
        <div>
          <label htmlFor="lead-email" className="block text-xs font-medium text-primary mb-1">
            E-mail
          </label>
          <input
            id="lead-email"
            type="email"
            required
            placeholder="nome@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
          />
        </div>
        <div>
          <label htmlFor="lead-role" className="block text-xs font-medium text-primary mb-1">
            Perfil
          </label>
          <select
            id="lead-role"
            value={role}
            onChange={(e) => setRole(e.target.value as MealRole)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
          >
            <option value="MEMBRO_MEAL">Membro da MEAL</option>
            <option value="TESOUREIRO">Tesoureiro</option>
            <option value="PRESBITERIO">Presbitério</option>
            <option value="SECRETARIA">Secretaria</option>
          </select>
        </div>
        <div className="flex items-end">
          <button className="w-full min-h-[44px] bg-primary text-white rounded-lg px-4 py-2 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer">
            Convidar
          </button>
        </div>
      </form>

      <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
        {users.map((u) => (
          <div
            key={u.id}
            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-sm font-semibold text-primary">{u.name}</span>
                <span
                  className={`text-[13px] font-medium ${
                    u.active ? 'text-emerald-800' : 'text-neutral-dark'
                  }`}
                >
                  {u.active ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              <div className="text-[13px] text-neutral-dark mt-1 break-all tabular-nums">
                {u.email}, {ROLE_LABELS[u.role]}
                {u.mandate_end ? `, mandato até ${u.mandate_end.split('-').reverse().join('/')}` : ''}
              </div>
            </div>
            <button
              onClick={() => toggleActive(u)}
              className="self-start sm:self-center min-h-[38px] px-3 rounded-lg border border-outline-variant text-[13px] font-medium text-primary hover:bg-accent-light transition-colors cursor-pointer shrink-0"
            >
              {u.active ? 'Desativar' : 'Reativar'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

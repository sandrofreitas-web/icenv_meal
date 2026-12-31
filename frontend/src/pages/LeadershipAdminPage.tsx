import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealRole, MealUser } from '../types';

const ROLE_LABELS: Record<MealRole, string> = {
  ADMIN: 'Administrador',
  MEMBRO_MEAL: 'Membro da MEAL',
  TESOUREIRO: 'Tesoureiro',
  PRESBITERIO: 'Presbitério',
  SECRETARIA: 'Secretaria',
};

type StatusFilter = 'all' | 'active' | 'blocked';

interface GeneratedLink {
  title: string;
  url: string;
  validity: string;
}

export default function LeadershipAdminPage() {
  const [users, setUsers] = useState<MealUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MealRole>('MEMBRO_MEAL');
  const [mandateEnd, setMandateEnd] = useState('2027-12-31');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<MealRole>('MEMBRO_MEAL');
  const [editMandate, setEditMandate] = useState('');

  const [blockTarget, setBlockTarget] = useState<MealUser | null>(null);
  const [blocking, setBlocking] = useState(false);

  const [generatedLink, setGeneratedLink] = useState<GeneratedLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const res = await apiRequest<{ users: MealUser[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao listar liderança.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setGeneratedLink(null);
    setCopied(false);
    setSaving(true);
    try {
      await apiRequest<{ id: number; ok: boolean }>('/api/users/invite', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          role,
          mandate_end: role === 'ADMIN' ? null : mandateEnd || null,
          send_invite: false,
        }),
      });
      setFeedback(
        `Membro "${name}" cadastrado. Utilize "Resetar senha" na lista para gerar o link de acesso.`
      );
      setName('');
      setEmail('');
      setRole('MEMBRO_MEAL');
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cadastrar membro.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(u: MealUser) {
    setEditingId(u.id);
    setEditName(u.name);
    setEditRole(u.role);
    setEditMandate(u.mandate_end || '');
    setError('');
    setFeedback('');
  }

  async function saveEdit(id: number) {
    setError('');
    setFeedback('');
    try {
      await apiRequest(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          role: editRole,
          mandate_end: editRole === 'ADMIN' ? null : editMandate || null,
        }),
      });
      setEditingId(null);
      setFeedback('Dados do membro atualizados.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar membro.');
    }
  }

  async function applyActiveState(u: MealUser, willActivate: boolean) {
    setError('');
    setFeedback('');
    setBlocking(true);
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: willActivate }),
      });
      setBlockTarget(null);
      setFeedback(
        willActivate
          ? `Acesso de ${u.name} desbloqueado.`
          : `Acesso de ${u.name} bloqueado e sessões ativas encerradas.`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar situação.');
    } finally {
      setBlocking(false);
    }
  }

  async function generateResetLink(u: MealUser) {
    setError('');
    setFeedback('');
    setGeneratedLink(null);
    setCopied(false);
    try {
      const res = await apiRequest<{ reset_url: string; expires_in_hours: number }>(
        `/api/users/${u.id}/reset-link`,
        { method: 'POST' }
      );
      setGeneratedLink({
        title: `Link de redefinição de senha para ${u.name}`,
        url: res.reset_url,
        validity: `Válido por ${res.expires_in_hours || 1} h, uso único`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar link de redefinição.');
    }
  }

  async function copyLink() {
    if (!generatedLink) return;
    await navigator.clipboard.writeText(generatedLink.url);
    setCopied(true);
  }

  const activeCount = users.filter((u) => Boolean(u.active)).length;
  const blockedCount = users.length - activeCount;

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && !u.active) return false;
      if (filter === 'blocked' && u.active) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [users, filter, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gestão da Liderança"
        subtitle="Cadastro da Mesa Administrativa, vigência de mandatos, bloqueio de acesso e links de senha."
        action={
          !formOpen ? (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="min-h-[44px] w-full sm:w-auto bg-primary text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Cadastrar membro
            </button>
          ) : undefined
        }
      />

      <FeedbackBanner kind="error" message={error} onRetry={load} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {generatedLink && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl p-4 space-y-2.5">
          <div className="type-meta font-semibold">
            {generatedLink.title} ({generatedLink.validity}):
          </div>
          <div className="type-meta break-all bg-white/85 rounded-lg p-2.5 tabular-nums">
            {generatedLink.url}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="min-h-[40px] px-4 rounded-lg bg-emerald-800 text-white type-meta font-semibold cursor-pointer"
            >
              {copied ? 'Link copiado' : 'Copiar link'}
            </button>
            <button
              type="button"
              onClick={() => setGeneratedLink(null)}
              className="min-h-[40px] px-4 rounded-lg bg-white text-emerald-900 type-meta font-medium cursor-pointer"
            >
              Fechar aviso
            </button>
          </div>
        </div>
      )}

      {formOpen && (
        <form onSubmit={invite} className="sheet-surface p-4 md:p-5 space-y-4">
          <h2 className="type-heading">Cadastrar novo membro da liderança</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="lead-name" className="block type-meta font-medium text-primary mb-1">
                Nome completo
              </label>
              <input
                id="lead-name"
                type="text"
                required
                placeholder="Nome do irmão ou irmã"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="lead-email" className="block type-meta font-medium text-primary mb-1">
                E-mail
              </label>
              <input
                id="lead-email"
                type="email"
                required
                placeholder="nome@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="lead-role" className="block type-meta font-medium text-primary mb-1">
                Perfil
              </label>
              <select
                id="lead-role"
                value={role}
                onChange={(e) => setRole(e.target.value as MealRole)}
                className="field-input"
              >
                <option value="MEMBRO_MEAL">Membro da MEAL</option>
                <option value="TESOUREIRO">Tesoureiro</option>
                <option value="PRESBITERIO">Presbitério</option>
                <option value="SECRETARIA">Secretaria</option>
                <option value="ADMIN">Administrador (sem vencimento)</option>
              </select>
            </div>
            <div>
              <label htmlFor="lead-mandate" className="block type-meta font-medium text-primary mb-1">
                Fim do mandato
              </label>
              {role === 'ADMIN' ? (
                <input
                  id="lead-mandate"
                  type="text"
                  disabled
                  value="Sem vencimento"
                  className="field-input"
                />
              ) : (
                <input
                  id="lead-mandate"
                  type="date"
                  value={mandateEnd}
                  onChange={(e) => setMandateEnd(e.target.value)}
                  className="field-input tabular-nums"
                />
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] bg-primary text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Cadastrando...' : 'Salvar cadastro'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar liderança por situação"
          className="inline-flex flex-wrap bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium cursor-pointer transition-colors tabular-nums ${
              filter === 'all' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Todos ({users.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'active'}
            onClick={() => setFilter('active')}
            className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium cursor-pointer transition-colors tabular-nums ${
              filter === 'active' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Ativos ({activeCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'blocked'}
            onClick={() => setFilter('blocked')}
            className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium cursor-pointer transition-colors tabular-nums ${
              filter === 'blocked' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Bloqueados ({blockedCount})
          </button>
        </div>

        <input
          type="search"
          placeholder="Buscar por nome ou e-mail..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full sm:w-72 min-h-[42px] border border-outline-variant rounded-lg px-3 bg-white type-meta focus:outline-none focus:ring-2 focus:ring-secondary/40"
        />
      </div>

      <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
        {loading ? (
          <div className="p-8 type-body text-neutral-dark text-center">Carregando liderança...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum membro encontrado neste filtro.
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isEditing = editingId === u.id;
            return (
              <div key={u.id} className="p-4 space-y-3">
                {isEditing ? (
                  <div className="grid gap-3 md:grid-cols-4 items-end">
                    <div>
                      <label className="block type-meta font-medium text-primary mb-1">Nome</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label className="block type-meta font-medium text-primary mb-1">Perfil</label>
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as MealRole)}
                        className="field-input"
                      >
                        <option value="MEMBRO_MEAL">Membro da MEAL</option>
                        <option value="TESOUREIRO">Tesoureiro</option>
                        <option value="PRESBITERIO">Presbitério</option>
                        <option value="SECRETARIA">Secretaria</option>
                        <option value="ADMIN">Administrador (sem vencimento)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block type-meta font-medium text-primary mb-1">
                        Fim do mandato
                      </label>
                      {editRole === 'ADMIN' ? (
                        <input type="text" disabled value="Sem vencimento" className="field-input" />
                      ) : (
                        <input
                          type="date"
                          value={editMandate}
                          onChange={(e) => setEditMandate(e.target.value)}
                          className="field-input tabular-nums"
                        />
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(u.id)}
                        className="min-h-[44px] px-4 rounded-lg bg-primary text-white type-meta font-semibold cursor-pointer"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] px-3.5 rounded-lg border border-outline-variant text-primary type-meta cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="type-body font-semibold text-primary">{u.name}</span>
                        <span
                          className={`type-meta font-medium ${
                            u.active ? 'text-emerald-800' : 'text-red-700'
                          }`}
                        >
                          {u.active ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </div>
                      <div className="type-meta text-neutral-dark mt-1 tabular-nums">
                        <span className="break-all">{u.email}</span>, {ROLE_LABELS[u.role]}
                        {u.role === 'ADMIN'
                          ? ', sem vencimento de mandato'
                          : u.mandate_end
                          ? `, mandato até ${u.mandate_end.split('-').reverse().join('/')}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(u)}
                        className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                      >
                        Editar
                      </button>
                      {Boolean(u.active) && (
                        <button
                          type="button"
                          onClick={() => generateResetLink(u)}
                          className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-secondary hover:bg-surface-alt transition-colors cursor-pointer"
                        >
                          Resetar senha
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (u.active) {
                            setBlockTarget(u);
                          } else {
                            void applyActiveState(u, true);
                          }
                        }}
                        className={`min-h-[40px] px-3.5 rounded-lg border type-meta font-medium transition-colors cursor-pointer ${
                          u.active
                            ? 'border-red-200 text-red-700 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                        }`}
                      >
                        {u.active ? 'Bloquear' : 'Desbloquear'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={blockTarget !== null}
        title="Bloquear acesso do membro?"
        description={
          blockTarget
            ? `O acesso de "${blockTarget.name}" ao Portal da Liderança será suspenso e todas as sessões ativas serão encerradas imediatamente.`
            : ''
        }
        confirmLabel="Bloquear acesso"
        busy={blocking}
        onConfirm={() => {
          if (blockTarget) void applyActiveState(blockTarget, false);
        }}
        onCancel={() => setBlockTarget(null)}
      />
    </div>
  );
}

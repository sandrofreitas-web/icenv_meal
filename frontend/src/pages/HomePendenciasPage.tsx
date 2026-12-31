import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealActionItem, MealUser } from '../types';

const STATUS_STYLE: Record<MealActionItem['status'], string> = {
  ABERTA: 'bg-accent-light border-outline-variant text-primary',
  EM_ANDAMENTO: 'bg-amber-50 border-amber-200 text-amber-900',
  CONCLUIDA: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  CANCELADA: 'bg-surface-alt border-outline-variant text-neutral-dark',
};

type ViewStatus = 'pending' | 'completed' | 'all';

export default function HomePendenciasPage({ user }: { user: MealUser }) {
  const [items, setItems] = useState<MealActionItem[]>([]);
  const [leaders, setLeaders] = useState<MealUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);
  const [viewStatus, setViewStatus] = useState<ViewStatus>('pending');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [ownerId, setOwnerId] = useState<number>(user.id);
  const [saving, setSaving] = useState(false);

  const isAdmin = user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  async function load() {
    setError('');
    try {
      const qs = mineOnly ? '?mine=1' : '';
      const res = await apiRequest<{ action_items: MealActionItem[] }>(`/api/action-items${qs}`);
      setItems(res.action_items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar itens de ata.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [mineOnly]);

  useEffect(() => {
    if (!isAdmin) return;
    apiRequest<{ users: MealUser[] }>('/api/users')
      .then((res) => setLeaders(res.users.filter((u) => Boolean(u.active))))
      .catch(() => {});
  }, [isAdmin]);

  async function addItem(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSaving(true);
    try {
      await apiRequest('/api/action-items', {
        method: 'POST',
        body: JSON.stringify({
          title,
          owner_user_id: isAdmin ? ownerId : user.id,
          due_date: dueDate || null,
        }),
      });
      setTitle('');
      setDueDate('');
      setOwnerId(user.id);
      setFormOpen(false);
      setFeedback('Encaminhamento registrado.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao registrar encaminhamento.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(item: MealActionItem, status: MealActionItem['status']) {
    setError('');
    try {
      await apiRequest(`/api/action-items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar situação.');
    }
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (viewStatus === 'pending') {
        return item.status === 'ABERTA' || item.status === 'EM_ANDAMENTO';
      }
      if (viewStatus === 'completed') {
        return item.status === 'CONCLUIDA';
      }
      return true;
    });
  }, [items, viewStatus]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="ATAS de reunião"
        subtitle="Acompanhamento das deliberações e encaminhamentos das reuniões da Mesa Administrativa."
        action={
          !formOpen ? (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="min-h-[44px] w-full sm:w-auto px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Novo encaminhamento
            </button>
          ) : undefined
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Escopo dos encaminhamentos"
          className="grid grid-cols-2 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!mineOnly}
            onClick={() => setMineOnly(false)}
            className={`min-h-[40px] px-4 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
              !mineOnly ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Todas da MEAL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mineOnly}
            onClick={() => setMineOnly(true)}
            className={`min-h-[40px] px-4 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
              mineOnly ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Minhas
          </button>
        </div>

        <select
          aria-label="Filtrar por situação"
          value={viewStatus}
          onChange={(e) => setViewStatus(e.target.value as ViewStatus)}
          className="min-h-[42px] w-full sm:w-64 border border-outline-variant rounded-lg px-3 bg-white type-meta text-primary"
        >
          <option value="pending">Em aberto e em andamento</option>
          <option value="completed">Concluídas</option>
          <option value="all">Todas as situações</option>
        </select>
      </div>

      <FeedbackBanner kind="error" message={error} onRetry={load} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {formOpen && (
        <form onSubmit={addItem} className="sheet-surface p-4 md:p-5 space-y-4">
          <h2 className="type-heading">Registrar encaminhamento de reunião</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <div className={isAdmin && leaders.length > 0 ? 'md:col-span-3' : 'md:col-span-2'}>
              <label htmlFor="action-title" className="block type-meta font-medium text-primary mb-1">
                Deliberação ou encaminhamento
              </label>
              <input
                id="action-title"
                type="text"
                required
                placeholder="Descreva a decisão ou providência..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input"
              />
            </div>

            {isAdmin && leaders.length > 0 && (
              <div>
                <label htmlFor="action-owner" className="block type-meta font-medium text-primary mb-1">
                  Responsável
                </label>
                <select
                  id="action-owner"
                  value={ownerId}
                  onChange={(e) => setOwnerId(Number(e.target.value))}
                  className="field-input"
                >
                  {leaders.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="action-due" className="block type-meta font-medium text-primary mb-1">
                Prazo (opcional)
              </label>
              <input
                id="action-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar encaminhamento'}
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

      <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
        {loading ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Carregando encaminhamentos...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum encaminhamento encontrado neste filtro.
          </div>
        ) : (
          filteredItems.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div
                  className={`type-body font-medium ${
                    item.status === 'CONCLUIDA'
                      ? 'line-through text-neutral-dark/75'
                      : 'text-primary'
                  }`}
                >
                  {item.title}
                </div>
                <div className="type-meta text-neutral-dark mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Responsável: {item.owner_display || 'Não definido'}</span>
                  {item.due_date && (
                    <span className="tabular-nums text-secondary font-medium">
                      Prazo: {item.due_date.split('-').reverse().join('/')}
                    </span>
                  )}
                </div>
              </div>
              <select
                aria-label={`Situação de ${item.title}`}
                value={item.status}
                onChange={(e) => toggleStatus(item, e.target.value as MealActionItem['status'])}
                className={`min-h-[42px] sm:min-h-[38px] w-full sm:w-auto border rounded-lg px-3 py-1.5 type-meta font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-secondary/40 ${STATUS_STYLE[item.status]}`}
              >
                <option value="ABERTA">Aberta</option>
                <option value="EM_ANDAMENTO">Em andamento</option>
                <option value="CONCLUIDA">Concluída</option>
                <option value="CANCELADA">Cancelada</option>
              </select>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

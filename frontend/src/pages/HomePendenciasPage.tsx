import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealActionItem, MealUser } from '../types';

const STATUS_STYLE: Record<MealActionItem['status'], string> = {
  ABERTA: 'bg-accent-light border-outline-variant text-primary',
  EM_ANDAMENTO: 'bg-amber-50 border-amber-200 text-amber-900',
  CONCLUIDA: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  CANCELADA: 'bg-surface-alt border-outline-variant text-neutral-dark',
};

export default function HomePendenciasPage({ user }: { user: MealUser }) {
  const [items, setItems] = useState<MealActionItem[]>([]);
  const [mineOnly, setMineOnly] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');

  async function load() {
    setError('');
    try {
      const qs = mineOnly ? '?mine=1' : '';
      const res = await apiRequest<{ action_items: MealActionItem[] }>(`/api/action-items${qs}`);
      setItems(res.action_items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar pendências.');
    }
  }

  useEffect(() => {
    void load();
  }, [mineOnly]);

  async function addItem(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/action-items', {
        method: 'POST',
        body: JSON.stringify({
          title,
          owner_user_id: user.id,
          due_date: dueDate || null,
        }),
      });
      setTitle('');
      setDueDate('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar pendência.');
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
      setError(err instanceof Error ? err.message : 'Falha ao atualizar status.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
            Pendências
          </h2>
          <p className="text-[13px] text-neutral-dark mt-0.5">
            Acompanhamento das deliberações e encargos da Mesa Administrativa.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex bg-surface-container p-1 rounded-xl border border-outline-variant/70">
          <button
            onClick={() => setMineOnly(true)}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              mineOnly ? 'bg-primary text-white shadow-xs' : 'text-primary hover:bg-white/60'
            }`}
          >
            Minhas
          </button>
          <button
            onClick={() => setMineOnly(false)}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              !mineOnly ? 'bg-primary text-white shadow-xs' : 'text-primary hover:bg-white/60'
            }`}
          >
            Todas da MEAL
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm flex flex-wrap justify-between items-center gap-2">
          <span>{error}</span>
          <button onClick={load} className="underline text-xs font-medium cursor-pointer">
            Tentar novamente
          </button>
        </div>
      )}

      <form
        onSubmit={addItem}
        className="bg-white border border-outline-variant rounded-xl p-4 grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-3 ambient-shadow"
      >
        <div>
          <label htmlFor="action-title" className="block text-[13px] font-medium text-primary mb-1 md:hidden">
            Nova pendência
          </label>
          <input
            id="action-title"
            type="text"
            required
            placeholder="Descreva uma nova pendência..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>
        <div>
          <label htmlFor="action-due" className="block text-[13px] font-medium text-primary mb-1 md:hidden">
            Prazo (opcional)
          </label>
          <input
            id="action-due"
            type="date"
            aria-label="Prazo"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>
        <button className="min-h-[44px] bg-primary text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer">
          Adicionar
        </button>
      </form>

      <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
        {items.length === 0 ? (
          <div className="p-8 text-sm text-neutral-dark text-center">
            Nenhuma pendência encontrada neste filtro.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div
                  className={`text-sm font-medium leading-snug ${
                    item.status === 'CONCLUIDA'
                      ? 'line-through text-neutral-dark/70'
                      : 'text-primary'
                  }`}
                >
                  {item.title}
                </div>
                <div className="text-[13px] text-neutral-dark mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Responsável: {item.owner_display || 'Não definido'}</span>
                  {item.due_date && (
                    <span className="tabular-nums text-secondary">
                      Prazo: {item.due_date.split('-').reverse().join('/')}
                    </span>
                  )}
                </div>
              </div>
              <select
                aria-label={`Status de ${item.title}`}
                value={item.status}
                onChange={(e) => toggleStatus(item, e.target.value as MealActionItem['status'])}
                className={`min-h-[42px] sm:min-h-[38px] w-full sm:w-auto border rounded-lg px-3 py-1.5 text-[13px] font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-secondary/40 ${STATUS_STYLE[item.status]}`}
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

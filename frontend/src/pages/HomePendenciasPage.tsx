import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealActionItem, MealUser } from '../types';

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Pendências</h2>
        <div className="flex gap-2 text-sm">
          <button
            onClick={() => setMineOnly(true)}
            className={`px-3 py-1 rounded border cursor-pointer ${mineOnly ? 'bg-stone-900 text-white' : 'bg-white'}`}
          >
            Minhas
          </button>
          <button
            onClick={() => setMineOnly(false)}
            className={`px-3 py-1 rounded border cursor-pointer ${!mineOnly ? 'bg-stone-900 text-white' : 'bg-white'}`}
          >
            Todas da MEAL
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm flex justify-between items-center">
          <span>{error}</span>
          <button onClick={load} className="underline text-xs cursor-pointer">Tentar novamente</button>
        </div>
      )}

      <form onSubmit={addItem} className="bg-white border border-stone-200 rounded-lg p-4 flex flex-wrap gap-2">
        <input
          type="text"
          required
          placeholder="Nova pendência..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="flex-1 min-w-[200px] border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <button className="bg-stone-900 text-white rounded px-4 py-2 text-sm cursor-pointer">Adicionar</button>
      </form>

      <div className="bg-white border border-stone-200 rounded-lg divide-y divide-stone-100">
        {items.length === 0 ? (
          <div className="p-6 text-sm text-stone-500 text-center">Nenhuma pendência encontrada.</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className={`text-sm font-medium ${item.status === 'CONCLUIDA' ? 'line-through text-stone-400' : ''}`}>
                  {item.title}
                </div>
                <div className="text-xs text-stone-500">
                  Responsável: {item.owner_display || 'Não definido'}
                  {item.due_date ? ` · Prazo: ${item.due_date.split('-').reverse().join('/')}` : ''}
                </div>
              </div>
              <select
                value={item.status}
                onChange={(e) => toggleStatus(item, e.target.value as MealActionItem['status'])}
                className="border border-stone-300 rounded px-2 py-1 text-xs"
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

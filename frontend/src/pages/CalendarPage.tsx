import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealEvent, MealUser } from '../types';

export default function CalendarPage({ user }: { user: MealUser }) {
  const [events, setEvents] = useState<MealEvent[]>([]);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [visibility, setVisibility] = useState<'MEAL_INTERNAL' | 'PUBLIC'>('MEAL_INTERNAL');

  const canPublish = user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  async function load() {
    setError('');
    try {
      const res = await apiRequest<{ events: MealEvent[] }>('/api/events');
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar agenda.');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setWarning('');
    try {
      const res = await apiRequest<{ id: number; warning: string | null }>('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          starts_at: startsAt,
          ends_at: endsAt,
          location_label: locationLabel || null,
          visibility: canPublish ? visibility : 'MEAL_INTERNAL',
        }),
      });
      if (res.warning) setWarning(res.warning);
      setTitle('');
      setStartsAt('');
      setEndsAt('');
      setLocationLabel('');
      setVisibility('MEAL_INTERNAL');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar evento.');
    }
  }

  async function cancelEvent(id: number) {
    setError('');
    try {
      await apiRequest(`/api/events/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cancelar evento.');
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-semibold">Agenda Unificada</h2>

      {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}
      {warning && <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded p-3 text-sm">{warning}</div>}

      <form onSubmit={submit} className="bg-white border border-stone-200 rounded-lg p-4 grid gap-3 md:grid-cols-2">
        <input
          type="text"
          required
          placeholder="Título do evento ou reunião"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="md:col-span-2 border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <input
          type="datetime-local"
          required
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <input
          type="datetime-local"
          required
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Local (opcional)"
          value={locationLabel}
          onChange={(e) => setLocationLabel(e.target.value)}
          className="border border-stone-300 rounded px-3 py-2 text-sm"
        />
        {canPublish && (
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as 'MEAL_INTERNAL' | 'PUBLIC')}
            className="border border-stone-300 rounded px-3 py-2 text-sm"
          >
            <option value="MEAL_INTERNAL">Interno — somente liderança</option>
            <option value="PUBLIC">Exibir no site público (icenvsp.com.br)</option>
          </select>
        )}
        <button className="md:col-span-2 bg-stone-900 text-white rounded py-2 text-sm cursor-pointer">
          Salvar evento
        </button>
      </form>

      <div className="bg-white border border-stone-200 rounded-lg divide-y divide-stone-100">
        {events.length === 0 ? (
          <div className="p-6 text-sm text-stone-500 text-center">Nenhum evento cadastrado.</div>
        ) : (
          events.map((ev) => (
            <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium flex items-center gap-2">
                  <span className={ev.status === 'CANCELADO' ? 'line-through text-stone-400' : ''}>{ev.title}</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded ${ev.visibility === 'PUBLIC' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-stone-100 text-stone-700'}`}>
                    {ev.visibility === 'PUBLIC' ? 'Público' : 'Interno'}
                  </span>
                </div>
                <div className="text-xs text-stone-500">
                  {new Date(ev.starts_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                  {ev.location_label ? ` · ${ev.location_label}` : ''}
                </div>
              </div>
              {ev.status === 'AGENDADO' && (canPublish || ev.created_by === user.id) && (
                <button onClick={() => cancelEvent(ev.id)} className="text-xs text-red-700 underline cursor-pointer">
                  Cancelar
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

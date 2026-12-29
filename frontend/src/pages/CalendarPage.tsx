import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import type { MealEvent, MealUser } from '../types';

function formatDateParts(iso: string) {
  const date = new Date(iso);
  return {
    day: date.toLocaleDateString('pt-BR', { day: '2-digit', timeZone: 'America/Sao_Paulo' }),
    month: date
      .toLocaleDateString('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' })
      .replace('.', ''),
    full: date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    }),
  };
}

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
      <div>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
          Agenda Unificada
        </h2>
        <p className="text-[13px] text-neutral-dark mt-0.5">
          Reuniões internas da liderança e eventos publicados no portal icenvsp.com.br.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">
          {error}
        </div>
      )}
      {warning && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-sm">
          {warning}
        </div>
      )}

      <form
        onSubmit={submit}
        className="bg-white border border-outline-variant rounded-xl p-4 grid gap-3 md:grid-cols-2 ambient-shadow"
      >
        <div className="md:col-span-2">
          <label htmlFor="ev-title" className="block text-[13px] font-medium text-primary mb-1">
            Título do evento ou reunião
          </label>
          <input
            id="ev-title"
            type="text"
            required
            placeholder="Ex.: Reunião Ordinária da MEAL"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>

        <div>
          <label htmlFor="ev-start" className="block text-[13px] font-medium text-primary mb-1">
            Início
          </label>
          <input
            id="ev-start"
            type="datetime-local"
            required
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>

        <div>
          <label htmlFor="ev-end" className="block text-[13px] font-medium text-primary mb-1">
            Término
          </label>
          <input
            id="ev-end"
            type="datetime-local"
            required
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>

        <div>
          <label htmlFor="ev-location" className="block text-[13px] font-medium text-primary mb-1">
            Local (opcional)
          </label>
          <input
            id="ev-location"
            type="text"
            placeholder="Templo, Sala EBD, Online..."
            value={locationLabel}
            onChange={(e) => setLocationLabel(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
          />
        </div>

        {canPublish && (
          <div>
            <label htmlFor="ev-vis" className="block text-[13px] font-medium text-primary mb-1">
              Visibilidade
            </label>
            <select
              id="ev-vis"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'MEAL_INTERNAL' | 'PUBLIC')}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary"
            >
              <option value="MEAL_INTERNAL">Interno, somente liderança</option>
              <option value="PUBLIC">Público, exibir em icenvsp.com.br</option>
            </select>
          </div>
        )}

        <button className="md:col-span-2 min-h-[46px] bg-primary text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer">
          Salvar evento
        </button>
      </form>

      <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
        {events.length === 0 ? (
          <div className="p-8 text-sm text-neutral-dark text-center">Nenhum evento cadastrado.</div>
        ) : (
          events.map((ev) => {
            const dt = formatDateParts(ev.starts_at);
            return (
              <div key={ev.id} className="p-4 flex items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-12 shrink-0 rounded-xl bg-surface-container text-center py-1.5">
                    <div className="tabular-nums text-base font-semibold leading-none text-primary">
                      {dt.day}
                    </div>
                    <div className="text-[13px] text-secondary font-medium mt-0.5 leading-tight">
                      {dt.month}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span
                        className={`text-sm font-semibold leading-snug ${
                          ev.status === 'CANCELADO'
                            ? 'line-through text-neutral-dark/70'
                            : 'text-primary'
                        }`}
                      >
                        {ev.title}
                      </span>
                      <span
                        className={`text-[13px] font-medium ${
                          ev.visibility === 'PUBLIC'
                            ? 'text-emerald-800'
                            : 'text-neutral-dark'
                        }`}
                      >
                        {ev.visibility === 'PUBLIC' ? 'Público' : 'Interno'}
                      </span>
                    </div>
                    <div className="text-[13px] text-neutral-dark mt-1 tabular-nums">
                      {dt.full}
                      {ev.location_label ? `, ${ev.location_label}` : ''}
                    </div>
                  </div>
                </div>

                {ev.status === 'AGENDADO' && (canPublish || ev.created_by === user.id) && (
                  <button
                    onClick={() => cancelEvent(ev.id)}
                    className="min-h-[38px] px-3 rounded-lg text-[13px] font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

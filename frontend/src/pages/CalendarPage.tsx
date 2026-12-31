import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import MediaUploadField from '../components/site/MediaUploadField';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealEvent, MealUser } from '../types';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getSaoPauloParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    yearStr: get('year'),
    monthStr: get('month'),
    dayStr: get('day'),
    hour,
    minute: get('minute'),
  };
}

function toDateKey(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isoToDateKey(iso: string): string {
  const p = getSaoPauloParts(new Date(iso));
  return `${p.yearStr}-${p.monthStr}-${p.dayStr}`;
}

function isoToTime(iso: string): string {
  const p = getSaoPauloParts(new Date(iso));
  return `${p.hour}:${p.minute}`;
}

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

function formatSelectedDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  const formatted = dt.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function isoToLocalInput(iso: string): string {
  const p = getSaoPauloParts(new Date(iso));
  return `${p.yearStr}-${p.monthStr}-${p.dayStr}T${p.hour}:${p.minute}`;
}

function getTodayKey(): string {
  const p = getSaoPauloParts(new Date());
  return `${p.yearStr}-${p.monthStr}-${p.dayStr}`;
}

interface CalendarCell {
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, monthZeroBased: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, monthZeroBased, 1).getDay();
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthZeroBased, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const prevDate = new Date(year, monthZeroBased - 1, daysInPrevMonth - i);
    cells.push({
      dateKey: toDateKey(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day: prevDate.getDate(),
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateKey: toDateKey(year, monthZeroBased, d),
      day: d,
      inCurrentMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailing = 7 - remainder;
    for (let d = 1; d <= trailing; d++) {
      const nextDate = new Date(year, monthZeroBased + 1, d);
      cells.push({
        dateKey: toDateKey(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
        day: nextDate.getDate(),
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

function expandEventDateKeys(ev: MealEvent): string[] {
  const startKey = isoToDateKey(ev.starts_at);
  const endKey = isoToDateKey(ev.ends_at);
  if (endKey <= startKey) return [startKey];

  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd, 12, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0);
  const keys: string[] = [];
  let safety = 0;
  while (cursor <= end && safety < 62) {
    keys.push(toDateKey(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()));
    cursor.setDate(cursor.getDate() + 1);
    safety++;
  }
  return keys;
}

type ViewMode = 'calendar' | 'list';
type VisibilityFilter = 'ALL' | 'MEAL_INTERNAL' | 'PUBLIC';

export default function CalendarPage({ user }: { user: MealUser }) {
  const todayParts = getSaoPauloParts(new Date());
  const todayKey = `${todayParts.yearStr}-${todayParts.monthStr}-${todayParts.dayStr}`;

  const [events, setEvents] = useState<MealEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [feedback, setFeedback] = useState('');

  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [visFilter, setVisFilter] = useState<VisibilityFilter>('ALL');
  const [displayYear, setDisplayYear] = useState(todayParts.year);
  const [displayMonth, setDisplayMonth] = useState(todayParts.month - 1);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<MealEvent | null>(null);
  const [canceling, setCanceling] = useState(false);

  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [visibility, setVisibility] = useState<'MEAL_INTERNAL' | 'PUBLIC'>('MEAL_INTERNAL');
  const [descriptionPublic, setDescriptionPublic] = useState('');
  const [category, setCategory] = useState<'proximos' | 'conferencias' | 'ministerios'>('proximos');
  const [imageUrl, setImageUrl] = useState('');

  const canPublish = user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  async function load() {
    setError('');
    try {
      const res = await apiRequest<{ events: MealEvent[] }>('/api/events');
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar agenda.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => (visFilter === 'ALL' ? true : ev.visibility === visFilter));
  }, [events, visFilter]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, MealEvent[]>();
    for (const ev of filteredEvents) {
      const keys = expandEventDateKeys(ev);
      for (const k of keys) {
        const list = map.get(k);
        if (list) list.push(ev);
        else map.set(k, [ev]);
      }
    }
    return map;
  }, [filteredEvents]);

  const calendarCells = useMemo(
    () => buildMonthGrid(displayYear, displayMonth),
    [displayYear, displayMonth]
  );

  const selectedDayEvents = useMemo(
    () => eventsByDay.get(selectedDayKey) || [],
    [eventsByDay, selectedDayKey]
  );

  function goPrevMonth() {
    if (displayMonth === 0) {
      setDisplayYear((y) => y - 1);
      setDisplayMonth(11);
    } else {
      setDisplayMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (displayMonth === 11) {
      setDisplayYear((y) => y + 1);
      setDisplayMonth(0);
    } else {
      setDisplayMonth((m) => m + 1);
    }
  }

  function goToday() {
    const now = getSaoPauloParts(new Date());
    setDisplayYear(now.year);
    setDisplayMonth(now.month - 1);
    setSelectedDayKey(getTodayKey());
  }

  function openNewForDay(dayKey?: string) {
    setEditingId(null);
    setTitle('');
    const targetKey = dayKey || selectedDayKey || todayKey;
    setStartsAt(`${targetKey}T19:00`);
    setEndsAt(`${targetKey}T21:00`);
    setLocationLabel('');
    setVisibility('MEAL_INTERNAL');
    setDescriptionPublic('');
    setCategory('proximos');
    setImageUrl('');
    setFormOpen(true);
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setStartsAt('');
    setEndsAt('');
    setLocationLabel('');
    setVisibility('MEAL_INTERNAL');
    setDescriptionPublic('');
    setCategory('proximos');
    setImageUrl('');
    setFormOpen(false);
  }

  function startEdit(ev: MealEvent) {
    setEditingId(ev.id);
    setTitle(ev.title);
    setStartsAt(isoToLocalInput(ev.starts_at));
    setEndsAt(isoToLocalInput(ev.ends_at));
    setLocationLabel(ev.location_label || '');
    setVisibility(ev.visibility);
    setDescriptionPublic(ev.description_public || '');
    setCategory(ev.category || 'proximos');
    setImageUrl(ev.image_url || '');
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setWarning('');
    setFeedback('');
    setSaving(true);
    try {
      const effectiveVis = canPublish ? visibility : 'MEAL_INTERNAL';
      const payload = {
        title,
        starts_at: startsAt,
        ends_at: endsAt,
        location_label: locationLabel || null,
        visibility: effectiveVis,
        description_public: effectiveVis === 'PUBLIC' ? descriptionPublic || null : null,
        category: effectiveVis === 'PUBLIC' ? category : 'proximos',
        image_url: effectiveVis === 'PUBLIC' ? imageUrl || null : null,
      };
      const res = editingId
        ? await apiRequest<{ warning: string | null }>(`/api/events/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ id: number; warning: string | null }>('/api/events', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      if (res.warning) setWarning(res.warning);
      if (startsAt.length >= 10) {
        const key = startsAt.slice(0, 10);
        const [y, m] = key.split('-').map(Number);
        setDisplayYear(y);
        setDisplayMonth(m - 1);
        setSelectedDayKey(key);
      }
      resetForm();
      setFeedback(editingId ? 'Evento atualizado.' : 'Evento salvo na agenda.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar evento.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    setCanceling(true);
    setError('');
    try {
      await apiRequest(`/api/events/${cancelTarget.id}`, { method: 'DELETE' });
      setCancelTarget(null);
      setFeedback('Evento marcado como cancelado.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao cancelar evento.');
    } finally {
      setCanceling(false);
    }
  }

  function renderEventActions(ev: MealEvent) {
    const canManage = canPublish || ev.created_by === user.id;
    if (ev.status !== 'AGENDADO' || !canManage) return null;
    return (
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => startEdit(ev)}
          className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
        >
          Editar
        </button>
        <button
          type="button"
          onClick={() => setCancelTarget(ev)}
          className="min-h-[40px] px-3.5 rounded-lg type-meta font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda Unificada"
        subtitle="Reuniões internas da liderança e eventos públicos exibidos em icenvsp.com.br."
        action={
          !formOpen ? (
            <button
              type="button"
              onClick={() => openNewForDay()}
              className="min-h-[44px] w-full sm:w-auto px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Novo evento
            </button>
          ) : undefined
        }
      />

      <FeedbackBanner kind="error" message={error} onRetry={load} />
      <FeedbackBanner kind="warning" message={warning} onDismiss={() => setWarning('')} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {formOpen && (
        <form onSubmit={submit} className="sheet-surface p-4 md:p-5 space-y-4">
          <h2 className="type-heading">{editingId ? 'Editar evento' : 'Agendar evento ou reunião'}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="ev-title" className="block type-meta font-medium text-primary mb-1">
                Título do evento ou reunião
              </label>
              <input
                id="ev-title"
                type="text"
                required
                placeholder="Ex.: Reunião Ordinária da MEAL"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input"
              />
            </div>

            <div>
              <label htmlFor="ev-start" className="block type-meta font-medium text-primary mb-1">
                Início
              </label>
              <input
                id="ev-start"
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ev-end" className="block type-meta font-medium text-primary mb-1">
                Término
              </label>
              <input
                id="ev-end"
                type="datetime-local"
                required
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ev-location" className="block type-meta font-medium text-primary mb-1">
                Local (opcional)
              </label>
              <input
                id="ev-location"
                type="text"
                placeholder="Templo, Sala EBD, Online..."
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                className="field-input"
              />
            </div>

            {canPublish && (
              <div>
                <label htmlFor="ev-vis" className="block type-meta font-medium text-primary mb-1">
                  Visibilidade
                </label>
                <select
                  id="ev-vis"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as 'MEAL_INTERNAL' | 'PUBLIC')}
                  className="field-input"
                >
                  <option value="MEAL_INTERNAL">Interno, somente liderança</option>
                  <option value="PUBLIC">Público, exibir em icenvsp.com.br</option>
                </select>
              </div>
            )}

            {canPublish && visibility === 'PUBLIC' && (
              <>
                <div>
                  <label htmlFor="ev-cat" className="block type-meta font-medium text-primary mb-1">
                    Categoria no portal público
                  </label>
                  <select
                    id="ev-cat"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as 'proximos' | 'conferencias' | 'ministerios')
                    }
                    className="field-input"
                  >
                    <option value="proximos">Próximos encontros</option>
                    <option value="conferencias">Conferências e congressos</option>
                    <option value="ministerios">Ministérios e classes</option>
                  </select>
                </div>

                <div>
                  <MediaUploadField
                    id="ev-img"
                    label="Imagem de divulgação (opcional)"
                    value={imageUrl}
                    onChange={setImageUrl}
                    onError={setError}
                    onUploaded={setFeedback}
                  />
                </div>

                <div className="md:col-span-2">
                  <label htmlFor="ev-desc-pub" className="block type-meta font-medium text-primary mb-1">
                    Descrição pública para visitantes
                  </label>
                  <textarea
                    id="ev-desc-pub"
                    rows={2}
                    placeholder="Breve resumo exibido na página de eventos do site..."
                    value={descriptionPublic}
                    onChange={(e) => setDescriptionPublic(e.target.value)}
                    className="field-input"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editingId ? 'Atualizar evento' : 'Salvar evento'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Barra de visualização e filtro */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Modo de visualização da agenda"
          className="inline-grid grid-cols-2 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'calendar'}
            onClick={() => setViewMode('calendar')}
            className={`min-h-[40px] px-4 rounded-lg type-meta font-medium cursor-pointer transition-colors ${
              viewMode === 'calendar' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Calendário
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={`min-h-[40px] px-4 rounded-lg type-meta font-medium cursor-pointer transition-colors ${
              viewMode === 'list' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            Lista
          </button>
        </div>

        <div className="sm:w-56">
          <label htmlFor="ev-filter-vis" className="sr-only">
            Filtrar por visibilidade
          </label>
          <select
            id="ev-filter-vis"
            value={visFilter}
            onChange={(e) => setVisFilter(e.target.value as VisibilityFilter)}
            className="field-input"
          >
            <option value="ALL">Todos os eventos</option>
            <option value="MEAL_INTERNAL">Internos da liderança</option>
            <option value="PUBLIC">Públicos no site</option>
          </select>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          <section className="sheet-surface overflow-hidden">
            {/* Cabeçalho do mês */}
            <div className="px-3 sm:px-4 py-3 border-b border-surface-container-high flex items-center justify-between gap-2 bg-surface-container-low">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Mês anterior"
                  className="min-h-[38px] min-w-[38px] shrink-0 inline-flex items-center justify-center rounded-lg border border-outline-variant/80 bg-white text-primary type-body font-semibold hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Próximo mês"
                  className="min-h-[38px] min-w-[38px] shrink-0 inline-flex items-center justify-center rounded-lg border border-outline-variant/80 bg-white text-primary type-body font-semibold hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  ›
                </button>
                <h2 className="type-heading tabular-nums ml-1 truncate">
                  {MONTH_NAMES[displayMonth]} de {displayYear}
                </h2>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                <div className="hidden md:flex items-center gap-3 type-meta text-neutral-dark">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                    Interno
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-700" aria-hidden="true" />
                    Público
                  </span>
                </div>
                <button
                  type="button"
                  onClick={goToday}
                  className="min-h-[38px] px-3 sm:px-3.5 rounded-lg border border-outline-variant/80 bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Hoje
                </button>
              </div>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 border-b border-surface-container-high bg-surface-container-low/50">
              {WEEKDAYS.map((dayName) => (
                <div
                  key={dayName}
                  className="py-2 text-center type-meta font-medium text-neutral-dark"
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Grade mensal */}
            {loading ? (
              <div className="p-10 type-body text-neutral-dark text-center">
                Carregando calendário...
              </div>
            ) : (
              <div className="grid grid-cols-7 divide-x divide-y divide-surface-container-high/90 border-b border-surface-container-high/0">
                {calendarCells.map((cell) => {
                  const dayEvents = eventsByDay.get(cell.dateKey) || [];
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDayKey;
                  const visibleDesktopEvents = dayEvents.slice(0, 3);
                  const remainingCount = dayEvents.length - visibleDesktopEvents.length;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => {
                        setSelectedDayKey(cell.dateKey);
                        if (!cell.inCurrentMonth) {
                          const [y, m] = cell.dateKey.split('-').map(Number);
                          setDisplayYear(y);
                          setDisplayMonth(m - 1);
                        }
                      }}
                      aria-label={`${formatSelectedDayLabel(cell.dateKey)}${
                        dayEvents.length > 0 ? `, ${dayEvents.length} evento(s)` : ''
                      }`}
                      aria-pressed={isSelected}
                      className={`group min-h-[54px] md:min-h-[108px] p-1.5 md:p-2 text-left flex flex-col justify-between md:justify-start gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-accent-light/55 ring-1 ring-inset ring-secondary'
                          : cell.inCurrentMonth
                          ? 'bg-white hover:bg-surface-container-low/70'
                          : 'bg-surface-alt/55 text-neutral-dark/70 hover:bg-surface-alt'
                      }`}
                    >
                      <div className="flex items-center justify-center md:justify-between w-full">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-full type-meta tabular-nums font-medium ${
                            isToday
                              ? 'bg-primary text-white font-semibold'
                              : cell.inCurrentMonth
                              ? 'text-primary'
                              : 'text-neutral-dark/65'
                          }`}
                        >
                          {cell.day}
                        </span>
                      </div>

                      {/* Indicadores compactos no celular */}
                      {dayEvents.length > 0 && (
                        <div className="flex md:hidden items-center justify-center gap-1 pb-0.5">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={`w-1.5 h-1.5 rounded-full ${
                                ev.status === 'CANCELADO'
                                  ? 'bg-red-600/70'
                                  : ev.visibility === 'PUBLIC'
                                  ? 'bg-emerald-700'
                                  : 'bg-primary'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      {/* Lista enxuta de eventos no desktop */}
                      <div className="hidden md:flex flex-col gap-1 w-full min-w-0 mt-0.5">
                        {visibleDesktopEvents.map((ev) => {
                          const startTime = isoToTime(ev.starts_at);
                          const isCanceled = ev.status === 'CANCELADO';
                          const isPublic = ev.visibility === 'PUBLIC';
                          return (
                            <div
                              key={ev.id}
                              className={`px-1.5 py-0.5 rounded-r type-meta truncate border-l-2 ${
                                isCanceled
                                  ? 'border-red-600 bg-red-50/70 text-neutral-dark line-through'
                                  : isPublic
                                  ? 'border-emerald-700 bg-emerald-50/70 text-primary'
                                  : 'border-primary bg-surface-container text-primary'
                              }`}
                              title={`${startTime} ${ev.title}`}
                            >
                              <span className="tabular-nums font-medium mr-1">{startTime}</span>
                              {ev.title}
                            </div>
                          );
                        })}
                        {remainingCount > 0 && (
                          <span className="type-meta text-secondary font-medium px-1 tabular-nums">
                            +{remainingCount} mais
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Legenda no celular */}
          <div className="flex sm:hidden items-center gap-4 type-meta text-neutral-dark px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
              Interno
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-700" aria-hidden="true" />
              Público
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-600/80" aria-hidden="true" />
              Cancelado
            </span>
          </div>

          {/* Detalhe do dia selecionado */}
          <section className="sheet-surface overflow-hidden">
            <div className="px-4 py-3.5 border-b border-surface-container-high flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-surface-container-low/60">
              <div>
                <h2 className="type-heading">{formatSelectedDayLabel(selectedDayKey)}</h2>
                <p className="type-meta text-neutral-dark tabular-nums">
                  {selectedDayEvents.length === 0
                    ? 'Nenhum evento neste dia.'
                    : selectedDayEvents.length === 1
                    ? '1 evento agendado.'
                    : `${selectedDayEvents.length} eventos agendados.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openNewForDay(selectedDayKey)}
                className="min-h-[40px] w-full sm:w-auto px-4 rounded-lg border border-outline-variant bg-white text-primary type-meta font-semibold hover:bg-surface-alt transition-colors cursor-pointer"
              >
                Agendar neste dia
              </button>
            </div>

            {selectedDayEvents.length > 0 && (
              <div className="divide-y divide-surface-container-high">
                {selectedDayEvents.map((ev) => {
                  const isCanceled = ev.status === 'CANCELADO';
                  const isPublic = ev.visibility === 'PUBLIC';
                  return (
                    <div
                      key={ev.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 ${
                        isCanceled
                          ? 'border-l-red-600'
                          : isPublic
                          ? 'border-l-emerald-700'
                          : 'border-l-primary'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span
                            className={`type-body font-semibold ${
                              isCanceled ? 'line-through text-neutral-dark/75' : 'text-primary'
                            }`}
                          >
                            {ev.title}
                          </span>
                          <span
                            className={`type-meta font-medium ${
                              isCanceled
                                ? 'text-red-700'
                                : isPublic
                                ? 'text-emerald-800'
                                : 'text-neutral-dark'
                            }`}
                          >
                            {isCanceled ? 'Cancelado' : isPublic ? 'Público' : 'Interno'}
                          </span>
                        </div>
                        <div className="type-meta text-neutral-dark mt-0.5 tabular-nums">
                          {isoToTime(ev.starts_at)} às {isoToTime(ev.ends_at)}
                          {ev.location_label ? `, ${ev.location_label}` : ''}
                        </div>
                        {ev.description_public && (
                          <p className="type-meta text-neutral-dark/90 mt-1 max-w-[65ch]">
                            {ev.description_public}
                          </p>
                        )}
                      </div>
                      {renderEventActions(ev)}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
          {loading ? (
            <div className="p-8 type-body text-neutral-dark text-center">Carregando agenda...</div>
          ) : filteredEvents.length === 0 ? (
            <div className="p-8 type-body text-neutral-dark text-center">
              Nenhum evento encontrado para o filtro selecionado.
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const dt = formatDateParts(ev.starts_at);
              return (
                <div key={ev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-12 shrink-0 rounded-xl bg-surface-container text-center py-1.5">
                      <div className="tabular-nums type-body font-semibold leading-none text-primary">
                        {dt.day}
                      </div>
                      <div className="type-meta text-secondary font-medium mt-0.5 leading-tight">
                        {dt.month}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span
                          className={`type-body font-semibold ${
                            ev.status === 'CANCELADO'
                              ? 'line-through text-neutral-dark/75'
                              : 'text-primary'
                          }`}
                        >
                          {ev.title}
                        </span>
                        <span
                          className={`type-meta font-medium ${
                            ev.status === 'CANCELADO'
                              ? 'text-red-700'
                              : ev.visibility === 'PUBLIC'
                              ? 'text-emerald-800'
                              : 'text-neutral-dark'
                          }`}
                        >
                          {ev.status === 'CANCELADO'
                            ? 'Cancelado'
                            : ev.visibility === 'PUBLIC'
                            ? 'Público'
                            : 'Interno'}
                        </span>
                      </div>
                      <div className="type-meta text-neutral-dark mt-0.5 tabular-nums">
                        {dt.full}
                        {ev.location_label ? `, ${ev.location_label}` : ''}
                      </div>
                    </div>
                  </div>
                  {renderEventActions(ev)}
                </div>
              );
            })
          )}
        </div>
      )}

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancelar evento?"
        description={
          cancelTarget
            ? `O evento "${cancelTarget.title}" ficará registrado como cancelado e deixará de aparecer na agenda pública.`
            : ''
        }
        confirmLabel="Confirmar cancelamento"
        busy={canceling}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}

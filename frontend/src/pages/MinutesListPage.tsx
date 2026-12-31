import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealMinuteSummary, MealUser } from '../types';

const MEETING_TYPE_LABELS: Record<MealMinuteSummary['meeting_type'], string> = {
  MEAL_ORDINARIA: 'MEAL Ordinária',
  MEAL_EXTRAORDINARIA: 'MEAL Extraordinária',
  ASSEMBLEIA_GERAL: 'Assembleia Geral',
};

const STATUS_META: Record<
  MealMinuteSummary['status'],
  { label: string; className: string }
> = {
  REGISTRADA_4RTD: {
    label: 'Registrado em PDF',
    className: 'text-emerald-800',
  },
  APROVADA_TRAVADA: {
    label: 'Aprovado e travado',
    className: 'text-amber-800',
  },
  RASCUNHO: {
    label: 'Rascunho',
    className: 'text-secondary',
  },
};

type TypeFilter = 'ALL' | 'ASSEMBLEIA_GERAL' | 'MEAL';

export default function MinutesListPage({ user }: { user: MealUser }) {
  const [minutes, setMinutes] = useState<MealMinuteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const canCreate = user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  function load() {
    setError('');
    setLoading(true);
    apiRequest<{ minutes: MealMinuteSummary[] }>('/api/minutes')
      .then((res) => setMinutes(res.minutes))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar documentos.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return minutes.filter((m) => {
      if (typeFilter === 'ASSEMBLEIA_GERAL' && m.meeting_type !== 'ASSEMBLEIA_GERAL') return false;
      if (typeFilter === 'MEAL' && m.meeting_type === 'ASSEMBLEIA_GERAL') return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !(m.rtd_protocol || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [minutes, typeFilter, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documentos institucionais"
        subtitle="Atas formais da MEAL, Assembleias Gerais e documentos oficiais registrados em PDF ou 4º RTD."
        action={
          canCreate ? (
            <button
              type="button"
              onClick={() => navigate('/atas/nova')}
              className="min-h-[44px] w-full sm:w-auto bg-primary text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Novo documento
            </button>
          ) : undefined
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar por natureza do documento"
          className="inline-flex flex-wrap bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
        >
          {(
            [
              { id: 'ALL', label: `Todos (${minutes.length})` },
              { id: 'ASSEMBLEIA_GERAL', label: 'Assembleias Gerais' },
              { id: 'MEAL', label: 'Reuniões da MEAL' },
            ] as Array<{ id: TypeFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === f.id}
              onClick={() => setTypeFilter(f.id)}
              className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium transition-colors cursor-pointer tabular-nums ${
                typeFilter === f.id ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          placeholder="Buscar por título ou protocolo..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full sm:w-72 min-h-[42px] border border-outline-variant rounded-lg px-3 bg-white type-meta focus:outline-none focus:ring-2 focus:ring-secondary/40"
        />
      </div>

      <FeedbackBanner kind="error" message={error} onRetry={load} />

      <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
        {loading ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Carregando documentos institucionais...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum documento institucional encontrado neste filtro.
          </div>
        ) : (
          filtered.map((m) => {
            const st = STATUS_META[m.status];
            return (
              <Link
                key={m.id}
                to={`/atas/${m.id}`}
                className="block p-4 hover:bg-surface-container-low active:bg-surface-container transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="type-body font-semibold text-primary">
                      {m.title}
                    </div>
                    <div className="type-meta text-neutral-dark mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                      <span className="text-secondary font-medium">
                        {m.meeting_date.split('-').reverse().join('/')}
                      </span>
                      <span>{MEETING_TYPE_LABELS[m.meeting_type]}</span>
                      {m.rtd_protocol && <span>Protocolo: {m.rtd_protocol}</span>}
                      {m.access_scope === 'PRESBITERIO_ONLY' && (
                        <span className="text-amber-900 font-medium">Restrito ao Presbitério</span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`self-start sm:self-center type-meta font-semibold shrink-0 ${st.className}`}
                  >
                    {st.label}
                  </span>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}

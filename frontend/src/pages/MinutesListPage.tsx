import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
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
    label: 'Registrada 4º RTD',
    className: 'text-emerald-800',
  },
  APROVADA_TRAVADA: {
    label: 'Aprovada e travada',
    className: 'text-amber-800',
  },
  RASCUNHO: {
    label: 'Rascunho',
    className: 'text-secondary',
  },
};

export default function MinutesListPage({ user }: { user: MealUser }) {
  const [minutes, setMinutes] = useState<MealMinuteSummary[]>([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const canCreate = user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  useEffect(() => {
    apiRequest<{ minutes: MealMinuteSummary[] }>('/api/minutes')
      .then((res) => setMinutes(res.minutes))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar atas.'));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
            Atas e Deliberações
          </h2>
          <p className="text-[13px] text-neutral-dark mt-0.5">
            Registros oficiais das reuniões da MEAL e Assembleias Gerais.
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => navigate('/atas/nova')}
            className="min-h-[44px] w-full sm:w-auto bg-primary text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Nova ata
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
        {minutes.length === 0 ? (
          <div className="p-8 text-sm text-neutral-dark text-center">
            Nenhuma ata registrada ainda.
          </div>
        ) : (
          minutes.map((m) => {
            const st = STATUS_META[m.status];
            return (
              <Link
                key={m.id}
                to={`/atas/${m.id}`}
                className="block p-4 hover:bg-surface-container-low active:bg-surface-container transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-primary leading-snug">
                      {m.title}
                    </div>
                    <div className="text-[13px] text-neutral-dark mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="tabular-nums text-secondary">
                        {m.meeting_date.split('-').reverse().join('/')}
                      </span>
                      <span>{MEETING_TYPE_LABELS[m.meeting_type]}</span>
                      {m.access_scope === 'PRESBITERIO_ONLY' && (
                        <span className="text-amber-900 font-medium">Restrita ao Presbitério</span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`self-start sm:self-center text-[13px] font-semibold shrink-0 ${st.className}`}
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

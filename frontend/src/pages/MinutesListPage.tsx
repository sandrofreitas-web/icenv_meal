import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { MealMinuteSummary, MealUser } from '../types';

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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Atas e Deliberações</h2>
        {canCreate && (
          <button
            onClick={() => navigate('/atas/nova')}
            className="bg-stone-900 text-white rounded px-4 py-2 text-sm cursor-pointer"
          >
            Nova ata
          </button>
        )}
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}

      <div className="bg-white border border-stone-200 rounded-lg divide-y divide-stone-100">
        {minutes.length === 0 ? (
          <div className="p-6 text-sm text-stone-500 text-center">Nenhuma ata registrada ainda.</div>
        ) : (
          minutes.map((m) => (
            <Link key={m.id} to={`/atas/${m.id}`} className="block p-4 hover:bg-stone-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium">{m.title}</div>
                  <div className="text-xs text-stone-500">
                    {m.meeting_date.split('-').reverse().join('/')} · {m.meeting_type}
                    {m.access_scope === 'PRESBITERIO_ONLY' ? ' · Restrita ao Presbitério' : ''}
                  </div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded bg-stone-100 border border-stone-200">
                  {m.status === 'REGISTRADA_4RTD'
                    ? 'Registrada 4º RTD'
                    : m.status === 'APROVADA_TRAVADA'
                    ? 'Aprovada e travada'
                    : 'Rascunho'}
                </span>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type {
  MealActionItem,
  MealDashboardSummary,
  MealRole,
  MealUser,
} from '../types';

const ROLE_LABELS: Record<MealRole, string> = {
  ADMIN: 'Administrador',
  SECRETARIA: 'Secretaria',
  PRESBITERIO: 'Presbitério',
  MEMBRO_MEAL: 'Membro da MEAL',
  TESOUREIRO: 'Tesouraria',
};

const ACTION_STATUS_LABELS: Record<MealActionItem['status'], string> = {
  ABERTA: 'Aberta',
  EM_ANDAMENTO: 'Em andamento',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada',
};

const ACTION_STATUS_STYLE: Record<MealActionItem['status'], string> = {
  ABERTA: 'bg-accent-light border-outline-variant text-primary',
  EM_ANDAMENTO: 'bg-amber-50 border-amber-200 text-amber-900',
  CONCLUIDA: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  CANCELADA: 'bg-surface-alt border-outline-variant text-neutral-dark',
};

function formatDateBr(isoDate: string): string {
  return isoDate.split('-').reverse().join('/');
}

function formatTodayLongSp(): string {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatEventShortSp(iso: string): { dayMonth: string; time: string } {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const monthClean = get('month').replace('.', '');
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    dayMonth: `${get('day')} ${monthClean}`,
    time: `${hour}:${get('minute')}`,
  };
}

function formatMandateSuffix(user: MealUser): string {
  if (user.role === 'ADMIN' || !user.mandate_end) {
    return 'mandato permanente';
  }
  return `mandato até ${formatDateBr(user.mandate_end)}`;
}

function countLabel(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export default function HomePage({ user }: { user: MealUser }) {
  const [data, setData] = useState<MealDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [actionScope, setActionScope] = useState<'all' | 'mine'>('all');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const isAdmin =
    user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  async function load() {
    setError('');
    try {
      const res = await apiRequest<MealDashboardSummary>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar painel inicial.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateActionStatus(item: MealActionItem, status: MealActionItem['status']) {
    setError('');
    setFeedback('');
    setUpdatingId(item.id);
    try {
      await apiRequest(`/api/action-items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback('Situação do encaminhamento atualizada.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar encaminhamento.');
    } finally {
      setUpdatingId(null);
    }
  }

  const visibleActions = useMemo(() => {
    if (!data) return [];
    const base =
      actionScope === 'mine'
        ? data.action_items.open_items.filter((i) => i.owner_user_id === user.id)
        : data.action_items.open_items;
    return base.slice(0, 5);
  }, [data, actionScope, user.id]);

  const subtitleText = `${formatTodayLongSp()}. Sessão de ${user.name}, ${ROLE_LABELS[user.role]} (${formatMandateSuffix(user)}).`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Painel da Mesa Administrativa"
        subtitle={subtitleText}
        action={
          <Link
            to="/pendencias"
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors"
          >
            Abrir MEAL
          </Link>
        }
      />

      {/* Destaque institucional da Tesouraria (transferido do Acervo para Início) */}
      <div className="bg-primary text-white rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-secondary">
        <div>
          <h2 className="type-heading text-white!">Tesouraria e Prestação de Contas</h2>
          <p className="type-meta text-accent-light mt-0.5 max-w-[65ch]">
            A gestão financeira e os relatórios consolidados ficam exclusivamente no sistema dedicado da Tesouraria.
          </p>
        </div>
        <a
          href="https://tesouraria.icenvsp.com.br"
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] inline-flex items-center justify-center px-4 rounded-lg bg-secondary hover:bg-secondary-container text-white type-meta font-semibold transition-colors shrink-0"
        >
          Acessar tesouraria.icenvsp.com.br
        </a>
      </div>

      <FeedbackBanner kind="error" message={error} onRetry={load} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {data &&
        ((data.admin && data.admin.unread_messages_count > 0) ||
          data.action_items.overdue_count > 0) && (
          <div className="space-y-2.5">
            {data.admin && data.admin.unread_messages_count > 0 && (
              <div className="sheet-surface border-l-4 border-l-secondary px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="type-body text-primary max-w-[65ch] tabular-nums">
                  {countLabel(
                    data.admin.unread_messages_count,
                    'mensagem não lida aguarda',
                    'mensagens não lidas aguardam'
                  )}{' '}
                  resposta no site público.
                </p>
                <Link
                  to="/site?tab=messages"
                  className="type-meta font-semibold text-secondary hover:text-primary underline decoration-accent shrink-0 transition-colors"
                >
                  Responder mensagens
                </Link>
              </div>
            )}

            {data.action_items.overdue_count > 0 && (
              <div className="sheet-surface border-l-4 border-l-amber-700 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="type-body text-primary max-w-[65ch] tabular-nums">
                  {countLabel(
                    data.action_items.overdue_count,
                    'encaminhamento está com prazo vencido',
                    'encaminhamentos estão com prazo vencido'
                  )}
                  .
                </p>
                <Link
                  to="/pendencias"
                  className="type-meta font-semibold text-amber-800 hover:text-primary underline decoration-amber-300 shrink-0 transition-colors"
                >
                  Revisar encaminhamentos
                </Link>
              </div>
            )}
          </div>
        )}

      {loading && !data ? (
        <div className="sheet-surface p-10 text-center type-body text-neutral-dark">
          Carregando resumo institucional...
        </div>
      ) : data ? (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Coluna principal esquerda */}
          <div className="lg:col-span-7 space-y-6">
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 lg:min-h-[48px]">
                <h2 className="type-heading">Encaminhamentos em aberto</h2>
                <div
                  role="tablist"
                  aria-label="Escopo dos encaminhamentos"
                  className="grid grid-cols-2 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={actionScope === 'all'}
                    onClick={() => setActionScope('all')}
                    className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium tabular-nums transition-colors cursor-pointer ${
                      actionScope === 'all'
                        ? 'bg-primary text-white'
                        : 'text-primary hover:bg-white/60'
                    }`}
                  >
                    Todas da MEAL ({data.action_items.total_open_count})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={actionScope === 'mine'}
                    onClick={() => setActionScope('mine')}
                    className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium tabular-nums transition-colors cursor-pointer ${
                      actionScope === 'mine'
                        ? 'bg-primary text-white'
                        : 'text-primary hover:bg-white/60'
                    }`}
                  >
                    Minhas ({data.action_items.my_open_count})
                  </button>
                </div>
              </div>

              <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
                {visibleActions.length === 0 ? (
                  <div className="p-6 type-body text-neutral-dark max-w-[65ch]">
                    {actionScope === 'mine'
                      ? 'Nenhum encaminhamento aberto está atribuído a você no momento.'
                      : 'Nenhum encaminhamento em aberto ou em andamento.'}
                  </div>
                ) : (
                  visibleActions.map((item) => {
                    const isOverdue =
                      item.due_date !== null && item.due_date < data.today_sp;
                    const canEditStatus =
                      isAdmin ||
                      (item.owner_user_id !== null && item.owner_user_id === user.id);

                    return (
                      <div
                        key={item.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="type-body font-medium text-primary max-w-[65ch]">
                            {item.title}
                          </div>
                          <div className="type-meta text-neutral-dark mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>
                              Responsável: {item.owner_display || 'Não definido'}
                            </span>
                            {item.due_date && (
                              <span
                                className={`tabular-nums ${
                                  isOverdue
                                    ? 'text-red-700 font-semibold'
                                    : 'text-secondary font-medium'
                                }`}
                              >
                                Prazo: {formatDateBr(item.due_date)}
                                {isOverdue ? ' (vencido)' : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        {canEditStatus ? (
                          <select
                            aria-label={`Situação de ${item.title}`}
                            value={item.status}
                            disabled={updatingId === item.id}
                            onChange={(e) =>
                              void updateActionStatus(
                                item,
                                e.target.value as MealActionItem['status']
                              )
                            }
                            className={`min-h-[40px] sm:min-h-[38px] w-full sm:w-auto border rounded-lg px-3 py-1.5 type-meta font-medium cursor-pointer disabled:opacity-60 transition-colors focus:outline-none focus:ring-2 focus:ring-secondary/40 ${ACTION_STATUS_STYLE[item.status]}`}
                          >
                            <option value="ABERTA">Aberta</option>
                            <option value="EM_ANDAMENTO">Em andamento</option>
                            <option value="CONCLUIDA">Concluída</option>
                          </select>
                        ) : (
                          <span className="type-meta font-medium text-neutral-dark shrink-0">
                            {ACTION_STATUS_LABELS[item.status]}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}

                <div className="bg-surface-container-low px-4 py-3">
                  <Link
                    to="/pendencias"
                    className="type-meta font-semibold text-secondary hover:text-primary transition-colors"
                  >
                    Abrir MEAL (Kanban, encaminhamentos e contatos)
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* Coluna direita */}
          <div className="lg:col-span-5 space-y-6">
            <section className="space-y-3">
              <div className="flex items-baseline sm:items-center justify-between gap-3 lg:min-h-[48px]">
                <h2 className="type-heading">Próximos compromissos</h2>
                <Link
                  to="/agenda"
                  className="type-meta font-semibold text-secondary hover:text-primary shrink-0 tabular-nums transition-colors"
                >
                  Abrir calendário ({data.events.upcoming_count})
                </Link>
              </div>

              <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
                {data.events.upcoming.length === 0 ? (
                  <div className="p-6 type-body text-neutral-dark">
                    Nenhum evento futuro agendado no momento.
                  </div>
                ) : (
                  data.events.upcoming.slice(0, 4).map((ev) => {
                    const dt = formatEventShortSp(ev.starts_at);
                    const isPublic = ev.visibility === 'PUBLIC';
                    return (
                      <Link
                        key={ev.id}
                        to="/agenda"
                        className={`flex items-start gap-3.5 p-4 border-l-2 hover:bg-surface-container-low transition-colors ${
                          isPublic ? 'border-l-emerald-700' : 'border-l-primary'
                        }`}
                      >
                        <div className="w-14 shrink-0 tabular-nums">
                          <div className="type-body font-semibold text-primary leading-tight">
                            {dt.dayMonth}
                          </div>
                          <div className="type-meta text-secondary font-medium mt-0.5">
                            {dt.time}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="type-body font-semibold text-primary leading-snug">
                            {ev.title}
                          </div>
                          <div className="type-meta text-neutral-dark mt-0.5">
                            <span
                              className={
                                isPublic
                                  ? 'text-emerald-800 font-medium'
                                  : 'text-neutral-dark font-medium'
                              }
                            >
                              {isPublic ? 'Público no site' : 'Interno da liderança'}
                            </span>
                            {ev.location_label ? `, ${ev.location_label}` : ''}
                          </div>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="type-heading">Áreas de gestão e consulta</h2>

              <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
                <Link
                  to="/pendencias"
                  className="block p-4 hover:bg-surface-container-low transition-colors"
                >
                  <div className="type-body font-semibold text-primary">MEAL</div>
                  <p className="type-meta text-neutral-dark mt-0.5 max-w-[65ch] tabular-nums">
                    {countLabel(
                      data.action_items.total_open_count,
                      'encaminhamento em aberto',
                      'encaminhamentos em aberto'
                    )}
                    , quadro Kanban e contatos operacionais.
                  </p>
                </Link>

                <Link
                  to="/acervo"
                  className="block p-4 hover:bg-surface-container-low transition-colors"
                >
                  <div className="type-body font-semibold text-primary">
                    Acervo Institucional
                  </div>
                  <p className="type-meta text-neutral-dark mt-0.5 max-w-[65ch] tabular-nums">
                    {countLabel(data.kb.total_articles, 'documento e ficha', 'documentos e fichas')} em{' '}
                    {countLabel(data.kb.folders_count, 'pasta temática', 'pastas temáticas')}.
                  </p>
                </Link>

                {data.admin && (
                  <>
                    <Link
                      to="/site"
                      className="block p-4 hover:bg-surface-container-low transition-colors"
                    >
                      <div className="type-body font-semibold text-primary">
                        Site Público (icenvsp.com.br)
                      </div>
                      <p className="type-meta text-neutral-dark mt-0.5 max-w-[65ch] tabular-nums">
                        {countLabel(data.admin.sermons_count, 'sermão', 'sermões')},{' '}
                        {countLabel(
                          data.admin.active_slides_count,
                          'destaque ativo',
                          'destaques ativos'
                        )}{' '}
                        no carrossel e{' '}
                        {countLabel(
                          data.admin.unread_messages_count,
                          'mensagem não lida',
                          'mensagens não lidas'
                        )}
                        .
                      </p>
                    </Link>

                    <Link
                      to="/lideranca"
                      className="block p-4 hover:bg-surface-container-low transition-colors"
                    >
                      <div className="type-body font-semibold text-primary">
                        Gestão da Liderança
                      </div>
                      <p className="type-meta text-neutral-dark mt-0.5 max-w-[65ch] tabular-nums">
                        {countLabel(
                          data.admin.active_leaders_count,
                          'conta ativa',
                          'contas ativas'
                        )}{' '}
                        com controle de mandato e acesso.
                      </p>
                    </Link>
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import AtaIngestModal from '../components/meal/AtaIngestModal';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type { MealActionItem, MealUser } from '../types';

interface MealContact {
  id: number;
  category: string;
  provider: string;
  scope: string;
  reference_code: string | null;
  channel: string | null;
  notes: string | null;
}

const STATUS_STYLE: Record<MealActionItem['status'], string> = {
  ABERTA: 'bg-accent-light border-outline-variant text-primary',
  EM_ANDAMENTO: 'bg-amber-50 border-amber-200 text-amber-900',
  CONCLUIDA: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  CANCELADA: 'bg-surface-alt border-outline-variant text-neutral-dark',
};

type SectionTab = 'assuntos' | 'contatos';
type BoardMode = 'kanban' | 'list';
type ViewStatus = 'pending' | 'completed' | 'all';

const KANBAN_COLUMNS: Array<{
  status: MealActionItem['status'];
  title: string;
  accentClass: string;
  emptyText: string;
}> = [
  {
    status: 'ABERTA',
    title: 'Em aberto',
    accentClass: 'border-t-primary',
    emptyText: 'Nenhum assunto em aberto.',
  },
  {
    status: 'EM_ANDAMENTO',
    title: 'Em andamento',
    accentClass: 'border-t-amber-600',
    emptyText: 'Nenhum assunto em andamento.',
  },
  {
    status: 'CONCLUIDA',
    title: 'Finalizados',
    accentClass: 'border-t-emerald-700',
    emptyText: 'Nenhum assunto finalizado.',
  },
];

export default function HomePendenciasPage({ user }: { user: MealUser }) {
  const [sectionTab, setSectionTab] = useState<SectionTab>('assuntos');
  const [boardMode, setBoardMode] = useState<BoardMode>('kanban');

  const [items, setItems] = useState<MealActionItem[]>([]);
  const [contacts, setContacts] = useState<MealContact[]>([]);
  const [contactsLoaded, setContactsLoaded] = useState(false);
  const [leaders, setLeaders] = useState<MealUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const [viewStatus, setViewStatus] = useState<ViewStatus>('pending');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [ownerId, setOwnerId] = useState<number>(user.id);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const isAdmin = user.role === 'ADMIN' || user.role === 'SECRETARIA' || user.role === 'PRESBITERIO';

  async function loadItems() {
    setError('');
    try {
      const qs = mineOnly ? '?mine=1' : '';
      const res = await apiRequest<{ action_items: MealActionItem[] }>(`/api/action-items${qs}`);
      setItems(res.action_items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar assuntos da MEAL.');
    } finally {
      setLoading(false);
    }
  }

  async function loadContacts() {
    setError('');
    setLoadingContacts(true);
    try {
      const res = await apiRequest<{ contacts: MealContact[] }>('/api/kb/contacts');
      setContacts(res.contacts);
      setContactsLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar contatos operacionais.');
    } finally {
      setLoadingContacts(false);
    }
  }

  useEffect(() => {
    void loadItems();
  }, [mineOnly]);

  useEffect(() => {
    if (sectionTab === 'contatos' && !contactsLoaded) {
      void loadContacts();
    }
  }, [sectionTab, contactsLoaded]);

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
      setFeedback('Assunto registrado na MEAL.');
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao registrar assunto.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(item: MealActionItem, status: MealActionItem['status']) {
    setError('');
    setUpdatingId(item.id);
    try {
      await apiRequest(`/api/action-items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar situação.');
    } finally {
      setUpdatingId(null);
    }
  }

  const filteredListItems = useMemo(() => {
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
        title="MEAL"
        subtitle="Deliberações e encaminhamentos da Mesa Administrativa Local, quadro Kanban e contatos operacionais."
        action={
          sectionTab === 'assuntos' && !formOpen ? (
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIngestOpen(true)}
                  className="min-h-[44px] w-full sm:w-auto px-4 rounded-lg border border-outline-variant bg-white text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Importar ata (PDF)
                </button>
              )}
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="min-h-[44px] w-full sm:w-auto px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
              >
                Novo assunto
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Navegação interna da MEAL */}
      <div
        role="tablist"
        aria-label="Seções da MEAL"
        className="grid grid-cols-1 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'assuntos'}
          onClick={() => setSectionTab('assuntos')}
          className={`min-h-[40px] px-4 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
            sectionTab === 'assuntos' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
          }`}
        >
          Assuntos e Kanban
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'contatos'}
          onClick={() => setSectionTab('contatos')}
          className={`min-h-[40px] px-4 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
            sectionTab === 'contatos' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
          }`}
        >
          Contatos e utilidades operacionais
        </button>
      </div>

      <FeedbackBanner
        kind="error"
        message={error}
        onRetry={sectionTab === 'assuntos' ? loadItems : loadContacts}
      />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {sectionTab === 'assuntos' ? (
        <div className="space-y-4">
          {/* Controles de visualização e escopo */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                role="tablist"
                aria-label="Modo de exibição"
                className="inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardMode === 'kanban'}
                  onClick={() => setBoardMode('kanban')}
                  className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
                    boardMode === 'kanban'
                      ? 'bg-primary text-white'
                      : 'text-primary hover:bg-white/60'
                  }`}
                >
                  Kanban
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={boardMode === 'list'}
                  onClick={() => setBoardMode('list')}
                  className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
                    boardMode === 'list'
                      ? 'bg-primary text-white'
                      : 'text-primary hover:bg-white/60'
                  }`}
                >
                  Lista
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Escopo dos assuntos"
                className="inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!mineOnly}
                  onClick={() => setMineOnly(false)}
                  className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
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
                  className={`min-h-[38px] px-3.5 rounded-lg type-meta font-medium transition-colors cursor-pointer ${
                    mineOnly ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
                  }`}
                >
                  Minhas
                </button>
              </div>
            </div>

            {boardMode === 'list' && (
              <select
                aria-label="Filtrar por situação"
                value={viewStatus}
                onChange={(e) => setViewStatus(e.target.value as ViewStatus)}
                className="min-h-[42px] w-full md:w-64 border border-outline-variant rounded-lg px-3 bg-white type-meta text-primary"
              >
                <option value="pending">Em aberto e em andamento</option>
                <option value="completed">Finalizados</option>
                <option value="all">Todas as situações</option>
              </select>
            )}
          </div>

          {formOpen && (
            <form onSubmit={addItem} className="sheet-surface p-4 md:p-5 space-y-4">
              <h2 className="type-heading">Registrar assunto ou encaminhamento</h2>
              <div className="grid gap-3 md:grid-cols-3">
                <div className={isAdmin && leaders.length > 0 ? 'md:col-span-3' : 'md:col-span-2'}>
                  <label htmlFor="action-title" className="block type-meta font-medium text-primary mb-1">
                    Descrição da deliberação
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
                  {saving ? 'Salvando...' : 'Salvar assunto'}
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

          {loading ? (
            <div className="sheet-surface p-8 type-body text-neutral-dark text-center">
              Carregando assuntos da MEAL...
            </div>
          ) : boardMode === 'kanban' ? (
            <div className="grid gap-4 lg:grid-cols-3 items-start">
              {KANBAN_COLUMNS.map((col) => {
                const colItems = items.filter((item) => item.status === col.status);
                return (
                  <section
                    key={col.status}
                    aria-label={col.title}
                    className={`sheet-surface border-t-4 ${col.accentClass} overflow-hidden`}
                  >
                    <header className="px-4 py-3 bg-surface-container-low border-b border-surface-container-high flex items-center justify-between gap-2">
                      <h2 className="type-heading">{col.title}</h2>
                      <span className="type-meta font-semibold text-neutral-dark tabular-nums">
                        {colItems.length}
                      </span>
                    </header>

                    {colItems.length === 0 ? (
                      <p className="p-5 type-meta text-neutral-dark">{col.emptyText}</p>
                    ) : (
                      <div className="divide-y divide-surface-container-high">
                        {colItems.map((item) => (
                          <div key={item.id} className="p-4 space-y-2.5">
                            <div
                              className={`type-body font-medium leading-snug ${
                                item.status === 'CONCLUIDA'
                                  ? 'line-through text-neutral-dark/80'
                                  : 'text-primary'
                              }`}
                            >
                              {item.title}
                            </div>

                            <div className="type-meta text-neutral-dark flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>{item.owner_display || 'Sem responsável'}</span>
                              {item.due_date && (
                                <span className="tabular-nums text-secondary font-medium">
                                  Prazo: {item.due_date.split('-').reverse().join('/')}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {col.status === 'ABERTA' && (
                                <button
                                  type="button"
                                  disabled={updatingId === item.id}
                                  onClick={() => void updateStatus(item, 'EM_ANDAMENTO')}
                                  className="min-h-[34px] px-3 rounded-lg bg-surface-container text-primary type-meta font-medium hover:bg-accent-light transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  Iniciar
                                </button>
                              )}
                              {col.status === 'EM_ANDAMENTO' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={updatingId === item.id}
                                    onClick={() => void updateStatus(item, 'CONCLUIDA')}
                                    className="min-h-[34px] px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 type-meta font-medium hover:bg-emerald-100 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    Finalizar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingId === item.id}
                                    onClick={() => void updateStatus(item, 'ABERTA')}
                                    className="min-h-[34px] px-3 rounded-lg border border-outline-variant text-neutral-dark type-meta hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    Voltar
                                  </button>
                                </>
                              )}
                              {col.status === 'CONCLUIDA' && (
                                <button
                                  type="button"
                                  disabled={updatingId === item.id}
                                  onClick={() => void updateStatus(item, 'EM_ANDAMENTO')}
                                  className="min-h-[34px] px-3 rounded-lg border border-outline-variant text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  Reabrir
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
              {filteredListItems.length === 0 ? (
                <div className="p-8 type-body text-neutral-dark text-center">
                  Nenhum assunto encontrado neste filtro.
                </div>
              ) : (
                filteredListItems.map((item) => (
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
                      disabled={updatingId === item.id}
                      onChange={(e) =>
                        void updateStatus(item, e.target.value as MealActionItem['status'])
                      }
                      className={`min-h-[42px] sm:min-h-[38px] w-full sm:w-auto border rounded-lg px-3 py-1.5 type-meta font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-secondary/40 ${STATUS_STYLE[item.status]}`}
                    >
                      <option value="ABERTA">Em aberto</option>
                      <option value="EM_ANDAMENTO">Em andamento</option>
                      <option value="CONCLUIDA">Finalizado</option>
                      <option value="CANCELADA">Cancelado</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ) : (
        <section className="space-y-3" aria-label="Contatos e utilidades operacionais">
          {loadingContacts ? (
            <div className="sheet-surface p-8 type-body text-neutral-dark text-center">
              Carregando contatos operacionais...
            </div>
          ) : contacts.length === 0 ? (
            <div className="sheet-surface p-8 type-body text-neutral-dark text-center">
              Nenhum contato operacional cadastrado.
            </div>
          ) : (
            <>
              <div className="md:hidden space-y-2.5">
                {contacts.map((c) => (
                  <div key={c.id} className="sheet-surface p-4 space-y-1">
                    <div className="type-body font-semibold text-primary">{c.provider}</div>
                    <div className="type-meta text-neutral-dark">{c.scope}</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 type-meta">
                      {c.reference_code && (
                        <span className="tabular-nums text-primary font-medium">
                          Ref.: {c.reference_code}
                        </span>
                      )}
                      {c.channel && <span className="text-secondary font-medium">{c.channel}</span>}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block sheet-surface overflow-x-auto">
                <table className="w-full type-body text-left">
                  <thead className="bg-surface-container type-meta text-primary border-b border-outline-variant">
                    <tr>
                      <th className="p-3.5 font-semibold">Fornecedor</th>
                      <th className="p-3.5 font-semibold">Escopo</th>
                      <th className="p-3.5 font-semibold">Referência</th>
                      <th className="p-3.5 font-semibold">Canal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container-high">
                    {contacts.map((c) => (
                      <tr key={c.id} className="hover:bg-surface-container-low/60 transition-colors">
                        <td className="p-3.5 font-semibold text-primary">{c.provider}</td>
                        <td className="p-3.5 text-neutral-dark">{c.scope}</td>
                        <td className="p-3.5 tabular-nums type-meta text-primary">
                          {c.reference_code || '-'}
                        </td>
                        <td className="p-3.5 type-meta text-secondary font-medium">
                          {c.channel || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      <AtaIngestModal
        open={ingestOpen}
        leaders={leaders}
        onClose={() => setIngestOpen(false)}
        onImported={(count) => {
          setIngestOpen(false);
          setBoardMode('kanban');
          setFeedback(
            `${count} ${count === 1 ? 'item importado' : 'itens importados'} da ata para o Kanban (arquivo PDF descartado).`
          );
          void loadItems();
        }}
      />
    </div>
  );
}

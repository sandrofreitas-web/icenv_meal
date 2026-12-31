import { useState } from 'react';
import { apiRequest } from '../../api/client';
import type { SiteMessage, SiteMessageStatus, SiteMessageSubject } from '../../types';
import ConfirmDialog from '../ui/ConfirmDialog';

interface MessagesPanelProps {
  messages: SiteMessage[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onFeedback: (msg: string) => void;
}

const SUBJECT_LABELS: Record<SiteMessageSubject, string> = {
  info: 'Informações gerais',
  prayer: 'Pedido de oração',
  pastoral: 'Atendimento pastoral',
  admin: 'Secretaria e administração',
  ministries: 'Ministérios',
};

const STATUS_LABELS: Record<SiteMessageStatus, string> = {
  unread: 'Não lida',
  read: 'Lida',
  answered: 'Respondida',
  archived: 'Arquivada',
};

const STATUS_CLASS: Record<SiteMessageStatus, string> = {
  unread: 'text-primary font-semibold',
  read: 'text-neutral-dark font-medium',
  answered: 'text-emerald-800 font-semibold',
  archived: 'text-neutral-dark font-normal',
};

export default function MessagesPanel({
  messages,
  onReload,
  onError,
  onFeedback,
}: MessagesPanelProps) {
  const [filter, setFilter] = useState<'all' | SiteMessageStatus>('all');
  const [notesDraft, setNotesDraft] = useState<Record<number, string>>({});
  const [editingNotesId, setEditingNotesId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SiteMessage | null>(null);
  const [deleting, setDeleting] = useState(false);

  const visible = filter === 'all' ? messages : messages.filter((m) => m.status === filter);

  async function updateStatus(msg: SiteMessage, status: SiteMessageStatus) {
    onError('');
    try {
      await apiRequest(`/api/site/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao atualizar status.');
    }
  }

  async function saveNotes(msg: SiteMessage) {
    onError('');
    try {
      const notes = (notesDraft[msg.id] ?? msg.notes ?? '').trim();
      await apiRequest(`/api/site/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: msg.status, notes: notes || null }),
      });
      setEditingNotesId(null);
      onFeedback('Anotação interna registrada.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao salvar anotação.');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    onError('');
    try {
      await apiRequest(`/api/site/messages/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onFeedback('Mensagem excluída.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao excluir mensagem.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="type-heading">Mensagens e pedidos recebidos</h2>
        <div
          role="tablist"
          aria-label="Filtrar mensagens por situação"
          className="inline-flex flex-wrap bg-surface-container p-1 rounded-xl border border-outline-variant/60"
        >
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'unread', label: 'Não lidas' },
              { id: 'read', label: 'Lidas' },
              { id: 'answered', label: 'Respondidas' },
              { id: 'archived', label: 'Arquivadas' },
            ] as Array<{ id: 'all' | SiteMessageStatus; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[38px] px-3 rounded-lg type-meta font-medium cursor-pointer transition-colors ${
                filter === f.id ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhuma mensagem encontrada neste filtro.
          </div>
        ) : (
          visible.map((msg) => {
            const isEditingNotes = editingNotesId === msg.id;
            return (
              <div key={msg.id} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5">
                      <span className="type-body font-semibold text-primary">{msg.name}</span>
                      <span className={`type-meta ${STATUS_CLASS[msg.status]}`}>
                        {STATUS_LABELS[msg.status]}
                      </span>
                    </div>
                    <div className="type-meta text-neutral-dark tabular-nums mt-0.5">
                      <span className="break-all">{msg.email}</span>
                      {msg.phone ? `, ${msg.phone}` : ''}, {SUBJECT_LABELS[msg.subject]}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Situação da mensagem de ${msg.name}`}
                      value={msg.status}
                      onChange={(e) => updateStatus(msg, e.target.value as SiteMessageStatus)}
                      className="min-h-[40px] border border-outline-variant rounded-lg px-3 type-meta bg-surface"
                    >
                      <option value="unread">Não lida</option>
                      <option value="read">Lida</option>
                      <option value="answered">Respondida</option>
                      <option value="archived">Arquivada</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setNotesDraft((p) => ({ ...p, [msg.id]: msg.notes ?? '' }));
                        setEditingNotesId(isEditingNotes ? null : msg.id);
                      }}
                      className="min-h-[40px] px-3 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                    >
                      {msg.notes ? 'Editar nota' : 'Anotar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(msg)}
                      className="min-h-[40px] px-3 rounded-lg type-meta font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>

                <p className="type-body text-on-surface whitespace-pre-line max-w-[65ch]">
                  {msg.message}
                </p>

                {msg.notes && !isEditingNotes && (
                  <p className="type-meta text-neutral-dark bg-surface-container-low rounded-lg px-3 py-2 max-w-[65ch]">
                    Nota da liderança: {msg.notes}
                  </p>
                )}

                {isEditingNotes && (
                  <div className="space-y-2 max-w-xl">
                    <textarea
                      rows={2}
                      placeholder="Registro interno de acompanhamento..."
                      value={notesDraft[msg.id] ?? ''}
                      onChange={(e) => setNotesDraft((p) => ({ ...p, [msg.id]: e.target.value }))}
                      className="field-input"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveNotes(msg)}
                        className="min-h-[40px] px-4 rounded-lg bg-primary text-white type-meta font-semibold cursor-pointer"
                      >
                        Salvar nota
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNotesId(null)}
                        className="min-h-[40px] px-3 rounded-lg border border-outline-variant text-primary type-meta cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir mensagem?"
        description={
          deleteTarget
            ? `A mensagem enviada por "${deleteTarget.name}" será removida permanentemente.`
            : ''
        }
        confirmLabel="Excluir mensagem"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

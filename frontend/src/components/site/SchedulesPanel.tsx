import { FormEvent, useState } from 'react';
import { apiRequest } from '../../api/client';
import type { SiteSchedule } from '../../types';
import ConfirmDialog from '../ui/ConfirmDialog';

interface SchedulesPanelProps {
  schedules: SiteSchedule[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onFeedback: (msg: string) => void;
}

export default function SchedulesPanel({
  schedules,
  onReload,
  onError,
  onFeedback,
}: SchedulesPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SiteSchedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    day_time_pt: '',
    title_pt: '',
    description_pt: '',
    sort_order: 1,
    active: true,
  });

  function resetForm() {
    setEditingId(null);
    setForm({ day_time_pt: '', title_pt: '', description_pt: '', sort_order: 1, active: true });
    setFormOpen(false);
  }

  function startEdit(sch: SiteSchedule) {
    setEditingId(sch.id);
    setForm({
      day_time_pt: sch.day_time_pt,
      title_pt: sch.title_pt,
      description_pt: sch.description_pt || '',
      sort_order: sch.sort_order,
      active: Boolean(sch.active),
    });
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    onError('');
    onFeedback('');
    setSaving(true);
    try {
      const path = editingId ? `/api/site/schedules/${editingId}` : '/api/site/schedules';
      const method = editingId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(form) });
      resetForm();
      onFeedback(editingId ? 'Horário atualizado.' : 'Horário semanal adicionado.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao salvar programação.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    onError('');
    try {
      await apiRequest(`/api/site/schedules/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onFeedback('Horário excluído.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao excluir horário.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-heading">Programação regular de cultos</h2>
        {!formOpen && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Adicionar horário
          </button>
        )}
      </div>

      {formOpen && (
        <form onSubmit={submit} className="sheet-surface p-4 md:p-5 space-y-4">
          <h3 className="type-heading">
            {editingId ? 'Editar horário de culto' : 'Novo horário semanal'}
          </h3>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="sch-day" className="block type-meta font-medium text-primary mb-1">
                Dia e horário
              </label>
              <input
                id="sch-day"
                required
                placeholder="Ex.: Domingo, 18h00"
                value={form.day_time_pt}
                onChange={(e) => setForm({ ...form, day_time_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="sch-title" className="block type-meta font-medium text-primary mb-1">
                Título da reunião
              </label>
              <input
                id="sch-title"
                required
                placeholder="Ex.: Culto Solene"
                value={form.title_pt}
                onChange={(e) => setForm({ ...form, title_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="sch-order" className="block type-meta font-medium text-primary mb-1">
                Ordem de exibição
              </label>
              <input
                id="sch-order"
                type="number"
                min={1}
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 1 })}
                className="field-input tabular-nums"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="sch-desc" className="block type-meta font-medium text-primary mb-1">
                Descrição breve
              </label>
              <textarea
                id="sch-desc"
                rows={2}
                value={form.description_pt}
                onChange={(e) => setForm({ ...form, description_pt: e.target.value })}
                className="field-input"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 type-meta font-medium text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Exibir no site público
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editingId ? 'Atualizar horário' : 'Salvar horário'}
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

      <div className="sheet-surface divide-y divide-surface-container-high overflow-hidden">
        {schedules.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum horário semanal cadastrado.
          </div>
        ) : (
          schedules.map((sch) => (
            <div key={sch.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className="type-body font-semibold text-primary">{sch.title_pt}</span>
                  <span className={`type-meta font-medium ${sch.active ? 'text-emerald-800' : 'text-neutral-dark'}`}>
                    {sch.active ? 'Ativo' : 'Oculto'}
                  </span>
                </div>
                <div className="type-meta text-neutral-dark mt-0.5 tabular-nums">
                  {sch.day_time_pt}, ordem {sch.sort_order}
                </div>
                {sch.description_pt && (
                  <p className="type-body text-neutral-dark mt-1 max-w-[65ch]">{sch.description_pt}</p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(sch)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(sch)}
                  className="min-h-[40px] px-3.5 rounded-lg type-meta font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir horário semanal?"
        description={
          deleteTarget
            ? `O horário "${deleteTarget.title_pt} (${deleteTarget.day_time_pt})" será removido da programação do site público.`
            : ''
        }
        confirmLabel="Excluir horário"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

import { FormEvent, useState } from 'react';
import { apiRequest } from '../../api/client';
import type { SiteSermon } from '../../types';
import ConfirmDialog from '../ui/ConfirmDialog';
import MediaUploadField from './MediaUploadField';

interface SermonsPanelProps {
  sermons: SiteSermon[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onFeedback: (msg: string) => void;
}

export default function SermonsPanel({
  sermons,
  onReload,
  onError,
  onFeedback,
}: SermonsPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SiteSermon | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    title_pt: '',
    series_pt: '',
    preacher_pt: '',
    sermon_date: new Date().toISOString().slice(0, 10),
    duration: '',
    verse: '',
    video_url: '',
    image_url: '',
  });

  function resetForm() {
    setEditingId(null);
    setForm({
      title_pt: '',
      series_pt: '',
      preacher_pt: '',
      sermon_date: new Date().toISOString().slice(0, 10),
      duration: '',
      verse: '',
      video_url: '',
      image_url: '',
    });
    setFormOpen(false);
  }

  function startEdit(s: SiteSermon) {
    setEditingId(s.id);
    setForm({
      title_pt: s.title_pt,
      series_pt: s.series_pt,
      preacher_pt: s.preacher_pt,
      sermon_date: s.sermon_date,
      duration: s.duration || '',
      verse: s.verse || '',
      video_url: s.video_url || '',
      image_url: s.image_url || '',
    });
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    onError('');
    onFeedback('');
    setSaving(true);
    try {
      const path = editingId ? `/api/site/sermons/${editingId}` : '/api/site/sermons';
      const method = editingId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(form) });
      resetForm();
      onFeedback(editingId ? 'Sermão atualizado.' : 'Sermão publicado.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao salvar sermão.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    onError('');
    try {
      await apiRequest(`/api/site/sermons/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onFeedback('Sermão excluído.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao excluir sermão.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-heading">Acervo de sermões publicados</h2>
        {!formOpen && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Publicar sermão
          </button>
        )}
      </div>

      {formOpen && (
        <form onSubmit={submit} className="sheet-surface p-4 md:p-5 space-y-4">
          <h3 className="type-heading">
            {editingId ? 'Editar sermão' : 'Novo sermão'}
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="serm-title" className="block type-meta font-medium text-primary mb-1">
                Título do sermão
              </label>
              <input
                id="serm-title"
                required
                value={form.title_pt}
                onChange={(e) => setForm({ ...form, title_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="serm-series" className="block type-meta font-medium text-primary mb-1">
                Série expositiva
              </label>
              <input
                id="serm-series"
                required
                value={form.series_pt}
                onChange={(e) => setForm({ ...form, series_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="serm-preacher" className="block type-meta font-medium text-primary mb-1">
                Pregador
              </label>
              <input
                id="serm-preacher"
                required
                value={form.preacher_pt}
                onChange={(e) => setForm({ ...form, preacher_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="serm-date" className="block type-meta font-medium text-primary mb-1">
                Data da pregação
              </label>
              <input
                id="serm-date"
                required
                type="date"
                value={form.sermon_date}
                onChange={(e) => setForm({ ...form, sermon_date: e.target.value })}
                className="field-input tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="serm-verse" className="block type-meta font-medium text-primary mb-1">
                Texto bíblico base
              </label>
              <input
                id="serm-verse"
                placeholder="Ex.: 2 Timóteo 3:16"
                value={form.verse}
                onChange={(e) => setForm({ ...form, verse: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="serm-dur" className="block type-meta font-medium text-primary mb-1">
                Duração
              </label>
              <input
                id="serm-dur"
                placeholder="Ex.: 42 min"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                className="field-input"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="serm-video" className="block type-meta font-medium text-primary mb-1">
                URL da gravação (YouTube)
              </label>
              <input
                id="serm-video"
                type="url"
                placeholder="https://www.youtube.com/watch?v=..."
                value={form.video_url}
                onChange={(e) => setForm({ ...form, video_url: e.target.value })}
                className="field-input"
              />
            </div>
            <div className="md:col-span-2">
              <MediaUploadField
                id="serm-image"
                label="Imagem de capa"
                buttonLabel="Enviar capa"
                value={form.image_url}
                onChange={(url) => setForm((p) => ({ ...p, image_url: url }))}
                onError={onError}
                onUploaded={onFeedback}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editingId ? 'Atualizar sermão' : 'Salvar sermão'}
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
        {sermons.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum sermão cadastrado. Clique em Publicar sermão para registrar o primeiro.
          </div>
        ) : (
          sermons.map((s) => (
            <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="type-body font-semibold text-primary">{s.title_pt}</div>
                <div className="type-meta text-neutral-dark mt-0.5 tabular-nums">
                  {s.sermon_date.split('-').reverse().join('/')}, {s.preacher_pt}, série {s.series_pt}
                  {s.verse ? ` (${s.verse})` : ''}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(s)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(s)}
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
        title="Excluir sermão?"
        description={
          deleteTarget
            ? `O sermão "${deleteTarget.title_pt}" deixará de ser exibido no portal público icenvsp.com.br.`
            : ''
        }
        confirmLabel="Excluir sermão"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

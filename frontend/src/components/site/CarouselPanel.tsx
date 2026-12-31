import { FormEvent, useState } from 'react';
import { apiRequest } from '../../api/client';
import type { SiteCarouselSlide } from '../../types';
import ConfirmDialog from '../ui/ConfirmDialog';
import MediaUploadField from './MediaUploadField';

interface CarouselPanelProps {
  slides: SiteCarouselSlide[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onFeedback: (msg: string) => void;
}

export default function CarouselPanel({
  slides,
  onReload,
  onError,
  onFeedback,
}: CarouselPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SiteCarouselSlide | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    tag_pt: '',
    title_pt: '',
    description_pt: '',
    button_text_pt: 'Saiba Mais',
    button_link: 'eventos',
    image_url: '',
    sort_order: 1,
    active: true,
  });

  function resetForm() {
    setEditingId(null);
    setForm({
      tag_pt: '',
      title_pt: '',
      description_pt: '',
      button_text_pt: 'Saiba Mais',
      button_link: 'eventos',
      image_url: '',
      sort_order: 1,
      active: true,
    });
    setFormOpen(false);
  }

  function startEdit(sl: SiteCarouselSlide) {
    setEditingId(sl.id);
    setForm({
      tag_pt: sl.tag_pt,
      title_pt: sl.title_pt,
      description_pt: sl.description_pt || '',
      button_text_pt: sl.button_text_pt,
      button_link: sl.button_link,
      image_url: sl.image_url,
      sort_order: sl.sort_order,
      active: Boolean(sl.active),
    });
    setFormOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    onError('');
    onFeedback('');
    setSaving(true);
    try {
      const path = editingId ? `/api/site/carousel/${editingId}` : '/api/site/carousel';
      const method = editingId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(form) });
      resetForm();
      onFeedback(editingId ? 'Banner atualizado.' : 'Banner adicionado ao carrossel.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao salvar banner.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    onError('');
    try {
      await apiRequest(`/api/site/carousel/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onFeedback('Banner excluído.');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao excluir banner.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-heading">Destaques da página inicial</h2>
        {!formOpen && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
          >
            Adicionar banner
          </button>
        )}
      </div>

      {formOpen && (
        <form onSubmit={submit} className="sheet-surface p-4 md:p-5 space-y-4">
          <h3 className="type-heading">
            {editingId ? 'Editar banner' : 'Novo banner do carrossel'}
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="sl-tag" className="block type-meta font-medium text-primary mb-1">
                Tema curto
              </label>
              <input
                id="sl-tag"
                required
                placeholder="Ex.: Comunidade"
                value={form.tag_pt}
                onChange={(e) => setForm({ ...form, tag_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="sl-title" className="block type-meta font-medium text-primary mb-1">
                Título principal
              </label>
              <input
                id="sl-title"
                required
                value={form.title_pt}
                onChange={(e) => setForm({ ...form, title_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="sl-btn" className="block type-meta font-medium text-primary mb-1">
                Texto da chamada
              </label>
              <input
                id="sl-btn"
                value={form.button_text_pt}
                onChange={(e) => setForm({ ...form, button_text_pt: e.target.value })}
                className="field-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sl-dest" className="block type-meta font-medium text-primary mb-1">
                  Seção destino
                </label>
                <input
                  id="sl-dest"
                  placeholder="eventos, cultos..."
                  value={form.button_link}
                  onChange={(e) => setForm({ ...form, button_link: e.target.value })}
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="sl-ord" className="block type-meta font-medium text-primary mb-1">
                  Ordem
                </label>
                <input
                  id="sl-ord"
                  type="number"
                  min={1}
                  value={form.sort_order}
                  onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 1 })}
                  className="field-input tabular-nums"
                />
              </div>
            </div>
            <div className="md:col-span-2">
              <MediaUploadField
                id="sl-img"
                label="Imagem do banner"
                required
                value={form.image_url}
                onChange={(url) => setForm((p) => ({ ...p, image_url: url }))}
                onError={onError}
                onUploaded={onFeedback}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="sl-desc" className="block type-meta font-medium text-primary mb-1">
                Descrição breve
              </label>
              <textarea
                id="sl-desc"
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
            Exibir na página inicial
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editingId ? 'Atualizar banner' : 'Salvar banner'}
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
        {slides.length === 0 ? (
          <div className="p-8 type-body text-neutral-dark text-center">
            Nenhum banner personalizado cadastrado (o site utiliza os destaques padrão).
          </div>
        ) : (
          slides.map((sl) => (
            <div key={sl.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={sl.image_url}
                  alt={sl.title_pt}
                  className="w-20 aspect-[16/10] rounded-lg object-cover bg-surface-container shrink-0"
                />
                <div className="min-w-0">
                  <div className="type-body font-semibold text-primary truncate">{sl.title_pt}</div>
                  <div className="type-meta text-neutral-dark tabular-nums">
                    {sl.tag_pt}, ordem {sl.sort_order},{' '}
                    <span className={sl.active ? 'text-emerald-800 font-medium' : 'text-neutral-dark'}>
                      {sl.active ? 'Ativo' : 'Oculto'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(sl)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant type-meta font-medium text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(sl)}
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
        title="Excluir banner?"
        description={
          deleteTarget
            ? `O banner "${deleteTarget.title_pt}" será removido do carrossel da página inicial.`
            : ''
        }
        confirmLabel="Excluir banner"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

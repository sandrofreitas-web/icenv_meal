import { FormEvent, useEffect, useState } from 'react';
import { apiRequest } from '../../api/client';
import type { MealActionItem, MealUser } from '../../types';
import FeedbackBanner from '../ui/FeedbackBanner';

interface IngestCandidate {
  title: string;
  owner_user_id: number | null;
  owner_display: string | null;
  due_date: string | null;
  status: MealActionItem['status'];
}

interface IngestResponse {
  has_text: boolean;
  sha256: string;
  original_name: string;
  message?: string;
  meeting_date: string | null;
  title: string;
  text_preview: string;
  candidates: IngestCandidate[];
}

interface EditableItem {
  key: string;
  selected: boolean;
  title: string;
  owner_user_id: number | null;
  due_date: string;
  status: MealActionItem['status'];
}

interface AtaIngestModalProps {
  open: boolean;
  leaders: MealUser[];
  onClose: () => void;
  onImported: (createdCount: number) => void;
}

export default function AtaIngestModal({
  open,
  leaders,
  onClose,
  onImported,
}: AtaIngestModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<IngestResponse | null>(null);
  const [items, setItems] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setParsing(false);
    setSaving(false);
    setError('');
    setResult(null);
    setItems([]);
  }, [open]);

  if (!open) return null;

  async function handleParse(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Selecione um arquivo PDF para analisar.');
      return;
    }
    setError('');
    setParsing(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<IngestResponse>('/api/meal/ingest-ata-pdf', {
        method: 'POST',
        body: form,
      });
      setResult(res);
      setItems(
        res.candidates.map((c, idx) => ({
          key: `cand-${idx}-${Date.now()}`,
          selected: true,
          title: c.title,
          owner_user_id: c.owner_user_id,
          due_date: c.due_date || '',
          status: c.status || 'ABERTA',
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao analisar o arquivo PDF.');
    } finally {
      setParsing(false);
    }
  }

  function updateItem(key: string, patch: Partial<EditableItem>) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function addManualRow() {
    setItems((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}-${prev.length}`,
        selected: true,
        title: '',
        owner_user_id: null,
        due_date: '',
        status: 'ABERTA',
      },
    ]);
  }

  async function handleImport() {
    const selectedItems = items.filter((i) => i.selected && i.title.trim() !== '');
    if (selectedItems.length === 0) {
      setError('Selecione ao menos um item preenchido para importar.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const res = await apiRequest<{ ok: boolean; created_count: number }>(
        '/api/action-items/bulk',
        {
          method: 'POST',
          body: JSON.stringify({
            source_sha256: result?.sha256 || undefined,
            source_name: result?.original_name || undefined,
            items: selectedItems.map((i) => ({
              title: i.title.trim(),
              owner_user_id: i.owner_user_id,
              due_date: i.due_date || null,
              status: i.status,
            })),
          }),
        }
      );
      onImported(res.created_count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao importar itens selecionados.');
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = items.filter((i) => i.selected && i.title.trim() !== '').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-primary/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ata-ingest-title"
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] sm:rounded-2xl rounded-t-2xl border border-outline-variant shadow-xl flex flex-col overflow-hidden">
        <header className="px-5 py-4 border-b border-surface-container-high flex items-center justify-between gap-3 bg-surface-container-low shrink-0">
          <div className="min-w-0">
            <h2 id="ata-ingest-title" className="type-heading">
              Importar ata de reunião (PDF)
            </h2>
            <p className="type-meta text-neutral-dark mt-0.5">
              O arquivo é lido temporariamente e descartado imediatamente após a extração.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[38px] px-3 rounded-lg border border-outline-variant bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </header>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <FeedbackBanner kind="error" message={error} />

          {!result ? (
            <form onSubmit={handleParse} className="space-y-4">
              <div>
                <label
                  htmlFor="ata-pdf-file"
                  className="block type-meta font-medium text-primary mb-1.5"
                >
                  Arquivo PDF da ata (máximo 10 MB)
                </label>
                <input
                  id="ata-pdf-file"
                  type="file"
                  accept="application/pdf"
                  required
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full type-meta text-neutral-dark file:mr-3 file:min-h-[42px] file:px-4 file:rounded-lg file:border-0 file:bg-surface-container file:text-primary file:font-semibold file:cursor-pointer"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={parsing || !file}
                  className="min-h-[44px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
                >
                  {parsing ? 'Analisando PDF...' : 'Analisar PDF'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : !result.has_text ? (
            <div className="space-y-4">
              <div className="border border-amber-200 bg-amber-50 text-amber-950 rounded-xl p-4 type-body max-w-[65ch]">
                {result.message ||
                  'Não foi possível identificar texto selecionável neste PDF.'}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setFile(null);
                  }}
                  className="min-h-[42px] px-4 rounded-lg bg-primary text-white type-meta font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                >
                  Tentar outro arquivo
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-lg border border-outline-variant text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-surface-container-low border border-surface-container-high rounded-xl px-4 py-3 space-y-0.5">
                <div className="type-body font-semibold text-primary">{result.title}</div>
                <div className="type-meta text-neutral-dark flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
                  {result.meeting_date && (
                    <span>Data identificada: {result.meeting_date.split('-').reverse().join('/')}</span>
                  )}
                  <span>Arquivo descartado: {result.original_name}</span>
                  <span>SHA-256: {result.sha256.slice(0, 12)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <h3 className="type-heading">
                  Itens sugeridos para o Kanban ({items.length})
                </h3>
                <button
                  type="button"
                  onClick={addManualRow}
                  className="min-h-[38px] px-3.5 rounded-lg border border-outline-variant bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Adicionar linha
                </button>
              </div>

              {items.length === 0 ? (
                <p className="type-body text-neutral-dark py-4">
                  Nenhum encaminhamento foi identificado automaticamente. Clique em Adicionar linha ou consulte a prévia do texto abaixo.
                </p>
              ) : (
                <div className="border border-outline-variant/80 rounded-xl divide-y divide-surface-container-high overflow-hidden">
                  {items.map((item) => (
                    <div key={item.key} className="p-3.5 space-y-2.5 bg-white">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) => updateItem(item.key, { selected: e.target.checked })}
                          aria-label={`Selecionar item ${item.title}`}
                          className="w-4 h-4 mt-3 accent-primary shrink-0"
                        />
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateItem(item.key, { title: e.target.value })}
                          placeholder="Descrição da deliberação ou encaminhamento..."
                          className="field-input"
                        />
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-3 pl-6">
                        <select
                          aria-label="Responsável"
                          value={item.owner_user_id ?? ''}
                          onChange={(e) =>
                            updateItem(item.key, {
                              owner_user_id: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="field-input"
                        >
                          <option value="">Sem responsável</option>
                          {leaders.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>

                        <input
                          type="date"
                          aria-label="Prazo"
                          value={item.due_date}
                          onChange={(e) => updateItem(item.key, { due_date: e.target.value })}
                          className="field-input tabular-nums"
                        />

                        <select
                          aria-label="Coluna inicial"
                          value={item.status}
                          onChange={(e) =>
                            updateItem(item.key, {
                              status: e.target.value as MealActionItem['status'],
                            })
                          }
                          className="field-input"
                        >
                          <option value="ABERTA">Em aberto</option>
                          <option value="EM_ANDAMENTO">Em andamento</option>
                          <option value="CONCLUIDA">Finalizado</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {result.text_preview && (
                <details className="border border-outline-variant/70 rounded-xl bg-surface-container-low/60">
                  <summary className="px-4 py-2.5 type-meta font-semibold text-primary cursor-pointer">
                    Ver prévia do texto extraído
                  </summary>
                  <pre className="px-4 pb-3 pt-1 whitespace-pre-wrap type-meta text-neutral-dark font-sans max-h-48 overflow-y-auto">
                    {result.text_preview}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>

        {result && result.has_text && (
          <footer className="px-5 py-3.5 border-t border-surface-container-high bg-surface-container-low flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setFile(null);
                setItems([]);
              }}
              className="min-h-[42px] px-4 rounded-lg border border-outline-variant bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
            >
              Enviar outro PDF
            </button>
            <button
              type="button"
              disabled={saving || selectedCount === 0}
              onClick={() => void handleImport()}
              className="min-h-[42px] px-5 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50 tabular-nums"
            >
              {saving
                ? 'Importando...'
                : `Importar ${selectedCount} ${selectedCount === 1 ? 'item' : 'itens'} no Kanban`}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}

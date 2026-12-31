import { useEffect } from 'react';

interface PdfPreviewModalProps {
  open: boolean;
  documentId: number | null;
  title: string;
  onClose: () => void;
}

export default function PdfPreviewModal({
  open,
  documentId,
  title,
  onClose,
}: PdfPreviewModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !documentId) return null;

  const inlineUrl = `/api/documents/${documentId}/download?inline=1`;
  const downloadUrl = `/api/documents/${documentId}/download`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-primary/60 backdrop-blur-[2px] p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Visualização de PDF: ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="flex-1 max-w-5xl w-full mx-auto bg-white rounded-2xl border border-outline-variant overflow-hidden flex flex-col shadow-2xl"
      >
        <div className="px-4 py-3 border-b border-surface-container-high flex flex-wrap items-center justify-between gap-2 bg-surface">
          <h2 className="type-heading truncate max-w-full sm:max-w-[60%]">{title}</h2>
          <div className="flex items-center gap-2">
            <a
              href={downloadUrl}
              className="min-h-[40px] inline-flex items-center px-3.5 rounded-lg bg-primary text-white type-meta font-semibold hover:bg-primary-container transition-colors"
            >
              Baixar PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
        <iframe
          title={title}
          src={inlineUrl}
          className="flex-1 w-full bg-surface-alt"
        />
      </div>
    </div>
  );
}

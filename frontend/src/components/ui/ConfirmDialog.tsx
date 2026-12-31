import { useEffect } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'danger' | 'warning' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const confirmStyle =
    tone === 'danger'
      ? 'bg-red-700 hover:bg-red-800 text-white'
      : tone === 'warning'
      ? 'bg-amber-700 hover:bg-amber-800 text-white'
      : 'bg-primary hover:bg-primary-container text-white';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-primary/45 backdrop-blur-[2px]"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-outline-variant rounded-2xl p-6 space-y-4 shadow-xl"
      >
        <h2 id="confirm-dialog-title" className="type-heading">
          {title}
        </h2>
        <p className="type-body text-neutral-dark max-w-[60ch]">
          {description}
        </p>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary type-body font-medium hover:bg-surface-alt transition-colors cursor-pointer disabled:opacity-50"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[44px] px-5 rounded-lg type-body font-semibold transition-colors cursor-pointer disabled:opacity-50 ${confirmStyle}`}
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

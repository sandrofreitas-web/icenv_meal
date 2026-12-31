interface FeedbackBannerProps {
  kind: 'error' | 'success' | 'warning';
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

const STYLES: Record<FeedbackBannerProps['kind'], string> = {
  error: 'bg-red-50 border-red-200 text-red-900',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  warning: 'bg-amber-50 border-amber-200 text-amber-950',
};

export default function FeedbackBanner({
  kind,
  message,
  onRetry,
  onDismiss,
}: FeedbackBannerProps) {
  if (!message) return null;

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`border rounded-xl px-4 py-3 type-body flex flex-wrap items-center justify-between gap-3 ${STYLES[kind]}`}
    >
      <span>{message}</span>
      <div className="flex items-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="type-meta font-semibold underline cursor-pointer"
          >
            Tentar novamente
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="type-meta font-medium underline cursor-pointer"
          >
            Fechar
          </button>
        )}
      </div>
    </div>
  );
}

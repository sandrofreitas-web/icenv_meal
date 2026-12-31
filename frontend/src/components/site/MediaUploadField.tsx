import { ChangeEvent, useState } from 'react';
import { apiRequest } from '../../api/client';

interface MediaUploadFieldProps {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  placeholder?: string;
  buttonLabel?: string;
  onChange: (url: string) => void;
  onError: (msg: string) => void;
  onUploaded?: (msg: string) => void;
}

export default function MediaUploadField({
  id,
  label,
  value,
  required = false,
  placeholder = 'Cole uma URL ou envie um arquivo JPG, PNG ou WebP',
  buttonLabel = 'Enviar imagem',
  onChange,
  onError,
  onUploaded,
}: MediaUploadFieldProps) {
  const [uploading, setUploading] = useState(false);

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    onError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/site/media', {
        method: 'POST',
        body: form,
      });
      onChange(res.url);
      onUploaded?.('Imagem enviada com sucesso.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha ao enviar imagem.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <div>
      <label htmlFor={id} className="block type-meta font-medium text-primary mb-1">
        {label}
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id={id}
          type="url"
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field-input flex-1"
        />
        <label className="min-h-[44px] px-4 rounded-lg bg-surface-container hover:bg-accent-light text-primary type-meta font-semibold inline-flex items-center justify-center cursor-pointer transition-colors shrink-0">
          {uploading ? 'Enviando...' : buttonLabel}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={handleFile}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}

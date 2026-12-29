import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { MealMinuteDetail, MealUser } from '../types';
import { formatMinuteForWhatsApp } from '../utils/whatsappFormatter';

export default function MinuteEditorPage({ user }: { user: MealUser }) {
  const { id } = useParams();
  const isNew = id === 'nova';
  const navigate = useNavigate();

  const [minute, setMinute] = useState<MealMinuteDetail | null>(null);
  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [meetingType, setMeetingType] = useState<'MEAL_ORDINARIA' | 'MEAL_EXTRAORDINARIA' | 'ASSEMBLEIA_GERAL'>('MEAL_ORDINARIA');
  const [accessScope, setAccessScope] = useState<'MEAL_ALL' | 'PRESBITERIO_ONLY'>('MEAL_ALL');
  const [attendeesText, setAttendeesText] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [rtdProtocol, setRtdProtocol] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isNew) return;
    apiRequest<{ minute: MealMinuteDetail }>(`/api/minutes/${id}`)
      .then((res) => {
        const m = res.minute;
        setMinute(m);
        setTitle(m.title);
        setMeetingDate(m.meeting_date);
        setMeetingType(m.meeting_type);
        setAccessScope(m.access_scope);
        setAttendeesText((m.attendees || []).join(', '));
        setBodyMarkdown(m.body_markdown);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao abrir ata.'));
  }, [id, isNew]);

  const locked = minute !== null && minute.status !== 'RASCUNHO';
  const canWrite = user.role === 'SECRETARIA' || (user.role === 'PRESBITERIO' && accessScope === 'PRESBITERIO_ONLY');

  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    const attendees = attendeesText.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      if (isNew) {
        const res = await apiRequest<{ id: number }>('/api/minutes', {
          method: 'POST',
          body: JSON.stringify({
            title,
            meeting_date: meetingDate,
            meeting_type: meetingType,
            access_scope: accessScope,
            attendees,
            body_markdown: bodyMarkdown,
          }),
        });
        navigate(`/atas/${res.id}`, { replace: true });
      } else if (minute) {
        const res = await apiRequest<{ version: number }>(`/api/minutes/${minute.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            meeting_date: meetingDate,
            attendees,
            body_markdown: bodyMarkdown,
            version: minute.version,
          }),
        });
        setMinute({ ...minute, version: res.version });
        setFeedback(`Salvo em ${new Date().toLocaleTimeString('pt-BR')}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar ata.');
    }
  }

  async function approve() {
    if (!minute) return;
    setError('');
    try {
      await apiRequest(`/api/minutes/${minute.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ version: minute.version }),
      });
      setMinute({ ...minute, status: 'APROVADA_TRAVADA' });
      setFeedback('Ata aprovada e travada contra edição.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aprovar.');
    }
  }

  async function uploadRtd(e: FormEvent) {
    e.preventDefault();
    if (!minute || !pdfFile) return;
    setError('');
    const form = new FormData();
    form.append('rtd_protocol', rtdProtocol);
    form.append('file', pdfFile);
    try {
      const res = await apiRequest<{ document_id: number }>(`/api/minutes/${minute.id}/register-rtd`, {
        method: 'POST',
        body: form,
      });
      setMinute({ ...minute, status: 'REGISTRADA_4RTD', rtd_protocol: rtdProtocol, rtd_document_id: res.document_id });
      setFeedback('Registro no 4º RTD anexado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar PDF.');
    }
  }

  async function copyWhatsApp() {
    if (!minute) return;
    const text = formatMinuteForWhatsApp({
      title,
      meeting_date: meetingDate,
      status: minute.status,
      attendees: attendeesText.split(',').map((s) => s.trim()).filter(Boolean),
      action_items: minute.action_items || [],
    });
    await navigator.clipboard.writeText(text);
    setFeedback('Resumo copiado para a área de transferência.');
  }

  return (
    <div className="space-y-4">
      <div>
        <Link
          to="/atas"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-secondary hover:text-primary mb-2"
        >
          Voltar para atas
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
            {isNew ? 'Nova Ata' : title || 'Ata'}
          </h2>
          {minute && (
            <span
              className={`text-[13px] font-semibold tabular-nums ${
                minute.status === 'REGISTRADA_4RTD'
                  ? 'text-emerald-800'
                  : minute.status === 'APROVADA_TRAVADA'
                  ? 'text-amber-800'
                  : 'text-secondary'
              }`}
            >
              {minute.status === 'REGISTRADA_4RTD'
                ? `4º RTD ${minute.rtd_protocol || ''}`
                : minute.status === 'APROVADA_TRAVADA'
                ? 'Aprovada e travada'
                : 'Rascunho'}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">
          {error}
        </div>
      )}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3 text-sm">
          {feedback}
        </div>
      )}

      <form
        onSubmit={save}
        className="bg-white border border-outline-variant rounded-xl p-4 md:p-5 space-y-4 ambient-shadow"
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label htmlFor="min-title" className="block text-xs font-medium text-primary mb-1">
              Título da ata
            </label>
            <input
              id="min-title"
              type="text"
              required
              disabled={locked || !canWrite}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 disabled:bg-surface-alt disabled:text-neutral-dark"
            />
          </div>
          <div>
            <label htmlFor="min-date" className="block text-xs font-medium text-primary mb-1">
              Data da reunião
            </label>
            <input
              id="min-date"
              type="date"
              required
              disabled={locked || !canWrite}
              value={meetingDate}
              onChange={(e) => setMeetingDate(e.target.value)}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 disabled:bg-surface-alt disabled:text-neutral-dark"
            />
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="min-type" className="block text-xs font-medium text-primary mb-1">
              Tipo de reunião
            </label>
            <select
              id="min-type"
              disabled={!isNew}
              value={meetingType}
              onChange={(e) => setMeetingType(e.target.value as MealMinuteDetail['meeting_type'])}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface disabled:bg-surface-alt disabled:text-neutral-dark"
            >
              <option value="MEAL_ORDINARIA">Reunião Ordinária da MEAL</option>
              <option value="MEAL_EXTRAORDINARIA">Reunião Extraordinária da MEAL</option>
              <option value="ASSEMBLEIA_GERAL">Assembleia Geral (4º RTD)</option>
            </select>
          </div>
          <div>
            <label htmlFor="min-scope" className="block text-xs font-medium text-primary mb-1">
              Visibilidade
            </label>
            <select
              id="min-scope"
              disabled={!isNew}
              value={accessScope}
              onChange={(e) => setAccessScope(e.target.value as MealMinuteDetail['access_scope'])}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface disabled:bg-surface-alt disabled:text-neutral-dark"
            >
              <option value="MEAL_ALL">Visível a toda a MEAL</option>
              <option value="PRESBITERIO_ONLY">Restrita ao Presbitério</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="min-attendees" className="block text-xs font-medium text-primary mb-1">
            Presentes (separados por vírgula)
          </label>
          <input
            id="min-attendees"
            type="text"
            disabled={locked || !canWrite}
            placeholder="Nome 1, Nome 2, Nome 3..."
            value={attendeesText}
            onChange={(e) => setAttendeesText(e.target.value)}
            className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 disabled:bg-surface-alt disabled:text-neutral-dark"
          />
        </div>

        <div>
          <label htmlFor="min-body" className="block text-xs font-medium text-primary mb-1">
            Texto da ata
          </label>
          <textarea
            id="min-body"
            rows={10}
            required
            disabled={locked || !canWrite}
            placeholder="Registro da reunião em texto puro..."
            value={bodyMarkdown}
            onChange={(e) => setBodyMarkdown(e.target.value)}
            className="w-full border border-outline-variant rounded-lg px-3 py-2.5 bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40 disabled:bg-surface-alt disabled:text-neutral-dark text-sm leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 pt-1">
          {!locked && canWrite && (
            <button
              type="submit"
              className="min-h-[44px] bg-primary text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              Salvar rascunho
            </button>
          )}
          {!isNew && !locked && canWrite && (
            <button
              type="button"
              onClick={approve}
              className="min-h-[44px] bg-amber-700 text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-amber-800 transition-colors cursor-pointer"
            >
              Aprovar e travar
            </button>
          )}
          {!isNew && minute && (
            <>
              <button
                type="button"
                onClick={copyWhatsApp}
                className="min-h-[44px] border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer"
              >
                Copiar resumo para WhatsApp
              </button>
              <a
                href={`/api/minutes/${minute.id}/export`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              >
                Exportar para impressão / PDF
              </a>
              {minute.rtd_document_id && (
                <a
                  href={`/api/documents/${minute.rtd_document_id}/download`}
                  className="min-h-[44px] inline-flex items-center justify-center border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-lg px-4 py-2 text-sm font-medium transition-colors"
                >
                  Baixar PDF 4º RTD
                </a>
              )}
            </>
          )}
        </div>
      </form>

      {minute && minute.status === 'APROVADA_TRAVADA' && user.role === 'SECRETARIA' && (
        <form
          onSubmit={uploadRtd}
          className="bg-white border border-outline-variant rounded-xl p-4 md:p-5 space-y-3 ambient-shadow"
        >
          <h3 className="text-sm font-semibold text-primary">Anexar registro do 4º RTD</h3>
          <div>
            <label htmlFor="rtd-protocol" className="block text-xs font-medium text-primary mb-1">
              Número do protocolo
            </label>
            <input
              id="rtd-protocol"
              type="text"
              required
              placeholder="Ex.: 2026-000123"
              value={rtdProtocol}
              onChange={(e) => setRtdProtocol(e.target.value)}
              className="w-full min-h-[44px] border border-outline-variant rounded-lg px-3 py-2 tabular-nums bg-surface focus:bg-white focus:outline-none focus:ring-2 focus:ring-secondary/40"
            />
          </div>
          <input
            type="file"
            accept="application/pdf"
            required
            onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-neutral-dark file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-accent-light file:text-primary file:font-medium file:cursor-pointer"
          />
          <button
            type="submit"
            className="min-h-[44px] w-full sm:w-auto bg-secondary text-white rounded-lg px-5 py-2 text-sm font-semibold hover:bg-primary transition-colors cursor-pointer"
          >
            Registrar PDF
          </button>
        </form>
      )}
    </div>
  );
}

import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
      <h2 className="text-xl font-semibold">{isNew ? 'Nova Ata' : title || 'Ata'}</h2>
      {error && <div className="bg-red-50 border border-red-200 text-red-800 rounded p-3 text-sm">{error}</div>}
      {feedback && <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded p-3 text-sm">{feedback}</div>}

      <form onSubmit={save} className="bg-white border border-stone-200 rounded-lg p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-3">
          <input
            type="text"
            required
            disabled={locked || !canWrite}
            placeholder="Título da ata"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="md:col-span-2 border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100"
          />
          <input
            type="date"
            required
            disabled={locked || !canWrite}
            value={meetingDate}
            onChange={(e) => setMeetingDate(e.target.value)}
            className="border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <select
            disabled={!isNew}
            value={meetingType}
            onChange={(e) => setMeetingType(e.target.value as MealMinuteDetail['meeting_type'])}
            className="border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100"
          >
            <option value="MEAL_ORDINARIA">Reunião Ordinária da MEAL</option>
            <option value="MEAL_EXTRAORDINARIA">Reunião Extraordinária da MEAL</option>
            <option value="ASSEMBLEIA_GERAL">Assembleia Geral (4º RTD)</option>
          </select>
          <select
            disabled={!isNew}
            value={accessScope}
            onChange={(e) => setAccessScope(e.target.value as MealMinuteDetail['access_scope'])}
            className="border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100"
          >
            <option value="MEAL_ALL">Visível a toda a MEAL</option>
            <option value="PRESBITERIO_ONLY">Restrita ao Presbitério</option>
          </select>
        </div>

        <input
          type="text"
          disabled={locked || !canWrite}
          placeholder="Presentes (separados por vírgula)"
          value={attendeesText}
          onChange={(e) => setAttendeesText(e.target.value)}
          className="w-full border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100"
        />

        <textarea
          rows={10}
          required
          disabled={locked || !canWrite}
          placeholder="Registro da reunião em texto puro..."
          value={bodyMarkdown}
          onChange={(e) => setBodyMarkdown(e.target.value)}
          className="w-full border border-stone-300 rounded px-3 py-2 text-sm disabled:bg-stone-100 font-mono"
        />

        <div className="flex flex-wrap gap-2">
          {!locked && canWrite && (
            <button type="submit" className="bg-stone-900 text-white rounded px-4 py-2 text-sm cursor-pointer">
              Salvar rascunho
            </button>
          )}
          {!isNew && !locked && canWrite && (
            <button type="button" onClick={approve} className="bg-amber-700 text-white rounded px-4 py-2 text-sm cursor-pointer">
              Aprovar e travar
            </button>
          )}
          {!isNew && minute && (
            <>
              <button type="button" onClick={copyWhatsApp} className="border border-stone-300 rounded px-4 py-2 text-sm cursor-pointer">
                Copiar resumo para WhatsApp
              </button>
              <a
                href={`/api/minutes/${minute.id}/export`}
                target="_blank"
                rel="noreferrer"
                className="border border-stone-300 rounded px-4 py-2 text-sm"
              >
                Exportar para impressão / PDF
              </a>
              {minute.rtd_document_id && (
                <a
                  href={`/api/documents/${minute.rtd_document_id}/download`}
                  className="border border-emerald-300 bg-emerald-50 text-emerald-900 rounded px-4 py-2 text-sm"
                >
                  Baixar PDF 4º RTD
                </a>
              )}
            </>
          )}
        </div>
      </form>

      {minute && minute.status === 'APROVADA_TRAVADA' && user.role === 'SECRETARIA' && (
        <form onSubmit={uploadRtd} className="bg-white border border-stone-200 rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold">Anexar registro do 4º RTD</h3>
          <input
            type="text"
            required
            placeholder="Número do protocolo"
            value={rtdProtocol}
            onChange={(e) => setRtdProtocol(e.target.value)}
            className="w-full border border-stone-300 rounded px-3 py-2 text-sm"
          />
          <input
            type="file"
            accept="application/pdf"
            required
            onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
            className="text-sm"
          />
          <button type="submit" className="bg-emerald-800 text-white rounded px-4 py-2 text-sm cursor-pointer">
            Registrar PDF
          </button>
        </form>
      )}
    </div>
  );
}

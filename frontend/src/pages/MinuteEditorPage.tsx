import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import PdfPreviewModal from '../components/ui/PdfPreviewModal';
import type { MealMinuteDetail, MealUser } from '../types';
import { formatMinuteForWhatsApp } from '../utils/whatsappFormatter';

type CreationMode = 'draft' | 'upload_pdf';

export default function MinuteEditorPage({ user }: { user: MealUser }) {
  const { id } = useParams();
  const isNew = id === 'nova';
  const navigate = useNavigate();

  const canManageRtd = user.role === 'ADMIN' || user.role === 'SECRETARIA';

  const [creationMode, setCreationMode] = useState<CreationMode>('draft');
  const [minute, setMinute] = useState<MealMinuteDetail | null>(null);
  const [loading, setLoading] = useState(!isNew);

  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [meetingType, setMeetingType] = useState<'MEAL_ORDINARIA' | 'MEAL_EXTRAORDINARIA' | 'ASSEMBLEIA_GERAL'>('MEAL_ORDINARIA');
  const [accessScope, setAccessScope] = useState<'MEAL_ALL' | 'PRESBITERIO_ONLY'>('MEAL_ALL');
  const [attendeesText, setAttendeesText] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');

  const [rtdProtocol, setRtdProtocol] = useState('');
  const [rtdRegisteredAt, setRtdRegisteredAt] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  const [editingMeta, setEditingMeta] = useState(false);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  function loadDetail() {
    if (isNew) return;
    setLoading(true);
    setError('');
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
        setRtdProtocol(m.rtd_protocol || '');
        setRtdRegisteredAt(m.rtd_registered_at || '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao abrir documento.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadDetail();
  }, [id, isNew]);

  const locked = minute !== null && minute.status !== 'RASCUNHO';
  const canWrite =
    user.role === 'ADMIN' ||
    user.role === 'SECRETARIA' ||
    (user.role === 'PRESBITERIO' && accessScope === 'PRESBITERIO_ONLY');

  async function saveDraft(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setBusy(true);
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
        setFeedback(`Rascunho salvo às ${new Date().toLocaleTimeString('pt-BR')}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar documento.');
    } finally {
      setBusy(false);
    }
  }

  async function importInstitutionalPdf(e: FormEvent) {
    e.preventDefault();
    if (!pdfFile) {
      setError('Selecione um arquivo PDF para importar.');
      return;
    }
    setError('');
    setFeedback('');
    setBusy(true);
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('meeting_date', meetingDate);
      form.append('meeting_type', meetingType);
      form.append('access_scope', accessScope);
      form.append('rtd_protocol', rtdProtocol);
      form.append('rtd_registered_at', rtdRegisteredAt);
      form.append('body_markdown', bodyMarkdown);
      form.append('file', pdfFile);

      const res = await apiRequest<{ id: number }>('/api/minutes/upload-institutional', {
        method: 'POST',
        body: form,
      });
      navigate(`/atas/${res.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao importar PDF institucional.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmApprove() {
    if (!minute) return;
    setError('');
    setBusy(true);
    try {
      await apiRequest(`/api/minutes/${minute.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ version: minute.version }),
      });
      setMinute({ ...minute, status: 'APROVADA_TRAVADA', version: minute.version + 1 });
      setConfirmApproveOpen(false);
      setFeedback('Documento aprovado e travado contra edição de texto.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aprovar documento.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadRtd(e: FormEvent) {
    e.preventDefault();
    if (!minute || !pdfFile) return;
    setError('');
    setBusy(true);
    const form = new FormData();
    form.append('rtd_protocol', rtdProtocol);
    if (rtdRegisteredAt) form.append('rtd_registered_at', rtdRegisteredAt);
    form.append('file', pdfFile);
    try {
      const res = await apiRequest<{ document_id: number }>(`/api/minutes/${minute.id}/register-rtd`, {
        method: 'POST',
        body: form,
      });
      setMinute({
        ...minute,
        status: 'REGISTRADA_4RTD',
        rtd_protocol: rtdProtocol,
        rtd_registered_at: rtdRegisteredAt || null,
        rtd_document_id: res.document_id,
      });
      setFeedback('Arquivo PDF registrado e vinculado com verificação SHA-256.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar PDF.');
    } finally {
      setBusy(false);
    }
  }

  async function saveMetadata(e: FormEvent) {
    e.preventDefault();
    if (!minute) return;
    setError('');
    setBusy(true);
    try {
      await apiRequest(`/api/minutes/${minute.id}/metadata`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          meeting_date: meetingDate,
          rtd_protocol: rtdProtocol || null,
          rtd_registered_at: rtdRegisteredAt || null,
        }),
      });
      setMinute({
        ...minute,
        title,
        meeting_date: meetingDate,
        rtd_protocol: rtdProtocol || null,
        rtd_registered_at: rtdRegisteredAt || null,
      });
      setEditingMeta(false);
      setFeedback('Dados de indexação atualizados.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar indexação.');
    } finally {
      setBusy(false);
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

  const statusText = minute
    ? minute.status === 'REGISTRADA_4RTD'
      ? `Registrado em PDF${minute.rtd_protocol ? ` (${minute.rtd_protocol})` : ''}`
      : minute.status === 'APROVADA_TRAVADA'
      ? 'Aprovado e travado'
      : 'Rascunho em edição'
    : undefined;

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/atas"
          className="inline-flex items-center type-meta font-semibold text-secondary hover:text-primary mb-2"
        >
          Voltar para documentos institucionais
        </Link>

        <PageHeader
          title={isNew ? 'Novo documento institucional' : title || 'Documento institucional'}
          subtitle={statusText}
          action={
            isNew && canManageRtd ? (
              <div
                role="tablist"
                aria-label="Modo de criação"
                className="grid grid-cols-2 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={creationMode === 'draft'}
                  onClick={() => setCreationMode('draft')}
                  className={`min-h-[40px] px-3.5 rounded-lg type-meta font-medium cursor-pointer transition-colors ${
                    creationMode === 'draft' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
                  }`}
                >
                  Redigir texto
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={creationMode === 'upload_pdf'}
                  onClick={() => {
                    setCreationMode('upload_pdf');
                    setMeetingType('ASSEMBLEIA_GERAL');
                  }}
                  className={`min-h-[40px] px-3.5 rounded-lg type-meta font-medium cursor-pointer transition-colors ${
                    creationMode === 'upload_pdf' ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
                  }`}
                >
                  Importar PDF
                </button>
              </div>
            ) : undefined
          }
        />
      </div>

      <FeedbackBanner kind="error" message={error} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {loading ? (
        <div className="py-12 type-body text-neutral-dark text-center">Carregando documento...</div>
      ) : isNew && creationMode === 'upload_pdf' && canManageRtd ? (
        <form onSubmit={importInstitutionalPdf} className="sheet-surface p-4 md:p-6 space-y-4">
          <h2 className="type-heading">Importar PDF institucional registrado</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label htmlFor="imp-title" className="block type-meta font-medium text-primary mb-1">
                Título oficial do documento
              </label>
              <input
                id="imp-title"
                type="text"
                required
                placeholder="Ex.: Ata de Eleição do Biênio 2026 a 2027"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="imp-date" className="block type-meta font-medium text-primary mb-1">
                Data da assembleia ou documento
              </label>
              <input
                id="imp-date"
                type="date"
                required
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="imp-type" className="block type-meta font-medium text-primary mb-1">
                Natureza
              </label>
              <select
                id="imp-type"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MealMinuteDetail['meeting_type'])}
                className="field-input"
              >
                <option value="ASSEMBLEIA_GERAL">Assembleia Geral / Estatutário</option>
                <option value="MEAL_ORDINARIA">Reunião Ordinária da MEAL</option>
                <option value="MEAL_EXTRAORDINARIA">Reunião Extraordinária da MEAL</option>
              </select>
            </div>
            <div>
              <label htmlFor="imp-scope" className="block type-meta font-medium text-primary mb-1">
                Visibilidade
              </label>
              <select
                id="imp-scope"
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value as MealMinuteDetail['access_scope'])}
                className="field-input"
              >
                <option value="MEAL_ALL">Visível a toda a MEAL</option>
                <option value="PRESBITERIO_ONLY">Restrito ao Presbitério</option>
              </select>
            </div>
            <div>
              <label htmlFor="imp-proto" className="block type-meta font-medium text-primary mb-1">
                Protocolo 4º RTD (opcional)
              </label>
              <input
                id="imp-proto"
                type="text"
                placeholder="Ex.: 2026-000123"
                value={rtdProtocol}
                onChange={(e) => setRtdProtocol(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="imp-notes" className="block type-meta font-medium text-primary mb-1">
                Resumo ou ementa (opcional)
              </label>
              <textarea
                id="imp-notes"
                rows={3}
                placeholder="Breve descrição para consulta rápida antes de abrir o PDF..."
                value={bodyMarkdown}
                onChange={(e) => setBodyMarkdown(e.target.value)}
                className="field-input"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="imp-file" className="block type-meta font-medium text-primary mb-1">
                Arquivo PDF (máximo 10 MB, armazenado fora da pasta pública)
              </label>
              <input
                id="imp-file"
                type="file"
                accept="application/pdf"
                required
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="block w-full type-meta text-neutral-dark file:mr-3 file:min-h-[40px] file:px-4 file:rounded-lg file:border-0 file:bg-surface-container file:text-primary file:font-semibold file:cursor-pointer"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] w-full sm:w-auto px-6 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Importando PDF...' : 'Registrar documento em PDF'}
          </button>
        </form>
      ) : (
        <>
          {!isNew && minute?.rtd_document_id && (
            <div className="sheet-surface p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-low">
              <div>
                <h2 className="type-heading">Arquivo oficial em PDF</h2>
                <p className="type-meta text-neutral-dark tabular-nums mt-0.5">
                  Armazenamento privado verificado por SHA-256
                  {minute.rtd_protocol ? `, protocolo ${minute.rtd_protocol}` : ''}
                  {minute.rtd_registered_at
                    ? `, registrado em ${minute.rtd_registered_at.split('-').reverse().join('/')}`
                    : ''}
                  .
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfPreviewOpen(true)}
                  className="min-h-[44px] px-4 rounded-lg bg-primary text-white type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                >
                  Visualizar PDF
                </button>
                <a
                  href={`/api/documents/${minute.rtd_document_id}/download`}
                  className="min-h-[44px] inline-flex items-center justify-center px-4 rounded-lg border border-outline-variant bg-white text-primary type-body font-medium hover:bg-surface-alt transition-colors"
                >
                  Baixar PDF
                </a>
              </div>
            </div>
          )}

          {locked && canManageRtd && minute && (
            <div className="space-y-3">
              {!editingMeta ? (
                <button
                  type="button"
                  onClick={() => setEditingMeta(true)}
                  className="min-h-[40px] px-4 rounded-lg border border-outline-variant bg-white text-primary type-meta font-medium hover:bg-surface-alt transition-colors cursor-pointer"
                >
                  Editar indexação (título, data ou protocolo)
                </button>
              ) : (
                <form onSubmit={saveMetadata} className="sheet-surface p-4 md:p-5 space-y-3">
                  <h2 className="type-heading">Atualizar indexação administrativa</h2>
                  <div className="grid gap-3 md:grid-cols-4">
                    <div className="md:col-span-2">
                      <label htmlFor="meta-title" className="block type-meta font-medium text-primary mb-1">
                        Título
                      </label>
                      <input
                        id="meta-title"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="field-input"
                      />
                    </div>
                    <div>
                      <label htmlFor="meta-date" className="block type-meta font-medium text-primary mb-1">
                        Data do documento
                      </label>
                      <input
                        id="meta-date"
                        type="date"
                        required
                        value={meetingDate}
                        onChange={(e) => setMeetingDate(e.target.value)}
                        className="field-input tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="meta-proto" className="block type-meta font-medium text-primary mb-1">
                        Protocolo 4º RTD
                      </label>
                      <input
                        id="meta-proto"
                        value={rtdProtocol}
                        onChange={(e) => setRtdProtocol(e.target.value)}
                        className="field-input tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[42px] px-4 rounded-lg bg-primary text-white type-meta font-semibold cursor-pointer"
                    >
                      Salvar indexação
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="min-h-[42px] px-3.5 rounded-lg border border-outline-variant text-primary type-meta cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {locked && minute ? (
            <article className="sheet-surface p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 pb-3 border-b border-surface-container-high type-meta text-neutral-dark tabular-nums">
                <span>Data: {meetingDate.split('-').reverse().join('/')}</span>
                <span>
                  Natureza:{' '}
                  {meetingType === 'ASSEMBLEIA_GERAL'
                    ? 'Assembleia Geral'
                    : meetingType === 'MEAL_EXTRAORDINARIA'
                    ? 'Reunião Extraordinária da MEAL'
                    : 'Reunião Ordinária da MEAL'}
                </span>
                <span>
                  Visibilidade:{' '}
                  {accessScope === 'PRESBITERIO_ONLY'
                    ? 'Restrito ao Presbitério'
                    : 'Visível a toda a MEAL'}
                </span>
              </div>

              {attendeesText.trim() !== '' && (
                <p className="type-meta text-neutral-dark max-w-[65ch]">
                  <span className="font-semibold text-primary">Presentes:</span> {attendeesText}
                </p>
              )}

              <div className="type-body text-on-surface whitespace-pre-line max-w-[65ch]">
                {bodyMarkdown}
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 pt-2 border-t border-surface-container-high">
                <button
                  type="button"
                  onClick={copyWhatsApp}
                  className="min-h-[44px] border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 type-body font-medium transition-colors cursor-pointer"
                >
                  Copiar resumo para WhatsApp
                </button>
                <a
                  href={`/api/minutes/${minute.id}/export`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] inline-flex items-center justify-center border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 type-body font-medium transition-colors"
                >
                  Versão para impressão
                </a>
              </div>
            </article>
          ) : (
            <form onSubmit={saveDraft} className="sheet-surface p-4 md:p-6 space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="md:col-span-2">
                  <label htmlFor="min-title" className="block type-meta font-medium text-primary mb-1">
                    Título do documento
                  </label>
                  <input
                    id="min-title"
                    type="text"
                    required
                    disabled={!canWrite}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="field-input"
                  />
                </div>
                <div>
                  <label htmlFor="min-date" className="block type-meta font-medium text-primary mb-1">
                    Data da reunião
                  </label>
                  <input
                    id="min-date"
                    type="date"
                    required
                    disabled={!canWrite}
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label htmlFor="min-type" className="block type-meta font-medium text-primary mb-1">
                    Natureza
                  </label>
                  <select
                    id="min-type"
                    disabled={!isNew}
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value as MealMinuteDetail['meeting_type'])}
                    className="field-input"
                  >
                    <option value="MEAL_ORDINARIA">Reunião Ordinária da MEAL</option>
                    <option value="MEAL_EXTRAORDINARIA">Reunião Extraordinária da MEAL</option>
                    <option value="ASSEMBLEIA_GERAL">Assembleia Geral (4º RTD)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="min-scope" className="block type-meta font-medium text-primary mb-1">
                    Visibilidade
                  </label>
                  <select
                    id="min-scope"
                    disabled={!isNew}
                    value={accessScope}
                    onChange={(e) => setAccessScope(e.target.value as MealMinuteDetail['access_scope'])}
                    className="field-input"
                  >
                    <option value="MEAL_ALL">Visível a toda a MEAL</option>
                    <option value="PRESBITERIO_ONLY">Restrito ao Presbitério</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="min-attendees" className="block type-meta font-medium text-primary mb-1">
                  Presentes (separados por vírgula)
                </label>
                <input
                  id="min-attendees"
                  type="text"
                  disabled={!canWrite}
                  placeholder="Nome 1, Nome 2, Nome 3..."
                  value={attendeesText}
                  onChange={(e) => setAttendeesText(e.target.value)}
                  className="field-input"
                />
              </div>

              <div>
                <label htmlFor="min-body" className="block type-meta font-medium text-primary mb-1">
                  Teor do documento
                </label>
                <textarea
                  id="min-body"
                  rows={10}
                  required
                  disabled={!canWrite}
                  placeholder="Registro completo das deliberações..."
                  value={bodyMarkdown}
                  onChange={(e) => setBodyMarkdown(e.target.value)}
                  className="field-input leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 pt-1">
                {canWrite && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] bg-primary text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Salvar rascunho
                  </button>
                )}
                {!isNew && canWrite && (
                  <button
                    type="button"
                    onClick={() => setConfirmApproveOpen(true)}
                    className="min-h-[44px] bg-amber-700 text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-amber-800 transition-colors cursor-pointer"
                  >
                    Aprovar e travar
                  </button>
                )}
                {!isNew && minute && (
                  <>
                    <button
                      type="button"
                      onClick={copyWhatsApp}
                      className="min-h-[44px] border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 type-body font-medium transition-colors cursor-pointer"
                    >
                      Copiar resumo para WhatsApp
                    </button>
                    <a
                      href={`/api/minutes/${minute.id}/export`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] inline-flex items-center justify-center border border-outline-variant bg-surface hover:bg-accent-light text-primary rounded-lg px-4 py-2 type-body font-medium transition-colors"
                    >
                      Versão para impressão
                    </a>
                  </>
                )}
              </div>
            </form>
          )}

          {minute && minute.status === 'APROVADA_TRAVADA' && canManageRtd && (
            <form onSubmit={uploadRtd} className="sheet-surface p-4 md:p-5 space-y-3">
              <h2 className="type-heading">Anexar certidão ou registro do 4º RTD</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label htmlFor="rtd-protocol" className="block type-meta font-medium text-primary mb-1">
                    Número do protocolo
                  </label>
                  <input
                    id="rtd-protocol"
                    type="text"
                    required
                    placeholder="Ex.: 2026-000123"
                    value={rtdProtocol}
                    onChange={(e) => setRtdProtocol(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="rtd-reg-date" className="block type-meta font-medium text-primary mb-1">
                    Data do registro em cartório (opcional)
                  </label>
                  <input
                    id="rtd-reg-date"
                    type="date"
                    value={rtdRegisteredAt}
                    onChange={(e) => setRtdRegisteredAt(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>
              </div>
              <input
                type="file"
                accept="application/pdf"
                required
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="block w-full type-meta text-neutral-dark file:mr-3 file:min-h-[40px] file:px-4 file:rounded-lg file:border-0 file:bg-surface-container file:text-primary file:font-semibold file:cursor-pointer"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] w-full sm:w-auto bg-secondary text-white rounded-lg px-5 py-2 type-body font-semibold hover:bg-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Enviando...' : 'Vincular PDF registrado'}
              </button>
            </form>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmApproveOpen}
        title="Aprovar e travar documento?"
        description="Após a aprovação, o texto ficará bloqueado contra alterações diretas, admitindo apenas vínculo do PDF registrado ou lavratura de documento retificador."
        confirmLabel="Aprovar e travar"
        tone="warning"
        busy={busy}
        onConfirm={confirmApprove}
        onCancel={() => setConfirmApproveOpen(false)}
      />

      <PdfPreviewModal
        open={pdfPreviewOpen}
        documentId={minute?.rtd_document_id ?? null}
        title={title || 'Documento institucional'}
        onClose={() => setPdfPreviewOpen(false)}
      />
    </div>
  );
}

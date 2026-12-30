import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type {
  SiteCarouselSlide,
  SiteMessage,
  SiteMessageStatus,
  SiteMessageSubject,
  SiteSchedule,
  SiteSermon,
} from '../types';

type SubTab = 'sermons' | 'schedules' | 'carousel' | 'messages';

const SUBJECT_LABELS: Record<SiteMessageSubject, string> = {
  info: 'Informações gerais',
  prayer: 'Pedido de oração',
  pastoral: 'Atendimento pastoral',
  admin: 'Secretaria / Administração',
  ministries: 'Ministérios',
};

const MESSAGE_STATUS_LABELS: Record<SiteMessageStatus, string> = {
  unread: 'Não lida',
  read: 'Lida',
  answered: 'Respondida',
  archived: 'Arquivada',
};

const MESSAGE_STATUS_CLASS: Record<SiteMessageStatus, string> = {
  unread: 'text-primary font-semibold',
  read: 'text-neutral-dark font-medium',
  answered: 'text-emerald-800 font-semibold',
  archived: 'text-neutral-dark/70 font-medium',
};

export default function SitePublicAdminPage() {
  const [tab, setTab] = useState<SubTab>('sermons');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [uploading, setUploading] = useState(false);

  const [sermons, setSermons] = useState<SiteSermon[]>([]);
  const [schedules, setSchedules] = useState<SiteSchedule[]>([]);
  const [slides, setSlides] = useState<SiteCarouselSlide[]>([]);
  const [messages, setMessages] = useState<SiteMessage[]>([]);
  const [msgFilter, setMsgFilter] = useState<'all' | SiteMessageStatus>('all');

  // Sermon form
  const [editingSermonId, setEditingSermonId] = useState<number | null>(null);
  const [sermonForm, setSermonForm] = useState({
    title_pt: '',
    series_pt: '',
    preacher_pt: '',
    sermon_date: new Date().toISOString().slice(0, 10),
    duration: '',
    verse: '',
    video_url: '',
    image_url: '',
  });

  // Schedule form
  const [editingScheduleId, setEditingScheduleId] = useState<number | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    day_time_pt: '',
    title_pt: '',
    description_pt: '',
    sort_order: 1,
    active: true,
  });

  // Carousel form
  const [editingSlideId, setEditingSlideId] = useState<number | null>(null);
  const [slideForm, setSlideForm] = useState({
    tag_pt: '',
    title_pt: '',
    description_pt: '',
    button_text_pt: 'Saiba Mais',
    button_link: 'eventos',
    image_url: '',
    sort_order: 1,
    active: true,
  });

  async function loadAll() {
    setError('');
    try {
      const [s, sch, c, m] = await Promise.all([
        apiRequest<{ sermons: SiteSermon[] }>('/api/site/sermons'),
        apiRequest<{ schedules: SiteSchedule[] }>('/api/site/schedules'),
        apiRequest<{ slides: SiteCarouselSlide[] }>('/api/site/carousel'),
        apiRequest<{ messages: SiteMessage[] }>('/api/site/messages'),
      ]);
      setSermons(s.sermons);
      setSchedules(sch.schedules);
      setSlides(c.slides);
      setMessages(m.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados do site público.');
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function uploadImageFile(file: File, onUrl: (url: string) => void) {
    setUploading(true);
    setError('');
    setFeedback('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/site/media', {
        method: 'POST',
        body: form,
      });
      onUrl(res.url);
      setFeedback('Imagem enviada com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar imagem.');
    } finally {
      setUploading(false);
    }
  }

  // ==================== SERMONS ====================
  function resetSermonForm() {
    setEditingSermonId(null);
    setSermonForm({
      title_pt: '',
      series_pt: '',
      preacher_pt: '',
      sermon_date: new Date().toISOString().slice(0, 10),
      duration: '',
      verse: '',
      video_url: '',
      image_url: '',
    });
  }

  async function submitSermon(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const path = editingSermonId ? `/api/site/sermons/${editingSermonId}` : '/api/site/sermons';
      const method = editingSermonId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(sermonForm) });
      resetSermonForm();
      setFeedback('Sermão salvo.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar sermão.');
    }
  }

  async function removeSermon(id: number) {
    setError('');
    try {
      await apiRequest(`/api/site/sermons/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir sermão.');
    }
  }

  // ==================== SCHEDULES ====================
  function resetScheduleForm() {
    setEditingScheduleId(null);
    setScheduleForm({ day_time_pt: '', title_pt: '', description_pt: '', sort_order: 1, active: true });
  }

  async function submitSchedule(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const path = editingScheduleId ? `/api/site/schedules/${editingScheduleId}` : '/api/site/schedules';
      const method = editingScheduleId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(scheduleForm) });
      resetScheduleForm();
      setFeedback('Programação salva.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar programação.');
    }
  }

  async function removeSchedule(id: number) {
    setError('');
    try {
      await apiRequest(`/api/site/schedules/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir horário.');
    }
  }

  // ==================== CAROUSEL ====================
  function resetSlideForm() {
    setEditingSlideId(null);
    setSlideForm({
      tag_pt: '',
      title_pt: '',
      description_pt: '',
      button_text_pt: 'Saiba Mais',
      button_link: 'eventos',
      image_url: '',
      sort_order: 1,
      active: true,
    });
  }

  async function submitSlide(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const path = editingSlideId ? `/api/site/carousel/${editingSlideId}` : '/api/site/carousel';
      const method = editingSlideId ? 'PUT' : 'POST';
      await apiRequest(path, { method, body: JSON.stringify(slideForm) });
      resetSlideForm();
      setFeedback('Banner salvo.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar banner.');
    }
  }

  async function removeSlide(id: number) {
    setError('');
    try {
      await apiRequest(`/api/site/carousel/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir banner.');
    }
  }

  // ==================== MESSAGES ====================
  async function updateMsgStatus(msg: SiteMessage, status: SiteMessageStatus) {
    setError('');
    try {
      await apiRequest(`/api/site/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar mensagem.');
    }
  }

  async function removeMessage(id: number) {
    setError('');
    try {
      await apiRequest(`/api/site/messages/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir mensagem.');
    }
  }

  const unreadCount = messages.filter((m) => m.status === 'unread').length;
  const visibleMessages = msgFilter === 'all' ? messages : messages.filter((m) => m.status === msgFilter);

  return (
    <div className="space-y-5">
      {/* Cabeçalho estilo Painel Administrativo */}
      <div className="bg-white border border-outline-variant rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ambient-shadow">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-2xl md:text-3xl font-bold text-primary leading-tight">
              Painel do Site Público
            </h2>
            <p className="text-[13px] text-neutral-dark mt-0.5">
              Conteúdo exibido em icenvsp.com.br. Eventos públicos são gerenciados em{' '}
              <Link to="/agenda" className="text-secondary underline font-medium">
                Agenda
              </Link>
              .
            </p>
          </div>
        </div>

        <a
          href="https://icenvsp.com.br"
          target="_blank"
          rel="noreferrer"
          className="min-h-[42px] inline-flex items-center justify-center px-4 rounded-lg border border-outline-variant bg-surface text-primary text-[13px] font-semibold hover:bg-accent-light transition-colors shrink-0"
        >
          Abrir icenvsp.com.br
        </a>
      </div>

      {/* Abas segmentadas */}
      <div className="grid grid-cols-2 sm:flex bg-surface-container p-1 rounded-xl border border-outline-variant/70 gap-1">
        {(
          [
            { id: 'sermons', label: `Sermões (${sermons.length})` },
            { id: 'schedules', label: `Cultos (${schedules.length})` },
            { id: 'carousel', label: `Carrossel (${slides.length})` },
            { id: 'messages', label: unreadCount > 0 ? `Mensagens (${unreadCount} novas)` : `Mensagens (${messages.length})` },
          ] as Array<{ id: SubTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[42px] px-4 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
              tab === item.id ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-3 text-sm">{error}</div>
      )}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3 text-sm">
          {feedback}
        </div>
      )}

      {/* ==================== SERMOES ==================== */}
      {tab === 'sermons' && (
        <div className="space-y-4">
          <form onSubmit={submitSermon} className="bg-white border border-outline-variant rounded-xl p-4 md:p-5 space-y-3 ambient-shadow">
            <h3 className="text-sm font-semibold text-primary">
              {editingSermonId ? 'Editar sermão' : 'Publicar novo sermão'}
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                placeholder="Título do sermão"
                value={sermonForm.title_pt}
                onChange={(e) => setSermonForm({ ...sermonForm, title_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                required
                placeholder="Série"
                value={sermonForm.series_pt}
                onChange={(e) => setSermonForm({ ...sermonForm, series_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                required
                placeholder="Pregador"
                value={sermonForm.preacher_pt}
                onChange={(e) => setSermonForm({ ...sermonForm, preacher_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                required
                type="date"
                value={sermonForm.sermon_date}
                onChange={(e) => setSermonForm({ ...sermonForm, sermon_date: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface tabular-nums"
              />
              <input
                placeholder="Referência bíblica (ex.: 2 Timóteo 3:16)"
                value={sermonForm.verse}
                onChange={(e) => setSermonForm({ ...sermonForm, verse: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                placeholder="Duração (ex.: 42 min)"
                value={sermonForm.duration}
                onChange={(e) => setSermonForm({ ...sermonForm, duration: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                placeholder="URL do vídeo (YouTube)"
                value={sermonForm.video_url}
                onChange={(e) => setSermonForm({ ...sermonForm, video_url: e.target.value })}
                className="md:col-span-2 min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <div className="md:col-span-2 flex flex-col sm:flex-row gap-2">
                <input
                  placeholder="URL da imagem de capa"
                  value={sermonForm.image_url}
                  onChange={(e) => setSermonForm({ ...sermonForm, image_url: e.target.value })}
                  className="flex-1 min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
                />
                <label className="min-h-[44px] px-4 rounded-lg bg-accent-light text-primary text-[13px] font-medium inline-flex items-center justify-center cursor-pointer shrink-0">
                  {uploading ? 'Enviando...' : 'Enviar capa'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadImageFile(f, (url) => setSermonForm((p) => ({ ...p, image_url: url })));
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="min-h-[44px] px-5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-container cursor-pointer">
                {editingSermonId ? 'Atualizar sermão' : 'Salvar sermão'}
              </button>
              {editingSermonId && (
                <button
                  type="button"
                  onClick={resetSermonForm}
                  className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary text-sm cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>
          </form>

          <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
            {sermons.length === 0 ? (
              <div className="p-8 text-sm text-neutral-dark text-center">Nenhum sermão cadastrado.</div>
            ) : (
              sermons.map((s) => (
                <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-primary">{s.title_pt}</div>
                    <div className="text-[13px] text-neutral-dark mt-0.5 tabular-nums">
                      {s.sermon_date.split('-').reverse().join('/')}, {s.preacher_pt}, {s.series_pt}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setEditingSermonId(s.id);
                        setSermonForm({
                          title_pt: s.title_pt,
                          series_pt: s.series_pt,
                          preacher_pt: s.preacher_pt,
                          sermon_date: s.sermon_date,
                          duration: s.duration || '',
                          verse: s.verse || '',
                          video_url: s.video_url || '',
                          image_url: s.image_url || '',
                        });
                      }}
                      className="min-h-[38px] px-3 rounded-lg border border-outline-variant text-[13px] font-medium text-primary cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => removeSermon(s.id)}
                      className="min-h-[38px] px-3 rounded-lg text-[13px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== CULTOS / AGENDA SEMANAL ==================== */}
      {tab === 'schedules' && (
        <div className="space-y-4">
          <form onSubmit={submitSchedule} className="bg-white border border-outline-variant rounded-xl p-4 md:p-5 space-y-3 ambient-shadow">
            <h3 className="text-sm font-semibold text-primary">
              {editingScheduleId ? 'Editar horário de culto' : 'Adicionar horário semanal'}
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              <input
                required
                placeholder="Dia e hora (ex.: Domingo, 18h00)"
                value={scheduleForm.day_time_pt}
                onChange={(e) => setScheduleForm({ ...scheduleForm, day_time_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                required
                placeholder="Título do culto"
                value={scheduleForm.title_pt}
                onChange={(e) => setScheduleForm({ ...scheduleForm, title_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                type="number"
                min={1}
                placeholder="Ordem"
                value={scheduleForm.sort_order}
                onChange={(e) => setScheduleForm({ ...scheduleForm, sort_order: Number(e.target.value) || 1 })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface tabular-nums"
              />
              <textarea
                rows={2}
                placeholder="Descrição breve"
                value={scheduleForm.description_pt}
                onChange={(e) => setScheduleForm({ ...scheduleForm, description_pt: e.target.value })}
                className="md:col-span-3 border border-outline-variant rounded-lg px-3 py-2 bg-surface"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] text-primary">
              <input
                type="checkbox"
                checked={scheduleForm.active}
                onChange={(e) => setScheduleForm({ ...scheduleForm, active: e.target.checked })}
              />
              Ativo no site público
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="min-h-[44px] px-5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-container cursor-pointer">
                {editingScheduleId ? 'Atualizar horário' : 'Salvar horário'}
              </button>
              {editingScheduleId && (
                <button
                  type="button"
                  onClick={resetScheduleForm}
                  className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary text-sm cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>
          </form>

          <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
            {schedules.length === 0 ? (
              <div className="p-8 text-sm text-neutral-dark text-center">Nenhum horário semanal cadastrado.</div>
            ) : (
              schedules.map((sch) => (
                <div key={sch.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-primary">
                      {sch.title_pt}{' '}
                      <span className={`text-[13px] font-medium ml-1 ${sch.active ? 'text-emerald-800' : 'text-neutral-dark'}`}>
                        {sch.active ? 'Ativo' : 'Oculto'}
                      </span>
                    </div>
                    <div className="text-[13px] text-neutral-dark mt-0.5 tabular-nums">
                      {sch.day_time_pt}, ordem {sch.sort_order}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setEditingScheduleId(sch.id);
                        setScheduleForm({
                          day_time_pt: sch.day_time_pt,
                          title_pt: sch.title_pt,
                          description_pt: sch.description_pt || '',
                          sort_order: sch.sort_order,
                          active: Boolean(sch.active),
                        });
                      }}
                      className="min-h-[38px] px-3 rounded-lg border border-outline-variant text-[13px] font-medium text-primary cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => removeSchedule(sch.id)}
                      className="min-h-[38px] px-3 rounded-lg text-[13px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== CARROSSEL HOME ==================== */}
      {tab === 'carousel' && (
        <div className="space-y-4">
          <form onSubmit={submitSlide} className="bg-white border border-outline-variant rounded-xl p-4 md:p-5 space-y-3 ambient-shadow">
            <h3 className="text-sm font-semibold text-primary">
              {editingSlideId ? 'Editar banner do carrossel' : 'Adicionar banner do carrossel'}
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                placeholder="Rótulo (ex.: Bem-vindo)"
                value={slideForm.tag_pt}
                onChange={(e) => setSlideForm({ ...slideForm, tag_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                required
                placeholder="Título principal"
                value={slideForm.title_pt}
                onChange={(e) => setSlideForm({ ...slideForm, title_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                placeholder="Texto do botão"
                value={slideForm.button_text_pt}
                onChange={(e) => setSlideForm({ ...slideForm, button_text_pt: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <input
                placeholder="Destino (ex.: eventos, sermoes, sobre)"
                value={slideForm.button_link}
                onChange={(e) => setSlideForm({ ...slideForm, button_link: e.target.value })}
                className="min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
              />
              <div className="md:col-span-2 flex flex-col sm:flex-row gap-2">
                <input
                  required
                  placeholder="URL da imagem do banner"
                  value={slideForm.image_url}
                  onChange={(e) => setSlideForm({ ...slideForm, image_url: e.target.value })}
                  className="flex-1 min-h-[44px] border border-outline-variant rounded-lg px-3 bg-surface"
                />
                <label className="min-h-[44px] px-4 rounded-lg bg-accent-light text-primary text-[13px] font-medium inline-flex items-center justify-center cursor-pointer shrink-0">
                  {uploading ? 'Enviando...' : 'Enviar imagem'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadImageFile(f, (url) => setSlideForm((p) => ({ ...p, image_url: url })));
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                placeholder="Descrição breve"
                value={slideForm.description_pt}
                onChange={(e) => setSlideForm({ ...slideForm, description_pt: e.target.value })}
                className="md:col-span-2 border border-outline-variant rounded-lg px-3 py-2 bg-surface"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] text-primary">
              <input
                type="checkbox"
                checked={slideForm.active}
                onChange={(e) => setSlideForm({ ...slideForm, active: e.target.checked })}
              />
              Ativo na página inicial
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="min-h-[44px] px-5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary-container cursor-pointer">
                {editingSlideId ? 'Atualizar banner' : 'Salvar banner'}
              </button>
              {editingSlideId && (
                <button
                  type="button"
                  onClick={resetSlideForm}
                  className="min-h-[44px] px-4 rounded-lg border border-outline-variant text-primary text-sm cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>
          </form>

          <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
            {slides.length === 0 ? (
              <div className="p-8 text-sm text-neutral-dark text-center">Nenhum banner cadastrado.</div>
            ) : (
              slides.map((sl) => (
                <div key={sl.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={sl.image_url}
                      alt={sl.title_pt}
                      className="w-16 h-11 rounded-lg object-cover bg-surface-container shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-primary truncate">{sl.title_pt}</div>
                      <div className="text-[13px] text-neutral-dark">
                        {sl.tag_pt}, {sl.active ? 'Ativo' : 'Oculto'}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setEditingSlideId(sl.id);
                        setSlideForm({
                          tag_pt: sl.tag_pt,
                          title_pt: sl.title_pt,
                          description_pt: sl.description_pt || '',
                          button_text_pt: sl.button_text_pt,
                          button_link: sl.button_link,
                          image_url: sl.image_url,
                          sort_order: sl.sort_order,
                          active: Boolean(sl.active),
                        });
                      }}
                      className="min-h-[38px] px-3 rounded-lg border border-outline-variant text-[13px] font-medium text-primary cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => removeSlide(sl.id)}
                      className="min-h-[38px] px-3 rounded-lg text-[13px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== MENSAGENS ==================== */}
      {tab === 'messages' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'unread', label: 'Não lidas' },
                { id: 'read', label: 'Lidas' },
                { id: 'answered', label: 'Respondidas' },
                { id: 'archived', label: 'Arquivadas' },
              ] as Array<{ id: 'all' | SiteMessageStatus; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMsgFilter(f.id)}
                className={`min-h-[38px] px-3 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors ${
                  msgFilter === f.id
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-primary border-outline-variant hover:bg-surface-container-low'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-outline-variant rounded-xl divide-y divide-surface-container-high overflow-hidden ambient-shadow">
            {visibleMessages.length === 0 ? (
              <div className="p-8 text-sm text-neutral-dark text-center">Nenhuma mensagem encontrada.</div>
            ) : (
              visibleMessages.map((msg) => (
                <div key={msg.id} className="p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-primary">
                        {msg.name}{' '}
                        <span className={`text-[13px] ml-2 ${MESSAGE_STATUS_CLASS[msg.status]}`}>
                          {MESSAGE_STATUS_LABELS[msg.status]}
                        </span>
                      </div>
                      <div className="text-[13px] text-neutral-dark tabular-nums break-all">
                        {msg.email}
                        {msg.phone ? `, ${msg.phone}` : ''}, {SUBJECT_LABELS[msg.subject]}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Status da mensagem de ${msg.name}`}
                        value={msg.status}
                        onChange={(e) => updateMsgStatus(msg, e.target.value as SiteMessageStatus)}
                        className="min-h-[38px] border border-outline-variant rounded-lg px-2.5 text-[13px] bg-surface"
                      >
                        <option value="unread">Não lida</option>
                        <option value="read">Lida</option>
                        <option value="answered">Respondida</option>
                        <option value="archived">Arquivada</option>
                      </select>
                      <button
                        onClick={() => removeMessage(msg.id)}
                        className="min-h-[38px] px-2.5 rounded-lg text-[13px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-on-surface leading-relaxed whitespace-pre-line">{msg.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

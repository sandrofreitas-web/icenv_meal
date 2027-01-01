import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import CarouselPanel from '../components/site/CarouselPanel';
import MessagesPanel from '../components/site/MessagesPanel';
import SchedulesPanel from '../components/site/SchedulesPanel';
import SermonsPanel from '../components/site/SermonsPanel';
import FeedbackBanner from '../components/ui/FeedbackBanner';
import PageHeader from '../components/ui/PageHeader';
import type {
  SiteCarouselSlide,
  SiteMessage,
  SiteSchedule,
  SiteSermon,
} from '../types';

type SubTab = 'sermons' | 'schedules' | 'carousel' | 'messages';
const VALID_TABS: SubTab[] = ['sermons', 'schedules', 'carousel', 'messages'];

export default function SitePublicAdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get('tab') as SubTab | null;
  const initialTab: SubTab =
    initialParam && VALID_TABS.includes(initialParam) ? initialParam : 'sermons';
  const [tab, setTab] = useState<SubTab>(initialTab);

  useEffect(() => {
    const param = searchParams.get('tab') as SubTab | null;
    if (param && VALID_TABS.includes(param) && param !== tab) {
      setTab(param);
    }
  }, [searchParams, tab]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [sermons, setSermons] = useState<SiteSermon[]>([]);
  const [schedules, setSchedules] = useState<SiteSchedule[]>([]);
  const [slides, setSlides] = useState<SiteCarouselSlide[]>([]);
  const [messages, setMessages] = useState<SiteMessage[]>([]);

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
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const unreadCount = messages.filter((m) => m.status === 'unread').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Site Público"
        subtitle={
          <>
            Conteúdo publicado em icenvsp.com.br. Eventos públicos são gerenciados na{' '}
            <Link to="/agenda" className="text-secondary underline font-medium hover:text-primary">
              Agenda
            </Link>
            .
          </>
        }
        action={
          <a
            href="https://icenvsp.com.br"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] inline-flex items-center justify-center px-4 rounded-lg border border-outline-variant bg-white text-primary type-meta font-semibold hover:bg-surface-alt transition-colors"
          >
            Abrir icenvsp.com.br
          </a>
        }
      />

      <div
        role="tablist"
        aria-label="Áreas do site público"
        className="grid grid-cols-2 sm:inline-flex bg-surface-container p-1 rounded-xl border border-outline-variant/60 gap-1"
      >
        {(
          [
            { id: 'sermons', label: `Sermões (${sermons.length})` },
            { id: 'schedules', label: `Cultos (${schedules.length})` },
            { id: 'carousel', label: `Carrossel (${slides.length})` },
            {
              id: 'messages',
              label:
                unreadCount > 0
                  ? `Mensagens (${unreadCount} novas)`
                  : `Mensagens (${messages.length})`,
            },
          ] as Array<{ id: SubTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setSearchParams({ tab: item.id }, { replace: true });
              setFeedback('');
            }}
            className={`min-h-[42px] px-4 rounded-lg type-meta font-medium transition-colors cursor-pointer tabular-nums ${
              tab === item.id ? 'bg-primary text-white' : 'text-primary hover:bg-white/60'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <FeedbackBanner kind="error" message={error} onRetry={loadAll} />
      <FeedbackBanner kind="success" message={feedback} onDismiss={() => setFeedback('')} />

      {loading ? (
        <div className="py-12 text-center type-body text-neutral-dark">
          Carregando conteúdo do site público...
        </div>
      ) : (
        <>
          {tab === 'sermons' && (
            <SermonsPanel
              sermons={sermons}
              onReload={loadAll}
              onError={setError}
              onFeedback={setFeedback}
            />
          )}
          {tab === 'schedules' && (
            <SchedulesPanel
              schedules={schedules}
              onReload={loadAll}
              onError={setError}
              onFeedback={setFeedback}
            />
          )}
          {tab === 'carousel' && (
            <CarouselPanel
              slides={slides}
              onReload={loadAll}
              onError={setError}
              onFeedback={setFeedback}
            />
          )}
          {tab === 'messages' && (
            <MessagesPanel
              messages={messages}
              onReload={loadAll}
              onError={setError}
              onFeedback={setFeedback}
            />
          )}
        </>
      )}
    </div>
  );
}

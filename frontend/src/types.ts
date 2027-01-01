export type MealRole = 'ADMIN' | 'SECRETARIA' | 'PRESBITERIO' | 'MEMBRO_MEAL' | 'TESOUREIRO';

export interface MealUser {
  id: number;
  name: string;
  email: string;
  role: MealRole;
  active?: number;
  mandate_end?: string | null;
}

export interface MealEvent {
  id: number;
  title: string;
  description_public: string | null;
  notes_internal: string | null;
  starts_at: string;
  ends_at: string;
  location_label: string | null;
  image_url?: string | null;
  category?: 'proximos' | 'conferencias' | 'ministerios';
  visibility: 'MEAL_INTERNAL' | 'PUBLIC';
  status: 'AGENDADO' | 'CANCELADO';
  created_by: number;
}

export interface SiteSermon {
  id: number;
  title_pt: string;
  title_en: string | null;
  series_pt: string;
  series_en: string | null;
  preacher_pt: string;
  preacher_en: string | null;
  sermon_date: string;
  theme_pt: string | null;
  theme_en: string | null;
  duration: string | null;
  video_url: string | null;
  image_url: string | null;
  verse: string | null;
}

export interface SiteSchedule {
  id: number;
  day_time_pt: string;
  day_time_en: string | null;
  title_pt: string;
  title_en: string | null;
  description_pt: string | null;
  description_en: string | null;
  sort_order: number;
  active: number;
}

export interface SiteCarouselSlide {
  id: number;
  tag_pt: string;
  tag_en: string | null;
  title_pt: string;
  title_en: string | null;
  description_pt: string | null;
  description_en: string | null;
  button_text_pt: string;
  button_text_en: string | null;
  button_link: string;
  image_url: string;
  sort_order: number;
  active: number;
}

export type SiteMessageSubject = 'info' | 'prayer' | 'pastoral' | 'admin' | 'ministries';
export type SiteMessageStatus = 'unread' | 'read' | 'answered' | 'archived';

export interface SiteMessage {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  subject: SiteMessageSubject;
  message: string;
  status: SiteMessageStatus;
  notes: string | null;
  created_at: string;
}

export interface MealMinuteSummary {
  id: number;
  meeting_type: 'MEAL_ORDINARIA' | 'MEAL_EXTRAORDINARIA' | 'ASSEMBLEIA_GERAL';
  access_scope: 'MEAL_ALL' | 'PRESBITERIO_ONLY';
  meeting_date: string;
  title: string;
  status: 'RASCUNHO' | 'APROVADA_TRAVADA' | 'REGISTRADA_4RTD';
  rtd_protocol: string | null;
  rtd_registered_at: string | null;
  rtd_document_id: number | null;
  version: number;
}

export interface MealActionItem {
  id: number;
  minute_id: number | null;
  event_id: number | null;
  title: string;
  owner_user_id: number | null;
  owner_display: string | null;
  owner_label: string | null;
  due_date: string | null;
  status: 'ABERTA' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'CANCELADA';
}

export interface MealMinuteDetail extends MealMinuteSummary {
  attendees: string[];
  quorum_count: number | null;
  quorum_met: number | null;
  body_markdown: string;
  amends_minute_id: number | null;
  action_items: MealActionItem[];
}

export interface MealDashboardSummary {
  today_sp: string;
  action_items: {
    total_open_count: number;
    my_open_count: number;
    overdue_count: number;
    open_items: MealActionItem[];
  };
  events: {
    upcoming_count: number;
    upcoming: MealEvent[];
  };
  minutes: {
    total_count: number;
    draft_count: number;
    recent: MealMinuteSummary[];
  };
  kb: {
    total_articles: number;
    folders_count: number;
  };
  admin: {
    unread_messages_count: number;
    sermons_count: number;
    active_slides_count: number;
    public_upcoming_events_count: number;
    active_leaders_count: number;
  } | null;
}

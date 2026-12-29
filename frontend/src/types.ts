export type MealRole = 'SECRETARIA' | 'PRESBITERIO' | 'MEMBRO_MEAL' | 'TESOUREIRO';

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
  visibility: 'MEAL_INTERNAL' | 'PUBLIC';
  status: 'AGENDADO' | 'CANCELADO';
  created_by: number;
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

// Formatador client-side no padrao institucional ICENV (.agents/clients/icenv.md §5).

export interface MinuteSummaryInput {
  title: string;
  meeting_date: string;
  status: string;
  attendees: string[];
  action_items: Array<{ title: string; owner_display?: string | null; due_date?: string | null; status: string }>;
}

export function formatMinuteForWhatsApp(m: MinuteSummaryInput): string {
  const dateFmt = m.meeting_date.split('-').reverse().join('/');
  const openItems = m.action_items.filter((a) => a.status !== 'CANCELADA' && a.status !== 'CONCLUIDA');

  const lines: string[] = [
    `*ICENV — Resumo de Reunião (${dateFmt})*`,
    `*${m.title}*`,
    `Status: ${m.status === 'APROVADA_TRAVADA' ? 'Aprovada e travada' : m.status === 'REGISTRADA_4RTD' ? 'Registrada no 4º RTD' : 'Rascunho'}`,
  ];

  if (m.attendees.length > 0) {
    lines.push('', `*Presentes (${m.attendees.length}):* ${m.attendees.join(', ')}`);
  }

  if (openItems.length > 0) {
    lines.push('', '*Encaminhamentos pendentes:*');
    for (const item of openItems) {
      const owner = item.owner_display ? ` (${item.owner_display})` : '';
      const due = item.due_date ? ` — prazo ${item.due_date.split('-').reverse().join('/')}` : '';
      lines.push(`• ${item.title}${owner}${due}`);
    }
  } else {
    lines.push('', 'Sem encaminhamentos pendentes registrados.');
  }

  lines.push('', '_Consulte o registro completo em https://meal.icenvsp.com.br_');
  return lines.join('\n');
}

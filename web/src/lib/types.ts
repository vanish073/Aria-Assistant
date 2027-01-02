export type EmailStatus = 'pending' | 'triaged' | 'archived' | 'actioned';
export type Label = 'urgent' | 'action' | 'meeting' | 'info' | 'newsletter' | 'spam';

export type Email = {
  id: string;
  from_address: string | null;
  from_name: string | null;
  subject: string | null;
  snippet: string | null;
  received_at: string;
  triage_label: Label;
  triage_priority: number;
  triage_summary: string | null;
  triage_actions: string[] | null;
  priority_reasons: string[] | null;
  deadline: string | null;
  status: EmailStatus;
};
export type EmailDetail = Email & {
  gmail_thread_id: string | null;
  detail_summary: string | null;
  signals: { userMarked?: boolean } | null;
  text: string;
  key_line: string | null;
};

export type Task = {
  id: string;
  kind: 'email' | 'promise' | 'chase';
  title: string;
  person: string;
  detail: string;
  due: string | null;
  minutes: number;
  status?: EmailStatus;
};
export type PlacedTask = Task & { start: string; end: string };
export type Meeting = { id: string; title: string; start: string; end: string };
export type Fit = {
  available: number;
  used: number;
  items: Task[];
  inMeeting: { title: string; until: string } | null;
  cutShortBy: { title: string; start: string } | null;
};
export type Plan = {
  isToday: boolean;
  workStart: string;
  workEnd: string;
  meetings: Meeting[];
  allDay: string[];
  tasks: PlacedTask[];
  later: Task[];
  fit: Fit | null;
};

export type Promised = {
  id: string;
  direction: 'mine' | 'theirs';
  person_name: string | null;
  person_address: string;
  quote: string;
  due: string | null;
  made_at: string;
  gmail_thread_id: string | null;
  moved_on: boolean;
};

export type CalendarEvent = {
  id: string;
  title: string;
  location: string | null;
  start_time: string;
  end_time: string;
  attendees: { email?: string }[] | null;
  google_meet_link: string | null;
  status: string;
  ai_scheduled: boolean;
};

export type Scope = 'sender' | 'domain' | 'label';
export type Direction = 'more' | 'less';
export type Rule = { scope: Scope; value: string; points: number; matches: number };
export type RulePreview = { points: number; previous: number; changes: { id: string; subject: string | null; from: number; to: number }[] };

export type Overview = {
  emails: Record<'total' | 'triaged' | 'pending' | Label, string>;
  calendar: { ai_scheduled: string };
  tokens: { total_tokens: string; avg_latency_ms: number };
};
export type AuditEntry = { id: string; action: string; created_at: string };
export type Job = { id: string; job_type: string; status: string; started_at: string | null; duration_ms: number | null; error_message: string | null };
export type User = { name: string | null; email: string };

export type ChatAction = { label: string } & (
  | { type: 'schedule'; title?: string; attendees?: string[]; duration?: number }
  | { type: 'draft-reply'; subject: string; body: string }
  | { type: 'archive' | 'urgent'; ids: string[] }
);
/** One thing the agent looked up while answering */
export type AgentStep = { label: string; detail?: string };
export type ChatReply = { reply: string; actions?: ChatAction[]; tokensUsed?: number; steps?: AgentStep[] };

export type Lang = "id" | "en";
export type PlanCode = "per_acara" | "starter" | "pro" | "enterprise";
export type EventStatus = "draft" | "live" | "paused" | "ended";

export type EventRow = {
  id: string;
  title: string;
  kind: string;
  speaker_name: string;
  source_lang: Lang;
  target_lang: Lang | null;
  code: string;
  status: EventStatus;
  started_at: string | null;
  running_since: string | null;
  active_seconds: number;
  last_activity_at: string | null;
  ended_at: string | null;
  end_reason: "operator" | "idle" | "abandoned" | null;
  created_at: string;
};
export const EVENT_COLUMNS =
  "id,title,kind,speaker_name,source_lang,target_lang,code,status,started_at,running_since,active_seconds,last_activity_at,ended_at,end_reason,created_at";

export type SegmentRow = {
  seq: number;
  source_text: string;
  target_text: string | null;
  start_ms: number;
  end_ms: number;
  created_at: string;
};

export type PlanLimits = {
  plan: PlanCode;
  label: string;
  seconds_quota: number | null;
  max_events: number | null;
  max_viewers: number | null;
  can_translate: boolean;
  can_overlay: boolean;
  can_glossary: boolean;
  can_summarize: boolean;
};

export type Question = {
  id: number;
  name: string | null;
  body: string;
  lang: Lang;
  answered: boolean;
  created_at: string;
};

export const LANG_NAME: Record<Lang, string> = { id: "Bahasa Indonesia", en: "English" };
export const LANG_SHORT: Record<Lang, string> = { id: "ID", en: "EN" };
export const KIND_NAME: Record<string, string> = {
  pidato: "Pidato",
  presentasi: "Presentasi",
  seminar: "Seminar",
  konferensi: "Konferensi",
  lainnya: "Lainnya",
};

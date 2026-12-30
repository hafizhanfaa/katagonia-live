import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error("Tes hanya boleh jalan ke Supabase lokal.");
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);
export const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);

export async function user(plan: string | null = "pro") {
  const email = `tes-${randomUUID()}@example.test`;
  const password = `Aa1-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Tes" } });
  if (error) throw error;
  const db = anon();
  const login = await db.auth.signInWithPassword({ email, password });
  if (login.error) throw login.error;
  if (plan) await setPlan(data.user.id, plan);
  return { id: data.user.id, email, password, db };
}
export async function setPlan(id: string, plan: string) {
  const { error } = await admin.from("profiles").update({ plan, plan_since: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}
export async function event(db: SupabaseClient, target: string | null = "en") {
  const { data, error } = await db.from("events")
    .insert({ title: "Acara tes", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: target })
    .select("id,code,status").single();
  if (error) throw error;
  return data;
}
export const act = (db: SupabaseClient, id: string, action: string) =>
  db.rpc("set_event_status", { p_event: id, p_action: action });
export const say = (db: SupabaseClient, id: string, source: string, target: string | null = "x", client: string = randomUUID(), operator?: string) =>
  db.rpc("add_segment", { p_event: id, p_client: client, p_source: source, p_target: target, p_duration_ms: 1000, ...(operator && { p_operator: operator }) });
export const watch = async (code: string, viewer: string = randomUUID(), after = 0, screen = false) =>
  (await anon().rpc("watch_event", { p_code: code, p_viewer: viewer, p_after: after, p_screen: screen })).data;

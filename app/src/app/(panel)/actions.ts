"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authMessage } from "@/lib/auth-rules";
import { getAccount, isAdmin } from "@/lib/data";
import { dbMessage } from "@/lib/errors";
import { searchText } from "@/lib/search-text";
import { adminClient, checkPassword, serverClient } from "@/lib/supabase/server";
import type { Lang } from "@/lib/types";
import { UI, UI_COOKIE, uiLang } from "@/lib/ui";
import { getUi } from "@/lib/ui/server";

/** `field` adalah nama kolom yang salah. Tanpa itu pesannya tampil di bawah formulir. */
export type FormState = { ok?: string; error?: string; field?: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const isLang = (v: string): v is Lang => v === "id" || v === "en";

export async function createEvent(_: FormState, form: FormData): Promise<FormState> {
  const [account, { t }] = await Promise.all([getAccount(), getUi()]);
  if (!account.limits) return { error: t.error.no_plan };
  const title = text(form, "title");
  const kind = text(form, "kind");
  const source = text(form, "source");
  const speaker = text(form, "speaker");
  const translate = form.get("translate") === "on";
  if (title.length < 3 || title.length > 120) return { field: "title", error: t.reply.title };
  if (speaker.length > 80) return { field: "speaker", error: t.reply.speaker };
  if (!isLang(source) || !Object.hasOwn(t.kind, kind)) return { error: t.reply.unknownChoice };
  if (translate && !account.limits.can_translate) return { error: t.error.plan_translation };

  const db = await serverClient();
  const { data, error } = await db.from("events").insert({
    title, kind, speaker_name: speaker, source_lang: source,
    target_lang: translate ? (source === "id" ? "en" : "id") : null,
  }).select("id").single();
  if (error) return { error: dbMessage(error, t) };
  revalidatePath("/dashboard");
  redirect(`/acara/${data.id}`);
}

export async function deleteEvent(_: FormState, form: FormData): Promise<FormState> {
  const [{ t }] = await Promise.all([getUi(), getAccount()]);
  const db = await serverClient();
  const { error } = await db.rpc("delete_event", { p_event: text(form, "id") });
  if (error) return { error: dbMessage(error, t) };
  revalidatePath("/", "layout");
  const then = form.get("then");
  if (then === "/transkrip" || then === "/dashboard") redirect(then);
  return {};
}

export async function addTerm(_: FormState, form: FormData): Promise<FormState> {
  const [account, { t }] = await Promise.all([getAccount(), getUi()]);
  if (!account.limits?.can_glossary) return { error: t.reply.glossaryPlan };
  const term_id = text(form, "term_id");
  const term_en = text(form, "term_en");
  for (const [field, value] of Object.entries({ term_id, term_en })) {
    if (!value || value.length > 80) return { field, error: t.reply.term };
  }
  const db = await serverClient();
  const { error } = await db.from("glossary_terms").insert({ term_id, term_en });
  if (error?.code === "23505") return { field: "term_id", error: t.reply.termExists(term_id) };
  if (error) return { error: dbMessage(error, t) };
  refresh();
  return { ok: t.reply.termAdded(term_id) };
}

export async function deleteTerm(form: FormData): Promise<void> {
  await getAccount();
  const db = await serverClient();
  const { error } = await db.from("glossary_terms").delete().eq("id", Number(form.get("id")));
  if (error) throw error;
  refresh();
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const [account, { t }] = await Promise.all([getAccount(), getUi()]);
  const name = text(form, "name");
  const source_lang = text(form, "source");
  if (name.length < 2 || name.length > 60) return { field: "name", error: t.reply.name };
  if (!isLang(source_lang)) return { error: t.reply.unknownLang };
  const db = await serverClient();
  const { error } = await db.from("profiles").update({ name, source_lang }).eq("id", account.id);
  if (error) return { error: dbMessage(error, t) };
  revalidatePath("/", "layout");
  return { ok: t.reply.saved };
}

/** Semua data akun ikut terhapus lewat `on delete cascade`. Akun admin hanya bisa dihapus lewat Supabase. */
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const [account, admin, { t }] = await Promise.all([getAccount(), isAdmin(), getUi()]);
  if (admin) return { error: t.reply.adminAccount };
  const db = await serverClient();
  const running = await db.from("events").select("id").in("status", ["live", "paused"]).limit(1);
  if (running.error) return { error: dbMessage(running.error, t) };
  if (running.data.length) return { error: t.reply.stillLive };

  const refused = await checkPassword(account.email, String(form.get("password") ?? ""));
  if (refused) {
    const reason = authMessage(refused);
    if (reason === "wrong") return { field: "password", error: t.reply.wrongPassword };
    return { error: reason === "rateLimited" ? t.reply.tooMany : t.error.server };
  }
  const { error } = await adminClient().auth.admin.deleteUser(account.id);
  if (error) throw error;
  await db.auth.signOut({ scope: "local" });
  redirect("/masuk?pesan=dihapus");
}

/** Disimpan di browser, bukan di akun, supaya halaman galat pun bisa membacanya. */
export async function saveLanguage(_: FormState, form: FormData): Promise<FormState> {
  const [{ t }] = await Promise.all([getUi(), getAccount()]);
  const lang = uiLang(form.get("ui"));
  if (!lang) return { error: t.reply.unknownLang };
  (await cookies()).set(UI_COOKIE, lang, { path: "/", sameSite: "lax", maxAge: 365 * 24 * 60 * 60 });
  revalidatePath("/", "layout");
  return { ok: UI[lang].settings.langSaved };
}

const REPORT_TAB = { new: "baru", working: "dikerjakan", done: "selesai" };
/** Kembali ke hasil pencarian kalau laporannya dibuka dari sana. */
const reportsPage = (form: FormData, tab: string, open?: number) => {
  const cari = searchText(form.get("cari"));
  return `/laporan?${new URLSearchParams({ ...(cari ? { cari } : { lihat: tab }), ...(open && { nomor: String(open) }) })}`;
};

/** Database menolak perubahan dari akun yang bukan admin. */
export async function setReportStatus(form: FormData): Promise<void> {
  await getAccount();
  const id = Number(form.get("id"));
  const status = text(form, "status");
  if (!Object.hasOwn(REPORT_TAB, status)) throw new Error("Status tidak dikenal.");
  const db = await serverClient();
  const { error } = await db.from("reports").update({ status }).eq("id", id);
  if (error) throw error;
  redirect(reportsPage(form, REPORT_TAB[status as keyof typeof REPORT_TAB], id));
}

/** Gambarnya ikut terhapus. Catatan sistem milik akunnya tetap ada sampai 30 hari. */
export async function deleteReport(_: FormState, form: FormData): Promise<FormState> {
  const [{ t }] = await Promise.all([getUi(), getAccount()]);
  const db = await serverClient();
  const { error } = await db.from("reports").delete().eq("id", Number(form.get("id")));
  if (error) return { error: dbMessage(error, t) };
  const tab = text(form, "then");
  redirect(reportsPage(form, Object.values(REPORT_TAB).includes(tab) ? tab : REPORT_TAB.new));
}

/** Mode uji: mengaktifkan paket tanpa bayar. Mati kecuali ALLOW_TEST_PLANS=1. */
export async function activateTestPlan(form: FormData): Promise<void> {
  const account = await getAccount();
  const plan = text(form, "plan");
  if (process.env.ALLOW_TEST_PLANS !== "1") throw new Error("Mode uji tidak aktif.");
  if (!["per_acara", "starter", "pro"].includes(plan)) throw new Error("Paket tidak dikenal.");
  const { error } = await adminClient().from("profiles")
    .update({ plan, plan_since: new Date().toISOString() }).eq("id", account.id);
  if (error) throw error;
  revalidatePath("/", "layout");
}

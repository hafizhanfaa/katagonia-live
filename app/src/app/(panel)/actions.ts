"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/data";
import { dbMessage } from "@/lib/errors";
import { adminClient, serverClient } from "@/lib/supabase/server";
import { KIND_NAME, type Lang } from "@/lib/types";

/** `field` adalah nama kolom yang salah. Tanpa itu pesannya tampil di bawah formulir. */
export type FormState = { ok?: string; error?: string; field?: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const isLang = (v: string): v is Lang => v === "id" || v === "en";

export async function createEvent(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account.limits) return { error: dbMessage({ message: "no_plan" }) };
  const title = text(form, "title");
  const kind = text(form, "kind");
  const source = text(form, "source");
  const speaker = text(form, "speaker");
  const translate = form.get("translate") === "on";
  if (title.length < 3 || title.length > 120) return { field: "title", error: "Nama acara harus 3 sampai 120 huruf." };
  if (speaker.length > 80) return { field: "speaker", error: "Nama pembicara maksimal 80 huruf." };
  if (!isLang(source) || !(kind in KIND_NAME)) return { error: "Pilihan bahasa atau jenis acara tidak dikenal." };
  if (translate && !account.limits.can_translate) return { error: dbMessage({ message: "plan_translation" }) };

  const db = await serverClient();
  const { data, error } = await db.from("events").insert({
    title, kind, speaker_name: speaker, source_lang: source,
    target_lang: translate ? (source === "id" ? "en" : "id") : null,
  }).select("id").single();
  if (error) return { error: dbMessage(error) };
  revalidatePath("/dashboard");
  redirect(`/acara/${data.id}`);
}

export async function deleteEvent(_: FormState, form: FormData): Promise<FormState> {
  await getAccount();
  const db = await serverClient();
  const { error } = await db.rpc("delete_event", { p_event: text(form, "id") });
  if (error) return { error: dbMessage(error) };
  revalidatePath("/", "layout");
  redirect(form.get("from") === "transkrip" ? "/transkrip" : "/dashboard");
}

export async function addTerm(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  if (!account.limits?.can_glossary) return { error: "Paket Anda belum mencakup glosarium." };
  const term_id = text(form, "term_id");
  const term_en = text(form, "term_en");
  for (const [field, value] of Object.entries({ term_id, term_en })) {
    if (!value || value.length > 80) return { field, error: "Tulis 1 sampai 80 huruf." };
  }
  const db = await serverClient();
  const { error } = await db.from("glossary_terms").insert({ term_id, term_en });
  if (error?.code === "23505") return { field: "term_id", error: `“${term_id}” sudah ada di glosarium.` };
  if (error) return { error: dbMessage(error) };
  refresh();
  return { ok: `“${term_id}” ditambahkan.` };
}

export async function deleteTerm(form: FormData): Promise<void> {
  await getAccount();
  const db = await serverClient();
  const { error } = await db.from("glossary_terms").delete().eq("id", Number(form.get("id")));
  if (error) throw error;
  refresh();
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const account = await getAccount();
  const name = text(form, "name");
  const source_lang = text(form, "source");
  if (name.length < 2 || name.length > 60) return { field: "name", error: "Nama harus 2 sampai 60 huruf." };
  if (!isLang(source_lang)) return { error: "Bahasa tidak dikenal." };
  const db = await serverClient();
  const { error } = await db.from("profiles").update({ name, source_lang }).eq("id", account.id);
  if (error) return { error: dbMessage(error) };
  revalidatePath("/", "layout");
  return { ok: "Pengaturan disimpan." };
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

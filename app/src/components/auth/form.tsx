"use client";

import type { User } from "@supabase/supabase-js";
import Link from "next/link";
import { useEffect, useState } from "react";
import { authMessage, emailRule, nameRule, newPasswordRule, passwordScore, type AuthMessage } from "@/lib/auth-rules";
import { isOffline } from "@/lib/errors";
import { logPublic } from "@/lib/log-public";
import { rememberSession } from "@/lib/supabase/remember";
import { browserClient } from "@/lib/supabase/browser";
import { TEXT, useLang } from "./text";

type Mode = "masuk" | "daftar" | "lupa" | "ganti";
type FieldName = "name" | "email" | "current" | "password" | "confirm" | "terms";
type Errors = Partial<Record<FieldName, AuthMessage>>;
const FAILED: Record<Mode, string> = { masuk: "auth.login_failed", daftar: "auth.register_failed", lupa: "auth.reset_failed", ganti: "auth.password_failed" };
/** Salah ketik oleh pengunjungnya sendiri, jadi tidak dicatat. */
const TYPO: AuthMessage[] = ["wrong", "exists", "email", "password", "samePassword", "wrongCurrent"];
const ORDER: FieldName[] = ["name", "email", "current", "password", "confirm", "terms"];
const STRENGTH = ["#e81018", "#e8590c", "#ee833b", "#3b82f6", "#16a34a"];

function check(mode: Mode, data: FormData): Errors {
  const value = (key: FieldName) => String(data.get(key) ?? "");
  const errors: Errors = {};
  const set = (key: FieldName, message: AuthMessage | null) => {
    if (message) errors[key] = message;
  };
  if (mode === "daftar") set("name", nameRule(value("name")));
  if (mode !== "ganti") set("email", emailRule(value("email")));
  if (data.has("current")) set("current", value("current") ? null : "required");
  if (mode === "masuk") set("password", value("password") ? null : "required");
  if (mode === "daftar" || mode === "ganti") {
    set("password", newPasswordRule(value("password")));
    set("confirm", !value("confirm") ? "required" : value("confirm") !== value("password") ? "confirm" : null);
  }
  if (mode === "daftar") set("terms", data.get("terms") ? null : "terms");
  return errors;
}

/**
 * Login dipanggil langsung dari browser (bukan lewat server kita), supaya
 * batas percobaan di Supabase Auth dihitung per alamat pengunjung.
 */
export function AuthForm({ mode, next = "/dashboard", account, notice, done, askCurrent }: { mode: Mode; next?: string; account?: string; notice?: AuthMessage; done?: "activated" | "deleted"; askCurrent?: boolean }) {
  const t = TEXT[useLang()];
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<AuthMessage | undefined>(notice);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => { if (notice === "link") logPublic("auth.link_failed"); }, [notice]);

  function showErrors(form: HTMLFormElement, found: Errors) {
    setErrors(found);
    const first = ORDER.find((key) => found[key]);
    if (first) form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const found = check(mode, data);
    setAlert(undefined);
    showErrors(form, found);
    if (Object.keys(found).length) return;

    const email = String(data.get("email") ?? "").trim();
    setBusy(true);
    if (mode === "masuk") rememberSession(data.get("remember") !== null);
    const auth = browserClient().auth;
    const confirm = `${window.location.origin}/auth/confirm`;
    const result =
      mode === "masuk" ? await auth.signInWithPassword({ email, password })
      : mode === "daftar" ? await auth.signUp({ email, password, options: { data: { name: String(data.get("name")).trim() }, emailRedirectTo: confirm } })
      : mode === "lupa" ? await auth.resetPasswordForEmail(email, { redirectTo: `${confirm}?type=recovery` })
      : await auth.updateUser({ password, ...(askCurrent && { current_password: String(data.get("current")) }) });
    // Supabase tidak memberi error untuk email yang sudah aktif; tandanya daftar identities kosong.
    const user = result.data && "user" in result.data ? (result.data.user as User | null) : null;
    const taken = mode === "daftar" && user?.identities?.length === 0;
    if (result.error || taken) {
      setBusy(false);
      const message = result.error ? authMessage(result.error) : "exists";
      if (result.error && !TYPO.includes(message) && !isOffline(result.error)) logPublic(FAILED[mode], { detail: String(result.error.code ?? result.error.status ?? "") });
      if (message === "exists" || message === "email") return showErrors(form, { email: message });
      if (message === "password" || message === "samePassword") return showErrors(form, { password: message });
      if (message === "wrongCurrent" && askCurrent) return showErrors(form, { current: message });
      return setAlert(message);
    }
    if (mode === "daftar" || mode === "lupa") return setSentTo(email);
    window.location.assign(next); // muat penuh supaya server membaca cookie sesi baru
  }

  if (sentTo) {
    return (
      <div role="status">
        <h1 className="auth-title">{t.sentTitle}</h1>
        <p className="auth-sub">{mode === "daftar" ? t.sentRegister : t.sentReset} <strong>{sentTo}</strong>.</p>
        <p>{t.sentHint}</p>
        <p className="auth-switch"><a href="/masuk">{t.toLogin}</a></p>
      </div>
    );
  }

  const isNew = mode === "daftar" || mode === "ganti";
  const score = passwordScore(password);
  const clear = (key: FieldName) => {
    setErrors((old) => ({ ...old, [key]: undefined }));
    setAlert(undefined);
  };
  const error = (key: FieldName) => errors[key] && <p className="field-error" id={`${key}-error`}>{t.msg[errors[key]]}</p>;
  const aria = (key: FieldName, hint?: string) => ({
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": [hint, errors[key] && `${key}-error`].filter(Boolean).join(" ") || undefined,
  });

  return (
    <>
      <h1 className="auth-title">{t[mode].title}</h1>
      <p className="auth-sub">{t[mode].sub}{account && <> <strong>{account}</strong>.</>}</p>
      {/* method="post": kalau tombol diklik sebelum skrip siap, isian tidak ikut masuk ke alamat. */}
      <form onSubmit={submit} method="post" noValidate>
        {mode === "daftar" && (
          <div className="field">
            <label htmlFor="name">{t.name}</label>
            <input id="name" name="name" type="text" required maxLength={60} autoComplete="name" onChange={() => clear("name")} {...aria("name")} />
            {error("name")}
          </div>
        )}
        {mode !== "ganti" && (
          <div className="field">
            <label htmlFor="email">{t.email}</label>
            <input id="email" name="email" type="email" required maxLength={190} autoComplete="email" placeholder="you@example.com" onChange={() => clear("email")} {...aria("email")} />
            {error("email")}
          </div>
        )}
        {askCurrent && (
          <div className="field">
            <label htmlFor="current">{t.currentPassword}</label>
            <Secret name="current" autoComplete="current-password" onChange={() => clear("current")} {...aria("current")} />
            {error("current")}
          </div>
        )}
        {mode !== "lupa" && (
          <div className={isNew ? "field-grid" : undefined}>
            <div className="field">
              <label htmlFor="password">{mode === "ganti" ? t.newPassword : t.password}</label>
              <Secret name="password" autoComplete={isNew ? "new-password" : "current-password"} onChange={(value) => { setPassword(value); clear("password"); }} {...aria("password", isNew ? "password-hint" : undefined)} />
              {isNew && (
                <>
                  <div className="pw-meter" aria-hidden="true"><i style={password ? { width: `${(score + 1) * 20}%`, background: STRENGTH[score] } : undefined} /></div>
                  <p className="pw-hint" id="password-hint">{password ? t.strength[score] : t.hint}</p>
                </>
              )}
              {error("password")}
            </div>
            {isNew && (
              <div className="field">
                <label htmlFor="confirm">{t.confirmPassword}</label>
                <Secret name="confirm" autoComplete="new-password" onChange={() => clear("confirm")} {...aria("confirm")} />
                {error("confirm")}
              </div>
            )}
          </div>
        )}
        {mode === "masuk" && (
          <div className="auth-row">
            <label className="check"><input type="checkbox" name="remember" value="1" defaultChecked /> <span>{t.remember}</span></label>
            <Link href="/lupa-sandi">{t.forgot}</Link>
          </div>
        )}
        {mode === "daftar" && (
          <div className="field">
            <label className="check check-top"><input type="checkbox" name="terms" value="1" onChange={() => clear("terms")} {...aria("terms")} /> <span>{t.terms}</span></label>
            {error("terms")}
          </div>
        )}
        {done && !alert && <p className="form-ok" role="status">{t[done]}</p>}
        {alert && <p className="form-alert" role="alert">{t.msg[alert]}</p>}
        <button className="auth-submit" disabled={busy}>{busy ? t.working : t[mode].submit}</button>
      </form>
      {mode === "masuk" && <p className="auth-switch">{t.noAccount} <Link href="/daftar">{t.toRegister}</Link></p>}
      {mode === "daftar" && <p className="auth-switch">{t.haveAccount} <Link href="/masuk">{t.toLogin}</Link></p>}
      {askCurrent && <p className="auth-switch"><Link href="/pengaturan">{t.toSettings}</Link></p>}
      {mode === "lupa" && <p className="auth-switch"><Link href="/masuk">{t.toLogin}</Link></p>}
    </>
  );
}

function Secret({ name, onChange, ...rest }: { name: "current" | "password" | "confirm"; autoComplete: string; onChange: (value: string) => void; "aria-invalid": boolean; "aria-describedby"?: string }) {
  const t = TEXT[useLang()];
  const [shown, setShown] = useState(false);
  return (
    <div className="pw-wrap">
      <input id={name} name={name} type={shown ? "text" : "password"} required onChange={(e) => onChange(e.target.value)} {...rest} />
      <button className="pw-toggle" type="button" aria-controls={name} aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? t.hide : t.show}</button>
    </div>
  );
}

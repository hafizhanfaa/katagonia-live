"use client";

import { useState } from "react";
import { authMessage } from "@/lib/errors";
import { browserClient } from "@/lib/supabase/browser";

type Mode = "masuk" | "daftar" | "lupa" | "ganti";
const BUTTON: Record<Mode, string> = {
  masuk: "Masuk", daftar: "Buat akun", lupa: "Kirim tautan", ganti: "Simpan kata sandi",
};

/**
 * Login dipanggil langsung dari browser (bukan lewat server kita), supaya
 * batas percobaan di Supabase Auth dihitung per alamat pengunjung.
 */
export function AuthForm({ mode, next = "/dashboard" }: { mode: Mode; next?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    setError("");
    if ((mode === "daftar" || mode === "ganti") && password !== data.get("confirm")) {
      return setError("Kedua kata sandi belum sama.");
    }
    setBusy(true);
    const auth = browserClient().auth;
    const confirm = `${window.location.origin}/auth/confirm`;
    const result =
      mode === "masuk" ? await auth.signInWithPassword({ email, password })
      : mode === "daftar" ? await auth.signUp({ email, password, options: { data: { name: String(data.get("name")).trim() }, emailRedirectTo: confirm } })
      : mode === "lupa" ? await auth.resetPasswordForEmail(email, { redirectTo: `${confirm}?type=recovery` })
      : await auth.updateUser({ password });
    if (result.error) {
      setBusy(false);
      return setError(authMessage(result.error));
    }
    if (mode === "daftar" || mode === "lupa") return setSentTo(email);
    window.location.assign(next); // muat penuh supaya server membaca cookie sesi baru
  }

  if (sentTo) {
    return (
      <div className="box" role="status">
        <h1>Cek email Anda</h1>
        <p>
          {mode === "daftar"
            ? <>Kami mengirim tautan aktivasi ke <strong>{sentTo}</strong>. Klik tautannya untuk mengaktifkan akun.</>
            : <>Kalau <strong>{sentTo}</strong> terdaftar, tautan untuk mengganti kata sandi sudah dikirim ke sana.</>}
        </p>
        <p>Belum masuk? Periksa folder spam.</p>
      </div>
    );
  }

  const newPassword = mode === "daftar" || mode === "ganti";
  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 18 }}>
      {mode === "daftar" && (
        <div className="field">
          <label htmlFor="name">Nama</label>
          <input id="name" name="name" className="input" required minLength={2} maxLength={60} autoComplete="name" />
        </div>
      )}
      {mode !== "ganti" && (
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" className="input" required maxLength={190} autoComplete="email" />
        </div>
      )}
      {mode !== "lupa" && (
        <div className="field">
          <label htmlFor="password">{mode === "ganti" ? "Kata sandi baru" : "Kata sandi"}</label>
          <input id="password" name="password" type="password" className="input" required minLength={newPassword ? 8 : 1} maxLength={72} autoComplete={newPassword ? "new-password" : "current-password"} aria-describedby={newPassword ? "aturan" : undefined} />
          {newPassword && <small id="aturan">Minimal 8 karakter.</small>}
        </div>
      )}
      {newPassword && (
        <div className="field">
          <label htmlFor="confirm">Ulangi kata sandi</label>
          <input id="confirm" name="confirm" type="password" className="input" required maxLength={72} autoComplete="new-password" />
        </div>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="btn wide" disabled={busy}>{busy ? "Sebentar…" : BUTTON[mode]}</button>
    </form>
  );
}

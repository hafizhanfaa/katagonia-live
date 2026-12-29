import Link from "next/link";
import { saveProfile } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { getAccount } from "@/lib/data";
import { LANG_NAME } from "@/lib/types";

export const metadata = { title: "Pengaturan" };

export default async function Page() {
  const account = await getAccount();
  return (
    <>
      <div className="head"><div><h1>Pengaturan</h1><p>Masuk sebagai {account.email}</p></div></div>
      <section className="split">
        <div><h2>Profil</h2><p>Nama ini tampil di menu samping. Bahasa pembicara masih bisa diganti di tiap acara.</p></div>
        <div className="card">
        <ActionForm action={saveProfile} submit="Simpan pengaturan">
          <div className="field"><label htmlFor="name">Nama</label><input id="name" name="name" className="input" required minLength={2} maxLength={60} defaultValue={account.name} autoComplete="name" /></div>
          <div className="field">
            <label htmlFor="source">Bahasa pembicara untuk acara baru</label>
            <select id="source" name="source" className="input" defaultValue={account.sourceLang}>
              {(["id", "en"] as const).map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}
            </select>
          </div>
        </ActionForm>
        </div>
      </section>
      <section className="split">
        <div><h2>Kata sandi</h2><p>Minimal 8 karakter, berisi huruf besar, huruf kecil, angka, dan simbol seperti ! atau -.</p></div>
        <div><Link className="btn plain" href="/ganti-sandi">Ganti kata sandi</Link></div>
      </section>
    </>
  );
}

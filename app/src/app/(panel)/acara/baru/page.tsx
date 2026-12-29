import Link from "next/link";
import { redirect } from "next/navigation";
import { createEvent } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { getAccount } from "@/lib/data";
import { KIND_NAME, LANG_NAME } from "@/lib/types";

export const metadata = { title: "Buat acara" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [account, { nama }] = await Promise.all([getAccount(), searchParams]);
  if (!account.limits) redirect("/langganan");
  const canTranslate = account.limits.can_translate;
  return (
    <>
      <p><Link href="/dashboard">Kembali ke daftar acara</Link></p>
      <div className="head" style={{ marginTop: 16 }}>
        <div>
          <h1>Buat acara</h1>
          <p>Setelah disimpan, Anda bisa mengecek mikrofon dan membagikan QR sebelum acara dimulai.</p>
        </div>
      </div>
      <ActionForm action={createEvent} submit="Simpan dan lanjut">
        <div className="form-grid">
        <div className="card stack">
          <div className="field">
            <label htmlFor="title">Nama acara</label>
            <input id="title" name="title" className="input" required minLength={3} maxLength={120} placeholder="mis. Seminar Nasional 2027" defaultValue={typeof nama === "string" ? nama.trim().slice(0, 120) : ""} />
          </div>
          <div className="field">
            <label htmlFor="speaker">Nama pembicara (boleh dikosongkan)</label>
            <input id="speaker" name="speaker" className="input" maxLength={80} />
          </div>
          <fieldset>
            <legend>Jenis acara</legend>
            <div className="pills">
              {Object.entries(KIND_NAME).map(([value, label], i) => (
                <label key={value}><input type="radio" name="kind" value={value} defaultChecked={i === 0} /><span>{label}</span></label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="card stack">
          <fieldset>
            <legend>Bahasa pembicara</legend>
            <div className="pills">
              {(["id", "en"] as const).map((l) => (
                <label key={l}><input type="radio" name="source" value={l} defaultChecked={account.sourceLang === l} /><span>{LANG_NAME[l]}</span></label>
              ))}
            </div>
          </fieldset>
          <label className="check">
            <input type="checkbox" name="translate" defaultChecked={canTranslate} disabled={!canTranslate} />
            <span>
              <span className="title">Tampilkan terjemahan</span><br />
              Indonesia diterjemahkan ke Inggris, dan sebaliknya.
              {!canTranslate && <> Tersedia di paket Per acara dan Pro. <Link href="/langganan">Lihat paket</Link></>}
            </span>
          </label>
        </div>
        </div>
      </ActionForm>
    </>
  );
}

import Link from "next/link";
import { addTerm, deleteTerm } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { getAccount } from "@/lib/data";
import { voiceFor } from "@/lib/speech";
import { dateText } from "@/lib/format";
import { serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Glosarium" };
type Term = { id: number; term_id: string; term_en: string; created_at: string };

export default async function Page() {
  const account = await getAccount();
  const db = await serverClient();
  const { data, error } = await db.from("glossary_terms").select("id,term_id,term_en,created_at").order("created_at", { ascending: false }).returns<Term[]>();
  if (error) throw error;
  return (
    <>
      <div className="head"><div>
        <h1>Glosarium</h1>
        <p>Nama orang, produk, dan istilah khusus beserta terjemahan yang Anda inginkan.</p>
      </div></div>
      {account.limits?.can_glossary ? (
        <section className="split">
          <div><h2>Tambah istilah</h2><p>{voiceFor(account.email) === "soniox" ? "Istilah baru dipakai mulai saat mikrofon berikutnya dinyalakan." : "Istilah disimpan dulu. Mesin gratis yang dipakai akun Anda belum bisa memakai glosarium."}</p></div>
          <ActionForm action={addTerm} submit="Tambah istilah" resetOnSuccess>
            <div className="two">
              <Field label="Istilah Indonesia" name="term_id" required maxLength={80} placeholder="mis. surat jalan" />
              <Field label="Terjemahan Inggris" name="term_en" required maxLength={80} placeholder="mis. delivery note" />
            </div>
          </ActionForm>
        </section>
      ) : <p className="notice">Glosarium tersedia di paket Per acara dan Pro. <Link href="/langganan">Lihat paket</Link></p>}
      <section className="section">
        <h2>{data.length} istilah</h2>
        {data.length ? (
          <table className="terms">
            <thead><tr><th>Indonesia</th><th>Inggris</th><th>Ditambahkan</th><th><span className="sr">Aksi</span></th></tr></thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.id}>
                  <td lang="id">{t.term_id}</td><td lang="en">{t.term_en}</td><td>{dateText(t.created_at)}</td>
                  <td><form action={deleteTerm}><input type="hidden" name="id" value={t.id} /><button className="link danger" aria-label={`Hapus ${t.term_id}`}>Hapus</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="empty">Belum ada istilah. Mulai dari nama pembicara dan nama produk yang akan disebut di acara.</p>}
      </section>
    </>
  );
}

import Link from "next/link";
import { addTerm, deleteTerm } from "@/app/(panel)/actions";
import { ActionForm } from "@/components/action-form";
import { getAccount } from "@/lib/data";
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
        <div className="card">
          <ActionForm action={addTerm} submit="Tambah istilah" resetOnSuccess>
            <div className="two">
              <div className="field"><label htmlFor="term_id">Istilah Indonesia</label><input id="term_id" name="term_id" className="input" required maxLength={80} placeholder="mis. surat jalan" /></div>
              <div className="field"><label htmlFor="term_en">Terjemahan Inggris</label><input id="term_en" name="term_en" className="input" required maxLength={80} placeholder="mis. delivery note" /></div>
            </div>
          </ActionForm>
          <p className="muted" style={{ marginTop: 12 }}>Glosarium mulai dipakai saat mesin terjemahan asli disambungkan. Suara contoh belum memakainya.</p>
        </div>
      ) : <p className="notice">Glosarium tersedia di paket Per acara dan Pro. <Link href="/langganan">Lihat paket</Link></p>}
      <section className="section">
        <h2>{data.length} istilah</h2>
        {data.length ? (
          <table className="table">
            <thead><tr><th>Indonesia</th><th>Inggris</th><th>Ditambahkan</th><th><span className="sr">Aksi</span></th></tr></thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.id}>
                  <td>{t.term_id}</td><td>{t.term_en}</td><td>{dateText(t.created_at)}</td>
                  <td><form action={deleteTerm}><input type="hidden" name="id" value={t.id} /><button className="link danger" aria-label={`Hapus ${t.term_id}`}>Hapus</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="card">Belum ada istilah. Mulai dari nama pembicara dan nama produk yang akan disebut di acara.</p>}
      </section>
    </>
  );
}

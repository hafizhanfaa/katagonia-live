import Form from "next/form";
import Link from "next/link";
import { getAccount } from "@/lib/data";
import { dateText, duration, langPair } from "@/lib/format";
import { serverClient } from "@/lib/supabase/server";
import type { Lang } from "@/lib/types";

export const metadata = { title: "Transkrip" };
type Row = { id: string; title: string; source_lang: Lang; target_lang: Lang | null; ended_at: string; active_seconds: number; snippet: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await getAccount();
  const raw = (await searchParams).cari;
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const db = await serverClient();
  const { data, error } = await db.rpc("search_events", { p_query: query }).returns<Row[]>();
  if (error) throw error;
  const rows = data as Row[];
  return (
    <>
      <div className="head"><div><h1>Transkrip</h1><p>Teks dari semua acara yang sudah selesai.</p></div></div>
      <Form action="/transkrip" className="row" style={{ marginBottom: 20 }}>
        <div className="field" style={{ flex: "1 1 260px" }}>
          <label htmlFor="cari">Cari nama acara atau kata di dalam teks</label>
          <input id="cari" name="cari" type="search" className="input" defaultValue={query} maxLength={100} />
        </div>
        <button className="btn plain" style={{ alignSelf: "end" }}>Cari</button>
      </Form>
      {rows.length ? (
        <table className="table">
          <thead><tr><th>Acara</th><th>Bahasa</th><th>Tanggal</th><th>Durasi</th><th><span className="sr">Aksi</span></th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td>{e.title}{e.snippet && <p className="muted" style={{ fontWeight: 400 }}>“{e.snippet}”</p>}</td>
                <td>{langPair(e.source_lang, e.target_lang)}</td>
                <td>{dateText(e.ended_at)}</td>
                <td>{duration(e.active_seconds)}</td>
                <td><Link href={`/acara/${e.id}/transkrip`}>Lihat transkrip</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="card">
          {query ? <>Tidak ada acara atau teks yang memuat “{query}”. <Link href="/transkrip">Tampilkan semua</Link></> : "Belum ada transkrip. Transkrip muncul setelah acara pertama Anda diakhiri."}
        </p>
      )}
    </>
  );
}

import Form from "next/form";
import Link from "next/link";
import { EventHistory, type EndedEvent } from "@/components/event-history";
import { getAccount, getOpenings } from "@/lib/data";
import { serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Transkrip" };
type Row = EndedEvent & { snippet: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await getAccount();
  const raw = (await searchParams).cari;
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const db = await serverClient();
  const { data, error } = await db.rpc("search_events", { p_query: query }).returns<Row[]>();
  if (error) throw error;
  const rows = data as Row[];
  const quotes = await getOpenings(rows.map((e) => e.id));
  for (const e of rows) if (e.snippet) quotes.set(e.id, { text: e.snippet, translation: null }); // kalimat yang cocok dengan pencarian
  return (
    <>
      <div className="head">
        <div><h1>Transkrip</h1><p>Teks dari semua acara yang sudah selesai.</p></div>
        <Form action="/transkrip" className="search">
          <div className="field">
            <label htmlFor="cari">Cari nama acara atau kata di dalam teks</label>
            <input id="cari" name="cari" type="search" className="input" defaultValue={query} maxLength={100} />
          </div>
          <button className="btn">Cari</button>
        </Form>
      </div>
      <h2 className="sr">{query ? "Hasil pencarian" : "Daftar transkrip"}</h2>
      {rows.length ? <EventHistory events={rows} quotes={quotes} /> : (
        <p className="empty">
          {query ? <>Tidak ada acara atau teks yang memuat “{query}”. <Link href="/transkrip">Tampilkan semua</Link></> : <>Belum ada transkrip. Transkrip muncul setelah acara pertama Anda diakhiri. <Link href="/dashboard">Lihat acara</Link></>}
        </p>
      )}
    </>
  );
}

import Form from "next/form";
import Link from "next/link";
import { EventHistory, type EndedEvent } from "@/components/event-history";
import { getAccount } from "@/lib/data";
import { serverClient } from "@/lib/supabase/server";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.transcripts);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ t }] = await Promise.all([getUi(), getAccount()]);
  const raw = (await searchParams).cari;
  const query = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const db = await serverClient();
  const { data, error } = await db.rpc("search_events", { p_query: query }).returns<EndedEvent[]>();
  if (error) throw error;
  const rows = data as EndedEvent[];
  return (
    <>
      <div className="head">
        <div><h1>{t.menu.transcripts}</h1><p>{t.transcripts.help}</p></div>
        <Form action="/transkrip" className="search">
          <div className="field">
            <label htmlFor="cari">{t.transcripts.search}</label>
            <input id="cari" name="cari" type="search" className="input" defaultValue={query} maxLength={100} />
          </div>
          <button className="btn">{t.transcripts.find}</button>
        </Form>
      </div>
      <h2 className="sr">{query ? t.transcripts.results : t.transcripts.list}</h2>
      {rows.length ? <EventHistory events={rows} /> : (
        <p className="empty">
          {query ? <>{t.transcripts.noMatch(query)} <Link href="/transkrip">{t.transcripts.showAll}</Link></> : <>{t.transcripts.empty} <Link href="/dashboard">{t.transcripts.seeEvents}</Link></>}
        </p>
      )}
    </>
  );
}

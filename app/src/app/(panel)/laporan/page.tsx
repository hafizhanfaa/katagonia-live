import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteReport, setReportStatus } from "@/app/(panel)/actions";
import { DeleteDialog } from "@/components/delete-dialog";
import { LocalTime } from "@/components/local-time";
import { ReportCauses } from "@/components/report-causes";
import { LogList, type LogRow } from "@/components/log-list";
import { getAccount, isAdmin } from "@/lib/data";
import { searchText } from "@/lib/search-text";
import { serverClient } from "@/lib/supabase/server";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.menu.reports);

type Status = "new" | "working" | "done";
type Report = {
  id: number; owner_id: string; account_name: string; body: string; page: string | null; browser: string | null; status: Status; created_at: string;
  event_title: string | null; version: string | null; engine: string | null; viewer_id: string | null; report_images: { report_id: number } | null;
};
const TABS = { baru: "new", dikerjakan: "working", selesai: "done", catatan: "logs" } as const;
/** Tombol di setiap laporan. Yang terakhir tombol utama. */
const NEXT: Record<Status, Status[]> = { new: ["done", "working"], working: ["done"], done: ["working"] };
const MOST = 100;
const COLUMNS = "id,owner_id,account_name,body,page,browser,status,created_at,event_title,version,engine,viewer_id,report_images(report_id)";
const LOG_COLUMNS = "id,at,owner_id,code,detail";
const BEFORE_MS = 30 * 60_000;

/** Kalimat pertama menjadi judul. */
function heading(body: string) {
  const first = body.split(/\n|(?<=[.!?])\s/)[0].trim();
  return first.length > 90 ? `${first.slice(0, 90).trimEnd()}…` : first;
}

/** Catatan akun pelapor sebelum laporannya, ditambah penyebab di server kalau ada halaman yang gagal dibuka. */
async function logsFor(report: Report): Promise<LogRow[]> {
  const db = await serverClient();
  const newest = () => db.from("system_logs").select(LOG_COLUMNS).lte("at", report.created_at)
    .gte("at", new Date(Date.parse(report.created_at) - BEFORE_MS).toISOString()).order("at", { ascending: false });
  const { data, error } = await newest().eq("owner_id", report.owner_id).limit(200).returns<LogRow[]>();
  if (error) throw error;
  const digests = data.filter((l) => /\.(broken|form_failed)$/.test(l.code) && /^\d+$/.test(l.detail ?? "")).map((l) => `detail.like."${l.detail},*"`);
  const causes = digests.length ? await newest().is("owner_id", null).or(digests.join(",")).limit(20).returns<LogRow[]>() : { data: [], error: null };
  if (causes.error) throw causes.error;
  return [...data, ...causes.data].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await getAccount();
  if (!(await isAdmin())) notFound();
  const [{ t: ui }, query, db] = await Promise.all([getUi(), searchParams, serverClient()]);
  const t = ui.report;
  const name = typeof query.lihat === "string" && Object.hasOwn(TABS, query.lihat) ? (query.lihat as keyof typeof TABS) : "baru";
  const tab = TABS[name];
  /** Mencari di semua laporan, apa pun statusnya. */
  const cari = tab === "logs" ? "" : searchText(query.cari);
  const address = (id: number) => `/laporan?${new URLSearchParams({ ...(cari ? { cari } : { lihat: name }), nomor: String(id) })}`;

  const [waiting, reports, logs] = await Promise.all([
    db.from("reports").select("id", { count: "exact", head: true }).eq("status", "new"),
    tab === "logs" ? null : cari ? db.rpc("search_reports", { p_query: cari }).select(COLUMNS).returns<Report[]>() : db.from("reports").select(COLUMNS).eq("status", tab)
      .order("id", { ascending: false }).limit(MOST).returns<Report[]>(),
    tab === "logs" ? db.from("system_logs").select(LOG_COLUMNS).order("at", { ascending: false }).limit(MOST).returns<LogRow[]>() : null,
  ]);
  const error = waiting.error ?? reports?.error ?? logs?.error;
  if (error) throw error;
  const list = (reports?.data ?? []) as Report[];
  const open = list.find((r) => r.id === Number(query.nomor)) ?? list[0];
  const openLogs = open ? await logsFor(open) : [];
  const facts = (r: Report) => ([
    ["event", r.event_title], ["account", r.account_name], ["page", r.page && ((t.pages as Record<string, string>)[r.page] ?? r.page)], ["browser", r.browser],
    ["engine", r.engine && t.engines[r.engine as keyof typeof t.engines]], ["version", r.version],
  ] as const).filter(([, value]) => value);
  const shown = logs?.data?.length ?? list.length;

  return (
    <>
      <div className="head">
        <div><h1>{ui.menu.reports}</h1><p>{t.adminOnly}</p></div>
        {tab !== "logs" && (
          <Form action="/laporan" className="search">
            <div className="field">
              <label htmlFor="cari">{t.search}</label>
              <input key={cari} id="cari" name="cari" type="search" className="input" defaultValue={cari} maxLength={100} />
            </div>
            <button className="btn">{t.find}</button>
          </Form>
        )}
      </div>
      <nav className="seg" aria-label={t.filter}>
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
          <Link key={key} href={`/laporan?lihat=${key}`} aria-current={!cari && key === name ? "page" : undefined}>
            {t.tabs[TABS[key]]}{key === "baru" && waiting.count ? <span className="count">{waiting.count}</span> : null}
          </Link>
        ))}
      </nav>
      {cari && <p className="capped" role="status">{list.length ? t.found(list.length, cari) : t.noMatch(cari)} <Link href="/laporan">{t.showAll}</Link></p>}
      {shown === MOST && <p className="capped">{t.newest(MOST)}</p>}
      {logs?.data && (
        <section className="card tickets"><h2>{t.tabs.logs}</h2><p>{t.logsHelp}</p>
          {logs.data.length ? <LogList logs={logs.data} full /> : <p>{t.noLogs}</p>}
        </section>
      )}
      {!logs && !cari && !list.length && <p className="empty section">{t.empty[tab as Status]}</p>}
      {list.length > 0 && (
        <ul className="tickets">
          {list.map((r) => {
            const title = heading(r.body);
            if (r !== open) return (
              <li key={r.id} className="card">
                <h2><Link href={address(r.id)}>{t.number(r.id, title)}</Link></h2>
                {cari && <p>{[t.tabs[r.status], r.event_title, r.account_name].filter(Boolean).join(", ")}</p>}
              </li>
            );
            return (
              <li key={r.id} className="card">
                <h2>{t.number(r.id, title)}</h2>
                {title !== r.body && <p className="body">{r.body}</p>}
                <p><LocalTime at={r.created_at} />{r.viewer_id && `. ${t.fromViewer}`}{cari && `. ${t.tabs[r.status]}`}</p>
                <ReportCauses logs={openLogs} at={r.created_at} fromViewer={r.viewer_id !== null} />
                <dl className="facts">{facts(r).map(([name, value]) => <div key={name}><dt>{t.facts[name]}</dt><dd>{value}</dd></div>)}</dl>
                {r.report_images && (
                  <a className="shot" href={`/laporan/gambar/${r.id}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- hanya untuk admin, tidak boleh lewat pengecil gambar yang menyimpan salinan */}
                    <img src={`/laporan/gambar/${r.id}`} alt={t.imageOpen} height={260} />
                  </a>
                )}
                <h3>{t.before}</h3>
                {openLogs.length ? <LogList logs={openLogs} /> : <p>{t.noLogsBefore}</p>}
                <div className="report-end">
                  <DeleteDialog action={deleteReport} id={r.id} name={t.number(r.id, title)} then={name} search={cari} label={t.remove} title={t.removeTitle} warning={t.removeText} />
                  <form action={setReportStatus} className="actions">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="cari" value={cari} />
                    {NEXT[r.status].map((s, i, all) => (
                      <button key={s} name="status" value={s} className={i === all.length - 1 ? "btn" : "btn plain"}>{r.status === "done" ? t.reopen : t.mark[s as "done" | "working"]}</button>
                    ))}
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

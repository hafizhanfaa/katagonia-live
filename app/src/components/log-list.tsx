"use client";

import { dateText, timeText } from "@/lib/format";
import { useZone } from "./local-time";
import { useUi } from "./ui-text";

export type LogRow = { id: number; at: string; owner_id: string | null; code: string; detail: string | null };

const FINE = /^event\.|^(voice\.listening|net\.online|action\.taken_over)$/;

/** Dengan `full`, tanggal dan akunnya ikut ditulis karena barisnya dari semua akun. */
export function LogList({ logs, full }: { logs: LogRow[]; full?: boolean }) {
  const { lang, t } = useUi();
  const zone = useZone();
  const names: Record<string, string> = t.report.logs;
  const areas: Record<string, string> = t.report.areas;
  return (
    <ul className="logs">
      {logs.map((l) => (
        <li key={l.id}>
          <time dateTime={l.at}>{full && `${dateText(l.at, lang, zone)}, `}{timeText(l.at, lang, zone, true)}</time>
          <span>{areas[l.code.split(".")[0]]}</span>
          <span className={FINE.test(l.code) ? undefined : "bad"}>
            {names[l.code] ?? l.code}{l.detail && ` (${l.detail.replaceAll(",", ", ")})`}
            {full && l.owner_id && <small>{t.report.account(l.owner_id.slice(0, 8))}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

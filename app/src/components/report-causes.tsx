"use client";

import { likelyCauses } from "@/lib/cause";
import { timeText } from "@/lib/format";
import { useZone } from "./local-time";
import type { LogRow } from "./log-list";
import { useUi } from "./ui-text";

/** Dugaan penyebab di atas setiap laporan, supaya admin tidak perlu menafsirkan catatannya satu per satu. */
export function ReportCauses({ logs, at, fromViewer }: { logs: LogRow[]; at: string; fromViewer: boolean }) {
  const { lang, t } = useUi();
  const zone = useZone();
  const causes = likelyCauses(logs, at, fromViewer);
  const names: Record<string, string> = t.report.logs;
  const areas: Record<string, string> = t.report.areas;
  const advice: Record<string, string> = t.report.advice;
  return (
    <section className={causes.length ? "causes found" : "causes"}>
      <h3>{t.report.causes}</h3>
      {causes.length ? (
        <ol>
          {causes.map((c) => (
            <li key={c.code}>
              <strong>{names[c.code] ?? c.code}{c.detail && ` (${c.detail.replaceAll(",", ", ")})`}</strong>
              <p>{t.report.part}: {areas[c.code.split(".")[0]]}. {timeText(c.at, lang, zone)}, {t.report.minutes(c.minutes)}{c.ongoing && `, ${t.report.ongoing}`}. {advice[c.code]}</p>
            </li>
          ))}
        </ol>
      ) : <p>{t.report.noCause}</p>}
    </section>
  );
}

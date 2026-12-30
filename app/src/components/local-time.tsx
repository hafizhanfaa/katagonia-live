"use client";

import { useSyncExternalStore } from "react";
import { dateText, timeText, WIB, zoneName } from "@/lib/format";
import { useUi } from "./ui-text";

/** Zona waktu perangkat. Server belum tahu zonanya, jadi halaman dibuat dengan WIB dulu. */
export const useZone = () => useSyncExternalStore(() => () => {}, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => WIB);

export function LocalTime({ at }: { at: string }) {
  const { lang } = useUi();
  const zone = useZone();
  return <time dateTime={at}>{`${dateText(at, lang, zone)}, ${timeText(at, lang, zone)} ${zoneName(zone)}`}</time>;
}

export function LocalDate({ at }: { at: string }) {
  const { lang } = useUi();
  return <time dateTime={at}>{dateText(at, lang, useZone())}</time>;
}

export function StartedAt({ at }: { at: string }) {
  const { lang, t } = useUi();
  const zone = useZone();
  return t.events.startedAt(`${timeText(at, lang, zone)} ${zoneName(zone)}`);
}

export function Period({ from, to }: { from: string; to: string }) {
  const { lang, t } = useUi();
  const zone = useZone();
  return t.transcripts.period(dateText(from, lang, zone), timeText(from, lang, zone), `${timeText(to, lang, zone)} ${zoneName(zone)}`);
}

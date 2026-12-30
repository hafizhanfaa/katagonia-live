"use client";

import { useEffect, useRef, useState } from "react";
import { deviceId } from "@/lib/device-id";
import { openRelay } from "@/lib/relay";
import { viewerClient } from "@/lib/supabase/viewer";
import type { Lang } from "@/lib/types";

export type LiveLine = { seq: number; s: string; t: string | null; at: string };
export type LiveStatus = "loading" | "draft" | "live" | "paused" | "ended" | "full" | "not_found";
export type LiveInfo = { title: string; speaker: string; source: Lang; target: Lang | null };
/** `n` adalah nomor yang akan dipakai kalimat ini setelah selesai. */
type Interim = { s: string; t: string | null; n: number };
type Snapshot = LiveInfo & { status: LiveStatus; segments?: LiveLine[] };

const PAGE = 200;
const HEARTBEAT_MS = 30_000;
const ANSWER_MS = 15_000;

/** Teks langsung untuk penonton: siaran cepat, ditambah pengecekan berkala yang mengisi teks terlewat. */
export function useLive(code: string, relay: string, screen: boolean) {
  const [status, setStatus] = useState<LiveStatus>("loading");
  const [info, setInfo] = useState<LiveInfo | null>(null);
  const [lines, setLines] = useState<LiveLine[]>([]);
  const [interim, setInterim] = useState<{ s: string; t: string | null } | null>(null);
  const [online, setOnline] = useState(true);
  const viewer = useRef("");

  useEffect(() => {
    const db = viewerClient();
    viewer.current = deviceId("katagonia-penonton-id");
    let last = 0;
    let closed = false;
    let paused = false;
    let admitted = false; // siaran diabaikan sampai server mengizinkan masuk
    let syncing: Promise<void> | null = null;
    let seen = false; // server pernah menjawab
    let failures = 0;
    let again: ReturnType<typeof setTimeout> | undefined;
    let leave = () => {};

    const finish = (final: LiveStatus) => {
      closed = true;
      setLines([]);
      setInterim(null);
      setStatus(final);
      leave();
      clearInterval(beat);
      clearTimeout(again);
    };
    const add = (incoming: LiveLine[]) => {
      const fresh = incoming.filter((l) => l.seq > last);
      if (!fresh.length) return;
      last = fresh[fresh.length - 1].seq;
      setLines((old) => [...old, ...fresh]);
      setInterim(null);
    };

    async function pull() {
      for (;;) {
        const { data, error } = await db.rpc("watch_event", {
          p_code: code, p_viewer: viewer.current, p_after: last, p_screen: screen,
        }).abortSignal(AbortSignal.timeout(ANSWER_MS));
        if (closed) return;
        if (error) {
          setOnline(false);
          // Layarnya masih kosong, jadi jangan menunggu pengecekan berkala. Jedanya makin lama dan acak supaya server tidak diserbu.
          if (!seen) again = setTimeout(sync, Math.min(HEARTBEAT_MS, 1500 * 2 ** failures++) * (0.5 + Math.random()));
          return;
        }
        seen = true;
        const snap = data as Snapshot;
        if (snap.status === "ended" || snap.status === "not_found") return finish(snap.status);
        setOnline(true);
        paused = snap.status === "paused";
        admitted = snap.status !== "full";
        setStatus(snap.status);
        if (!admitted) return;
        setInfo({ title: snap.title, speaker: snap.speaker, source: snap.source, target: snap.target });
        const page = snap.segments ?? [];
        add(page);
        if (page.length < PAGE) return;
      }
    }
    const sync = () => (syncing ??= pull().finally(() => { syncing = null; }));

    const receive = (event: string, payload: unknown) => {
      if (event === "segment") {
        if (closed || !admitted) return;
        const line = payload as LiveLine;
        if (line.seq === last + 1) add([line]);
        else if (line.seq > last) void sync(); // ada yang terlewat
      } else if (event === "interim") {
        const next = payload as Interim;
        // Potongan kalimat lewat jalur lain dan bisa tiba setelah kalimat utuhnya.
        if (closed || !admitted || paused || next.n <= last) return;
        setStatus("live"); // berjaga-jaga kalau kabar "acara mulai" terlewat
        setInterim(next);
      } else if (event === "status") {
        const next = (payload as { status: LiveStatus }).status;
        if (closed) return;
        if (next === "ended" || next === "not_found") return finish(next);
        if (!admitted) return;
        paused = next === "paused";
        setStatus(next);
        if (paused) setInterim(null);
      }
    };
    if (relay) {
      void sync(); // tidak menunggu perantara
      // Saat perantara putus, server tidak ditanya, supaya semua ponsel tidak bertanya bersamaan.
      leave = openRelay({ url: relay, code, onMessage: receive, onOpen: () => void sync(), onDown: () => setOnline(false) }).close;
    } else {
      const channel = db.channel(`acara:${code}`, { config: { private: true } });
      for (const event of ["segment", "interim", "status"]) channel.on("broadcast", { event }, ({ payload }) => receive(event, payload));
      channel.subscribe((state) => {
        if (closed) return;
        setOnline(state === "SUBSCRIBED");
        void sync();
      });
      leave = () => void db.removeChannel(channel);
    }

    const beat = setInterval(sync, HEARTBEAT_MS + Math.random() * 5000);
    const wake = () => { if (document.visibilityState === "visible" && !closed) void sync(); };
    document.addEventListener("visibilitychange", wake);
    const drop = () => { if (!closed) setOnline(false); };
    window.addEventListener("online", wake);
    window.addEventListener("offline", drop);
    return () => {
      closed = true;
      clearInterval(beat);
      clearTimeout(again);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", drop);
      leave();
    };
  }, [code, relay, screen]);

  return { status, info, lines, interim, online, viewer };
}

/** Menjaga layar tetap menyala selama acara, kalau perangkatnya mendukung. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    const ask = () => {
      if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((l) => { lock = l; }, () => {});
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [active]);
}

export const pick = (line: { s: string; t: string | null }, lang: Lang, source: Lang) =>
  lang === source ? line.s : line.t || (line.t === null ? line.s : "");

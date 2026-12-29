"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { dbMessage } from "@/lib/errors";
import { browserClient } from "@/lib/supabase/browser";

export function StartEvent({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    const { error } = await browserClient().rpc("set_event_status", { p_event: id, p_action: "start" });
    if (!error) return router.push(`/acara/${id}/langsung`);
    setBusy(false);
    setError(dbMessage(error));
  }
  return (
    <>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="btn" onClick={start} disabled={busy}>{busy ? "Memulai…" : "Mulai acara"}</button>
    </>
  );
}

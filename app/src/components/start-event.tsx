"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUi } from "./ui-text";
import { dbMessage } from "@/lib/errors";
import { log } from "@/lib/log";
import { errorCode } from "@/lib/log-code";
import { browserClient } from "@/lib/supabase/browser";

export function StartEvent({ id }: { id: string }) {
  const router = useRouter();
  const { t } = useUi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    const { error } = await browserClient().rpc("set_event_status", { p_event: id, p_action: "start" });
    if (!error) return router.push(`/acara/${id}/langsung`);
    setBusy(false);
    setError(dbMessage(error, t));
    log("action.start_failed", { detail: errorCode(error), event: id });
  }
  return (
    <>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="btn" onClick={start} disabled={busy}>{busy ? t.prep.starting : t.prep.start}</button>
    </>
  );
}

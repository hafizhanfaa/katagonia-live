import { redirect } from "next/navigation";
import { UiProvider } from "@/components/ui-text";
import { Operator } from "@/components/live/operator";
import { getAccount, getEvent, getSegments } from "@/lib/data";
import { RELAY_URL, viewerUrl } from "@/lib/env";
import { eventQr } from "@/lib/qr";
import { voiceFor } from "@/lib/speech";
import { serverClient } from "@/lib/supabase/server";
import { getUi, pageTitle } from "@/lib/ui/server";

export const generateMetadata = pageTitle((t) => t.live.title);

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  if (event.status === "draft") redirect(`/acara/${id}`);
  if (event.status === "ended") redirect(`/acara/${id}/transkrip`);
  const db = await serverClient();
  const [{ lang, chosen }, account, segments, qr, elapsed] = await Promise.all([
    getUi(), getAccount(), getSegments(id), eventQr(event.code),
    db.rpc("event_elapsed", { p_event: id }),
  ]);
  if (elapsed.error) throw elapsed.error;
  return (
    <UiProvider lang={lang} chosen={chosen}>
    <Operator
      renderId={crypto.randomUUID()}
      event={event}
      elapsed={elapsed.data as number}
      history={segments.map((s) => ({ id: String(s.seq), source: s.source_text, target: s.target_text, at: s.created_at }))}
      url={viewerUrl(event.code)}
      relay={RELAY_URL}
      qr={qr}
      canOverlay={account.limits?.can_overlay ?? false}
      voice={voiceFor(account.email)}
      sharedQuota={Boolean(process.env.MYMEMORY_EMAIL)}
    />
    </UiProvider>
  );
}

import { LedScreen } from "@/components/live/screens";
import { RELAY_URL } from "@/lib/env";
import { eventQr } from "@/lib/qr";
import { wantedLang } from "@/lib/wanted-lang";

export const metadata = { title: "Layar LED" };

export default async function Page({ params, searchParams }: {
  params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  return <LedScreen relay={RELAY_URL} code={code} wanted={wantedLang((await searchParams).bahasa)} qr={await eventQr(code)} />;
}

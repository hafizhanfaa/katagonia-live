import { BroadcastOverlay } from "@/components/live/screens";
import { RELAY_URL } from "@/lib/env";
import { wantedLang } from "@/lib/wanted-lang";

export const metadata = { title: "Teks untuk video siaran" };

export default async function Page({ params, searchParams }: {
  params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BroadcastOverlay relay={RELAY_URL} code={(await params).code} wanted={wantedLang((await searchParams).bahasa)} />;
}

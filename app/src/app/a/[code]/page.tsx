import { Viewer } from "@/components/live/viewer";
import { RELAY_URL } from "@/lib/env";

export const metadata = { title: "Teks acara" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <Viewer relay={RELAY_URL} code={(await params).code} />;
}

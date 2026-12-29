import { Viewer } from "@/components/live/viewer";

export const metadata = { title: "Teks acara" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <Viewer code={(await params).code} />;
}

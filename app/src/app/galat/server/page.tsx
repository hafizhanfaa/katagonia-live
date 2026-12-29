import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Belum bisa membuka teks", robots: { index: false } };

export default function Page() {
  return <MessagePage title="Belum bisa membuka teks">Ada gangguan sementara. Tunggu sebentar, lalu muat ulang halaman ini.<br /><span lang="en">Captions are unavailable for a moment. Please reload this page shortly.</span></MessagePage>;
}

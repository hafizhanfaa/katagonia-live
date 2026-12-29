import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Tampilan siaran belum aktif", robots: { index: false } };

export default function Page() {
  return <MessagePage title="Tampilan siaran belum aktif">Paket penyelenggara acara ini belum mencakup teks untuk video siaran.<br /><span lang="en">Broadcast captions are not included in this organiser’s plan.</span></MessagePage>;
}

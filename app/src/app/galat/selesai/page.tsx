import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Acara ini sudah selesai", robots: { index: false } };

export default function Page() {
  return <MessagePage title="Acara ini sudah selesai">Teksnya sudah ditutup. Terima kasih sudah mengikuti acara.<br /><span lang="en">This event has ended. Thank you for joining.</span></MessagePage>;
}

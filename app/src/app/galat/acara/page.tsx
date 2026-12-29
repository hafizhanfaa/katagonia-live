import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Acara tidak ditemukan", robots: { index: false } };

export default function Page() {
  return <MessagePage title="Acara tidak ditemukan">Coba pindai ulang kode QR di lokasi acara.<br /><span lang="en">Event not found. Try scanning the QR code at the venue again.</span></MessagePage>;
}

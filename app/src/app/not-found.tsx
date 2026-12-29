import Link from "next/link";
import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <MessagePage title="Halaman tidak ditemukan" action={<Link className="btn" href="/dashboard">Ke dashboard</Link>}>
      Alamatnya salah atau halamannya sudah dihapus.
    </MessagePage>
  );
}

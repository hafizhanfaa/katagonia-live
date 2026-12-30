import { MessagePage } from "@/components/message-page";

export const metadata = { title: "Belum bisa memeriksa akun", robots: { index: false } };

export default function Page() {
  return <MessagePage title="Belum bisa memeriksa akun Anda">Server login sedang terganggu. Anda tidak dikeluarkan. Tunggu sebentar, lalu muat ulang halaman ini.<br /><span lang="en">The sign-in server is unavailable for a moment. You are still signed in. Please reload this page shortly.</span></MessagePage>;
}

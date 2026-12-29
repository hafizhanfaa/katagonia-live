"use client";

import { MessagePage } from "@/components/message-page";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <MessagePage title="Ada gangguan di server" action={<button className="btn" onClick={() => retry()}>Coba lagi</button>}>
      Maaf, halaman ini belum bisa dibuka. Data Anda aman.
      {error.digest && ` Kode untuk dilaporkan: ${error.digest}`}
    </MessagePage>
  );
}

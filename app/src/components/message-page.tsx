import Image from "next/image";

/** Satu halaman pesan untuk semua keadaan: 404, 410, 403, 500, penuh. */
export function MessagePage({ title, children, action, lang }: { title: string; lang?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <main className="center" lang={lang}>
      <Image src="/logo.png" alt="Katagonia Live" width={586} height={137} priority />
      <h1>{title}</h1>
      <p>{children}</p>
      {action}
    </main>
  );
}

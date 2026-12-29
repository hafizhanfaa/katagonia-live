import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-side">
        {/* Halaman awal bukan halaman React, jadi harus dimuat penuh. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/"><Image src="/logo-putih.png" alt="Katagonia Live, ke halaman awal" width={590} height={142} priority /></a>
        <p>Teks langsung dan terjemahan untuk pidato dan presentasi Anda.</p>
      </div>
      <main className="auth-main">{children}</main>
    </div>
  );
}

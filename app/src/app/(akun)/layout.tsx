import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-side">
        <Image src="/logo-putih.png" alt="Katagonia Live" width={590} height={142} priority />
        <p>Teks langsung dan terjemahan untuk pidato dan presentasi Anda.</p>
      </div>
      <main className="auth-main">{children}</main>
    </div>
  );
}

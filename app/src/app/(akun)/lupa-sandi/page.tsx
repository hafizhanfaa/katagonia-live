import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Lupa kata sandi" };

export default function Page() {
  return (
    <div className="box">
      <h1>Lupa kata sandi</h1>
      <p>Tulis email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
      <AuthForm mode="lupa" />
      <p><Link href="/masuk">Kembali ke halaman masuk</Link></p>
    </div>
  );
}

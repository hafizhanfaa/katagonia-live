import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Daftar" };

export default function Page() {
  return (
    <div className="box">
      <h1>Buat akun</h1>
      <AuthForm mode="daftar" />
      <p>Sudah punya akun? <Link href="/masuk">Masuk</Link></p>
    </div>
  );
}

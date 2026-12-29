import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Masuk" };

/** Hanya alamat di dalam aplikasi ini, bukan situs lain. */
const safeNext = (value: unknown) =>
  typeof value === "string" && /^\/[a-z0-9]/i.test(value) && !value.includes("\\") ? value : "/dashboard";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <div className="box">
      <h1>Masuk</h1>
      {params.pesan === "tautan" && (
        <p className="notice error" role="alert">Tautan dari email sudah dipakai atau kedaluwarsa. Minta tautan baru lewat “Lupa kata sandi”, atau coba masuk.</p>
      )}
      <AuthForm mode="masuk" next={safeNext(params.lanjut)} />
      <p><Link href="/lupa-sandi">Lupa kata sandi?</Link></p>
      <p>Belum punya akun? <Link href="/daftar">Daftar</Link></p>
    </div>
  );
}

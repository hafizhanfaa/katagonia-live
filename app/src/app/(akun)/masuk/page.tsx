import { AuthForm } from "@/components/auth/form";

export const metadata = { title: "Masuk" };

/** Hanya alamat di dalam aplikasi ini, bukan situs lain. */
const safeNext = (value: unknown) =>
  typeof value === "string" && /^\/[a-z0-9]/i.test(value) && !value.includes("\\") ? value : "/dashboard";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <AuthForm mode="masuk" next={safeNext(params.lanjut)} notice={params.pesan === "tautan" ? "link" : undefined} done={params.pesan === "aktif" ? "activated" : params.pesan === "dihapus" ? "deleted" : undefined} />;
}

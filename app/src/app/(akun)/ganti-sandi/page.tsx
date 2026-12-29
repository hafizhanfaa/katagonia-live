import { AuthForm } from "@/components/auth/form";
import { getAccount } from "@/lib/data";
import { serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Ganti kata sandi" };

export default async function Page() {
  const account = await getAccount();
  const { data } = await (await serverClient()).auth.getClaims();
  // Yang datang dari tautan lupa kata sandi tidak ditanya sandi lama. Supabase memeriksa hal yang sama.
  const methods = (data?.claims.amr ?? []).map((entry) => (typeof entry === "string" ? entry : entry.method));
  return <AuthForm mode="ganti" account={account.email} askCurrent={!methods.some((m) => m !== "password")} />;
}

import { AuthForm } from "@/components/auth/form";
import { getAccount } from "@/lib/data";

export const metadata = { title: "Ganti kata sandi" };

export default async function Page() {
  const account = await getAccount();
  return <AuthForm mode="ganti" account={account.email} />;
}

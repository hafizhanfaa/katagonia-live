import { AuthForm } from "@/components/auth-form";
import { getAccount } from "@/lib/data";

export const metadata = { title: "Ganti kata sandi" };

export default async function Page() {
  const account = await getAccount();
  return (
    <div className="box">
      <h1>Ganti kata sandi</h1>
      <p>Untuk akun {account.email}.</p>
      <AuthForm mode="ganti" />
    </div>
  );
}

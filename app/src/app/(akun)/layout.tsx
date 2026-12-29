import "@fontsource-variable/geist";
import { AuthShell } from "@/components/auth/shell";
import "./akun.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}

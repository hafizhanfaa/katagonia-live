import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/geist";
import "./globals.css";
import { ErrorWatch } from "@/components/error-watch";

export const metadata: Metadata = {
  title: { default: "Katagonia Live", template: "%s | Katagonia Live" },
  description: "Teks langsung, terjemahan, dan transkrip untuk pidato dan presentasi.",
};
export const viewport: Viewport = { themeColor: "#283272" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // halaman yang dibuat saat build tidak punya `nonce`, sehingga skripnya ditolak browser
  return (
    <html lang="id">
      <body>{children}<ErrorWatch /></body>
    </html>
  );
}

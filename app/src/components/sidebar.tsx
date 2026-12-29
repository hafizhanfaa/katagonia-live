"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icons";

const MENU = [
  { href: "/dashboard", label: "Acara", icon: "mic" },
  { href: "/transkrip", label: "Transkrip", icon: "text" },
  { href: "/glosarium", label: "Glosarium", icon: "book" },
  { href: "/pengaturan", label: "Pengaturan", icon: "gear" },
  { href: "/langganan", label: "Langganan", icon: "card" },
] as const;

function activeHref(path: string) {
  if (path.endsWith("/transkrip")) return "/transkrip";
  if (path.startsWith("/acara")) return "/dashboard";
  return MENU.find((m) => path.startsWith(m.href))?.href;
}

export function Sidebar({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path; // menu menutup sendiri setelah pindah halaman
  return (
    <div className={`side no-print${open ? " open" : ""}`}>
      <div className="side-bar">
        <Link href="/dashboard"><Image src="/logo-putih.png" alt="Katagonia Live" width={590} height={142} priority /></Link>
        <button className="menu-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpenAt(open ? null : path)}>
          {open ? "Tutup" : "Menu"}
        </button>
      </div>
      <nav id="menu" aria-label="Menu utama">
        <ul>
          {MENU.map((m) => (
            <li key={m.href}>
              <Link href={m.href} aria-current={activeHref(path) === m.href ? "page" : undefined}>
                <Icon name={m.icon} />{m.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}

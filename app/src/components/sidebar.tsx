"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "./icons";
import { useUi } from "./ui-text";

// Kelompok pertama untuk pekerjaan acara, kelompok kedua untuk akun.
const GROUPS = [
  [
    { href: "/dashboard", label: "events", icon: "mic" },
    { href: "/transkrip", label: "transcripts", icon: "text" },
    { href: "/glosarium", label: "glossary", icon: "book" },
  ],
  [
    { href: "/pengaturan", label: "settings", icon: "gear" },
    { href: "/langganan", label: "plan", icon: "card" },
    { href: "/laporan", label: "reports", icon: "inbox" },
  ],
] as const;
const MENU = GROUPS.flat();

function activeHref(path: string) {
  if (path.endsWith("/transkrip")) return "/transkrip";
  if (path.startsWith("/acara")) return "/dashboard";
  return MENU.find((m) => path.startsWith(m.href))?.href;
}

export function Sidebar({ admin, children }: { admin: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const { t } = useUi();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const open = openAt === path; // menu menutup sendiri setelah pindah halaman
  return (
    <div
      className={`side no-print${open ? " open" : ""}`}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpenAt(null);
        toggle.current?.focus();
      }}
    >
      <div className="side-bar">
        <Link href="/dashboard"><Image src="/logo-putih.png" alt="Katagonia Live" width={590} height={142} priority /></Link>
        <button ref={toggle} className="menu-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpenAt(open ? null : path)}>
          {open ? t.menu.close : t.menu.open}
        </button>
      </div>
      <nav id="menu" aria-label={t.menu.main}>
        {GROUPS.map((group) => (
          <ul key={group[0].href}>
            {group.filter((m) => admin || m.href !== "/laporan").map((m) => (
              <li key={m.href}>
                <Link href={m.href} aria-current={activeHref(path) === m.href ? "page" : undefined}>
                  <Icon name={m.icon} />{t.menu[m.label]}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </nav>
      {children}
    </div>
  );
}

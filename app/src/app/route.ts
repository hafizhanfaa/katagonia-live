import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

/**
 * Halaman awal: web pemasaran, dengan tombol sesuai status login.
 * Disajikan sebagai HTML biasa karena gayanya (public/beranda/style.css)
 * akan bertabrakan dengan gaya aplikasi kalau dimuat lewat layout.tsx.
 */
const template = readFile(path.join(process.cwd(), "src/beranda/index.html"), "utf8");

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

const LOGIN = `<a class="btn-login" href="/masuk" id="loginBtn" data-i18n="nav.login">Login</a>`;

function userMenu(name: string, email: string) {
  const first = name.trim().split(/\s+/)[0] || email;
  return `<div class="user-menu" id="userMenu">
            <button class="btn-login user-btn" id="userBtn" type="button" aria-expanded="false" aria-controls="userDrop">
              <span class="user-avatar" aria-hidden="true">${escape([...first][0]?.toUpperCase() ?? "")}</span>
              <span class="user-name" id="userName">${escape(first)}</span>
            </button>
            <div class="user-drop" id="userDrop" hidden>
              <p class="user-email">${escape(email)}</p>
              <a href="/dashboard" data-i18n="nav.dashboard">Open dashboard</a>
              <form method="post" action="/auth/keluar">
                <button type="submit" data-i18n="nav.logout">Log out</button>
              </form>
            </div>
          </div>`;
}

/** Sama dengan `heroAlt` di public/beranda/script.js. */
const HERO = {
  en: "The Katagonia Live operator screen on a laptop, with the same text in another language on a phone",
  id: "Layar operator Katagonia Live di laptop, dengan teks yang sama dalam bahasa lain di ponsel",
};

export async function GET(request: NextRequest) {
  // Cookie ditulis script.js saat bahasa dipilih, supaya gambar yang dimuat langsung yang benar.
  const lang = (request.nextUrl.searchParams.get("lang") ?? request.cookies.get("katagonia-lang")?.value) === "id" ? "id" : "en";
  const db = await serverClient();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  const parts: Record<string, string> = {
    akun: claims ? userMenu(String(claims.user_metadata?.name ?? ""), String(claims.email ?? "")) : LOGIN,
    bahasa: lang,
    gambar: HERO[lang],
    paket: claims ? "/langganan" : "/daftar",
    pesan: !claims && request.nextUrl.searchParams.get("bye") === "1" ? "loggedOut" : "",
  };
  const html = (await template).replace(/\{\{(\w+)\}\}/g, (_, key: string) => parts[key]);
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

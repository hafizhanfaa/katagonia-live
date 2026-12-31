import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { appPolicy, homePolicy } from "@/lib/csp";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { FORGET, sessionOptions } from "@/lib/supabase/remember";
import { sessionGone } from "@/lib/supabase/session";

const PUBLIC = ["/masuk", "/daftar", "/lupa-sandi", "/auth", "/galat"];
/** Pustaka login mengulang sampai 25 detik sebelum menyerah. Layar kosong selama itu terasa seperti rusak. */
const AUTH_MS = 8_000;
const CODE = /^[a-z0-9]{10}$/;

const errorPage = (request: NextRequest, name: string, status: number) =>
  NextResponse.rewrite(new URL(`/galat/${name}`, request.url), { status, request });

/** Tautan penonton: beri kode HTTP yang benar sebelum halaman dibuat. */
async function viewerGate(request: NextRequest) {
  const [, , code = "", view = ""] = request.nextUrl.pathname.split("/");
  if (!CODE.test(code) || !["", "layar", "siaran"].includes(view)) return errorPage(request, "acara", 404);
  let event: { status: string; overlay: boolean };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/peek_event`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_code: code }),
      cache: "no-store",
    });
    if (!res.ok) return errorPage(request, "server", 503);
    event = await res.json();
  } catch {
    return errorPage(request, "server", 503);
  }
  if (event.status === "not_found") return errorPage(request, "acara", 404);
  if (event.status === "ended") return errorPage(request, "selesai", 410);
  if (view === "siaran" && !event.overlay) return errorPage(request, "paket", 403);
  return NextResponse.next({ request });
}

/** Next membaca `nonce` dari header permintaan, browser dari header jawaban. */
export async function proxy(request: NextRequest) {
  const rules = request.nextUrl.pathname === "/" ? homePolicy() : appPolicy(btoa(crypto.randomUUID()));
  request.headers.set("Content-Security-Policy", rules);
  const response = await route(request);
  response.headers.set("Content-Security-Policy", rules);
  return response;
}

async function route(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/a" || pathname.startsWith("/a/")) return viewerGate(request);

  let response = NextResponse.next({ request });
  const stop = new AbortController();
  const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { fetch: (url, init) => fetch(url, { ...init, signal: stop.signal }) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) response.cookies.set(name, value, sessionOptions(options, request.cookies.has(FORGET)));
      },
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => { resolve(null); stop.abort(); }, AUTH_MS); });
  const answer = await Promise.race([db.auth.getClaims(), late]);
  clearTimeout(timer);
  const claims = answer?.data?.claims;
  const isPublic = pathname === "/" || PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const go = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };
  if (!claims && !isPublic) {
    if (!answer || !sessionGone(answer.error)) return errorPage(request, "akun", 503);
    return go(`/masuk?lanjut=${encodeURIComponent(pathname + request.nextUrl.search)}`);
  }
  if (claims && (pathname === "/masuk" || pathname === "/daftar")) return go("/dashboard");
  return response;
}

export const config = {
  matcher: ["/((?!_next/|beranda/|.*\\.(?:png|ico|svg|txt|woff2?)$).*)"],
};

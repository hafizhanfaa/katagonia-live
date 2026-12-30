import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { FORGET, sessionOptions } from "@/lib/supabase/remember";
import { sessionGone } from "@/lib/supabase/session";

const PUBLIC = ["/masuk", "/daftar", "/lupa-sandi", "/auth", "/galat"];
const CODE = /^[a-z0-9]{10}$/;

const errorPage = (request: NextRequest, name: string, status: number) =>
  NextResponse.rewrite(new URL(`/galat/${name}`, request.url), { status });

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
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/a" || pathname.startsWith("/a/")) return viewerGate(request);

  let response = NextResponse.next({ request });
  const db = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) response.cookies.set(name, value, sessionOptions(options, request.cookies.has(FORGET)));
      },
    },
  });
  const { data, error } = await db.auth.getClaims();
  const isPublic = pathname === "/" || PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  const go = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };
  if (!data?.claims && !isPublic) {
    if (!sessionGone(error)) return errorPage(request, "akun", 503);
    return go(`/masuk?lanjut=${encodeURIComponent(pathname + request.nextUrl.search)}`);
  }
  if (data?.claims && (pathname === "/masuk" || pathname === "/daftar")) return go("/dashboard");
  return response;
}

export const config = {
  matcher: ["/((?!_next/|beranda/|.*\\.(?:png|ico|svg|txt|woff2?)$).*)"],
};

// Alat bersama untuk tes browser. Butuh Supabase lokal dan aplikasi di BASE.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

export const BASE = process.env.BASE ?? "http://localhost:3000";
const MAIL = process.env.MAIL ?? "http://127.0.0.1:54324";
const SHOTS = path.resolve(process.env.SHOTS ?? "e2e/hasil");
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(BASE)) throw new Error("Tes ini hanya untuk aplikasi lokal.");
mkdirSync(SHOTS, { recursive: true });

process.loadEnvFile(".env.local");
const run = promisify(execFile);
const bin = path.resolve("node_modules/.bin/agent-browser");
export const stamp = randomUUID().slice(0, 8);

export function browser(name, flags = "", options = []) {
  const ab = async (...args) => {
    try {
      const { stdout } = await run(bin, ["--session", `${name}-${stamp}`, "--args", `--no-sandbox${flags}`, ...options, ...args], { timeout: 40_000 });
      return stdout.trim();
    } catch (e) {
      throw new Error(`[${name}] agent-browser ${args.join(" ")}\n${e.stdout ?? ""}${e.stderr ?? e.message}`);
    }
  };
  return {
    ab,
    open: (url) => ab("open", url.startsWith("http") ? url : BASE + url),
    size: (w, h) => ab("set", "viewport", String(w), String(h)),
    fill: (label, value) => ab("find", "label", label, "fill", value),
    click: (role, name) => ab("find", "role", role, "click", "--name", name),
    text: (t) => ab("wait", "--text", t),
    url: (glob) => ab("wait", "--url", glob),
    until: (js) => ab("wait", "--fn", js),
    js: async (code) => JSON.parse(await ab("eval", code)),
    shot: (file) => ab("screenshot", path.join(SHOTS, `${file}.png`)),
    close: () => ab("close").catch(() => {}),
  };
}
export const status = async (url) => (await fetch(BASE + url, { redirect: "manual" })).status;
export function equal(actual, wanted, what) {
  if (JSON.stringify(actual) !== JSON.stringify(wanted)) throw new Error(`${what}: dapat ${JSON.stringify(actual)}, seharusnya ${JSON.stringify(wanted)}`);
}
export const step = (t) => console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(3)} dtk  ${t}`);
const began = Date.now();

export async function activationLink(email, kind = "type=email") {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (messages?.length) {
      const mail = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
      const link = mail.HTML.match(/href="([^"]+\/auth\/confirm[^"]+)"/)[1].replaceAll("&amp;", "&");
      if (link.includes(kind)) return link.replace(/^http:\/\/(localhost|127\.0\.0\.1):\d+/, BASE);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Email aktivasi tidak datang.");
}
/** Tautan seperti di email bawaan Supabase, yang dipakai sebelum pengirim email sendiri dipasang. */
export function defaultLink(link, type) {
  const token = new URL(link).searchParams.get("token_hash");
  const back = `${BASE}/auth/confirm${type === "recovery" ? "?type=recovery" : ""}`;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify?token=${token}&type=${type}&redirect_to=${encodeURIComponent(back)}`;
}
export async function signIn(b, email, password, path) {
  if (path) await b.open(path);
  await b.fill("Email", email);
  await b.ab("find", "label", "Password", "fill", password, "--exact");
  await b.click("button", "Log in");
}
export async function register(b, name, builtInEmail = false, fullName = `Uji ${name}`) {
  const email = `e2e-${name}-${stamp}@example.test`;
  const password = `Sandi1-${stamp}`;
  await b.open("/daftar");
  await b.fill("Full name", fullName);
  await b.fill("Email", email);
  await b.ab("find", "label", "Password", "fill", password, "--exact");
  await b.fill("Confirm password", password);
  await b.ab("check", "[name=terms]");
  await b.click("button", "Create account");
  await b.text("Check your email");
  const link = await activationLink(email);
  await b.open(builtInEmail ? defaultLink(link, "signup") : link);
  await b.text("Your account is active");
  await signIn(b, email, password);
  await b.url("**/dashboard");
  return { email, password };
}

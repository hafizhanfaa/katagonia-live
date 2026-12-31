// Mencoba membobol daftar, masuk, dan sesi lewat browser sungguhan. Semua temuan dikumpulkan dulu, baru dilaporkan.
import { createServer } from "node:http";
import { activationLink, BASE, browser, defaultLink, register, signIn, stamp, status, step } from "./alat.mjs";

const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const holes = [];
function safe(what, ok, detail = "") {
  console.log(`  ${ok ? "aman " : "CELAH"}  ${what}${ok || detail === "" ? "" : `: ${JSON.stringify(detail)}`}`);
  if (!ok) holes.push(what);
}
async function api(path, { token, method = "POST", body, headers = {} } = {}) {
  const r = await fetch(API + path, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: KEY, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...headers },
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
}
const login = (email, password) => api("/auth/v1/token?grant_type=password", { body: { email, password } });
const refresh = (token) => api("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: token } });
async function setPassword(b, password, current) {
  await b.text("Create a new password");
  if (current) await b.ab("find", "label", "Current password", "fill", current, "--exact");
  await b.fill("New password", password);
  await b.fill("Confirm password", password);
  await b.click("button", "Save password");
}
const cookies = async (b) => JSON.parse(await b.ab("cookies", "get", "--json")).data.cookies.filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name));
const header = (list) => list.map((c) => `${c.name}=${c.value}`).join("; ");
const page = (path, cookie) => fetch(BASE + path, { redirect: "manual", headers: { cookie } });
function session(list) {
  const raw = list.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map((c) => decodeURIComponent(c.value)).join("");
  return JSON.parse(raw.startsWith("base64-") ? Buffer.from(raw.slice(7), "base64url").toString() : raw);
}
const ani = browser("ani"), budi = browser("budi"), thief = browser("maling"), all = [ani, budi, thief];

/** Daftar dan aktivasi. */
async function signUp() {
  const email = `e2e-baru-${stamp}@example.test`, first = `Penyerang1-${stamp}`, second = `Pemilik1-${stamp}`;
  await api("/auth/v1/signup", { body: { email, password: first } });
  const inactive = await login(email, first), wrong = await login(email, "Salah12345");
  safe("akun belum aktif tidak bisa masuk", inactive.status === 400 && inactive.json.error_code === "email_not_confirmed", inactive.json);
  safe("sandi salah tidak membocorkan status aktivasi", wrong.json.error_code === "invalid_credentials", wrong.json);

  // Penyerang mendaftarkan email orang lain lebih dulu, lalu pemilik aslinya mendaftar dan mengaktifkan.
  await new Promise((r) => setTimeout(r, 1500));
  await api("/auth/v1/signup", { body: { email, password: second } });
  const link = await activationLink(email);
  await thief.open(link.replace(/token_hash=.{6}/, "token_hash=000000"));
  await thief.url("**/masuk?pesan=tautan");
  safe("tautan aktivasi yang diubah ditolak", true);
  await thief.open(link);
  await thief.text("Your account is active");
  safe("aktivasi tidak membuat orang langsung masuk", (await cookies(thief)).length === 0);
  await thief.open(link);
  safe("tautan aktivasi hanya berlaku sekali", (await thief.js(`location.pathname + location.search`)) === "/masuk?pesan=tautan");

  // Supabase memakai sandi pendaftar pertama. Pemilik asli harus tahu, lalu bisa merebut akunnya kembali.
  const intruder = await login(email, first);
  await signIn(thief, email, second, "/masuk");
  await thief.text("Email or password is incorrect.");
  await thief.open("/lupa-sandi");
  await thief.fill("Email", email);
  await thief.click("button", "Send link");
  await thief.text("Check your email");
  await thief.open(defaultLink(await activationLink(email, "type=recovery"), "recovery")); // tautan bawaan, seperti di situs asli
  await thief.url("**/ganti-sandi");
  await setPassword(thief, `Pemilik2-${stamp}`);
  await thief.url("**/dashboard");
  safe("sandi pendaftar pertama mati setelah pemilik email mengganti sandi", (await login(email, first)).status === 400);
  safe("sesi pendaftar pertama ikut mati", (await refresh(intruder.json.refresh_token)).status === 400);
  safe("sandi pemilik asli berlaku", (await login(email, `Pemilik2-${stamp}`)).status === 200);
  await thief.ab("cookies", "clear");

  const weak = [];
  for (const password of ["Pen-1", "aaaaaaaa", "12345678", "sandi12345", "Sandi12345"]) {
    const r = await api("/auth/v1/signup", { body: { email: `e2e-lemah-${password}-${stamp}@example.test`, password } });
    if (r.status === 200) weak.push(password);
  }
  safe("server menolak sandi lemah walaupun formulir dilewati", !weak.length, weak);
  step("daftar dan aktivasi");
}

/** Akses ke data orang lain, memakai sesi yang sah. */
async function crossAccount() {
  const own = session(await cookies(ani)).access_token, other = session(await cookies(budi)).access_token;
  const victim = (await api("/rest/v1/events?select=id,code,owner_id", { token: other, headers: { Prefer: "return=representation" }, body: { title: "Rahasia Budi", kind: "seminar", speaker_name: "", source_lang: "id", target_lang: null } })).json;
  const event = Array.isArray(victim) ? victim[0] : null;
  if (!event) throw new Error(`Acara uji gagal dibuat: ${JSON.stringify(victim)}`);
  for (const table of ["profiles", "events", "segments", "questions", "event_viewers", "glossary_terms", "plan_limits", "reports", "report_images", "system_logs"]) {
    const r = await api(`/rest/v1/${table}?select=*`, { method: "GET" });
    safe(`tanpa login tidak bisa membaca ${table}`, r.status >= 400, r);
  }
  const seen = await api(`/rest/v1/events?select=*&id=eq.${event.id}`, { method: "GET", token: own });
  safe("acara akun lain tidak terbaca", seen.json?.length === 0, seen);
  const people = await api("/rest/v1/profiles?select=*", { method: "GET", token: own });
  safe("profil akun lain tidak terbaca", people.json?.length === 1, people.json?.length);
  const rename = await api(`/rest/v1/events?id=eq.${event.id}`, { method: "PATCH", token: own, body: { title: "Dibajak" }, headers: { Prefer: "return=representation" } });
  safe("acara akun lain tidak bisa diubah", rename.status >= 400 || rename.json?.length === 0, rename);
  for (const [fn, args] of [["set_event_status", { p_event: event.id, p_action: "start" }], ["delete_event", { p_event: event.id }], ["add_segment", { p_event: event.id, p_client: crypto.randomUUID(), p_source: "x", p_target: null, p_duration_ms: 1 }], ["close_event", { p_event: event.id, p_reason: "x" }], ["usage_of", { p_owner: event.owner_id }], ["close_idle_events", {}]]) {
    const r = await api(`/rest/v1/rpc/${fn}`, { token: own, body: args });
    safe(`perintah ${fn} untuk acara akun lain ditolak`, r.status >= 400, r);
  }
  const me = people.json[0].id;
  const upgrade = await api(`/rest/v1/profiles?id=eq.${me}`, { method: "PATCH", token: own, body: { plan: "enterprise" } });
  safe("tidak bisa memberi paket ke diri sendiri", upgrade.status >= 400, upgrade);
  const promote = await api(`/rest/v1/profiles?id=eq.${me}`, { method: "PATCH", token: own, body: { is_admin: true } });
  safe("tidak bisa menjadikan diri sendiri admin", promote.status >= 400, promote);
  const told = await api("/rest/v1/rpc/send_report", { token: other, body: { p_body: "Laporan rahasia Budi", p_page: "/", p_browser: "", p_image: Buffer.from([255, 216, 255, 224, 0]).toString("base64") } });
  if (told.status !== 200) throw new Error(`Laporan uji gagal dikirim: ${JSON.stringify(told)}`);
  const shot = await page(`/laporan/gambar/${told.json}`, header(await cookies(ani)));
  safe("gambar laporan dijawab 404 untuk akun lain", shot.status === 404, shot.status);
  const strangerShot = await page(`/laporan/gambar/${told.json}`, "");
  safe("gambar laporan tidak terbuka tanpa login", strangerShot.status === 307, strangerShot.status);
  for (const table of ["reports", "report_images", "system_logs"]) {
    const r = await api(`/rest/v1/${table}?select=*`, { method: "GET", token: own });
    safe(`pelanggan tidak bisa membaca ${table}`, r.json?.length === 0, r);
  }
  const erase = await api(`/rest/v1/reports?id=eq.${told.json}`, { method: "DELETE", token: own, headers: { Prefer: "return=representation" } });
  safe("pelanggan tidak bisa menghapus laporan", erase.json?.length === 0, erase);
  const hidden = await page("/laporan", header(await cookies(ani))), html = await hidden.text();
  safe("halaman Laporan masuk dijawab 404 untuk pelanggan", hidden.status === 404 && !html.includes("rahasia Budi"), hidden.status);
  safe("menu Laporan masuk tidak muncul untuk pelanggan", (await ani.js(`document.querySelectorAll('a[href="/laporan"]').length`)) === 0);
  const forged = await api("/rest/v1/events", { token: own, body: { title: "Titipan", kind: "seminar", source_lang: "id", owner_id: event.owner_id } });
  safe("tidak bisa membuat acara atas nama akun lain", forged.status >= 400, forged);
  const [head, body] = own.split(".");
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  const fake = [Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ ...claims, sub: event.owner_id, role: "service_role" })).toString("base64url"), ""].join(".");
  const faked = await api("/rest/v1/profiles?select=*", { method: "GET", token: fake });
  safe("tanda login palsu ditolak", faked.status === 401, faked);
  const tampered = await api("/rest/v1/profiles?select=*", { method: "GET", token: [head, fake.split(".")[1], own.split(".")[2]].join(".") });
  safe("tanda login yang diubah isinya ditolak", tampered.status === 401, tampered);
  step("data akun lain");
}

/** Situs jebakan di alamat lain. */
async function trapSite() {
  const pages = {
    "/keluar": `<form method=post action="${BASE}/auth/keluar"></form><script>document.forms[0].submit()</script>`,
  };
  const server = createServer((q, r) => r.writeHead(200, { "Content-Type": "text/html" }).end(pages[q.url] ?? "")).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const trap = `http://127.0.0.1:${server.address().port}`;
  await budi.open(`${trap}/keluar`);
  await budi.url("**/?bye=1");
  await budi.open("/dashboard");
  safe("situs lain tidak bisa mengeluarkan Anda", (await budi.js(`location.pathname`)) === "/dashboard");
  server.close();
  step("situs jebakan");
}

/** Sesi: cookie, keluar, dan ganti sandi. */
async function sessions(a) {
  const jar = await cookies(ani);
  safe("cookie sesi tidak ikut terkirim dari situs lain", jar.every((c) => ["Lax", "Strict"].includes(c.sameSite)), jar.map((c) => c.sameSite));
  const stolen = header(jar), token = session(jar);
  safe("salinan sesi berlaku sebelum keluar (pembanding)", (await page("/pengaturan", stolen)).status === 200);

  // Laptop kedua masuk, lalu laptop pertama mengganti sandi.
  await signIn(thief, a.email, a.password, "/masuk");
  await thief.url("**/dashboard");
  const second = header(await cookies(thief));
  const changed = await api("/auth/v1/user", { method: "PUT", token: token.access_token, body: { password: `Curi1-${stamp}` } });
  safe("sesi curian tidak bisa mengganti sandi tanpa sandi lama", changed.status === 400 && changed.json.error_code === "current_password_required", changed);
  const next = `Ganti1-${stamp}`;
  await ani.open("/pengaturan");
  await ani.click("link", "Ganti kata sandi");
  await setPassword(ani, next, "Salah12345");
  await ani.text("Current password is incorrect.");
  safe("sandi lama yang salah ditolak di formulir", (await login(a.email, a.password)).status === 200);
  await setPassword(ani, next, a.password);
  await ani.url("**/dashboard");
  safe("sandi lama mati setelah diganti", (await login(a.email, a.password)).status === 400);
  safe("perangkat lain keluar setelah sandi diganti", (await page("/pengaturan", second)).status !== 200);
  a.password = next;

  await ani.open("/lupa-sandi");
  await ani.fill("Email", a.email);
  await ani.click("button", "Send link");
  await ani.text("Check your email");
  const link = await activationLink(a.email, "type=recovery");
  await ani.open(link);
  await ani.url("**/ganti-sandi");
  const fresh = `Baru1-${stamp}`;
  safe("dari tautan lupa sandi tidak ditanya sandi lama", (await ani.js(`document.querySelector("#current") === null`)));
  await setPassword(ani, fresh);
  await ani.url("**/dashboard");
  safe("sandi lama mati setelah lupa sandi", (await login(a.email, a.password)).status === 400);
  await thief.ab("cookies", "clear");
  await thief.open(link);
  safe("tautan lupa sandi hanya berlaku sekali", (await thief.js(`location.pathname`)) === "/masuk");
  a.password = fresh;

  const last = await cookies(ani), old = session(last);
  await ani.open("/dashboard");
  await ani.click("button", "Keluar");
  await ani.until(`location.pathname === "/"`);
  safe("cookie sesi terhapus setelah keluar", (await cookies(ani)).length === 0);
  safe("salinan sesi mati di aplikasi setelah keluar", (await page("/pengaturan", header(last))).status !== 200);
  safe("sesi yang sudah keluar tidak bisa diperpanjang", (await refresh(old.refresh_token)).status === 400);
  const direct = await api("/rest/v1/events?select=id", { method: "GET", token: old.access_token });
  if (direct.status === 200) console.log("  batas  salinan sesi masih bisa membaca data akun itu di database sampai paling lama 1 jam setelah keluar");
  await ani.ab("back");
  await new Promise((r) => setTimeout(r, 1200));
  safe("tombol Kembali tidak membuka data setelah keluar", !(await ani.js(`document.body.innerText`)).includes("tersisa dari") && (await ani.js(`location.pathname`)) !== "/dashboard", await ani.js(`location.pathname`));
  step("sesi, keluar, dan ganti sandi");
}

/** Menghapus akun: hanya dengan kata sandi, dan tidak ada yang tersisa untuk dipakai lagi. */
async function deleting(a) {
  const second = (await login(a.email, a.password)).json, token = second.access_token;
  const rpc = (name, body) => api(`/rest/v1/rpc/${name}`, { token, body });
  const [e] = (await api("/rest/v1/events?select=id,code", { token, headers: { Prefer: "return=representation" }, body: { title: "Acara terakhir", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: null } })).json;
  const submit = async (password) => {
    await budi.fill("Kata sandi Anda", password);
    await budi.click("button", "Hapus selamanya");
  };
  // Paket hanya bisa diberikan dari server.
  const secret = process.env.SUPABASE_SECRET_KEY;
  await api(`/rest/v1/profiles?id=eq.${second.user.id}`, { method: "PATCH", headers: { apikey: secret, Authorization: `Bearer ${secret}` }, body: { plan: "pro", plan_since: new Date().toISOString() } });
  const started = await rpc("set_event_status", { p_event: e.id, p_action: "start" });
  if (started.status >= 400) throw new Error(`Acara tidak mulai: ${JSON.stringify(started.json)}`);
  await budi.open("/pengaturan");
  await budi.click("button", "Hapus akun");
  await budi.shot("36-hapus-akun");
  await submit(a.password);
  await budi.text("Masih ada acara yang berjalan");
  await rpc("set_event_status", { p_event: e.id, p_action: "end" });
  await submit("Bukan1-sandinya");
  await budi.text("Kata sandi salah.");
  await budi.size(390, 844);
  await budi.shot("37-ponsel-hapus-akun");
  await budi.size(1280, 577);
  safe("akun tidak terhapus dengan sandi salah atau saat acara berjalan", (await login(a.email, a.password)).status === 200);
  await budi.click("button", "Batal");
  await budi.click("button", "Hapus akun");
  safe("sandi tidak tertinggal setelah dialog ditutup", (await budi.js(`document.querySelector("dialog[open] input").value`)) === "");

  const last = await cookies(budi);
  await submit(a.password);
  await budi.url("**/masuk?pesan=dihapus");
  await budi.text("Your account has been deleted.");
  await budi.shot("38-akun-terhapus");
  safe("akun yang dihapus tidak bisa masuk lagi", (await login(a.email, a.password)).json.error_code === "invalid_credentials");
  safe("sesi di perangkat lain ikut mati", (await refresh(second.refresh_token)).status === 400);
  safe("cookie sesi terhapus setelah hapus akun", (await cookies(budi)).length === 0);
  safe("salinan sesi tidak membuka aplikasi setelah hapus akun", (await page("/pengaturan", header(last))).status !== 200);
  const rest = await api("/rest/v1/events?select=id", { method: "GET", token });
  safe("salinan sesi tidak menemukan data lagi", !rest.json?.length, rest.json);
  const again = await api("/rest/v1/events", { token, body: { title: "Acara hantu", kind: "pidato", speaker_name: "", source_lang: "id", target_lang: null } });
  safe("salinan sesi tidak bisa membuat acara", again.status >= 400, again.json);
  safe("tautan acara milik akun itu mati", (await status(`/a/${e.code}`)) >= 400, await status(`/a/${e.code}`));
  await budi.ab("back");
  await new Promise((r) => setTimeout(r, 1200));
  safe("tombol Kembali tidak membuka akun yang sudah dihapus", !(await budi.js(`document.body.innerText`)).includes("Masuk sebagai"));
  step("hapus akun");
}

/** Skrip dan tujuan data yang tidak terdaftar ditolak browser, sedangkan skrip aplikasinya sendiri tetap jalan. */
async function scripts(b, path) {
  await b.open(path);
  const [own, ran, sent] = await b.js(`(async () => {
    const own = await new Promise((done) => {
      const seen = [];
      new ReportingObserver((list) => seen.push(...list.map((r) => r.body.effectiveDirective + " " + r.body.blockedURL)), { types: ["csp-violation"], buffered: true }).observe();
      setTimeout(() => done(seen), 500);
    });
    const script = document.createElement("script");
    script.textContent = "window.disusupi = 1";
    document.body.append(script);
    const sent = await fetch("${API.replace(/\d+$/, "54324")}/api/v1/info", { mode: "no-cors" }).then(() => 1, () => 0);
    return [own, window.disusupi ?? 0, sent];
  })()`);
  safe(`pelindung tidak menahan skrip milik ${path}`, own.length === 0, own);
  safe(`skrip susupan ditolak di ${path}`, ran === 0);
  safe(`data tidak bisa dikirim ke alamat lain dari ${path}`, sent === 0);
}

/** Alamat tujuan setelah masuk. */
async function redirects(a) {
  for (const to of ["//contoh.test", "https://contoh.test", "/\\contoh.test", "javascript:alert(1)"]) {
    await thief.ab("cookies", "clear");
    await signIn(thief, a.email, a.password, `/masuk?lanjut=${encodeURIComponent(to)}`);
    await thief.url("**/dashboard");
    safe(`tautan masuk tidak bisa melempar ke ${to}`, (await thief.js(`location.origin`)) === BASE);
  }
  step("alamat tujuan");
}

let crash;
try {
  const [a, b] = await Promise.all([
    register(ani, "ani", false, `<img src=x onerror="window.kena=1">`), register(budi, "budi2"), signUp(),
  ]);
  for (const path of ["/", "/dashboard", "/pengaturan"]) {
    await ani.open(path);
    safe(`nama berisi kode tidak dijalankan di ${path}`, (await ani.js(`window.kena ?? 0`)) === 0 && (await ani.js(`document.querySelectorAll('img[src="x"]').length`)) === 0);
  }
  for (const path of ["/dashboard", "/transkrip", "/glosarium", "/pengaturan", "/langganan", "/acara/baru", "/ganti-sandi", "/laporan"]) safe(`${path} tanpa login dialihkan`, (await status(path)) === 307);
  await crossAccount();
  const known = await api("/auth/v1/recover", { body: { email: b.email } }), unknown = await api("/auth/v1/recover", { body: { email: `tidak-ada-${stamp}@example.test` } });
  safe("lupa sandi tidak membocorkan email terdaftar", known.status === unknown.status && JSON.stringify(known.json) === JSON.stringify(unknown.json), [known, unknown]);
  for (const path of ["/", "/masuk", "/dashboard"]) {
    const { headers } = await page(path, header(await cookies(budi)));
    safe(`${path} tidak bisa ditempel di situs lain`, headers.get("content-security-policy")?.includes("frame-ancestors 'none'") === true);
  }
  for (const path of ["/", "/dashboard", "/pengaturan", "/tidak-ada", "/a/tidakada99"]) await scripts(budi, path);
  await thief.ab("cookies", "clear");
  for (const path of ["/daftar", "/masuk", "/lupa-sandi"]) await scripts(thief, path);
  step("pelindung browser");
  await trapSite();
  await sessions(a);
  await Promise.all([redirects(a), deleting(b)]);
} catch (e) {
  crash = e;
} finally {
  await Promise.all(all.map((b) => b.close()));
}
if (crash) console.error(crash.message);
console.log(holes.length ? `CELAH: ${holes.length}\n- ${holes.join("\n- ")}` : crash ? "BERHENTI" : "AMAN semua");
if (crash || holes.length) process.exitCode = 1;

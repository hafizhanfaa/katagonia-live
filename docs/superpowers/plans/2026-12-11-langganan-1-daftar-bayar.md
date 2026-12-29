# Langganan — Rencana 1: Daftar, Bayar, Paket Aktif — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pelanggan perorangan bisa memilih paket di web pemasaran, mendaftar, membayar (IDR atau USD + PPN), dan otomatis masuk dashboard dengan paket aktif.

**Architecture:** Aplikasi Next.js baru di `app/` di samping web statis `web/`. Supabase hanya untuk login (Auth); data langganan diakses lewat SQL biasa (`pg`) di belakang antarmuka `Db` sehingga bisa diuji dengan PGlite (Postgres di memori). Pembayaran lewat antarmuka `PaymentGateway` dengan dua implementasi: Xendit (sungguhan) dan `fake` (untuk uji lokal & e2e). Paket hanya aktif dari webhook yang terverifikasi.

**Tech Stack:** Node 22, Next.js 15 (App Router, TypeScript, server actions), `@supabase/ssr` + `@supabase/supabase-js`, `pg`, `@electric-sql/pglite` (dev), Vitest, Playwright (sudah terpasang), Resend (email).

**Spec:** `docs/superpowers/specs/2026-12-11-langganan-design.md`

**Di luar rencana ini (rencana berikutnya):** Rencana 2 — dashboard: upgrade prorata, ganti periode, berhenti. Rencana 3 — tugas terjadwal (tagihan H-7, pengingat H-3/H-1, masa tenggang 3 hari, berakhir, reset jam). Rencana 4 — admin + Enterprise + halaman legal.

## Global Constraints

- Mata uang: `IDR` dan `USD` saja. Uang disimpan sebagai bilangan bulat satuan terkecil: IDR = rupiah, USD = sen.
- Harga per tagihan (dari `web/script.js:252`; tahunan = harga per bulan × 12):
  - starter monthly: IDR 299000 · USD 1900 sen
  - starter annual: IDR 2868000 · USD 18000 sen
  - pro monthly: IDR 899000 · USD 5900 sen
  - pro annual: IDR 8628000 · USD 56400 sen
- Jatah jam: starter 10 jam/bulan (600 menit), pro 40 jam/bulan (2400 menit). Enterprise tidak bisa dibeli lewat checkout.
- PPN: harga belum termasuk PPN; tarif dari tabel `settings` kunci `tax_rate_bp` (basis poin), bawaan `1100` (= 11%). Pajak = `round_half_up(subtotal × bp / 10000)` per tagihan, berlaku juga untuk USD.
- USD hanya boleh dibayar dengan kartu (`payment_methods: ["CREDIT_CARD"]`); IDR semua metode.
- Mata uang dan periode terkunci per langganan.
- Status langganan: `pending_payment` · `active` · `grace` · `ended`. Maksimal satu langganan yang bukan `ended` per user.
- Harga SELALU diambil dari database, tidak pernah dari URL/form.
- Semua teks tampilan dua bahasa EN/ID; bahasa dari cookie `katagonia-lang` (`en` bawaan), sama dengan kunci localStorage web.
- Zona waktu tampilan: `Asia/Jakarta`.
- Tampilan memakai ulang `web/style.css`, `web/auth.css`, `web/assets/`.

## Review Focus

1. **Jumlah/mata uang di webhook tidak sama dengan tagihan** → paket TIDAK aktif, tagihan berstatus `amount_mismatch` (uji di Task 6).
2. **Webhook datang dua kali atau terbalik urutannya** (PAID dua kali; EXPIRED sesudah PAID) → aktivasi tepat sekali, EXPIRED diabaikan (uji di Task 6).
3. **Tombol bayar diklik dua kali / tombol kembali** → memakai ulang tagihan `pending` yang belum kedaluwarsa, tidak membuat langganan kedua (uji di Task 5).
4. **User yang sudah aktif membuka checkout lagi** → ditolak `already_subscribed`, diarahkan ke dashboard (uji di Task 5).
5. **URL diubah-ubah** (`plan=enterprise`, `interval=weekly`, `currency=EUR`) → dianggap tidak valid, user diarahkan memilih paket; tidak pernah ditagih harga yang salah (uji di Task 2).

---

### Task 1: Kerangka aplikasi, skema database, helper uji

**Files:**
- Create: `app/package.json`, `app/tsconfig.json`, `app/next.config.ts`, `app/vitest.config.ts`, `app/.env.example`, `app/.gitignore`
- Create: `app/src/lib/env.ts`, `app/src/lib/db.ts`
- Create: `app/supabase/migrations/0001_billing.sql`, `app/supabase/seed.sql`
- Create: `app/test/helpers/pglite.ts`
- Test: `app/test/schema.test.ts`, `app/test/env.test.ts`

**Interfaces:**
- Produces:
  - `interface Db { query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> }`
  - `getDb(): Db` — pool `pg` dari `DATABASE_URL` (singleton).
  - `getEnv(): Env` dengan `Env = { DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, APP_URL, MARKETING_URL, PAYMENT_PROVIDER: "xendit" | "fake", XENDIT_SECRET_KEY?, XENDIT_CALLBACK_TOKEN?, RESEND_API_KEY?, MAIL_FROM }`; melempar `Error("Missing env: <NAMA>")`; XENDIT_* wajib bila provider `xendit`.
  - `createTestDb(): Promise<Db>` — PGlite + stub Supabase + migrasi + seed.
  - Tabel (lihat Step 3).

- [ ] **Step 1: Buat proyek** — `app/package.json` dengan skrip `dev`, `build`, `start`, `test` (`vitest run`), `e2e` (`playwright test --trace off`); dependensi sesuai Tech Stack. `npm install` di `app/`.

- [ ] **Step 2: Tulis uji yang gagal**

```ts
// app/test/schema.test.ts
test("seed berisi 8 harga sesuai web", async () => {
  const db = await createTestDb();
  const { rows } = await db.query("select plan_code, interval, currency, unit_amount from prices order by 1,2,3");
  expect(rows).toEqual([
    { plan_code: "pro", interval: "annual", currency: "IDR", unit_amount: "8628000" },
    { plan_code: "pro", interval: "annual", currency: "USD", unit_amount: "56400" },
    { plan_code: "pro", interval: "monthly", currency: "IDR", unit_amount: "899000" },
    { plan_code: "pro", interval: "monthly", currency: "USD", unit_amount: "5900" },
    { plan_code: "starter", interval: "annual", currency: "IDR", unit_amount: "2868000" },
    { plan_code: "starter", interval: "annual", currency: "USD", unit_amount: "18000" },
    { plan_code: "starter", interval: "monthly", currency: "IDR", unit_amount: "299000" },
    { plan_code: "starter", interval: "monthly", currency: "USD", unit_amount: "1900" },
  ]);
});
test("profil dibuat otomatis saat user Auth dibuat", ...)   // insert auth.users dengan raw_user_meta_data {full_name:"Sari"} → profiles.full_name = "Sari", role = "user"
test("hanya satu langganan non-ended per user", ...)        // insert 2× status pending_payment → error unique violation
test("tax_rate_bp bawaan 1100", ...)
// app/test/env.test.ts
test("getEnv melempar bila XENDIT_SECRET_KEY kosong saat provider xendit", ...) // pesan "Missing env: XENDIT_SECRET_KEY"
```

- [ ] **Step 3: Jalankan, pastikan gagal** — `cd app && npx vitest run test/schema.test.ts test/env.test.ts` → FAIL (modul tidak ada).

- [ ] **Step 4: Tulis migrasi `0001_billing.sql`**
  - `profiles(id uuid pk references auth.users on delete cascade, full_name text not null, email text not null, role text not null default 'user' check (role in ('user','admin')), company_name text, npwp text, created_at timestamptz default now())` + trigger `on auth.users insert` yang mengisi dari `raw_user_meta_data->>'full_name'` dan `email`.
  - `plans(code text pk check in ('starter','pro','enterprise'), name text, minutes_per_month int not null, self_serve boolean not null)`
  - `prices(plan_code text references plans, interval text check in ('monthly','annual'), currency text check in ('IDR','USD'), unit_amount bigint not null, primary key(plan_code, interval, currency))`
  - `settings(key text pk, value jsonb not null)`
  - `subscriptions(id uuid pk default gen_random_uuid(), user_id uuid not null references profiles, plan_code, interval, currency, status text check in ('pending_payment','active','grace','ended'), period_start timestamptz, period_end timestamptz, cancel_at_period_end boolean default false, pending_change jsonb, created_at timestamptz default now())` + `unique index one_open_sub on subscriptions(user_id) where status <> 'ended'`
  - `invoices(id uuid pk, subscription_id uuid references subscriptions, user_id uuid, kind text check in ('new','renewal','upgrade'), currency, subtotal bigint, tax bigint, total bigint, status text check in ('pending','paid','expired','amount_mismatch'), gateway_invoice_id text unique, payment_url text, expires_at timestamptz, paid_at timestamptz, payment_method text, created_at timestamptz default now())`
  - `usage_periods(subscription_id uuid references subscriptions, period_month date, minutes_quota int, minutes_used int default 0, primary key(subscription_id, period_month))`
  - `webhook_events(id text pk, payload jsonb, received_at timestamptz default now())`
  - RLS aktif di semua tabel; kebijakan `select` untuk `authenticated` hanya baris milik `auth.uid()` (profiles, subscriptions, invoices, usage_periods); `plans`/`prices` boleh dibaca semua. Tidak ada kebijakan tulis (server memakai koneksi `DATABASE_URL` yang melewati RLS).
  - `seed.sql`: tiga plans (enterprise `self_serve=false`, minutes 0), delapan prices dari Global Constraints, `settings('tax_rate_bp', '1100')`.

- [ ] **Step 5: Tulis `createTestDb()`** — PGlite baru; buat stub: `create schema auth; create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$; create role authenticated; create role anon;`, lalu jalankan migrasi + seed. Bungkus `pglite.query` ke bentuk `Db`.

- [ ] **Step 6: Tulis `env.ts` dan `db.ts`** sesuai Interfaces.

- [ ] **Step 7: Jalankan uji** — `npx vitest run` → PASS.

- [ ] **Step 8: Commit** — `git add app && git commit -m "feat(app): scaffold subscription app with billing schema"`

---

### Task 2: Harga, PPN, tanggal periode, dan parameter pesanan

**Files:**
- Create: `app/src/billing/pricing.ts`, `app/src/billing/order-params.ts`, `app/src/lib/money.ts`
- Test: `app/test/billing/pricing.test.ts`, `app/test/billing/order-params.test.ts`

**Interfaces:**
- Produces:
  - `type PlanCode = "starter" | "pro"`; `type Interval = "monthly" | "annual"`; `type Currency = "IDR" | "USD"`
  - `quote(unitAmount: number, taxRateBp: number): { subtotal: number; tax: number; total: number }`
  - `periodMonths(interval: Interval): 1 | 12`
  - `addMonths(date: Date, months: number): Date` — tanggal dijepit ke akhir bulan (31 Jan + 1 = 28/29 Feb), jam tetap.
  - `getPrice(db: Db, plan: PlanCode, interval: Interval, currency: Currency): Promise<{ unitAmount: number; minutesPerMonth: number }>`
  - `getTaxRateBp(db: Db): Promise<number>`
  - `parseOrderParams(q: Record<string, string | string[] | undefined>): { plan: PlanCode; interval: Interval; currency: Currency } | null`
  - `formatMoney(minor: number, currency: Currency, lang: "en" | "id"): string`

- [ ] **Step 1: Tulis uji yang gagal**

```ts
expect(quote(899000, 1100)).toEqual({ subtotal: 899000, tax: 98890, total: 997890 });
expect(quote(2868000, 1100)).toEqual({ subtotal: 2868000, tax: 315480, total: 3183480 });
expect(quote(56400, 1100)).toEqual({ subtotal: 56400, tax: 6204, total: 62604 });
expect(quote(1900, 1100)).toEqual({ subtotal: 1900, tax: 209, total: 2109 });
expect(quote(15, 1100).tax).toBe(2);        // 1.65 → 2 (half up)
expect(addMonths(new Date("2027-01-31T03:00:00Z"), 1).toISOString()).toBe("2027-02-28T03:00:00.000Z");
expect(addMonths(new Date("2026-12-11T03:00:00Z"), 12).toISOString()).toBe("2027-12-11T03:00:00.000Z");
expect(parseOrderParams({ plan: "pro", interval: "annual", currency: "USD" })).toEqual({ plan: "pro", interval: "annual", currency: "USD" });
expect(parseOrderParams({ plan: "pro" })).toEqual({ plan: "pro", interval: "monthly", currency: "IDR" });
expect(parseOrderParams({ plan: "enterprise" })).toBeNull();
expect(parseOrderParams({ plan: "pro", interval: "weekly" })).toBeNull();
expect(parseOrderParams({ plan: "pro", currency: "EUR" })).toBeNull();
expect(parseOrderParams({ plan: ["pro", "starter"] })).toBeNull();
expect(formatMoney(997890, "IDR", "id")).toBe("Rp997.890");
expect(formatMoney(62604, "USD", "en")).toBe("$626.04");
// getPrice/getTaxRateBp diuji dengan createTestDb(): pro/annual/IDR → { unitAmount: 8628000, minutesPerMonth: 2400 }
```

- [ ] **Step 2: Jalankan, pastikan gagal** — `npx vitest run test/billing` → FAIL.
- [ ] **Step 3: Implementasikan** fungsi di Interfaces (`formatMoney` memakai `Intl.NumberFormat`, lalu hapus spasi agar cocok dengan uji).
- [ ] **Step 4: Jalankan uji** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(billing): pricing, tax and order params"`

---

### Task 3: Login, daftar, lupa password (Supabase Auth)

**Files:**
- Create: `app/src/auth/supabase-server.ts`, `app/src/auth/session.ts`, `app/src/i18n/{index.ts,en.ts,id.ts}`
- Create: `app/src/app/layout.tsx`, `app/src/app/globals.css` (impor gaya dari `web/style.css` + `web/auth.css`; salin aset yang dipakai ke `app/public/`)
- Create: `app/src/app/(auth)/register/{page.tsx,actions.ts}`, `login/…`, `forgot-password/…`, `reset-password/…`, `app/src/app/auth/callback/route.ts`
- Create: `app/src/middleware.ts` (refresh sesi Supabase)
- Test: `app/test/auth/next-url.test.ts`

**Interfaces:**
- Consumes: `parseOrderParams` (Task 2), `getEnv` (Task 1)
- Produces:
  - `getUser(): Promise<{ id: string; email: string } | null>`; `requireUser(nextPath: string): Promise<{ id; email }>` — bila belum login `redirect("/login?next=" + encodeURIComponent(nextPath))`
  - `safeNextPath(next: string | undefined): string` — hanya path relatif yang diawali `/` dan bukan `//`; selain itu `"/dashboard"`
  - `t(lang, key)` dan `getLang(): "en" | "id"` dari cookie `katagonia-lang`

- [ ] **Step 1: Tulis uji gagal** untuk `safeNextPath`: `"/checkout?plan=pro"` → sama; `"//evil.com"`, `"https://evil.com"`, `undefined` → `"/dashboard"`.
- [ ] **Step 2: Jalankan** → FAIL. **Step 3: Implementasikan** `safeNextPath`, lalu **Step 4** → PASS.
- [ ] **Step 5: Buat halaman**
  - Register: nama lengkap (≥2 karakter), email, password (≥8, huruf+angka), konfirmasi, centang syarat — aturan & pesan sama dengan `web/auth.js`. `supabase.auth.signUp({ email, password, options: { data: { full_name } } })`. Menerima `plan/interval/currency` dari URL; setelah berhasil `redirect("/checkout?" + params)` bila `parseOrderParams` valid, selain itu `/dashboard`. Bila konfirmasi email aktif di Supabase, tampilkan "Cek email Anda" dan bawa `next` di link konfirmasi lewat `/auth/callback?next=…`.
  - Login: `signInWithPassword` → `redirect(safeNextPath(next))`. Link "Lupa password?".
  - Forgot/Reset: `resetPasswordForEmail(email, { redirectTo: APP_URL + "/auth/callback?next=/reset-password" })`; reset memanggil `updateUser({ password })`.
  - Pesan galat tidak membocorkan apakah email terdaftar ("Email atau password salah").
- [ ] **Step 6: Cek manual** — `npm run dev` dengan proyek Supabase uji; daftar → masuk → keluar → lupa password. Hasil: semua halaman berfungsi EN & ID.
- [ ] **Step 7: Commit** — `git commit -m "feat(app): supabase auth pages"`

---

### Task 4: Antarmuka pembayaran — Xendit dan gateway palsu

**Files:**
- Create: `app/src/payments/gateway.ts`, `app/src/payments/xendit.ts`, `app/src/payments/fake.ts`, `app/src/app/fake-pay/[id]/page.tsx`
- Test: `app/test/payments/xendit.test.ts`

**Interfaces:**
- Produces:
  - ```ts
    interface CreateInvoiceInput { externalId: string; currency: Currency; totalMinor: number; payerEmail: string; description: string; successUrl: string; failureUrl: string }
    interface GatewayInvoice { gatewayInvoiceId: string; paymentUrl: string; expiresAt: Date }
    interface PaymentGateway { createInvoice(i: CreateInvoiceInput): Promise<GatewayInvoice> }
    function getGateway(): PaymentGateway   // dari env PAYMENT_PROVIDER
    function toGatewayAmount(minor: number, currency: Currency): number   // IDR → minor; USD → minor/100
    ```
  - `XenditGateway(secretKey, fetchFn = fetch)` → `POST https://api.xendit.co/v2/invoices`, Basic auth `secretKey:`, body `{ external_id, amount, currency, payer_email, description, invoice_duration: 86400, success_redirect_url, failure_redirect_url, payment_methods? }` (`["CREDIT_CARD"]` bila USD). Respons `{ id, invoice_url, expiry_date }`. Status non-2xx → `Error("xendit_error:<status>")`.
  - `FakeGateway` → id `fake_<externalId>`, url `APP_URL/fake-pay/<id>`. Halaman `fake-pay` (hanya bila `PAYMENT_PROVIDER=fake`, selain itu 404) punya tombol "Bayar" dan "Biarkan kedaluwarsa" yang mem-POST payload berbentuk callback Xendit ke `/api/xendit/webhook` dengan token dari env.

- [ ] **Step 1: Tulis uji gagal** dengan `fetchFn` tiruan: USD 62604 sen → body `amount: 626.04`, `currency: "USD"`, `payment_methods: ["CREDIT_CARD"]`; IDR → `amount: 997890` tanpa `payment_methods`; header `Authorization: "Basic " + base64("sk_test:")`; respons 400 → melempar `xendit_error:400`.
- [ ] **Step 2: Jalankan** → FAIL. **Step 3: Implementasikan.** **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(payments): xendit and fake gateways"`

---

### Task 5: Checkout — ringkasan pesanan dan membuat tagihan

**Files:**
- Create: `app/src/billing/repo.ts`, `app/src/billing/checkout.ts`
- Create: `app/src/app/checkout/{page.tsx,actions.ts}`, `app/src/app/checkout/pending/page.tsx`, `app/src/app/api/invoices/[id]/status/route.ts`
- Test: `app/test/billing/checkout.test.ts`

**Interfaces:**
- Consumes: `Db`, `createTestDb` (1), `getPrice`, `getTaxRateBp`, `quote`, `parseOrderParams` (2), `requireUser` (3), `PaymentGateway` (4)
- Produces:
  - `getOpenSubscription(db, userId): Promise<Subscription | null>` (status ≠ ended)
  - `getInvoice(db, id): Promise<Invoice | null>`; `getInvoiceForUser(db, id, userId)`
  - ```ts
    type CheckoutResult = { ok: true; paymentUrl: string; invoiceId: string } | { ok: false; error: "already_subscribed" }
    startCheckout(deps: { db: Db; gateway: PaymentGateway; appUrl: string; now?: Date },
                  user: { id: string; email: string },
                  order: { plan: PlanCode; interval: Interval; currency: Currency }): Promise<CheckoutResult>
    ```
  - `Subscription`, `Invoice` = tipe baris tabel (camelCase).

- [ ] **Step 1: Tulis uji gagal** (PGlite + gateway tiruan yang mencatat panggilan)

```ts
test("pesanan baru: langganan pending_payment + tagihan dengan PPN", async () => {
  const r = await startCheckout(deps, user, { plan: "pro", interval: "monthly", currency: "IDR" });
  expect(r.ok).toBe(true);
  // subscriptions: 1 baris status 'pending_payment', plan pro, interval monthly, currency IDR
  // invoices: kind 'new', subtotal 899000, tax 98890, total 997890, status 'pending', payment_url dari gateway
  // gateway dipanggil dengan externalId = invoice.id, totalMinor 997890, successUrl = appUrl + "/checkout/pending?invoice=" + invoice.id
});
test("klik dua kali: memakai ulang tagihan pending yang belum kedaluwarsa", ...)  // 2× startCheckout sama → 1 subscription, 1 invoice, gateway dipanggil 1×, paymentUrl sama
test("pesanan berbeda saat masih pending: tagihan lama ditandai expired, langganan diperbarui", ...) // pro→starter: subscription tetap 1 baris (plan starter), invoice lama 'expired', invoice baru subtotal 299000
test("tagihan pending sudah lewat expires_at: dibuat tagihan baru", ...)
test("sudah aktif → already_subscribed, gateway tidak dipanggil", ...)
test("harga diambil dari database", ...)  // ubah prices pro monthly IDR jadi 100000 → subtotal 100000
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan `repo.ts` dan `startCheckout`** dalam satu transaksi (`begin`/`commit`) untuk baris database; panggil gateway sesudah baris tagihan dibuat, lalu simpan `gateway_invoice_id`, `payment_url`, `expires_at`. Bila gateway gagal, hapus tagihan yang baru dibuat dan lempar ulang galatnya.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Halaman**
  - `/checkout`: `requireUser("/checkout?…")`; `parseOrderParams` null → redirect ke `MARKETING_URL + "#pricing"`; user aktif → redirect `/dashboard`. Tampilkan paket, periode, jatah jam, subtotal, PPN 11%, total (`formatMoney`), catatan "USD hanya kartu", kolom opsional nama perusahaan + NPWP (disimpan ke `profiles`). Tombol "Bayar" → server action `startCheckout` → `redirect(paymentUrl)`.
  - `/checkout/pending?invoice=…`: memeriksa `/api/invoices/[id]/status` tiap 3 detik (hanya tagihan milik user; selain itu 404); `paid` → `/dashboard?welcome=1`; `expired` → pesan + tombol "Coba lagi"; `amount_mismatch` → "Pembayaran sedang kami periksa, tim kami akan menghubungi Anda".
- [ ] **Step 6: Commit** — `git commit -m "feat(billing): checkout summary and invoice creation"`

---

### Task 6: Webhook pembayaran — aktivasi paket dan kwitansi email

**Files:**
- Create: `app/src/billing/webhook.ts`, `app/src/mail/mailer.ts`, `app/src/mail/receipt.ts`, `app/src/app/api/xendit/webhook/route.ts`
- Test: `app/test/billing/webhook.test.ts`, `app/test/mail/receipt.test.ts`

**Interfaces:**
- Consumes: `repo` (5), `addMonths`, `periodMonths`, `getPrice` (2), `toGatewayAmount` (4)
- Produces:
  - `interface Mailer { send(m: { to: string; subject: string; html: string }): Promise<void> }`; `getMailer()` → Resend bila `RESEND_API_KEY` ada, selain itu mencetak ke console.
  - `receiptEmail(inv: Invoice, sub: Subscription, lang: "en" | "id"): { subject: string; html: string }`
  - `verifyCallbackToken(header: string | null, expected: string): boolean` (perbandingan `timingSafeEqual`)
  - ```ts
    type XenditInvoiceCallback = { id: string; external_id: string; status: "PAID" | "SETTLED" | "EXPIRED"; paid_amount?: number; currency: string; paid_at?: string; payment_method?: string }
    type WebhookOutcome = "activated" | "expired" | "duplicate" | "ignored" | "amount_mismatch" | "unknown_invoice"
    handleInvoiceCallback(deps: { db: Db; mailer: Mailer }, payload: XenditInvoiceCallback): Promise<WebhookOutcome>
    ```
  - Route: token salah → 401; selain itu selalu 200 `{ outcome }` (agar Xendit tidak mengulang terus), galat tak terduga → 500.

- [ ] **Step 1: Tulis uji gagal**

```ts
test("PAID: tagihan lunas, langganan aktif 1 periode, jatah jam bulan ini dibuat, email terkirim", async () => {
  // checkout pro monthly IDR, lalu callback { id: gatewayId, external_id: invoiceId, status: "PAID", paid_amount: 997890, currency: "IDR", paid_at: "2026-12-11T03:00:00.000Z", payment_method: "QRIS" }
  expect(outcome).toBe("activated");
  // invoice: status 'paid', paid_at 2026-12-11T03:00Z, payment_method 'QRIS'
  // subscription: status 'active', period_start 2026-12-11T03:00Z, period_end 2027-01-11T03:00Z
  // usage_periods: period_month '2026-12-01', minutes_quota 2400, minutes_used 0
  // mailer.send dipanggil 1× ke email user, subject berisi "Kwitansi" (lang id) / "Receipt" (en)
});
test("tahunan: period_end 12 bulan kemudian", ...)                  // 2027-12-11T03:00Z
test("PAID dikirim dua kali → kedua kalinya 'duplicate', email tetap 1×", ...)
test("EXPIRED sesudah PAID → 'ignored', langganan tetap active", ...)
test("EXPIRED untuk tagihan pending → invoice 'expired', langganan tetap pending_payment", ...)
test("paid_amount kurang → 'amount_mismatch', langganan tidak aktif", ...)
test("currency USD untuk tagihan IDR → 'amount_mismatch'", ...)
test("USD: paid_amount 626.04 cocok dengan total 62604 sen → 'activated'", ...)
test("external_id tidak dikenal → 'unknown_invoice'", ...)
test("verifyCallbackToken: token beda/null → false", ...)
```

- [ ] **Step 2: Jalankan** → FAIL.
- [ ] **Step 3: Implementasikan `handleInvoiceCallback`**
  - Kunci idempoten `webhook_events.id = payload.id + ":" + payload.status`; `insert … on conflict do nothing`, bila tidak tersisip → `"duplicate"`. `SETTLED` diperlakukan sama dengan `PAID`.
  - Satu transaksi; `select … for update` baris tagihan; tagihan bukan `pending` → `"ignored"`.
  - Cocokkan `currency` dan `toGatewayAmount(total) === paid_amount`; tidak cocok → status `amount_mismatch`, catat `console.error`.
  - Aktivasi `kind = 'new'`: `period_start = paid_at`, `period_end = addMonths(paid_at, periodMonths(interval))`, upsert `usage_periods` untuk bulan berjalan menurut `Asia/Jakarta` dengan `minutes_quota` dari `plans`.
  - Email dikirim sesudah commit; gagal kirim email dicatat, tidak membatalkan aktivasi.
- [ ] **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(billing): verified webhook activates subscriptions"`

---

### Task 7: Dashboard pelanggan (baca saja) dan penyambungan web pemasaran

**Files:**
- Create: `app/src/billing/dashboard.ts`, `app/src/app/dashboard/page.tsx`, `app/src/app/page.tsx` (redirect ke `/dashboard`)
- Modify: `web/script.js` (`renderPrices`, sekitar baris 377–384), `web/index.html:38,304,320` (link Login & tombol paket)
- Modify: `web/login.html`, `web/register.html` → halaman pengalih; Delete: `web/auth.js`
- Test: `app/test/billing/dashboard.test.ts`

**Interfaces:**
- Consumes: `repo` (5), `formatMoney` (2), `requireUser` (3)
- Produces:
  - ```ts
    type DashboardView =
      | { state: "none" }                                   // belum pernah pesan
      | { state: "pending_payment"; invoiceId: string; paymentUrl: string | null }
      | { state: "active" | "grace"; plan: PlanCode; interval: Interval; currency: Currency; periodEnd: Date;
          minutesUsed: number; minutesQuota: number; cancelAtPeriodEnd: boolean }
      | { state: "ended"; plan: PlanCode; periodEnd: Date }
    getDashboard(db: Db, userId: string, now: Date): Promise<{ view: DashboardView; invoices: Invoice[] }>  // invoices terbaru dulu, tanpa status 'expired'
    ```

- [ ] **Step 1: Tulis uji gagal** — user baru → `{ state: "none" }`, invoices `[]`; sesudah checkout → `pending_payment` dengan paymentUrl; sesudah PAID → `active`, `minutesQuota 2400`, `minutesUsed 0`, `periodEnd 2027-01-11T03:00Z`, 1 invoice berstatus `paid`.
- [ ] **Step 2: Jalankan** → FAIL. **Step 3: Implementasikan `getDashboard`.** **Step 4: Jalankan** → PASS.
- [ ] **Step 5: Halaman `/dashboard`** sesuai sketsa di spec bagian 4: kartu paket + status, bilah sisa jam (`sisa = quota − used`, tampil dalam jam 1 desimal), tanggal berlaku (`Asia/Jakarta`), riwayat pembayaran (tanggal, paket, periode, total, status). `none`/`ended` → tombol "Pilih paket" ke `MARKETING_URL#pricing`; `pending_payment` → tombol "Lanjutkan pembayaran". Tombol Perpanjang/Upgrade/Berhenti tampil nonaktif dengan label "Segera" (dikerjakan di Rencana 2). `?welcome=1` → pesan sambutan. Tombol Keluar.
- [ ] **Step 6: Sambungkan web pemasaran**
  - Di `web/script.js` tambahkan konstanta `APP_URL` (dibaca dari `<meta name="katagonia-app-url">` di `index.html`, bawaan `http://localhost:3000`), dan di `renderPrices()` set `href` tombol `.plan-btn[data-plan-link]` ke `APP_URL + "/register?plan=<p>&interval=<state.period>&currency=<state.currency>"`.
  - `web/index.html`: tambahkan `data-plan-link="starter|pro"` pada dua tombol, link Login → `APP_URL/login`.
  - `login.html`/`register.html` diganti dengan pengalih kecil yang meneruskan query ke `APP_URL/login` / `APP_URL/register`; hapus `web/auth.js` dan logika sesi demo di `web/script.js`; menu "K User / Log out" diganti satu link "Login" ke `APP_URL/login`.
- [ ] **Step 7: Commit** — `git commit -m "feat: read-only dashboard and marketing site links"`

---

### Task 8: Uji menyeluruh (e2e) dengan gateway palsu

**Files:**
- Create: `app/playwright.config.ts`, `app/e2e/subscribe.spec.ts`, `app/README.md` (cara menjalankan, isi `.env`, sandbox Xendit)

**Interfaces:**
- Consumes: semua task sebelumnya; `PAYMENT_PROVIDER=fake`, Supabase proyek uji dengan konfirmasi email dimatikan.

- [ ] **Step 1: Tulis uji e2e**
  - `pricing → daftar → ringkasan → bayar → dashboard`: buka `web/index.html` (disajikan `npx serve web`), pilih Tahunan + USD, klik Pro → form daftar terisi; daftar user acak → ringkasan menampilkan `$564.00`, PPN `$62.04`, total `$626.04` → Bayar → halaman fake-pay → "Bayar" → dashboard menampilkan "Pro", "40", status aktif.
  - `kedaluwarsa`: checkout Starter Bulanan IDR → fake-pay "Biarkan kedaluwarsa" → pending menampilkan pesan kedaluwarsa + "Coba lagi".
  - `bahasa`: set cookie `katagonia-lang=id` → ringkasan menampilkan "Rp" dan teks Indonesia.
  - Viewport desktop dan iPhone 13.
- [ ] **Step 2: Jalankan** — `cd app && npm run e2e` → semua PASS.
- [ ] **Step 3: Uji sandbox Xendit (manual)** — `PAYMENT_PROVIDER=xendit` dengan kunci test, callback URL diarahkan ke tunnel; bayar simulasi VA dan QRIS → dashboard aktif, email kwitansi masuk; kirim ulang callback dari dashboard Xendit → status tidak berubah, email tidak dobel. Catat hasilnya di `app/README.md`.
- [ ] **Step 4: Commit** — `git commit -m "test: end-to-end subscribe flow"`

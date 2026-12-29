# Login & Registrasi Form PHP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti alur JS + API JSON dengan halaman PHP ber-form (`login.php`, `register.php`, `logout.php`, `index.php`) tanpa menurunkan keamanan.

**Architecture:** Semua aturan (DB, rate limit, session, CSRF, validasi, escaping) di `server/lib.php` + `server/messages.php`. Tiap halaman di `web/` me-`require __DIR__ . '/../server/lib.php'`, memproses POST, lalu redirect 303 (PRG) atau merender ulang form dengan error. JS hanya tampilan.

**Tech Stack:** PHP 8.2 (`C:/xampp/php/php.exe`), MariaDB 10.4 XAMPP, vanilla JS. Tanpa Composer.

**Spec:** `docs/superpowers/specs/2026-12-15-php-forms-auth-design.md` (database & aturan validasi dari `docs/superpowers/specs/2026-12-14-mysql-auth-design.md` tetap berlaku).

## Global Constraints
- Kredensial hanya di `server/config.php` (gitignored) / env `KATAGONIA_DB_*`. Error tak terduga → HTML 500 generik; body tidak boleh memuat `PDO`, `SQLSTATE`, nama DB, atau path file. `display_errors=0`.
- SQL hanya prepared statement (`EMULATE_PREPARES=false`).
- Setiap output data ke HTML lewat `e()` = `htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')`. Password tidak pernah dicetak ulang.
- Rate limit per IP (`REMOTE_ADDR`): POST register 5/3600, POST login 10/900 + per email (sha256) 5/900 (semua percobaan), POST logout 30/60, GET `index.php`/`login.php`/`register.php` 120/60 per halaman. Lewat → 429 + `Retry-After` (detik, > 0).
- Setiap POST: Origin (jika ada) host:port == `HTTP_HOST`, dan field `csrf` == `$_SESSION['csrf']` (`hash_equals`, 64 hex). Gagal → 403, `data-key="csrf"`.
- Status render ulang form: 422 validasi, 401 login salah, 409 email terdaftar, 403 CSRF/Origin, 429 rate limit. Sukses → 303.
- Validasi: email trim+lowercase ≤190 `FILTER_VALIDATE_EMAIL`; nama trim 2–60 char tanpa `\p{Cc}`; password register 8–72 byte, huruf & angka, tanpa `\p{Cc}`; password login 1–72 byte tanpa `\p{Cc}`; konfirmasi == password; `terms` wajib dicentang. Plan selalu `starter`.
- Session: cookie `KATAGONIA_SID` HttpOnly, SameSite=Lax, `secure` jika HTTPS, strict mode, save path `server/sessions/`. Login: `session_regenerate_id(true)`, rotasi token CSRF, `remember=1` → cookie Max-Age 2592000, selain itu cookie sesi (tanpa Max-Age/Expires). Umur server: 30 hari (remember) / 86400 s (tidak); env tes `KATAGONIA_SESSION_MAX_SHORT`.
- Markup error: field → `<p class="field-error" aria-live="polite" data-key="KEY">teks EN</p>` + class `has-error` pada `.field`; umum → `<p class="form-alert" id="formAlert" role="alert" data-key="KEY">teks EN</p>` (atribut `hidden` jika kosong); toast → `<body … data-flash="KEY">`.
- Kunci pesan (EN di `server/messages.php`, EN+ID di JS): `required, name, email, password, passwordLong, confirm, terms, exists, wrong, rateLimited, server, csrf, pleaseLogin, welcome, loggedOut`.
- Commit berbahasa Indonesia, tanpa trailer Co-Authored-By.

## Review Focus
- Pengunjung membuka login, lalu login dengan "Ingat saya": session anonim sudah aktif, cookie harus dikirim ulang dengan Max-Age 2592000 (tes `remember cookie after anonymous session`).
- Form dikirim ulang setelah token kedaluwarsa / tab lama → 403 `csrf` dengan form utuh, bukan halaman putih (tes `stale csrf re-renders form`).
- `redirect` jahat (`//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)`, `../server/config.php`) → selalu `index.php` (tes `open redirect blocked`).
- Isian yang dirender ulang memuat `"><script>` → ter-escape di atribut `value` (tes `xss in re-rendered value`).
- Cookie sesi palsu → tidak diterima; server mengeluarkan ID baru (tes `forged session id replaced`).

---

### Task 1: Inti PHP + halaman login & daftar

**Files:**
- Modify: `server/lib.php`
- Create: `server/messages.php`, `web/login.php` (dari `web/login.html`), `web/register.php` (dari `web/register.html`), `tests/web_test.php`
- Modify: `web/auth.js`, `tests/run.sh`
- Delete: `web/login.html`, `web/register.html`, `web/api/` (semua), `tests/api_test.php`

**Interfaces (Produces, di `server/lib.php`):**
- Tetap: `db(): PDO`, `valid_email(mixed): ?string`, `is_https(): bool`, `start_session(?bool $remember = null): void`, `destroy_session(): void`, `session_max_age(bool): int`.
- `e(?string $s): string`
- `msg(string $key): string` (dari `server/messages.php`, teks EN; kunci tak dikenal → `msg('server')`).
- `rate_hit(string $bucket, int $max, int $windowSec): ?int` — atomik seperti `rate_limit` lama; mengembalikan detik `Retry-After` bila lewat batas, selain itu `null`. Tidak mencetak apa pun.
- `page_guard(string $page): void` — untuk GET: `rate_hit("page:$page:IP", 120, 60)`; lewat → 429 + header `Retry-After` + halaman HTML sederhana berisi `msg('rateLimited')`, `exit`.
- `post_check(string $endpoint, int $max, int $windowSec): ?array` — urutan: Origin → CSRF → rate limit per IP. Kembalikan `['status'=>403,'key'=>'csrf']`, `['status'=>429,'key'=>'rateLimited','retry'=>int]`, atau `null`. Pemanggil yang mengirim header & merender form.
- `csrf_token(): string` (memulai session bila perlu; buat `$_SESSION['csrf'] = bin2hex(random_bytes(32))` bila belum ada), `csrf_ok(mixed $token): bool`.
- `redirect_to(string $path, array $headers = []): never` — 303 + `Location` + `exit`.
- `safe_redirect(?string $target): string` — terima hanya `/^(?!.*\.\.)[A-Za-z0-9_\-\/]*[A-Za-z0-9_\-]\.php(\?[A-Za-z0-9_\-=&%]*)?(#[A-Za-z0-9_\-]*)?$/` yang tidak diawali `/`; selain itu `'index.php'`.
- `flash_set(string $key, string $value): void`, `flash_take(string $key): ?string` (sekali baca).
- `begin_session(int $uid, bool $remember): void` — regenerate ID, rotasi CSRF, set `uid/remember/login_at`, kirim ulang cookie sesuai remember.
- `current_user(): ?array` (`id,name,email,plan`) — tanpa cookie → `null` tanpa memulai session; tanpa `uid` → `null` (session anonim TIDAK dihapus); kedaluwarsa → `destroy_session()` + `null`.
- `valid_name(mixed): ?string`; `password_rule_key(mixed $pw): ?string` → `null` | `'required'` | `'passwordLong'` | `'password'` (aturan register).
- `render_error_page(int $status): never` — HTML generik (`msg('server')`), dipakai exception handler & shutdown handler.
- Dihapus: `json_out`, `guard`, `read_json`, `public_user`, `require_auth`.

- [ ] **Step 1:** Ganti `tests/api_test.php` dengan `tests/web_test.php` (PHP CLI + curl, cookie jar per klien, `CURLOPT_TIMEOUT` 10, tidak mengikuti redirect; helper ambil token dari `name="csrf" value="([a-f0-9]{64})"`; `TRUNCATE` `users` & `rate_limits` di `katagonia_test` per kasus). `tests/run.sh` menjalankan `web_test.php` (port 8099 dengan `KATAGONIA_DB_NAME=katagonia_test` + `KATAGONIA_SESSION_MAX_SHORT=3`, 8098 dengan DB `tidak_ada`, `-d display_errors=0`). Kasus:
  - `register success`: POST benar → 303, `Location: login.php`; GET `login.php` → 200, memuat `value="budi@example.com"` dan `data-flash="pleaseLogin"`; DB: 1 baris, plan `starter`, hash diawali `$2y$`; GET `login.php` lagi tidak memuat `data-flash` (flash sekali).
  - `register does not log in`: setelah sukses, GET `login.php` → 200 (bukan 303).
  - `register ignores plan`: kirim `plan=enterprise` → DB `starter`.
  - `duplicate email case-insensitive`: `BUDI@Example.com` → 409, `data-key="exists"`.
  - Validasi 422 dengan `data-key` tepat: nama kosong `required`; nama 1 huruf `name`; email salah `email`; password `abcdefgh` `password`; password 73 byte `passwordLong`; password ber-NUL / `\x07` `password`; konfirmasi beda `confirm`; tanpa `terms` `terms`; beberapa error sekaligus muncul bersamaan.
  - `csrf missing` / `csrf wrong` / `csrf from other session` → 403 `data-key="csrf"`, tidak ada user dibuat; `stale csrf re-renders form` → body memuat `id="registerForm"`.
  - `evil Origin` → 403; same Origin → diproses.
  - `login wrong password` dan `login unknown email` → 401 `data-key="wrong"`, email dipertahankan, body tidak memuat password yang dikirim.
  - `login success`: 303 `Location: index.php`; `Set-Cookie KATAGONIA_SID` berbeda dari ID sebelum login; GET `login.php` → 303 `index.php`.
  - `remember cookie after anonymous session`: GET login.php dulu, lalu login `remember=1` → cookie `Max-Age=2592000`, HttpOnly, SameSite=Lax; tanpa remember → tanpa Max-Age/Expires.
  - `open redirect blocked`: `redirect=index.php#pricing` → `Location: index.php#pricing`; `//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)`, `../server/config.php` → `Location: index.php`.
  - `xss in re-rendered value`: email `"><script>x</script>@a.co` → body memuat `&quot;&gt;&lt;script&gt;`, tidak memuat `"><script>`; `redirect` jahat di hidden field ter-escape.
  - `sql injection`: email `x' OR '1'='1` → 422 `email`; password `' OR 1=1 --` → 401; nama `x'); DROP TABLE users;--` → 303 dan tabel utuh.
  - Rate limit (status persis): login per email `[401,401,401,401,401,429]`; login per IP 10×401 (email berbeda) lalu 429; register 5×303 lalu 429; GET `login.php` 120×200 lalu 429; setiap 429 punya `Retry-After` bilangan > 0.
  - `forged session id replaced`: GET login.php dengan `Cookie: KATAGONIA_SID=fakefakefake…` → `Set-Cookie` dengan ID lain.
  - `server error hides details` (port 8098): GET `login.php` → 500, `Content-Type: text/html`, body tidak memuat `PDO`, `SQLSTATE`, `tidak_ada`, `C:`.
  - `secret not served`: `/../server/config.php`, `/api/../../server/config.php` (path-as-is) tidak memuat isi config.
  - `old api removed`: GET `/api/me.php` → 404.
- [ ] **Step 2:** `bash tests/run.sh` → FAIL (halaman belum ada).
- [ ] **Step 3:** Implementasi `server/lib.php` + `server/messages.php` sesuai Interfaces; `login.php` & `register.php` = markup HTML lama + PHP di atas (proses POST, render error/flash, `value` lama via `e()`, hidden `csrf` & `redirect`); tautan internal ke `login.php`/`register.php`/`index.php`. Form: `method="post"`, field `name` sesuai (`remember` value `1`, `terms` value `1`). Hapus `web/api/`, `login.html`, `register.html`, `tests/api_test.php`.
- [ ] **Step 4:** `web/auth.js`: hapus `api()`, validasi klien, submit handler, `goHome/goLogin`, prefill sessionStorage. Pertahankan ganti bahasa (menerjemahkan `.field-error[data-key]` dan `#formAlert[data-key]` saat load & ganti bahasa), lihat/sembunyikan password, meter kekuatan, pembersihan localStorage lama. Tambah: saat submit, tombol dikunci (teks `working`); saat load, `body.dataset.flash` → `toast(m(key))`. Pesan EN+ID baru: `csrf` ("Your session expired. Please try again." / "Sesi Anda kedaluwarsa. Silakan coba lagi.").
- [ ] **Step 5:** `bash tests/run.sh` → semua PASS. Commit.

### Task 2: Beranda PHP, logout, dan pembersihan

**Files:**
- Create: `web/index.php` (dari `web/index.html`, `git mv`), `web/logout.php`
- Modify: `web/script.js`, `README.md`, `tests/web_test.php`
- Delete: `web/index.html`

**Consumes:** semua fungsi Task 1 (`page_guard`, `post_check`, `csrf_token`, `csrf_ok`, `current_user`, `destroy_session`, `redirect_to`, `flash_take`, `e`, `msg`).

- [ ] **Step 1:** Tambah tes di `tests/web_test.php`:
  - `index shows user`: setelah login, GET `index.php` → 200, memuat `id="userMenu"`, nama depan & email (ter-escape), form `action="logout.php"` dengan `name="csrf"`, `data-flash="welcome"` (sekali), dan tidak memuat `id="loginBtn"`.
  - `index anonymous`: tanpa cookie → memuat `id="loginBtn"`, tidak memuat `id="userMenu"`, dan tidak ada `Set-Cookie` (session tidak dibuat).
  - `xss name on index`: nama `<script>alert(1)</script>` → body memuat `&lt;script&gt;alert(1)&lt;/script&gt;`, tidak memuat `<script>alert(1)`.
  - `logout`: GET → 405 + `Allow: POST`; POST tanpa/ salah csrf → 403 dan masih login; POST benar → 303 `Location: index.php?bye=1`, lalu index anonim dan memuat `data-flash="loggedOut"`.
  - `logout rate limit`: 30 POST logout (csrf valid, session login baru tiap kali boleh) lalu ke-31 → 429.
  - `index rate limit`: 120×200 lalu 429.
  - `session expiry`: login tanpa remember, tunggu 4 s → index anonim.
  - `links updated`: `index.php`, `login.php`, `register.php` tidak memuat `.html"` untuk halaman lokal dan tidak memuat `api/`.
- [ ] **Step 2:** `bash tests/run.sh` → tes baru FAIL.
- [ ] **Step 3:** `index.php`: `page_guard('index')`, `$user = current_user()`, flash `welcome` / `?bye=1` → `data-flash`; user menu dirender hanya bila login (nama depan + inisial via `mb_*`, semua lewat `e()`), tombol logout dalam form POST + csrf; tombol login hanya bila anonim; tautan harga ke `register.php` (tanpa `?plan=`). `logout.php`: hanya POST (`post_check('logout', 30, 60)`), lalu `destroy_session()` → `redirect_to('index.php?bye=1')`; gagal cek → 403/429 halaman sederhana.
- [ ] **Step 4:** `web/script.js`: hapus `fetchSession/renderSession`, fetch logout, logika `?welcome`; dropdown user hanya dipasang bila `#userMenu` ada; `body.dataset.flash` → toast (`welcome` memakai nama dari `#userName`, `loggedOut` memakai `t("loggedOut")`). Data hanya lewat `textContent`.
- [ ] **Step 5:** README: alamat `http://localhost/katagonia/` (Apache, `DirectoryIndex index.php`) dan alternatif `php -S`; tidak ada lagi `api/`. `bash tests/run.sh` → semua PASS. Commit.
- [ ] **Step 6 (controller, di luar repo):** blok Katagonia di `C:/xampp/apache/conf/extra/httpd-xampp.conf`: `DirectoryIndex index.php index.html`; `httpd -t` → `Syntax OK`; minta user restart Apache.

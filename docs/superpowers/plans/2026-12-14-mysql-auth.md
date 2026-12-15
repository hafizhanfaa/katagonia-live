# Registrasi & Login MySQL — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti penyimpanan akun localStorage dengan API PHP + MySQL yang aman.

**Architecture:** Logika & kredensial di `server/` (di luar webroot). Endpoint JSON tipis di `web/api/` me-`require` `server/lib.php`. `auth.js` dan `script.js` memanggil endpoint dengan `fetch` (same-origin, cookie session).

**Tech Stack:** PHP 8.2 (`C:/xampp/php/php.exe`), MariaDB XAMPP (`C:/xampp/mysql/bin/mysql.exe -uroot`), vanilla JS. Tanpa Composer.

**Spec:** `docs/superpowers/specs/2026-12-14-mysql-auth-design.md`

## Global Constraints
- Kredensial hanya di `server/config.php` (gitignored) atau env `KATAGONIA_DB_HOST|USER|PASS|NAME`; `config.example.php` di-commit tanpa secret. Error ke klien hanya `{error:"server"}`, `display_errors=0`.
- PDO: `ERRMODE_EXCEPTION`, `ATTR_EMULATE_PREPARES=false`, charset `utf8mb4`. Semua SQL berparameter — tidak ada interpolasi string ke SQL.
- JSON keluar: `json_encode` dengan `JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT`; header `Content-Type: application/json; charset=utf-8`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- Rate limit (per IP via `REMOTE_ADDR`): register 5/3600s, login 10/900s per IP + 5/900s per email, logout 30/60s, me 120/60s. Lewat → 429 `{error:"rate_limited"}` + `Retry-After`.
- POST: wajib `Content-Type: application/json`; jika header `Origin` ada, host-nya harus sama dengan `HTTP_HOST`, jika tidak → 403 `{error:"forbidden"}`.
- Email `trim`+lowercase, ≤190 char. Nama trim, 2–60 char, tanpa karakter kontrol. Password 8–72 byte, huruf & angka. Plan `starter|pro|enterprise`, default `starter`.
- Login gagal → 401 `{error:"wrong"}` untuk email tak dikenal maupun password salah. `session_regenerate_id(true)` saat login/register.
- Cookie session: HttpOnly, SameSite=Lax, `secure` jika HTTPS; remember → lifetime 2592000, selain itu 0.
- Frontend: data dari server hanya dirender via `textContent`.

## Review Focus
- Email sama dengan huruf besar berbeda → 409 `exists` (tes `duplicate email case-insensitive`).
- MySQL mati → JSON 500 `server` tanpa detail (tes `server error hides details`: env DB salah → body persis `{"error":"server"}`).
- Brute force login → 429 setelah 5 percobaan untuk email yang sama (tes `login rate limit per email`).
- Nama berisi `<script>` → tersimpan apa adanya, di JSON ter-escape `\u003C` (tes `xss name escaped`).
- Input berisi `' OR 1=1 --` di email/password → login tetap 401/422, tabel utuh (tes `sql injection`).

---

### Task 1: Database + API (backend)

**Files:**
- Create: `.gitignore` (berisi `server/config.php`), `server/database.sql`, `server/config.example.php`, `server/config.php`, `server/lib.php`, `web/api/register.php`, `web/api/login.php`, `web/api/logout.php`, `web/api/me.php`, `README.md`
- Test: `tests/api_test.php`, `tests/run.sh`

**Interfaces (Produces):**
- `POST api/register.php` `{name,email,password,plan?,remember?}` → 201 `{user:{name,email,plan}}`; 422 `{error:"validation",field:"name|email|password"}`; 409 `{error:"exists"}`. Tidak membuat sesi — frontend mengarahkan ke login.html (2026-12-15).
- `POST api/login.php` `{email,password,remember}` → 200 `{user}`; 401 `{error:"wrong"}`; 422 validation.
- `POST api/logout.php` → 200 `{ok:true}`.
- `GET api/me.php` → 200 `{user}` atau `{user:null}`.
- Umum: 400 `bad_request` (JSON rusak), 403 `forbidden`, 405 `method` (+ header `Allow`), 415 `unsupported_media`, 429 `rate_limited`, 500 `server`.
- `server/lib.php`: `db(): PDO`, `json_out(int $status, array $data, array $headers = []): never`, `guard(string $method, string $endpoint, int $max, int $windowSec): void` (method + origin + content-type + rate limit per IP), `rate_limit(string $bucket, int $max, int $windowSec): void`, `read_json(): array`, `start_session(?bool $remember = null): void`, `current_user(): ?array` (ambil dari DB via `$_SESSION['uid']`), `require_auth(): array` (401 `{error:"auth"}` jika tidak login), `public_user(array $row): array`.
- `rate_limits`: `bucket VARCHAR(190) PK, hits INT, window_start INT` — update atomik `INSERT ... ON DUPLICATE KEY UPDATE`.

- [ ] **Step 1:** `server/database.sql` (`users` + `rate_limits`, utf8mb4, tanpa `CREATE DATABASE` agar bisa diimpor ke DB mana pun). `run.sh` membuat & mengimpor ke `katagonia` dan `katagonia_test`.
- [ ] **Step 2:** Tulis `tests/api_test.php`: PHP CLI + curl ke `http://127.0.0.1:8099`, cookie jar per klien, `TRUNCATE` kedua tabel di DB tes sebelum tiap kasus. Kasus: register 201 + `me` mengembalikan user; `duplicate email case-insensitive` 409; password lemah 422 `password`; nama kosong 422 `name`; login salah 401; email tak dikenal 401; login benar 200; `logout clears session`; GET ke login → 405; body non-JSON → 400; Content-Type form → 415; Origin `http://evil.test` → 403; `login rate limit per email` (6. percobaan → 429 + `Retry-After`); `register rate limit` (6. → 429); `xss name escaped` (body mentah memuat `\u003Cscript`); `sql injection` (email `x' OR '1'='1` → 422, password `' OR 1=1 --` → 401, jumlah user tetap); hash di DB diawali `$2y$`; `server error hides details` (server kedua di port 8098 dengan `KATAGONIA_DB_NAME=tidak_ada` → 500 body `{"error":"server"}`); `secret not served` (GET `/../server/config.php` dan `/api/../../server/config.php` tidak mengandung `KATAGONIA_DB` / password).
- [ ] **Step 3:** `tests/run.sh` menyalakan `php -S` (env `KATAGONIA_DB_NAME=katagonia_test`) di 8099 dan 8098, menjalankan tes, mematikan server. Jalankan → FAIL.
- [ ] **Step 4:** Implementasi `server/` dan `web/api/`.
- [ ] **Step 5:** Jalankan `bash tests/run.sh` → semua PASS.
- [ ] **Step 6:** `README.md` bagian "Menjalankan" (start MySQL XAMPP, salin `config.example.php`, impor SQL, `php -S localhost:8000 -t web`, cara jalankan tes). Commit (tanpa `server/config.php`).

### Task 2: Frontend memakai API

**Files:** Modify `web/auth.js`, `web/script.js`, `web/login.html`, `web/register.html`

**Consumes:** endpoint Task 1.

- [ ] **Step 1:** `auth.js`: hapus `loadUsers/saveUsers/findUser/hashPassword/startSession/USERS_KEY/SESSION_KEY`, tambah `api(path, body): Promise<{status, data}>` (`fetch` POST JSON, `credentials:"same-origin"`). Pemetaan: `exists`→error field email; `validation`→error field `data.field`; `wrong`→alert; `rate_limited`→alert baru `rateLimited`; `server`/lainnya→alert `server`; fetch gagal→alert `network`. Tambah pesan EN+ID untuk `rateLimited`, `server`, `network`; hapus `storage`.
- [ ] **Step 2:** Hapus catatan "Mode demo" (`auth.note`) dari kedua HTML dan dari `ID`; perbarui komentar header `auth.js`.
- [ ] **Step 3:** `script.js`: `renderSession` async dari `GET api/me.php` (gagal → anggap tidak login); logout `POST api/logout.php` lalu render ulang. Hapus `katagonia-session`. Pastikan nama/email dirender via `textContent`.
- [ ] **Step 4:** Verifikasi di browser (`php -S localhost:8000 -t web`): daftar → beranda menampilkan nama; muat ulang tetap login; logout; login salah → pesan; nama `<img src=x onerror=alert(1)>` tampil sebagai teks. `bash tests/run.sh` tetap PASS. Commit.

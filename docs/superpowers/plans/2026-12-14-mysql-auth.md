# Registrasi & Login MySQL — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti penyimpanan akun localStorage dengan API PHP + MySQL.

**Architecture:** Endpoint JSON kecil di `web/api/` (PDO, session PHP). `auth.js` dan `script.js` memanggil endpoint itu dengan `fetch`.

**Tech Stack:** PHP 8.2 (XAMPP, `C:/xampp/php/php.exe`), MySQL/MariaDB XAMPP, vanilla JS.

**Spec:** `docs/superpowers/specs/2026-12-14-mysql-auth-design.md`

## Global Constraints
- Password: `password_hash(PASSWORD_DEFAULT)` / `password_verify`. Semua query prepared statement.
- Email dinormalisasi `trim` + lowercase. Nama 2–60 karakter. Password ≥ 8, berisi huruf & angka.
- Plan yang valid: `starter|pro|enterprise`, default `starter`.
- Login gagal → pesan sama untuk email tak dikenal & password salah.
- Cookie sesi: HttpOnly, SameSite=Lax; "remember" → lifetime 30 hari, selain itu 0.
- Konfigurasi DB bisa di-override env `KATAGONIA_DB_NAME` (dipakai untuk DB tes `katagonia_test`).

## Review Focus
- Email sudah terdaftar dengan huruf besar berbeda → 409 `exists` (tes `duplicate email case-insensitive`).
- MySQL mati / DB belum dibuat → JSON 500 `server`, bukan HTML error PHP (frontend menampilkan pesan, tombol tidak terkunci).
- Body bukan JSON / method bukan POST → 400/405 JSON (tes `bad request`).
- Membuka halaman via `file://` → fetch gagal; frontend menampilkan pesan `network`.
- Sesi dihancurkan saat logout → `me.php` mengembalikan `{user:null}` (tes `logout clears session`).

---

### Task 1: Database + API

**Files:**
- Create: `web/api/database.sql`, `web/api/config.php`, `web/api/db.php`, `web/api/register.php`, `web/api/login.php`, `web/api/logout.php`, `web/api/me.php`
- Test: `tests/api_test.php`

**Interfaces (Produces):**
- `POST api/register.php` body `{name,email,password,plan?,remember?}` → 201 `{user:{name,email,plan}}`; 422 `{error:"validation",field}`; 409 `{error:"exists"}`. Login otomatis.
- `POST api/login.php` body `{email,password,remember}` → 200 `{user}`; 401 `{error:"wrong"}`.
- `POST api/logout.php` → 200 `{ok:true}`.
- `GET api/me.php` → 200 `{user}` atau `{user:null}`.
- Semua error lain: `{error:"bad_request"|"method"|"server"}` dengan status 400/405/500.
- `db.php`: `db(): PDO`, `json_out(int $status, array $data): never`, `read_json(): array`, `start_session(bool $remember = false): void`, `require_post(): void`.

- [ ] **Step 1:** Tulis `database.sql` (`CREATE DATABASE IF NOT EXISTS katagonia` + tabel `users`: `id INT AUTO_INCREMENT PK, name VARCHAR(60), email VARCHAR(190) UNIQUE, password_hash VARCHAR(255), plan ENUM('starter','pro','enterprise') DEFAULT 'starter', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`, utf8mb4). Impor ke `katagonia` dan `katagonia_test`.
- [ ] **Step 2:** Tulis `tests/api_test.php` (curl + cookie jar ke `http://localhost:8099`, mengosongkan tabel `katagonia_test.users` di awal). Kasus: register sukses 201; `duplicate email case-insensitive` 409; password lemah 422 field `password`; login password salah 401 `wrong`; login email tak dikenal 401 `wrong`; login benar 200 + `me` mengembalikan email; `logout clears session`; `bad request` (GET ke login → 405, body non-JSON → 400); hash di DB diawali `$2y$`.
- [ ] **Step 3:** Jalankan dengan server `KATAGONIA_DB_NAME=katagonia_test php -S localhost:8099 -t web` → FAIL (endpoint belum ada).
- [ ] **Step 4:** Implementasi file API. `db.php` memasang exception handler yang membalas `json_out(500, ['error'=>'server'])` dan `display_errors=0`.
- [ ] **Step 5:** Jalankan tes → semua PASS.
- [ ] **Step 6:** Commit.

### Task 2: Frontend memakai API

**Files:** Modify `web/auth.js`, `web/script.js`, `web/login.html`, `web/register.html`

**Consumes:** endpoint Task 1.

- [ ] **Step 1:** `auth.js`: hapus `loadUsers/saveUsers/findUser/hashPassword/startSession`, tambah `api(path, body): Promise<{status, data}>`. Register/login memetakan `exists`→error field email, `validation`→error field terkait, `wrong`→alert, `server`/gagal fetch→alert baru `server`/`network` (EN+ID). Hapus key `storage`.
- [ ] **Step 2:** Hapus catatan "Mode demo" (`auth.note`) dari HTML dan `ID`; perbarui komentar header `auth.js`.
- [ ] **Step 3:** `script.js`: `renderSession` mengambil `api/me.php`; logout memanggil `api/logout.php`. Hapus pemakaian `katagonia-session`.
- [ ] **Step 4:** Verifikasi manual di `php -S localhost:8000 -t web`: daftar → beranda menampilkan nama; logout; login salah → pesan; login benar; muat ulang tetap login. Cek baris di phpMyAdmin.
- [ ] **Step 5:** Tambah bagian "Menjalankan" di `README.md` (start MySQL, impor `database.sql`, `php -S`). Commit.

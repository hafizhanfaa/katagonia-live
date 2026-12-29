# Registrasi & Login dengan MySQL — Desain

## Tujuan
Akun pengguna disimpan di database MySQL (bukan localStorage), sehingga akun nyata dan bisa dipakai dari perangkat mana pun; dasar untuk sistem langganan.

## Goals / Non-goals
- Goals: register, login, logout, cek sesi; password aman; tampilan halaman tidak berubah.
- Non-goals: lupa password, verifikasi email, pembayaran/langganan, halaman admin.

## Syarat keamanan (wajib, dari user)
1. **Kredensial tidak bocor:** password DB/API key hanya di `server/config.php` (di luar webroot `web/`, di-`.gitignore`), atau env var. Tidak pernah dikirim ke browser; error tidak menampilkan detail (stack trace, pesan PDO).
2. **Rate limiting di tiap endpoint** (per IP, disimpan di MySQL): register 5/jam, login 10/15 menit per IP **dan** 5/15 menit per email, logout 30/menit, me 120/menit. Lewat batas → 429 + header `Retry-After`.
3. **Cek izin server di setiap request:** method yang diizinkan, Content-Type JSON untuk POST, header `Origin` (jika ada) harus sama dengan host (anti-CSRF), data user selalu diambil dari DB berdasarkan `user_id` di session — tidak pernah dari input klien. `session_regenerate_id` saat login/register. Helper `require_auth()` disiapkan untuk endpoint terproteksi berikutnya.
4. **Anti SQL injection & XSS:** semua query prepared statement (PDO, `ATTR_EMULATE_PREPARES=false`). Respons JSON dengan `JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT`, header `X-Content-Type-Options: nosniff`, `Content-Type: application/json`. Frontend menampilkan data user hanya lewat `textContent`, tidak pernah `innerHTML`.

## Approaches
- **PHP + MySQL (XAMPP)** — dipilih. XAMPP (PHP 8.2, MySQL/MariaDB, phpMyAdmin) sudah terpasang; hosting umum mendukung PHP.
- Node.js + Express — Node belum terpasang, perlu instalasi & hosting khusus.
- Layanan pihak ketiga (Firebase/Supabase) — bukan MySQL seperti yang diminta.

## Desain
- `server/` (di luar webroot): `database.sql`, `config.example.php` (di-commit), `config.php` (lokal, di-ignore), `lib.php` (koneksi PDO, JSON, session, rate limit, guard).
- Tabel `users` (id, name, email UNIQUE, password_hash, plan default `starter`, created_at) dan `rate_limits` (bucket, hits, window_start).
- Endpoint JSON tipis di `web/api/`: `register.php`, `login.php`, `logout.php`, `me.php`; masing-masing hanya `require` `server/lib.php`.
- Password `password_hash`/`password_verify`; pesan error login sama untuk email tak dikenal & password salah.
- Sesi: session PHP (cookie HttpOnly, SameSite=Lax). "Ingat saya" → cookie 30 hari; tanpa itu → cookie sesi browser.
- Frontend: `auth.js` memanggil API, catatan "Mode demo" dihapus; `script.js` membaca sesi via `me.php`, logout via `logout.php`.
- Menjalankan: start MySQL di XAMPP, impor `server/database.sql`, `php -S localhost:8000 -t web`.

## Diserahkan ke builder
Struktur internal `lib.php`, penanganan error jaringan di frontend.

# Login & Registrasi dengan Form PHP — Desain

Menggantikan bagian frontend/API dari `2026-12-14-mysql-auth-design.md`. Database, aturan validasi, dan syarat keamanan di dokumen itu tetap berlaku kecuali disebut lain di sini.

## Tujuan
Pemilik proyek lebih memahami alur PHP murni. Login, daftar, keluar, dan tampilan status login di beranda dikerjakan oleh PHP dengan `<form method="POST">` biasa, bukan JS + API JSON. JS hanya untuk tampilan.

## Goals / Non-goals
- Goals: `login.php`, `register.php`, `logout.php`, `index.php` (dari `index.html`) memproses dan merender sendiri; semua syarat keamanan tetap terpenuhi dan teruji.
- Non-goals: mengubah desain visual, lupa password, verifikasi email, langganan.
- Anti-goal: logika keamanan tersebar di banyak file sehingga sulit dipahami — semua aturan tetap di `server/lib.php`.

## Approaches
- **Semua PHP (dipilih user):** form POST → PHP → redirect (pola Post/Redirect/GET). Beranda jadi `index.php` agar PHP sendiri menampilkan nama pengguna.
- Login & daftar saja PHP, beranda tetap HTML + fetch kecil — ditolak: user tetap harus memahami JS untuk status login.
- Tetap JS + API — ditolak: user lebih memahami PHP.

## Syarat keamanan (wajib)
1. **Kredensial tidak bocor:** tetap `server/config.php` di luar webroot, gitignored. Error tak terduga → halaman HTML 500 generik tanpa detail (tanpa pesan PDO/SQLSTATE/path).
2. **Rate limit tiap endpoint (per IP, MySQL):** POST register 5/3600s, POST login 10/900s per IP + 5/900s per email (semua percobaan), POST logout 30/60s, GET halaman `index.php`/`login.php`/`register.php` 120/60s per halaman. Lewat → status 429 + `Retry-After`; form dirender ulang dengan pesan `rateLimited` (GET → halaman 429 sederhana).
3. **Cek izin server di setiap request:**
   - Method: halaman menerima GET dan (untuk form) POST; `logout.php` hanya POST (GET → 405 + `Allow: POST`).
   - **Token CSRF** (sinkron dengan session, `$_SESSION['csrf']`, 32 byte acak, dicek `hash_equals`) wajib di setiap POST; salah/hilang → 403, form dirender ulang dengan pesan `csrf`.
   - Header `Origin` bila ada harus sama dengan host → jika tidak, 403.
   - User selalu dibaca dari DB berdasarkan `$_SESSION['uid']`; `session_regenerate_id(true)` saat login.
   - Pengguna yang sudah login dan membuka login/register → redirect ke `index.php`.
   - Parameter `redirect` setelah login hanya boleh path relatif di situs sendiri (ditolak: `//…`, `\`, skema `http:`/`javascript:`, dsb.) → selain itu `index.php`.
4. **SQL injection & XSS:** query tetap prepared statement. Semua output data ke HTML lewat `e()` (= `htmlspecialchars(…, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')`). Tidak ada `echo` data pengguna tanpa `e()`.

## Desain
- `server/lib.php`: tetap berisi db, rate limit, session, validasi. Fungsi JSON/API diganti fungsi halaman: `e()`, `csrf_token()`, `csrf_ok()`, `redirect_to()`, `safe_redirect()`, `page_guard()`, `flash_set()/flash_take()`, halaman error generik. Session dimulai di halaman form (juga untuk pengunjung anonim, karena token CSRF).
- Alur:
  - `register.php` POST sukses → tidak membuat login; email disimpan sebagai flash → 303 ke `login.php` (email terisi, pesan `pleaseLogin`).
  - `login.php` POST sukses → session login → 303 ke tujuan aman (`index.php` default) dengan flash `welcome`.
  - `logout.php` POST → hapus session → 303 ke `index.php?bye=1`.
  - Gagal → form dirender ulang dengan status yang sesuai (422 validasi, 401 salah, 409 email terdaftar, 403 CSRF, 429), isian non-rahasia dipertahankan (lewat `e()`), password tidak pernah dicetak ulang.
- Validasi server (sumber kebenaran tunggal): aturan lama + **konfirmasi password harus sama** dan **centang ketentuan wajib** (sebelumnya hanya dicek JS).
- Bahasa: PHP mencetak teks Inggris + atribut `data-key`; `auth.js`/`script.js` menerjemahkan ke ID seperti mekanisme yang sudah ada.
- JS: `auth.js` hanya ganti bahasa, lihat/sembunyikan password, meter kekuatan, kunci tombol saat submit, toast flash. `script.js` tidak lagi fetch; menu pengguna & form logout dirender PHP.
- Dihapus: `web/api/`, `login.html`, `register.html`, `index.html` (diganti `.php`). Tautan internal diperbarui ke `.php`; `?plan=` pada tombol harga dihapus.
- Apache: `DirectoryIndex index.php` pada blok Katagonia di `httpd-xampp.conf`.
- Tes: `tests/` diganti tes form lewat HTTP (ambil token CSRF dari halaman, kirim form-urlencoded), mencakup semua poin keamanan di atas.

## Keputusan builder
Nama file tes, struktur internal helper, teks pesan baru (`csrf`, dsb.) dalam EN+ID.

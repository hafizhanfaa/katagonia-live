# Registrasi & Login dengan MySQL — Desain

## Tujuan
Akun pengguna disimpan di database MySQL (bukan localStorage), sehingga akun nyata dan bisa dipakai dari perangkat mana pun; dasar untuk sistem langganan.

## Goals / Non-goals
- Goals: register, login, logout, cek sesi; password aman; tampilan halaman tidak berubah.
- Non-goals: lupa password, verifikasi email, pembayaran/langganan, halaman admin.

## Approaches
- **PHP + MySQL (XAMPP)** — dipilih. XAMPP (PHP 8.2, MySQL/MariaDB, phpMyAdmin) sudah terpasang; hosting umum mendukung PHP.
- Node.js + Express — Node belum terpasang, perlu instalasi & hosting khusus.
- Layanan pihak ketiga (Firebase/Supabase) — bukan MySQL seperti yang diminta.

## Desain
- `web/api/database.sql`: database `katagonia`, tabel `users` (id, name, email UNIQUE, password_hash, plan default `starter`, created_at).
- `web/api/config.php`: kredensial DB (default XAMPP: root tanpa password); `db.php` membuat koneksi PDO + helper JSON/sesi.
- Endpoint JSON: `register.php`, `login.php`, `logout.php`, `me.php`. `password_hash`/`password_verify`, prepared statement, validasi ulang di server, pesan error login sama untuk email tak dikenal & password salah.
- Sesi: session PHP (cookie HttpOnly, SameSite=Lax). "Ingat saya" → cookie 30 hari; tanpa itu → cookie sesi browser.
- Frontend: `auth.js` memanggil API (bukan localStorage), catatan "Mode demo" dihapus; `script.js` membaca sesi via `me.php` dan logout via `logout.php`.
- Menjalankan: start MySQL di XAMPP, `php -S localhost:8000 -t web`.

## Diserahkan ke builder
Kode error API, struktur file helper, penanganan error jaringan di frontend.

# Katagonia

Situs statis di `web/` dengan registrasi/login lewat API PHP + MySQL (`web/api/`, logika di `server/`).

## Menjalankan

1. Start MySQL dari XAMPP Control Panel.
2. Salin `server/config.example.php` menjadi `server/config.php` lalu sesuaikan kredensial DB (file ini di-gitignore; env `KATAGONIA_DB_HOST|USER|PASS|NAME` juga bisa dipakai).
3. Buat database `katagonia` (utf8mb4) dan impor skema:
   `C:/xampp/mysql/bin/mysql.exe -uroot katagonia < server/database.sql`
4. Jalankan server: `C:/xampp/php/php.exe -d display_errors=0 -S localhost:8000 -t web`, lalu buka http://localhost:8000.

## Tes

`bash tests/run.sh` — membuat/mengimpor DB `katagonia` dan `katagonia_test`, menyalakan server tes di port 8099 dan 8098, menjalankan `tests/api_test.php`, lalu mematikan server. Butuh MySQL aktif.

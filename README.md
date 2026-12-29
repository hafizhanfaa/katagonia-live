# Katagonia

Situs di `web/` dengan registrasi/login lewat halaman PHP ber-form (`login.php`, `register.php`, `logout.php`, `index.php`) + MySQL; logika di `server/`.

## Menjalankan

1. Start MySQL dari XAMPP Control Panel.
2. Salin `server/config.example.php` menjadi `server/config.php` lalu sesuaikan kredensial DB (file ini di-gitignore; env `KATAGONIA_DB_HOST|USER|PASS|NAME` juga bisa dipakai).
3. Buat database `katagonia`, lalu impor skema:
   `C:/xampp/mysql/bin/mysql.exe -uroot -e "CREATE DATABASE katagonia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"`
   (atau jalankan `CREATE DATABASE katagonia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;` di tab SQL phpMyAdmin), lalu
   `C:/xampp/mysql/bin/mysql.exe -uroot katagonia < server/database.sql`
4. Buka lewat Apache XAMPP di http://localhost/katagonia/ (pastikan `DirectoryIndex index.php` di konfigurasi Apache), atau jalankan server bawaan PHP: `C:/xampp/php/php.exe -d display_errors=0 -S localhost:8000 -t web`, lalu buka http://localhost:8000.

## Keamanan deployment

- Document root harus `web/` saja. Jangan sajikan root repo: `server/` (config, berkas sesi) dan `tests/` tidak boleh bisa diakses lewat HTTP. `server/.htaccess` dan `tests/.htaccess` (`Require all denied`) hanya pengaman tambahan untuk Apache.
- Di Apache/PHP produksi set `display_errors=Off` (php.ini atau `php_flag display_errors off`) agar error tidak bocor ke respons.

### Konfigurasi Apache (XAMPP)

Taruh di `httpd.conf` atau `extra/httpd-vhosts.conf`, ganti path dengan lokasi repo ini:

```apache
Alias /katagonia "C:/path/ke/katagonia/web"
<Directory "C:/path/ke/katagonia/web">
    Options -Indexes
    AllowOverride None
    Require local
    DirectoryIndex index.php index.html
    php_admin_flag display_errors off
</Directory>
```

### Sebelum situs publik

- [ ] Pakai HTTPS (cookie sesi otomatis diberi `Secure`).
- [ ] Bersihkan tabel `rate_limits` secara berkala (hapus baris lama).
- [ ] Batas per IP: kelompokkan alamat IPv6 per /64, bukan per alamat penuh.
- [ ] Tinjau kebijakan kunci login per email (saat ini menghitung semua percobaan, termasuk yang benar).
- [ ] Persingkat umur sesi anonim (sesi yang hanya berisi token CSRF).
- [ ] Set path cookie sesi ke `/katagonia` (sekarang `/`).
- [ ] Baru setelah semua di atas: hapus `Require local` dari konfigurasi Apache.

## Tes

`bash tests/run.sh` — membuat/mengimpor DB `katagonia` dan `katagonia_test`, menyalakan server tes di port 8099 dan 8098, menjalankan `tests/web_test.php`, lalu mematikan server. Butuh MySQL aktif.

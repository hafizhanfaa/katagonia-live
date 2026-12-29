# Supabase

Pengaturan database dan login Katagonia Live. Aturan paket, jatah, dan izin ada di `migrations/`.

## Pemasangan otomatis

Proyek Supabase tersambung ke repositori ini. Setiap ada kode baru di `main`, Supabase menjalankan berkas baru di `migrations/`.

- **Working directory** di Supabase harus `app`, tanpa titik atau garis miring. Kalau salah, Supabase tetap melapor sukses tetapi tidak membuat tabel apa pun.
- Cek hasilnya di Database, Migrations. Setiap berkas di `migrations/` harus tercatat di sana.
- Jangan mengubah berkas migrasi yang sudah dijalankan. Buat berkas baru.
- Pengaturan login di `config.jsonc` hanya berlaku di komputer sendiri. Di Supabase sungguhan, atur lewat dashboard.

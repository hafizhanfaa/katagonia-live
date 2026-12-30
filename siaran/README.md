# Siaran

Perantara kecil di Cloudflare yang meneruskan teks dari laptop operator ke semua penonton. Dipakai kalau `RELAY_URL` di aplikasi berisi alamatnya. Tujuannya menggantikan siaran Supabase, yang menghitung biaya untuk setiap salinan teks.

- Satu acara satu ruang, di Asia Tenggara. Teks hanya diteruskan, tidak disimpan.
- Izin tetap dari Supabase: `peek_event` untuk penonton dan `can_send_topic` untuk operator.
- Status acara juga ditanyakan ke Supabase, tidak dipercaya dari laptop. Tombol Jeda dan Akhiri membuat perantara bertanya saat itu juga. Selesai otomatis ketahuan paling lambat sekitar 10 detik kemudian.
- Batas penonton per paket dijaga aplikasi lewat `watch_event`, sama seperti di jalur Supabase.

## Mencoba di komputer sendiri

Butuh Supabase lokal. Isi `.dev.vars` dengan `SUPABASE_URL` dan `SUPABASE_KEY` (kunci publik), lalu:

```bash
npm install && npm run dev
```

Di terminal lain:

```bash
node siaran/cek.mjs
cd app && JALUR=cloudflare npm run uji:penonton -- 1000 60
```

## Memasang di Cloudflare

Nama Worker `katagonia-siaran`. Butuh dua isian yang sama dengan di Vercel:

| Isian | Sama dengan |
| --- | --- |
| `SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `SUPABASE_KEY` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

Pasang perantaranya dulu, baru isi `RELAY_URL` di Vercel.

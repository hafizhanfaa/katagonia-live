# Siaran (percobaan)

Perantara kecil di Cloudflare yang meneruskan teks dari laptop operator ke semua penonton. Belum dipakai oleh aplikasi. Tujuannya menggantikan siaran Supabase, yang menghitung biaya untuk setiap salinan teks.

- Satu acara satu ruang. Teks hanya diteruskan, tidak disimpan.
- Izin tetap dari Supabase: `peek_event` untuk penonton dan `can_send_topic` untuk operator.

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

## Yang belum ada sebelum bisa dipakai

- Kabar "acara selesai" yang tidak berasal dari laptop operator, misalnya selesai otomatis. Harus dikirim dari server supaya teks berhenti di semua layar saat itu juga.
- Batas jumlah penonton per paket di sisi perantara.
- Uji di Cloudflare sungguhan dengan ponsel di jaringan seluler.

## Uji di Cloudflare sungguhan

Folder `uji/` berisi halaman sementara untuk mengukur keterlambatan teks di ponsel. Halamannya memakai teks contoh dan tidak tersambung ke data pelanggan. Butuh dua nilai rahasia: `KUNCI` (untuk operator) dan `SAMPAI` (tanggal halaman berhenti sendiri). Hapus setelah uji selesai.

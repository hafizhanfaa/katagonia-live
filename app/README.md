# Katagonia Live: aplikasi

Teks langsung, terjemahan, dan transkrip untuk pidato dan presentasi. Istilah yang dipakai ada di `../CONTEXT.md`.

Tahap ini memakai **pidato contoh**. Mesin suara asli, ringkasan, dan pembayaran belum disambungkan.

## Halaman awal

Alamat utama (`/`) menampilkan web pemasaran. HTML-nya di `src/beranda/index.html`, sedangkan gaya, skrip, dan gambarnya di `public/beranda/`. Tombol Masuk, Daftar, dan menu pengguna diisi oleh `src/app/route.ts`.

Berkas ini disalin dari `../web`. Untuk situs yang online, ubah yang di folder ini. `../web` adalah versi PHP lama.

## Masuk dan daftar

Tampilan dan aturan isiannya mengikuti login PHP lama (`../web/login.php`, `../web/register.php`). Akunnya disimpan di Supabase Auth. Formulirnya ada di `src/components/auth/`, aturannya di `src/lib/auth-rules.ts`.

Aturan kata sandi (minimal 8 karakter, huruf dan angka) dicek di browser. Supaya juga ditegakkan server, samakan di dashboard Supabase bagian Authentication.

## Menjalankan di komputer sendiri

Butuh Node.js 22 dan Docker.

```bash
npm install
```

```bash
npx supabase start
```

Salin `.env.example` menjadi `.env.local`, lalu isi dari hasil perintah ini:

```bash
npx supabase status -o env
```

```bash
npm run dev
```

Aplikasi ada di http://localhost:3000. Email aktivasi masuk ke kotak surat uji di http://localhost:54324.

`ALLOW_TEST_PLANS=1` menampilkan tombol untuk mengaktifkan paket tanpa bayar. **Jangan dipasang di server sungguhan.**

## Tes

`npm test` memeriksa aturan database, siaran, dan unduhan. `npm run e2e` menjalankan alur lengkap di browser dengan agent-browser. Tes unduhan memakai `pdftotext`, `pdftoppm` (paket poppler-utils), dan `unzip`. Keduanya butuh Supabase lokal; `e2e` juga butuh aplikasi berjalan (`npm run build && npm start`).

## Memasang di internet

Langkahnya ada di `../docs/panduan/Panduan-Akun-Supabase-dan-Vercel.pdf`.

## Letak kode

| Bagian | Berkas |
| --- | --- |
| Aturan paket, jatah, status acara, izin | `supabase/migrations/` |
| Pintu masuk halaman penonton (404, 410, 403) | `src/proxy.ts` |
| Layar operator | `src/components/live/operator.tsx` |
| Ponsel, layar LED, video siaran | `src/components/live/viewer.tsx`, `screens.tsx`, `use-live.ts` |
| Sumber teks (diganti saat mesin asli dipasang) | `src/lib/engine/` |

## Sebelum dipakai umum

- Matikan "Allow public access" di Supabase, Realtime Settings.
- Pasang pengirim email sendiri di Supabase, Auth, SMTP.
- Isi Site URL di Supabase, Auth, URL Configuration dengan alamat asli. `NEXT_PUBLIC_SITE_URL` hanya perlu kalau alamatnya bukan alamat utama di Vercel.
- Hapus `ALLOW_TEST_PLANS` di Vercel.
- Pasang isi email dari `supabase/templates/`. Email bawaan Supabase hanya terkirim ke anggota tim.
- Jalankan uji beban untuk lebih dari 500 penonton.

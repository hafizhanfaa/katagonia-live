# Katagonia Live: aplikasi

Teks langsung, terjemahan, dan transkrip untuk pidato dan presentasi. Istilah yang dipakai ada di `../CONTEXT.md`.

Suara diubah menjadi teks oleh **pengenal suara browser** dan diterjemahkan lewat **MyMemory**, keduanya gratis. **Soniox** dipakai kalau saklarnya dipindah. Ringkasan dan pembayaran belum disambungkan.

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

## Bahasa aplikasi

Menu dan pesan untuk penyelenggara ada di `src/lib/ui/id.ts` dan `src/lib/ui/en.ts`. Pilihannya di halaman Pengaturan, disimpan di cookie browser, dan bawaannya Indonesia. Untuk menambah bahasa, buat satu berkas lagi dengan isi yang sama, lalu daftarkan di `src/lib/ui/index.ts`. Bahasa teks acara tidak ikut berubah.

## Mesin suara

Ada dua mesin. Pilihannya satu saklar di Vercel, `VOICE_ENGINE`, lalu Redeploy. Halaman persiapan acara menuliskan mesin yang sedang dipakai.

| `VOICE_ENGINE` | Mesin | Kode |
| --- | --- | --- |
| `gratis`, atau kosong | Pengenal suara browser dan MyMemory | `src/lib/engine/gratis/` |
| `soniox` | Soniox, untuk akun di `SONIOX_ACCOUNTS` | `src/lib/engine/soniox/` |

Mikrofonnya dipilih di Cek mikrofon atau di bawah layar acara, dan diingat di laptop itu. Dengan mesin gratis, pilihan ini hanya ada di Chrome dan Edge versi 135 ke atas di laptop. Browser lain memakai mikrofon bawaan.

### Browser yang bisa dipakai

| Browser | Penonton, layar LED, dan video siaran | Operator, mesin gratis | Operator, Soniox |
| --- | --- | --- | --- |
| Chrome | Bisa, sudah dites | Bisa | Bisa, sudah dites dengan Soniox tiruan |
| Edge | Seharusnya bisa, mesinnya sama dengan Chrome | Seharusnya bisa | Seharusnya bisa |
| Firefox | Bisa, sudah dites di versi 162 | Tidak bisa | Seharusnya bisa, rekamannya berformat OGG |
| Safari | Bisa di WebKit versi Linux. iPhone dan Mac asli belum dites | Belum dites di Safari asli | Belum tentu, lihat di bawah |

Next.js mendukung Chrome, Edge, dan Firefox mulai versi 111, dan Safari mulai versi 16.4.

Safari biasanya merekam dalam format MP4, sedangkan Soniox tidak mencantumkan MP4 di [daftar format siaran langsungnya](https://docs.soniox.com/stt/rt/real-time-transcription). Sebelum operator memakai Safari dengan Soniox, format rekaman di `src/lib/engine/soniox/engine.ts` perlu disesuaikan, lalu dites di Mac asli.

### Gratis: browser dan MyMemory

Hanya di browser yang punya pengenal suara, misalnya Google Chrome di laptop. Penonton boleh memakai browser apa saja. Teksnya bisa tanpa tanda baca, dan glosarium tidak dipakai.

Jatah MyMemory 5.000 huruf per hari, kira-kira 6 menit pidato. Kalau `MYMEMORY_EMAIL` diisi email yang aktif, jatahnya 50.000 huruf, kira-kira 1 jam. Setelah habis, teks asli tetap berjalan tanpa terjemahan. Sebelum dipakai pelanggan yang membayar, pastikan syarat pakai MyMemory membolehkannya.

### Berbayar: Soniox

Browser operator mengirim suara langsung ke Soniox dengan kunci sekali pakai dari `POST /acara/[id]/suara`. Kunci utamanya hanya ada di server.

| Isian | Gunanya |
| --- | --- |
| `VOICE_ENGINE` | Isi `soniox`. Isian Soniox lain boleh tetap tersimpan saat saklarnya `gratis`. |
| `SONIOX_API_KEY` | Kunci utama. |
| `SONIOX_ACCOUNTS` | Email yang boleh memakai mesin asli, dipisah koma. `*` untuk semua. **Jangan isi `*` selama `ALLOW_TEST_PLANS` aktif**, karena orang asing bisa menghabiskan saldo. |
| `SONIOX_REGION` | Kosong untuk Amerika, atau `jp`, `eu`, `in`. Harus sama dengan wilayah proyeknya. |

Langkah membuat akunnya ada di `../docs/panduan/Panduan-Akun-Soniox.pdf`.

## Jalur siaran

Teks sampai ke penonton lewat salah satu jalur. Saklarnya `RELAY_URL` di Vercel, lalu Redeploy.

| `RELAY_URL` | Jalur |
| --- | --- |
| Kosong, atau salah tulis | Siaran Supabase |
| Alamat perantara, misalnya `https://katagonia-siaran.NAMA.workers.dev` | Cloudflare, kodenya di `../siaran/` |

Ganti saklar hanya saat tidak ada acara. Halaman yang sudah terbuka tetap memakai jalur lama sampai dimuat ulang, jadi operator dan penonton bisa berada di jalur yang berbeda.

Teks selalu disimpan di Supabase lebih dulu. Kalau perantaranya mati, teks tetap masuk lewat pengecekan berkala, paling lambat sekitar 35 detik sekali.

## Laporan masalah dan catatan sistem

Pelanggan menekan **Laporkan masalah** di menu samping atau di layar operator. Satu gambar wajib dilampirkan, dipilih dari berkas atau ditempel dengan Ctrl+V. Penonton menekan **Lapor** di ponselnya, tanpa akun dan tanpa gambar. Admin membaca semuanya di `/laporan`, bersama kemungkinan penyebab dan catatan akun itu 30 menit sebelumnya. Akun lain mendapat 404.

Pertanyaan dan laporan dari penonton ditolak kalau memuat kata kasar atau tautan. Penonton diminta mengubah kalimatnya. Daftar katanya ada di fungsi `check_words` di database. Untuk menambah kata, buat migrasi baru, dan jangan masukkan kata yang juga dipakai wajar, misalnya "coli" atau "itil".

Kemungkinan penyebab disusun dari catatan oleh `src/lib/cause.ts`, bukan ditebak AI. Laporan hanya menyebut gangguan yang sempat tercatat.

Gambar dikecilkan di browser menjadi JPEG, lalu disimpan di tabel `report_images`. Isinya bisa memuat teks pidato yang tampak di layar. Hanya admin yang bisa membukanya, dan gambarnya terhapus setelah 30 hari. Setiap akun hanya menyimpan 20 gambar terbaru. Laporan lamanya tetap ada tanpa gambar.

Kotak **Cari** di `/laporan` mencari isi laporan, nama acara, nama akun, dan nomor laporan di semua status, paling banyak 100 hasil terbaru.

Admin menghapus laporan lewat **Hapus laporan** di bawah laporannya. Gambarnya ikut terhapus, sedangkan catatan sistemnya tetap ada sampai 30 hari.

Versi aplikasi di laporan diambil dari `version` di `package.json`. Naikkan angkanya setiap kali merilis versi baru.

Admin ditunjuk lewat SQL Editor di Supabase. Tidak ada tombolnya di aplikasi:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'EMAIL_ADMIN')
returning name, is_admin;
```

Pakai akun khusus, bukan akun yang menjalankan acara. Akun admin hanya punya menu Laporan masuk dan Pengaturan.

Harus muncul satu baris dengan `is_admin` bernilai `true`. Kalau kosong, emailnya salah atau akunnya belum terdaftar.

Catatan ada di tabel `system_logs` dan terhapus setelah 30 hari. Isinya hanya kode. Kata sandi, kunci API, email, isi pidato, dan pertanyaan penonton tidak dicatat, dan databasenya menolak rincian yang berisi spasi atau `@`. Untuk menambah kejadian, panggil `log()` di `src/lib/log.ts`, lalu tulis artinya di `report.logs` pada kedua bahasa. Gangguan juga perlu saran di `report.advice`. Galat server dicatat oleh `src/instrumentation.ts` dan butuh `SUPABASE_SECRET_KEY`. Galat di browser dicatat oleh `src/lib/log-error.ts`: jenis, halaman, dan letaknya di kode, tanpa pesannya.

Penonton dan halaman masuk menulis lewat `write_public_log`, dengan batas sendiri supaya tidak menghabiskan jatah operator. Kata sandi salah, email yang sudah terdaftar, dan salah ketik lain tidak dicatat.

## Batas dan pelindung

- **Acara penuh.** Satu jaringan internet boleh memakai seluruh batas penonton paket, tetapi dihitung paling banyak seperempatnya saat orang dari jaringan lain masuk. Akibatnya jumlah penonton bisa melewati batas paket, paling banyak dua kali. Yang disimpan sidik jaringannya, bukan alamat internetnya, dan terhapus saat acara selesai. Aturannya di `event_is_full`.
- **Teks saat dijeda.** Kalimat terakhir boleh menyusul, sepanjang masih masuk akal untuk lama acara berjalan. Selebihnya ditolak, supaya jeda tidak bisa dipakai tanpa memotong jam.
- **Draf.** Paling banyak 100 acara yang belum dimulai per akun.
- **Browser.** Hanya skrip aplikasi yang boleh jalan, dan data hanya boleh dikirim ke alamat di `src/lib/csp.ts`. Layanan baru yang dihubungi dari browser harus ditambahkan di sana, kalau tidak permintaannya ditolak browser.

## Menghapus akun

Pelanggan menghapus akunnya sendiri di Pengaturan dengan mengetik kata sandinya. Datanya di aplikasi ikut terhapus. Catatan login milik Supabase (`auth.audit_log_entries`) masih bisa memuat email dan waktu masuknya. Akun admin hanya bisa dihapus lewat Supabase, di **Authentication** lalu **Users**.

Tabel baru yang menyimpan data pelanggan harus memakai `on delete cascade` ke `profiles` atau `events`, kecuali catatan pembayaran yang nanti wajib disimpan. Tes database mencari sisanya di semua tabel selain catatan login tadi. Fitur ini butuh `SUPABASE_SECRET_KEY`.

## Tes

`npm test` memeriksa aturan database, siaran, dan unduhan. `npm run e2e` menjalankan alur lengkap di browser dengan agent-browser. Tes unduhan memakai `pdftotext`, `pdftoppm` (paket poppler-utils), dan `unzip`. Keduanya butuh Supabase lokal; `e2e` juga butuh aplikasi berjalan (`npm run build && npm start`).

`e2e` memakai pidato contoh, jadi aplikasinya dijalankan dengan `SAMPLE_VOICE=1 ALLOW_TEST_PLANS=1 npm start`. `npm run e2e:gratis` menguji mesin gratis dengan pengenal suara dan MyMemory tiruan, di port 3003.

`npm run e2e:suara` menguji mikrofon dan mesin suara dengan Soniox tiruan (`e2e/soniox-tiruan.mjs`), jadi tidak butuh kunci dan tidak memakai saldo. Aplikasinya dijalankan sendiri di port 3001 setelah `npm run build`.

`npm run e2e:gangguan` menguji kiriman yang menggantung, layar operator yang dimuat ulang, dan jaringan ponsel yang lemah. Aplikasi harus sudah menyala dengan `SAMPLE_VOICE=1`.

`npm run e2e:siaran` menguji jalur Cloudflare di browser, termasuk saat perantaranya mati. Aplikasi dan perantaranya dijalankan sendiri di port 3004 dan 8787, setelah `npm run build` dan `npm install` di `../siaran`. Tambahkan `-- utama`, `-- sepi`, atau `-- mati` untuk satu bagian saja.

Uji banyak penonton di komputer sendiri, misalnya 250 penonton selama 70 detik. Batas bawaannya sama dengan paket gratis Supabase, yaitu 200 sambungan:

```bash
npm run uji:penonton -- 250 70
```

## Memasang di internet

Langkahnya ada di `../docs/panduan/Panduan-Akun-Supabase-dan-Vercel.pdf`.

## Letak kode

| Bagian | Berkas |
| --- | --- |
| Aturan paket, jatah, status acara, izin | `supabase/migrations/` |
| Pintu masuk halaman penonton (404, 410, 403) | `src/proxy.ts` |
| Layar operator | `src/components/live/operator.tsx` |
| Sambungan ke perantara siaran | `src/lib/relay.ts` |
| Ponsel, layar LED, video siaran | `src/components/live/viewer.tsx`, `screens.tsx`, `use-live.ts` |
| Mesin suara, penyusun kalimat, dan pidato contoh | `src/lib/engine/` |
| Izin memakai mesin suara | `src/lib/engine/choose.ts`, `src/app/acara/[id]/suara/route.ts` |

## Sebelum dipakai umum

- Matikan "Allow public access" di Supabase, Realtime Settings.
- Pasang pengirim email sendiri di Supabase, Auth, SMTP.
- Isi Site URL di Supabase, Auth, URL Configuration dengan alamat asli. `NEXT_PUBLIC_SITE_URL` hanya perlu kalau alamatnya bukan alamat utama di Vercel.
- Hapus `ALLOW_TEST_PLANS` di Vercel.
- Pasang isi email dari `supabase/templates/`. Email bawaan Supabase hanya terkirim ke anggota tim.
- Jalankan uji beban untuk lebih dari 500 penonton.
- Kalau CAPTCHA dinyalakan di Supabase, sesuaikan `checkPassword` di `src/lib/supabase/server.ts`. Tanpa itu, hapus akun akan ditolak.

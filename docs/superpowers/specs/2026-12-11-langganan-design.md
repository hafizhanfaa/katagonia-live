# Rencana: Sistem langganan Katagonia Live
(daftar → pilih paket → bayar → dashboard pelanggan + halaman admin)

## Context
- Web pemasaran sudah ada di `web/` (HTML/CSS/JS statis): landing + pricing (`web/index.html`), login/register mode demo (`web/auth.js`, akun disimpan di localStorage browser).
- Tombol pricing mengarah ke `register.html?plan=starter|pro` dan register membaca `?plan=` (`web/auth.js:256`). Toggle Bulanan/Tahunan + harga ada di `web/script.js:252` (tahunan = diskon 20%), tapi pilihan periode belum ikut terbawa.
- Pemilik ingin pelanggan bisa berlangganan bulanan/tahunan dan mengelolanya sendiri, serta punya halaman admin. **Aplikasi live caption ditunda**; sistem ini harus siap jadi "pintu masuk" aplikasi itu nanti (cek paket & sisa jam).
- Pemilik meminta rencana yang tidak terlalu teknis → bagian 1–4 ditulis dari sudut pandang pengguna; bagian 5 untuk pembangun.

## 1. Tujuan, bukan tujuan, anti-tujuan
- **Tujuan:** orang bisa daftar, bayar, dan langsung aktif tanpa campur tangan admin (Starter/Pro); pelanggan melihat & mengelola langganan sendiri; admin bisa melihat dan membereskan masalah tanpa membuka database.
- **Bukan tujuan (sekarang):** aplikasi live caption, trial/paket gratis, potong otomatis kartu, voucher/promo, multi-role admin.
- **Anti-tujuan:** paket aktif padahal belum lunas; pelanggan yang sudah bayar tapi tidak aktif tanpa admin tahu; tampilan dashboard tidak senada dengan web pemasaran.

## 2. Keputusan pemilik
| Hal | Keputusan |
|---|---|
| Pembeli | Starter & Pro = perorangan (1 akun = 1 pengguna). Enterprise = perusahaan/tim, lewat "Hubungi kami", diaktifkan admin. |
| Trial | Tidak ada. Daftar → langsung bayar. Akun belum bayar hanya melihat halaman pilih paket & bayar. |
| Perpanjangan | Bayar ulang manual (tagihan + pengingat email), bukan potong otomatis. |
| Batas pemakaian | Jam per bulan (contoh Starter 10 jam, Pro 40 jam; angka final dari pemilik, bisa diubah admin). |
| Alur & kebijakan | Disetujui: tagihan H-7, pengingat H-3 & H-1, masa tenggang 3 hari, upgrade bayar selisih, berhenti = tidak diperpanjang tanpa refund. |
| Cara membangun | **Pendekatan B**: dashboard & admin dibangun sendiri, pembayaran lewat payment gateway. |

## 3. Pendekatan yang dipertimbangkan
- **A. Platform langganan siap pakai (Mayar dll.)** — paling cepat, tapi tampilan bukan milik Katagonia, aturan perpanjangan/tenggang/upgrade terbatas, dan jatah jam tetap harus dihitung sendiri; harus pindah sistem saat aplikasi dibuat.
- **B. Bangun sendiri + payment gateway** — *dipilih.* Semua alur sesuai kesepakatan, data langganan dipegang sendiri sehingga aplikasi caption nanti tinggal tersambung. ±4–6 minggu.
- **C. Semua dari nol tanpa layanan bantu** — dibuang: hasil sama dengan B, lebih lama & lebih berisiko (keamanan login).

## 4. Pengalaman pengguna
### Pelanggan perorangan (Starter/Pro)
1. Pricing: pilih Bulanan/Tahunan + paket → `register.html?plan=pro&interval=annual`.
2. Daftar (atau login jika sudah punya akun) → halaman **Ringkasan pesanan**: paket, periode, total, cara bayar.
3. Diarahkan ke halaman bayar gateway (VA, QRIS, e-wallet, kartu) → kembali ke halaman "Menunggu pembayaran".
4. Begitu lunas: paket aktif otomatis, email kwitansi, masuk **Dashboard**.

### Dashboard pelanggan
```
┌ Paket Pro · Bulanan · aktif s/d 10 Jan 2027 ─────────┐
│ Sisa jam bulan ini: ██████░░░░  24 / 40 jam          │
│ [Perpanjang]  [Upgrade]  [Berhenti langganan]        │
├ Riwayat pembayaran ──────────────────────────────────┤
│ 10 Des 2026  Pro Bulanan  Rp899.000  Lunas  [Kwitansi]│
└ Profil · Ganti password ─────────────────────────────┘
```
Status yang mungkin: Belum bayar · Aktif · Menunggu perpanjangan (masa tenggang) · Berakhir · Akan berhenti (sudah klik berhenti).

### Aturan langganan
- **Perpanjangan:** H-7 tagihan dibuat & dikirim email; pengingat H-3, H-1; lewat tanggal habis → masa tenggang 3 hari (akses tetap); lewat tenggang → paket berakhir, akun & riwayat tetap ada, tombol "Berlangganan lagi".
- **Jatah jam:** reset tiap bulan (juga untuk paket tahunan); sisa tidak terbawa. *(keputusan saya)*
- **Upgrade Starter→Pro:** langsung berlaku setelah bayar selisih prorata sisa hari periode.
- **Ganti Bulanan↔Tahunan / downgrade:** berlaku di perpanjangan berikutnya. *(keputusan saya)*
- **Berhenti:** tidak ada tagihan perpanjangan; akses sampai masa habis; tanpa refund.

### Enterprise
Form "Hubungi kami" → deal → admin buat organisasi, tentukan masa berlaku & jatah jam, undang anggota lewat email. Anggota login biasa dan melihat dashboard organisasi (tanpa tombol bayar). Pembayaran Enterprise dicatat manual oleh admin.

### Halaman admin
- **Ringkasan:** pelanggan aktif, pendapatan bulan ini, yang masuk masa tenggang, pembayaran tertunda.
- **Pelanggan:** cari, lihat paket/status/riwayat, nonaktifkan akun.
- **Langganan:** aktifkan/perpanjang manual, tambah hari atau jam, batalkan; buat & kelola Enterprise.
- **Pembayaran:** daftar tagihan dari gateway + status (untuk komplain "sudah bayar belum aktif").
- **Pengaturan paket:** harga & jatah jam per paket.
Hanya akun berperan admin yang bisa membuka; dicek di server.

## 5. Untuk pembangun
### Pilihan teknis (keputusan saya, pemilik menyerahkan "cara")
- **Web pemasaran tetap** di `web/` (statis). Ubah tombol pricing agar membawa `interval`, dan arahkan Login/Daftar ke aplikasi baru.
- **Aplikasi langganan baru** di folder `app/`: Next.js (App Router, TypeScript) — dashboard, admin, dan endpoint server dalam satu proyek; pakai ulang `web/style.css`, `web/auth.css`, logo & ikon di `web/assets/` agar senada.
- **Login & database:** Supabase (Auth email+password + reset password, Postgres dengan Row Level Security). Menggantikan demo localStorage di `web/auth.js`.
- **Pembayaran:** Xendit Invoice API (VA, QRIS, e-wallet, kartu; email tagihan & pengingat bawaan). Aktivasi **hanya** dari webhook `invoice paid` yang token callback-nya diverifikasi; webhook dicatat & idempoten.
- **Email:** Resend (kwitansi, tagihan perpanjangan, pengingat, paket berakhir).
- **Tugas terjadwal harian:** buat tagihan H-7, kirim pengingat, pindahkan status ke masa tenggang/berakhir, reset jatah jam bulanan (Vercel Cron atau Supabase pg_cron).
- **Hosting:** Vercel untuk `app/`; web statis tetap di hosting sekarang.
- **Bahasa:** EN/ID seperti web sekarang (pola terjemahan di `web/script.js` & `web/auth.js`).

### Data inti
`profiles` (user, role user/admin, organisasi opsional) · `organizations` + `organization_members` (Enterprise) · `plans` (kode, nama, jatah jam, fitur) · `prices` (paket × bulanan/tahunan × IDR/USD) · `subscriptions` (status, periode mulai/akhir, `cancel_at_period_end`, `pending_change`) · `invoices` (id Xendit, jenis: baru/perpanjangan/upgrade, jumlah, status, tautan bayar) · `usage_periods` (jam terpakai per bulan) · `webhook_events`.

### Disediakan untuk aplikasi caption nanti
Satu fungsi server: "boleh mulai sesi?" (paket aktif + sisa jam) dan "catat pemakaian N menit".

### Urutan kerja
1. Proyek `app/` + Supabase: daftar, login, lupa password, profil; tombol di `web/` diarahkan ke sini.
2. Paket & harga di database; halaman Ringkasan pesanan; checkout Xendit; webhook aktivasi; email kwitansi.
3. Dashboard pelanggan: status, sisa jam, riwayat & kwitansi, upgrade (prorata), ganti periode, berhenti.
4. Tugas terjadwal: tagihan H-7, pengingat, masa tenggang, berakhir, reset jam.
5. Admin: ringkasan, pelanggan, langganan (manual & Enterprise + undang anggota), pembayaran, pengaturan paket.
6. Halaman legal (S&K, Privasi, Refund), uji menyeluruh di mode sandbox Xendit, rilis.

### Dibiarkan ke pembangun
Detail tampilan tiap halaman (ikuti gaya `web/`), teks email, struktur folder di dalam `app/`.

## Verifikasi
- Mode sandbox Xendit: daftar → bayar (VA & QRIS simulasi) → webhook → status Aktif dan email kwitansi terkirim.
- Kirim ulang webhook yang sama → tidak dobel.
- Majukan tanggal (seed data) untuk menguji H-7, H-3, H-1, masa tenggang, berakhir, dan reset jam bulanan.
- Upgrade di tengah periode → selisih benar; berhenti → tidak ada tagihan berikutnya.
- Akun non-admin membuka URL admin → ditolak; pelanggan A tidak bisa melihat data pelanggan B.
- Playwright: alur pricing → daftar → ringkasan → dashboard, EN & ID, desktop & mobile.

## Langkah setelah persetujuan
Simpan dokumen ini sebagai `docs/superpowers/specs/2026-12-11-langganan-design.md` (commit), lalu susun rencana implementasi rinci (writing-plans).

## Jawaban pemilik setelah pemeriksaan
- **Mata uang: IDR dan USD.** `prices` berisi harga IDR & USD (sesuai `web/script.js:252`). Pembeli memilih mata uang di pricing/ringkasan pesanan; tagihan Xendit dibuat dalam mata uang itu. *Keputusan saya:* pembayaran USD hanya lewat kartu (VA/QRIS/e-wallet hanya Rupiah); mata uang terkunci per langganan, perpanjangan memakai mata uang yang sama. Laporan admin memisahkan pendapatan IDR & USD.
- **PPN: harga belum termasuk, ditambahkan di ringkasan pesanan.** Tarif disimpan sebagai pengaturan admin (bawaan: PPN efektif 11%, yaitu 12% × DPP 11/12). Kwitansi menampilkan harga, PPN, total; profil punya kolom nama perusahaan & NPWP opsional untuk faktur. *Keputusan saya, perlu dikonfirmasi ke konsultan pajak:* aturan PPN yang sama berlaku untuk pembeli USD.
- **Akun gateway: badan usaha (PT/CV).** Semua metode bayar Xendit bisa diajukan; pembangunan berjalan di mode sandbox sambil verifikasi akun live diurus pemilik.

## Keputusan yang saya ambil (mohon dicek)
Jatah jam reset bulanan juga untuk paket tahunan · ganti periode/downgrade berlaku di perpanjangan berikutnya · USD hanya kartu · PPN sama untuk USD · pilihan teknis di bagian 5.

# DESIGN.md: Nuansa Katagonia

Acuan desain situs Katagonia Live. Kalau diminta "nuansa Katagonia", ikuti dokumen ini. Semua nilai diambil dari `web/style.css` yang sudah ada, bukan karangan baru. Kalau situs berubah, dokumen ini diperbarui.

## 1. Karakter

Tegas, tebal, dan hangat. Judul besar dan padat, blok warna penuh (biru tua, merah, oranye), sudut yang tidak biasa, dan latar kisi tipis. Kesannya produk acara langsung yang percaya diri, bukan dasbor yang netral. Setiap bagian punya satu warna latar sendiri dan satu judul besar.

## 2. Warna

| Peran | Variabel | Nilai |
|---|---|---|
| Biru tua (utama) | `--primary-1` | `#283272` |
| Oranye | `--primary-2` | `#ee833b` |
| Merah | `--primary-3` | `#e81018` |
| Merah tua | `--redd` | `#7b0000` |
| Oranye muda | `--colororange` | `#ff9b57` |
| Teks isi | `--text-body` | `#505874` |
| Teks redup | `--text-muted` | `#6a6a6a` |
| Abu | `--gray` | `#999999` |
| Garis | `--line` | `#dde1ee` |
| Permukaan | `--surface` / `--surface-2` | `#f0f2fa` / `#f8f9fd` |

Gradasi: `--grad-blue` (biru tua ke `#3e4dad`), `--grad-red` (merah ke `#c60007`), `--grad-orange` (oranye ke `#be4d00`), `--grad-light` (putih ke `#dbdbdb`), `--grad-tile` (untuk ubin biru).

Latar tiap bagian: Hero dan Use case = permukaan kisi (`grid-surface`), Fitur = biru, Live Captions = terang, Translate = merah, Keep detail = oranye, FAQ = `--surface-2`, Harga = `--primary-1`.

Aksen khas: teks bergradasi oranye ke merah (`grad-red-orange`) untuk satu kata kunci per judul.

Aturan: warna selalu lewat variabel. Jangan menulis abu-abu atau biru baru. Merah dan oranye untuk tekanan dan status aktif, biru tua untuk teks, garis aksi, dan tombol utama.

## 3. Tipografi

| Peran | Font | Berat |
|---|---|---|
| Judul besar | Geist | 800 atau 900 |
| Isi, tombol, label | Plus Jakarta Sans | 400, 600, 700, 800 |
| Sentuhan tulisan ("Let's") | EB Garamond | 500 |
| Teks caption video | 42dot Sans | 500 |

- Judul: huruf besar, `letter-spacing: -0.02em`, `line-height` rapat (hampir sama dengan ukuran font).
- Isi dan "lead": 600, `letter-spacing: -0.02em`.
- Label kecil (status, kepala): 11px, huruf kapital, `letter-spacing: .08em`.
- Ukuran memakai skala `--u` (`min(0.88px, 100vw/1800)`) supaya ikut layar, dengan batas bawah `max(16px, …)` untuk teks isi.

## 4. Bentuk

- **Sudut khas:** kartu fitur `0 60px 0 60px` dan blok "better" `0 70px 0 70px` (kiri-atas dan kanan-bawah lancip, kanan-atas dan kiri-bawah bulat). Ini tanda pengenal utama Katagonia.
- Kartu besar (panggung caption, perekam): radius `25px`. Ubin: `12px`. Akordeon: `20px`. Kartu kontak: `24px`.
- Tombol, tab, dropdown: pil penuh (`999px`).
- Bayangan: kartu terangkat `0 14px 28px rgba(0,0,0,.25)`, kartu putih di atas merah `0 24px 60px rgba(90,0,0,.28)`. Jangan memakai bayangan lain.

## 5. Komponen

- **Tombol utama:** pil biru tua `--primary-1`, teks putih, 600. Hover sedikit lebih gelap (`#1d2558`).
- **Tombol sekunder / tab:** pil putih, garis `--line`, teks `--primary-1`. Hover: garis `--primary-1`. Aktif: terisi `--primary-1`, teks putih.
- **Segmen** (pilihan di bagian Harga): wadah `--seg-bg`, pilihan aktif putih berteks biru tua.
- **Perekam suara (bagian Keep detail):** bingkai biru tua penuh, judul tebal putih, isi putih membulat. Pola ini dipakai untuk widget interaktif.
- **Akordeon:** kartu putih bergaris `--line`; terbuka = `--surface`, ikon terisi biru tua.
- **Fokus keyboard:** `outline: 3px solid var(--primary-2); outline-offset: 3px`.

## 5a. Aplikasi (setelah login)

- **Isi selalu selebar layar.** Tidak ada batas lebar halaman. Yang dibatasi hanya panjang baris teks.
- **Panggung:** panel gradasi biru dengan sudut `0 70px` dan kisi tipis, hanya untuk acara yang berjalan atau berikutnya. Satu panel per halaman.
- **Riwayat:** baris bergaris tipis tanpa kartu. Setiap acara dikenali dari kalimat pembukanya dalam dua bahasa.
- **Menu samping:** menu aktif putih dengan sudut `0 20px`. Menu acara dan menu akun dipisah garis.
- **Isian:** tinggi 54px, sudut rata 12px, bingkai biru saat aktif. Pesan galat tepat di bawah kolomnya.
- **Dropdown:** komponen `Select`, daftar bersudut rata (12px, pilihan 8px). Sudut `0 Npx` yang tajam di satu sisi tidak dipakai di isian.
- **Merah** hanya untuk acara yang sedang berlangsung dan tindakan menghapus.

## 6. Gerak

- Easing: `cubic-bezier(.22, .61, .36, 1)`.
- Web pemasaran tidak punya animasi masuk: isinya langsung terlihat dan guliran mengikuti browser. Hover kartu: naik 4 sampai 6px dengan bayangan. Hover tombol kecil: naik 2px.
- Gerak harus pelan dan berfungsi. Tidak ada animasi yang berputar terus tanpa alasan, kecuali penanda rekaman.

## 7. Hindari (tampilan generik)

- Warna di luar daftar di atas, termasuk hijau dan kuning sebagai status.
- Kartu abu-abu datar dengan sudut bulat sama di semua sisi sebagai satu-satunya bentuk.
- Angka, statistik, atau klaim karangan, dan hiasan tanpa fungsi (ikon kilat, label "AI-powered", dan sejenisnya).
- Judul kecil dan tipis. Judul Katagonia besar dan tebal.
- Teks isi ditulis langsung dengan nilai warna, bukan variabel.

## 8. Cara memakai

Saat membuat atau mengubah tampilan: baca dokumen ini dan `web/style.css`, pakai variabel yang ada, dan pertahankan HTML, id, serta atribut `aria-*` yang dipakai JavaScript dan tes. Hasil perubahan tampilan harus dicek pemilik proyek di browser, di layar lebar dan HP.

# Undangan Pernikahan — Batak Nauli

Undangan pernikahan Monaeka Sitinjak & Rian Chris Sesario Sinaga pada Sabtu, 23 Januari 2027 di Batam. Frontend HTML/CSS/JavaScript tetap tanpa proses build dan dapat dihosting di GitHub Pages. Backend Supabase menyediakan daftar tamu, RSVP terpusat, autentikasi admin, dan analytics dasar. Foto, ornamen Batak, font, musik, dan SDK Supabase disimpan lokal di `assets/`.

Konfigurasi publik Supabase sudah diisi di `backend-config.js`. Ikuti [panduan aktivasi](docs/SETUP-SUPABASE.md) untuk menerapkan migrasi database dan mendaftarkan akun admin. Migrasi kedua mengaktifkan tautan berdasarkan nama penerima.

## GitHub Pages

File website berada langsung di root repository. Di **Settings → Pages**, pilih **Deploy from a branch**, branch **main**, folder **/ (root)**.

Alamat website setelah GitHub Pages aktif: https://monaeka-rianchris.github.io/

Dashboard: `https://monaeka-rianchris.github.io/admin/`.

Undangan personal dibuat melalui dashboard dengan nama penerima, misalnya `?guest=bapak-budi`. Nama yang sama mendapat akhiran `-2`, `-3`, dan seterusnya. Tautan tetap sama jika nama diperbaiki, dan tautan token acak lama tetap berfungsi. Terapkan migrasi `202611280002_guest_name_links.sql` untuk mengaktifkannya pada database yang sudah ada. Tautan lama `?to=Nama%20Tamu` hanya menampilkan nama; gunakan tautan personal dari dashboard agar tamu dapat menyimpan RSVP dan ucapan ke database.

## Menjalankan secara lokal

Jalankan dari folder repository:

```sh
python -m http.server 8080
```

Lalu buka http://localhost:8080.

## Mengganti isi undangan

Edit `config.js` untuk mengganti nama pasangan, tanggal, foto, orang tua, acara, kisah cinta, galeri, dan musik. Jadwal saat ini adalah **Sabtu, 23 Januari 2027**: pemberkatan pukul **09.00–11.00 WIB** di Gereja GPdI Shalom Batam, Jl. Bida Ayu Pintu 1, Kec. Sei Beduk, Kota Batam; acara adat pukul **12.00–17.00 WIB** di Gedung Serbaguna Lt. 4 Bida Ayu Trade Center, Kec. Sei Beduk, Kota Batam. Hitungan mundur berhenti di nol ketika tanggal tersebut sudah berlalu. Kisah cinta sudah menggunakan cerita pasangan; foto masih menggunakan data contoh dari referensi dan dapat diganti.

RSVP dan ucapan disimpan langsung ke database. Login ke `/admin/`, lalu buka tab **RSVP & Ucapan**. Tekan **Perbarui data** untuk mengambil kiriman terbaru; data juga tersedia melalui **Ekspor CSV**. Tab **Tamu** menyediakan tambah/ubah tamu, **Preview** di tab baru, salin tautan, dan **Kirim WA**. Pesan WhatsApp otomatis memuat nama penerima, nama pasangan, jadwal dari `config.js`, dan tautan personal; pilih kontak dan kirim di WhatsApp. Penanda terkirim tetap diisi manual. Rekap kunjungan tersedia di tab **Statistik**.

Bagian **Wedding Gift** berada sebelum RSVP. Isi `gift.mandiri.accountNumber` dan `gift.mandiri.accountName` untuk transfer Mandiri, `gift.bank.accountNumber` dan `gift.bank.accountName` untuk transfer BRI, serta `gift.delivery.recipient` dan `gift.delivery.address` untuk kirim kado, di `config.js`. Mandiri milik mempelai perempuan ditampilkan lebih dahulu, lalu BRI milik mempelai pria. Nomor rekening harus berupa teks dalam tanda kutip agar angka nol di awal tidak hilang. Tamu membuka pilihan melalui tombol **Klik di sini**, lalu dapat menyalin nomor rekening atau alamat. Selama data belum lengkap, informasi ditampilkan sebagai belum tersedia dan tombol salin terkait dinonaktifkan.

## Fitur

- Sampul dengan slideshow dan animasi pembuka.
- Tampilan responsif, profil mempelai, kisah cinta, dan rangkaian acara.
- Hitungan mundur dan pilihan simpan acara ke Google Calendar tanpa mengunduh file; file `.ics` tersedia untuk Apple Calendar dan aplikasi lain. Tamu dapat memilih Pemberkatan Nikah atau Acara Adat, dengan waktu dan lokasi mengikuti acara di `config.js`. Tautan membuka formulir acara yang perlu disimpan oleh tamu; aplikasi atau browser yang membukanya mengikuti pengaturan perangkat.
- Tautan lokasi Google Maps.
- Galeri dengan lightbox, navigasi keyboard, dan penutupan Escape.
- Musik lokal dengan kontrol putar/jeda.
- RSVP tersimpan satu per undangan, dapat diperbarui, dan divalidasi terhadap kuota. Pesan sukses hanya tampil setelah backend mengonfirmasi penyimpanan.
- Dashboard admin: tambah/ubah/nonaktifkan tamu, kelompok, kuota, tautan personal, penanda kirim manual, filter, rekap, serta ekspor CSV.
- Analytics kunjungan tautan personal, membuka undangan, klik lokasi, dan kalender; tidak menyimpan IP/lokasi ke tabel aplikasi dan menghormati Do Not Track.
- RSVP dan ucapan dikirim langsung ke database, tanpa WhatsApp atau penyimpanan sementara di browser. Pengiriman hanya tersedia melalui tautan personal aktif ketika backend siap; jika penyimpanan gagal, formulir tetap terbuka untuk dicoba kembali.
- Nama tamu dan ucapan diproses sebagai teks.
- Dukungan `prefers-reduced-motion` dan label aksesibilitas.

## Pengujian backend

Dependensi npm hanya untuk pengujian, bukan untuk menjalankan atau membangun frontend:

```sh
npm ci
npm test
```

Pengujian menjalankan migrasi pada PostgreSQL lokal berbasis PGlite, termasuk hak akses anonim/non-admin/admin, kuota, idempotensi RSVP, jeda pembaruan, pencabutan tautan, dan deduplikasi analytics. Supabase Auth disimulasikan pada pengujian SQL; pengujian akun Supabase nyata tetap diperlukan setelah aktivasi.

## Aset

Pembuatan ulang merujuk pada https://joujou.id/preview-undangan/batak-nauli. Foto, ornamen, dan musik contoh berasal dari aset publik halaman referensi; sumber dicatat di `assets/sources.json`. Font Fraunces dan Plus Jakarta Sans berasal dari Google Fonts; lisensi font disertakan di folder `assets`.

Ganti data, foto, dan musik contoh dengan aset pasangan yang akan menggunakan undangan.

# Aktivasi backend undangan

Kode sudah siap untuk GitHub Pages + Supabase. Database belum aktif sebelum langkah di bawah selesai. Selama `backend-config.js` kosong, pengiriman RSVP dan ucapan dinonaktifkan. Pesan berhasil hanya muncul setelah data tersimpan di database.

## 1. Buat atau pilih proyek Supabase

Buka https://supabase.com/dashboard dan buat proyek untuk undangan. Simpan password database di tempat pribadi, jangan di repository. Jika Supabase sudah terhubung di percakapan, penerapan database dapat dibantu melalui koneksi tersebut.

## 2. Terapkan migrasi

Di SQL Editor, jalankan file berikut secara berurutan, masing-masing sekali:

1. `supabase/migrations/202611280001_invitation_backend.sql` membuat tabel tamu, RSVP, analytics, daftar admin, kebijakan RLS, dan fungsi API.
2. `supabase/migrations/202611280002_guest_name_links.sql` menambahkan tautan nama untuk tamu lama dan baru, serta mempertahankan tautan token lama.

Jika migrasi pertama sudah diterapkan, jalankan hanya migrasi kedua. Migrasi ini tidak mengubah tabel aplikasi lain.

## 3. Buat admin

Di Authentication → Users, buat akun admin dengan email dan kata sandi Anda sendiri. Pastikan akun sudah dikonfirmasi. Tidak ada fitur registrasi admin publik pada aplikasi ini.

Tambahkan akun tersebut ke daftar admin melalui SQL Editor (ganti email):

```sql
insert into public.invitation_admins(user_id)
select id from auth.users where lower(email) = lower('EMAIL_ADMIN_ANDA')
on conflict do nothing;
```

Pastikan query memilih satu user, bukan nol:

```sql
select u.email from public.invitation_admins a
join auth.users u on u.id = a.user_id;
```

Akun yang login tetapi tidak ada di daftar ini tidak dapat membaca data undangan. Pembuatan atau pencabutan admin hanya dilakukan melalui SQL Editor. Login aplikasi memakai Supabase Auth; kata sandi tidak ditulis ke file aplikasi.

## 4. Isi konfigurasi publik

Ambil Project URL dan **publishable key** dari pengaturan API proyek. Isi `backend-config.js`:

```js
window.BACKEND_CONFIG = {
  supabaseUrl: 'https://PROJECT_ANDA.supabase.co',
  publishableKey: 'sb_publishable_...',
  analyticsEnabled: true
};
```

Publishable key boleh ada dalam frontend. Jangan gunakan `sb_secret_`, `service_role`, access token, password database, atau kata sandi admin. Data terlindungi oleh RLS dan pemeriksaan admin. Konfigurasi ini juga mendukung legacy anon key proyek, tetapi publishable key lebih disarankan.

Commit dan push konfigurasi publik agar GitHub Pages dapat memakai backend. Frontend tidak memerlukan build. SDK Supabase 2.119.2 dan lisensinya ada di `assets/vendor`.

## 5. Kelola tamu

Buka `https://monaeka-rianchris.github.io/admin/` dan login menggunakan akun admin tadi. Tambahkan nama penerima, kelompok, dan kuota 1–20 orang. Salin tautan personal:

```text
https://monaeka-rianchris.github.io/?guest=bapak-budi
```

Tautan dibuat otomatis dari nama penerima. Nama yang sama mendapat akhiran `-2`, `-3`, dan seterusnya. Tautan tidak berubah ketika nama tamu diperbaiki, supaya tautan yang sudah dibagikan tetap berfungsi. Tombol Salin tautan dan ekspor CSV memakai tautan nama setelah migrasi kedua diterapkan.

Siapa pun yang mengetahui atau menebak tautan nama dapat melihat dan memperbarui RSVP penerima tersebut. Jangan menerbitkan daftar tautan ke tempat umum. Tautan bisa dicabut dengan menonaktifkan tamu. Penanda “terkirim” di dashboard diisi manual dan bukan bukti pengiriman/penerimaan WhatsApp.

Tautan token acak lama tetap dapat menyimpan RSVP dan mengarah ke tamu yang sama. Tautan lama `?to=Nama` hanya menampilkan nama dan tidak dapat digunakan untuk menyimpan RSVP ke database. Bagikan tautan personal dari dashboard agar tamu dapat mengirim konfirmasi dan ucapan.

## Alur RSVP

- Tamu membuka tautan, melihat nama penerima dan kuota, lalu mengisi kehadiran, jumlah orang, serta ucapan opsional.
- RSVP disimpan satu baris per undangan. Pengiriman ulang identik tidak menggandakan data. Perubahan konfirmasi dapat dilakukan setelah jeda 10 detik.
- Jumlah hadir harus sesuai kuota; “Tidak hadir” dan “Belum pasti” disimpan dengan jumlah nol.
- Pesan sukses hanya muncul setelah backend mengonfirmasi penyimpanan. Gangguan jaringan menampilkan kegagalan dan mempertahankan formulir untuk mencoba kembali.
- Tamu dapat melihat kembali konfirmasi terakhir melalui tautannya, termasuk di perangkat lain.
- Konfirmasi dan ucapan dikirim langsung ke database, tanpa WhatsApp atau salinan RSVP di penyimpanan browser.
- Pengantin dapat login ke `/admin/` dan membuka tab RSVP & Ucapan. Tekan Perbarui data untuk mengambil kiriman terbaru atau Ekspor CSV untuk mengunduhnya.

## Analytics dan privasi

Analytics hanya mencakup kode undangan valid: kunjungan halaman, membuka undangan, klik lokasi, dan unduh kalender. Satu jenis event dideduplikasi per undangan/perangkat/sesi. Sesi berarti satu tab browser; perangkat unik merupakan estimasi dari ID acak di `localStorage`. Tautan yang diteruskan tidak membuktikan identitas orang yang membuka.

Tidak ada IP, lokasi, user-agent lengkap, referrer, atau riwayat penelusuran yang disimpan ke tabel aplikasi. Supabase sebagai penyedia dapat tetap memiliki log infrastruktur tersendiri. Browser dengan Do Not Track dihormati. Untuk menonaktifkan pengumpulan, set `analyticsEnabled: false`.

Dashboard rekap tamu hanya menghitung tamu aktif untuk kuota/kehadiran. Statistik kunjungan historis juga mencakup tautan yang kemudian dinonaktifkan. Event dibatasi 2.000 per tautan per hari (batas hari server UTC); tabel privat tidak dapat ditulis langsung oleh tamu. Tautan yang bocor tetap bisa disalahgunakan; untuk acara yang lebih besar tambahkan pembatasan di gateway/Edge Function dan CAPTCHA.

## Verifikasi setelah aktivasi

1. Login admin; tambah satu tamu pengujian dengan kuota 2.
2. Buka tautan di jendela privat, konfirmasi hadir 2 orang, lalu cek dashboard.
3. Tunggu 10 detik; ubah ke tidak hadir. Jumlah orang harus menjadi nol.
4. Buka tautan pada perangkat lain; RSVP terakhir harus tetap terlihat.
5. Buka kode salah atau nonaktif; jangan tampilkan data penerima lain.
6. Login dengan akun non-admin; akses dashboard harus ditolak.
7. Periksa rekap analytics dan ekspor CSV. CSV mengikuti filter aktif serta menyertakan tautan personal; simpan file tersebut sebagai data pribadi.

## Rujukan

- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions
- https://supabase.com/docs/reference/javascript/auth-signinwithpassword

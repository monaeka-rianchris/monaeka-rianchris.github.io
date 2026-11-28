// Isi undangan; konfigurasi Supabase berada di backend-config.js. Tidak perlu build.
window.INVITATION = {
  couple: "Monaeka Sitinjak & Rian Chris Sesario Sinaga",
  date: "2027-01-23T09:00:00+07:00",
  city: "Batam",
  coverTitle: "The Wedding Of",
  greeting: "Atas berkat dan rahmat Tuhan Yang Maha Esa, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami.",
  groom: {
    name: "Rian Chris Sesario Sinaga",
    parents: "Bapak A. Sinaga & Ibu R. Sitinjak",
    photo: "assets/groom.jpg",
  },
  bride: {
    name: "Monaeka Sitinjak",
    parents: "Bapak S. Sitinjak & Ibu D. Tambunan",
    photo: "assets/bride.jpg",
  },
  coverImages: ["assets/cover-1.jpg", "assets/cover-2.jpg", "assets/cover-3.jpg"],
  closingImage: "assets/closing.jpg",
  story: [
    {
      title: "Pertemuan Pertama",
      text: "Mei 2024 kami saling mengenal dari Instagram. Dan berlanjut berkirim pesan melalui wa hingga beberapa bulan. Agustus 2024 kami bertemu secara langsung di Jakarta, karena kebetulan ada salah satu dari kami tugas kesana. Dan dari sanalah kami berkomitmen untuk memiliki hubungan.",
    },
    {
      title: "Jatuh Cinta",
      text: "Dari 2024 sampai 2025 kami LDR Jakarta - Kupang. Bukan hal yang mudah. Tetapi, Tuhan mampukan kami. 2025 Tuhan memberikan jalan agar kami lebih dekat, dengan salah satu dari kami bisa melanjutkan studi di Yogyakarta, sejak itu kami lebih mudah bertemu, walaupun masih LDR.",
    },
    {
      title: "Pernikahan",
      text: "Juni 2026, kami pun berkomitmen untuk melanjutkan hubungan kami ke jenjang pernikahan dan memberitahukan nya ke orang tua kami. Dan sampailah kami, ke tahap ini. Kiranya Tuhan selalu menyertai dan memberkati sampai memutih rambut kami.",
    },
  ],
  quote: "Kasih itu sabar; kasih itu murah hati; ia tidak cemburu. Ia tidak memegahkan diri dan tidak sombong.",
  quoteSource: "1 Korintus 13:4",
  events: [
    { title: "Pemberkatan Nikah", date: "2027-01-23", start: "09:00", end: "11:00", venue: "Gereja GPdI Shalom Batam", address: "Jl. Bida Ayu Pintu 1, Kec. Sei Beduk, Kota Batam", mapsUrl: "" },
    {
      title: "Acara Adat",
      subtitle: "Ulaon Unjuk",
      date: "2027-01-23",
      start: "12:00",
      end: "17:00",
      venue: "Gedung Serbaguna Lt. 4 Bida Ayu Trade Center",
      address: "Kec. Sei Beduk, Kota Batam",
      mapsUrl: "",
    },
  ],
  gallery: Array.from({ length: 8 }, (_, i) => "assets/gallery-" + (i + 1) + ".jpg"),
  // Isi rekening dan alamat asli sebagai teks. Nomor rekening memakai tanda kutip
  // agar angka nol di awal tetap tersimpan. Tombol salin aktif setelah data lengkap.
  gift: {
    mandiri: { accountNumber: "1810001444414", accountName: "Monaeka Sitinjak" }, // Bank Mandiri
    bank: { accountNumber: "114801014510505", accountName: "Rian Chris Sesario Sinaga" }, // Bank BRI
    delivery: { recipient: "Rian", address: "Bukit Berbunga Blok C3 No. 6\nKec. Sei Beduk, Kota Batam" },
  },
  // Kosongkan untuk menampilkan pilihan kontak WhatsApp. Isi nomor pengantin
  // dengan format internasional, misalnya 62812xxxxxxxx (tanpa tanda +).
  whatsapp: "",
  music: { file: "assets/music.mp3", title: "Sasada Ho", artist: "Rany Dorman", autoplay: true },
  closing: "Kehadiran dan doa restu Bapak / Ibu / Saudara/i merupakan suatu kehormatan dan kebahagiaan bagi kami.",
  salutation: "Mauliate Godang — Horas!",
};

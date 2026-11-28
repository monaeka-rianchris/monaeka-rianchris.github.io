// Isi undangan; konfigurasi Supabase berada di backend-config.js. Tidak perlu build.
window.INVITATION = {
  couple: 'Rian Chris Sesario Sinaga & Monaeka Sitinjak',
  date: '2027-01-23T09:00:00+07:00',
  city: 'Batam',
  coverTitle: 'The Wedding Of',
  greeting: 'Atas berkat dan rahmat Tuhan Yang Maha Esa, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami.',
  groom: {
    name: 'Rian Chris Sesario Sinaga',
    parents: 'Bapak A. Sinaga & Ibu R. Sitinjak',
    photo: 'assets/groom.jpg'
  },
  bride: {
    name: 'Monaeka Sitinjak',
    parents: 'Bapak S. Sitinjak & Ibu D. Tambunan',
    photo: 'assets/bride.jpg'
  },
  coverImages: ['assets/cover-1.jpg', 'assets/cover-2.jpg', 'assets/cover-3.jpg'],
  closingImage: 'assets/closing.jpg',
  story: [
    { title: 'Pertemuan Pertama', text: 'Kami pertama bertemu di kampus, saling bertukar senyum tanpa mengetahui bahwa takdir telah menyatukan hati kami.' },
    { title: 'Jatuh Cinta', text: 'Seiring berjalannya waktu, pertemanan itu berkembang menjadi perasaan yang lebih dalam — cinta yang tulus dan abadi.' },
    { title: 'Lamaran', text: 'Dengan restu keluarga dan doa yang tak henti, kami memutuskan untuk melangkah bersama menuju mahligai pernikahan.' }
  ],
  quote: 'Kasih itu sabar; kasih itu murah hati; ia tidak cemburu. Ia tidak memegahkan diri dan tidak sombong.',
  quoteSource: '1 Korintus 13:4',
  events: [
    { title: 'Pemberkatan Nikah', date: '2027-01-23', start: '09:00', end: '11:00', venue: 'Gereja GPdI Shalom Batam', address: 'Jl. Bida Ayu Pintu 1, Kec. Sei Beduk, Kota Batam', mapsUrl: '' },
    { title: 'Acara Adat', subtitle: 'Ulaon Unjuk', date: '2027-01-23', start: '12:00', end: '17:00', venue: 'Gedung Serbaguna Lt. 4 Bida Ayu Trade Center', address: 'Kec. Sei Beduk, Kota Batam', mapsUrl: '' }
  ],
  cohosts: [{ name: 'Bp. Ucok / Br. Manurung', relation: 'Natorasna', city: 'Jakarta' }],
  gallery: Array.from({ length: 8 }, (_, i) => 'assets/gallery-' + (i + 1) + '.jpg'),
  // Kosongkan untuk menampilkan pilihan kontak WhatsApp. Isi nomor pengantin
  // dengan format internasional, misalnya 62812xxxxxxxx (tanpa tanda +).
  whatsapp: '',
  music: { file: 'assets/music.mp3', title: 'Sasada Ho', artist: 'Rany Dorman', autoplay: true },
  closing: 'Kehadiran dan doa restu Bapak / Ibu / Saudara/i merupakan suatu kehormatan dan kebahagiaan bagi kami.',
  salutation: 'Mauliate Godang — Horas!'
};

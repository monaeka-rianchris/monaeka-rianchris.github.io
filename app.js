(() => {
  'use strict';
  const c = window.INVITATION;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = name => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name); svg.append(use); return svg;
  };
  const date = value => new Date(value.length === 10 ? value + 'T12:00:00+07:00' : value);
  const formatDate = value => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(date(value));
  let toastTimer;
  function toast(text) { $('#toast').textContent = text; $('#toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500); }
  const safeExternalUrl = value => { try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };

  $$('[data-bind]').forEach(node => {
    const value = node.dataset.bind.split('.').reduce((object, key) => object?.[key], c);
    if (value !== undefined) node.textContent = value;
  });
  document.title = c.couple + ' — Undangan Pernikahan';
  $('#cover-date').textContent = formatDate(c.date);
  $('#footer-date').textContent = formatDate(c.date);
  const guest = new URLSearchParams(location.search).get('to')?.trim().slice(0, 100);
  if (guest) { $('#guest-name').textContent = guest; $('#rsvp-name').value = guest; }
  for (const who of ['groom', 'bride']) {
    $('#' + who + '-photo').src = c[who].photo;
    $('#' + who + '-photo').alt = c[who].name + ' mengenakan busana adat Batak';
  }
  $('.closing-photo').src = c.closingImage;
  $('.closing-photo').alt = c.couple;
  const initials = c.couple.split('&').map(s => s.trim()[0] || '').join(' & ');
  $('.footer-monogram').textContent = initials;

  const slideSets = [$('.cover-slides'), $('.hero-slides')];
  slideSets.forEach(container => c.coverImages.forEach((url, i) => {
    const slide = make('div', 'slide' + (i === 0 ? ' is-current' : ''));
    slide.style.backgroundImage = 'url(' + JSON.stringify(url) + ')'; container.append(slide);
  }));
  let currentSlide = 0;
  if (c.coverImages.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => {
      if (document.hidden) return;
      currentSlide = (currentSlide + 1) % c.coverImages.length;
      slideSets.forEach(set => [...set.children].forEach((slide, i) => slide.classList.toggle('is-current', i === currentSlide)));
    }, 7500);
  }

  c.story.forEach(step => {
    const article = make('article', 'story-step reveal');
    article.append(make('h3', '', step.title), make('p', '', step.text)); $('#story-timeline').append(article);
  });
  c.events.forEach((event, i) => {
    const card = make('article', 'event-card reveal');
    const symbol = icon(i === 0 ? 'heart' : 'home'); symbol.classList.add('event-icon');
    card.append(symbol, make('h3', '', event.title), make('p', 'event-subtitle', event.subtitle || 'Penuh kasih dan doa restu'));
    card.append(make('p', 'event-date', formatDate(event.date)));
    const time = make('p', 'event-time'); time.append(icon('clock'), document.createTextNode(event.start.replace(':', '.') + ' – ' + (event.end ? event.end.replace(':', '.') : 'Selesai') + ' WIB'));
    const divider = make('div', 'event-divider'); divider.setAttribute('aria-hidden', 'true');
    card.append(time, divider, make('p', 'event-venue', event.venue), make('p', 'event-address', event.address));
    const maps = make('a', 'button button-outline'); maps.append(icon('pin'), document.createTextNode('Lihat lokasi'));
    maps.href = safeExternalUrl(event.mapsUrl) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(event.venue + ', ' + event.address);
    maps.target = '_blank'; maps.rel = 'noopener noreferrer'; card.append(maps); $('#events-grid').append(card);
    maps.addEventListener('click', () => window.invitationBackend?.track('maps'));
  });
  c.cohosts.forEach(host => {
    const hostNode = make('div', 'cohost'); hostNode.append(make('p', 'cohost-name', host.name), make('p', 'cohost-details', [host.relation, host.city].filter(Boolean).join(' · '))); $('#cohosts-list').append(hostNode);
  });

  let photoIndex = 0;
  const lightbox = $('#lightbox');
  function showPhoto(index) { photoIndex = (index + c.gallery.length) % c.gallery.length; $('#lightbox-image').src = c.gallery[photoIndex]; $('#lightbox-image').alt = 'Kenangan pernikahan ' + c.couple + ', foto ' + (photoIndex + 1); $('#lightbox-caption').textContent = (photoIndex + 1) + ' / ' + c.gallery.length; }
  const openDialog = dialog => { dialog.showModal(); document.body.classList.add('dialog-open'); };
  c.gallery.forEach((src, i) => {
    const button = make('button', 'gallery-item reveal'); button.type = 'button'; button.setAttribute('aria-label', 'Perbesar foto ' + (i + 1));
    const image = make('img'); image.src = src; image.alt = 'Kenangan ' + c.couple + ', foto ' + (i + 1); image.loading = 'lazy'; image.width = 600; image.height = 800;
    const expand = make('span', 'gallery-expand'); expand.append(icon('expand')); button.append(image, expand);
    button.addEventListener('click', () => { showPhoto(i); openDialog(lightbox); }); $('#gallery-grid').append(button);
  });
  $('#photo-prev').addEventListener('click', () => showPhoto(photoIndex - 1));
  $('#photo-next').addEventListener('click', () => showPhoto(photoIndex + 1));
  lightbox.addEventListener('keydown', event => { if (event.key === 'ArrowLeft') { event.preventDefault(); showPhoto(photoIndex - 1); } if (event.key === 'ArrowRight') { event.preventDefault(); showPhoto(photoIndex + 1); } });
  $$('dialog').forEach(dialog => {
    dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) document.body.classList.remove('dialog-open'); });
    dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (dialog === lightbox || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } });
  });
  const menu = $('#menu-dialog');
  $('#open-menu').addEventListener('click', () => openDialog(menu));
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => menu.close()));

  function tick() {
    const difference = Math.max(0, date(c.date).getTime() - Date.now());
    const seconds = Math.floor(difference / 1000);
    const values = { days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
    Object.entries(values).forEach(([key, value]) => { $('#' + key).textContent = String(value).padStart(2, '0'); });
    $('#countdown-message').textContent = difference > 0 ? formatDate(c.date) + ' · ' + c.city : 'Hari bahagia kami · ' + formatDate(c.date);
  }
  tick(); setInterval(tick, 1000);
  const icsEscape = value => String(value).replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
  const icsTime = value => date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  $('#save-calendar').addEventListener('click', () => {
    window.invitationBackend?.track('calendar');
    const first = c.events[0];
    const begin = first.date + 'T' + first.start + ':00+07:00';
    const finish = first.date + 'T' + (first.end || '11:00') + ':00+07:00';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Batak Nauli//Undangan Pernikahan//ID', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:pernikahan-' + c.date.slice(0, 10) + '@batak-nauli', 'DTSTAMP:' + icsTime(new Date().toISOString()), 'DTSTART:' + icsTime(begin), 'DTEND:' + icsTime(finish), 'SUMMARY:' + icsEscape('Pernikahan ' + c.couple), 'LOCATION:' + icsEscape(first.venue + ', ' + first.address), 'DESCRIPTION:' + icsEscape(c.greeting), 'END:VEVENT', 'END:VCALENDAR'];
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = make('a'); link.href = url; link.download = 'pernikahan-' + c.couple.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.ics'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); toast('Kalender undangan berhasil disiapkan.');
  });

  const audio = $('#background-music');
  const musicButton = $('#music-toggle');
  audio.src = c.music.file;
  audio.volume = .45;
  function syncMusic() { const playing = !audio.paused; musicButton.classList.toggle('is-playing', playing); musicButton.setAttribute('aria-pressed', String(playing)); musicButton.setAttribute('aria-label', playing ? 'Jeda musik' : 'Putar musik'); musicButton.title = (playing ? 'Jeda: ' : 'Putar: ') + c.music.title; musicButton.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-music'); }
  audio.addEventListener('play', syncMusic); audio.addEventListener('pause', syncMusic);
  musicButton.addEventListener('click', async () => { if (audio.paused) { try { await audio.play(); toast(c.music.title + ' · ' + c.music.artist); } catch { toast('Musik belum bisa diputar. Silakan coba lagi.'); } } else audio.pause(); });

  const backend = window.invitationBackend;
  let backendState = { mode: backend?.configured() ? 'loading' : 'offline' };
  const storageKey = 'batak-nauli-rsvp:' + c.couple + ':' + c.date + ':' + (new URLSearchParams(location.search).get('guest') || 'general');
  function showSavedWish(wish, online = false) {
    $('#personal-wish').hidden = false; $('#saved-wish-name').textContent = wish.name; $('#saved-wish-message').textContent = wish.message; $('#saved-wish-status').textContent = wish.attendance;
    if (online && wish.attendance === 'Hadir') $('#saved-wish-status').textContent += ' · ' + wish.partySize + ' orang';
    $('#saved-wish-note').textContent = online ? 'Konfirmasi sudah diterima pengantin. Anda dapat memperbaruinya melalui formulir di atas.' : 'Tersimpan di perangkat ini. Kirim melalui WhatsApp agar diterima pengantin.';
  }
  function syncPartySize() {
    const active = backendState.mode === 'guest' && $('#rsvp-attendance').value === 'Hadir';
    $('#party-size-field').hidden = !active;
    $('#rsvp-party-size').disabled = !active; $('#rsvp-party-size').required = active;
  }
  $('#rsvp-attendance').addEventListener('change', syncPartySize);
  if (backendState.mode === 'loading') { $('#rsvp-submit').disabled = true; $('#rsvp-mode-note').textContent = 'Memuat undangan personal Anda…'; }
  if (backend) backend.ready.then(state => {
    backendState = state; $('#rsvp-submit').disabled = false;
    if (state.mode === 'guest') {
      $('#guest-name').textContent = state.guest.name; $('#rsvp-name').value = state.guest.name;
      $('#rsvp-party-size').max = state.guest.quota; $('#quota-note').textContent = 'Undangan ini berlaku untuk maksimal ' + state.guest.quota + ' orang.';
      $('#rsvp-submit-label').textContent = 'Kirim konfirmasi'; $('#rsvp-mode-note').textContent = 'Konfirmasi disimpan dan hanya dapat dilihat oleh pengantin.';
      if (state.guest.rsvp) { const saved = state.guest.rsvp; $('#rsvp-name').value = saved.name; $('#rsvp-message').value = saved.message; $('#rsvp-attendance').value = saved.attendance; $('#rsvp-party-size').value = saved.partySize || 1; showSavedWish(saved, true); }
      $('#analytics-note').hidden = !window.BACKEND_CONFIG?.analyticsEnabled; syncPartySize();
    } else if (state.mode === 'error') {
      $('#rsvp-mode-note').textContent = 'Undangan personal belum berhasil dimuat. Muat ulang halaman untuk mencoba kembali.';
      $('#rsvp-submit').disabled = true;
    } else if (state.mode === 'invalid') {
      $('#rsvp-mode-note').textContent = 'Tautan personal tidak aktif atau tidak ditemukan. Hubungi pengantin untuk tautan terbaru, atau sampaikan ucapan melalui WhatsApp.';
      $('#rsvp-submit-label').textContent = 'Siapkan pesan WhatsApp';
    } else if (state.mode === 'general') {
      $('#rsvp-mode-note').textContent = 'Gunakan tautan personal dari pengantin untuk menyimpan RSVP, atau sampaikan ucapan melalui WhatsApp.';
      $('#rsvp-submit-label').textContent = 'Siapkan pesan WhatsApp';
    }
  });
  if (backendState.mode === 'offline') {
    try { const saved = JSON.parse(localStorage.getItem(storageKey)); if (saved && typeof saved.name === 'string' && typeof saved.message === 'string' && typeof saved.attendance === 'string') { showSavedWish(saved); if (!guest) $('#rsvp-name').value = saved.name; } } catch { /* Penyimpanan browser bersifat opsional. */ }
  }
  $('#rsvp-form').addEventListener('submit', async event => {
    event.preventDefault();
    if ($('#rsvp-submit').disabled) return;
    const name = $('#rsvp-name').value.trim(); const message = $('#rsvp-message').value.trim(); const attendance = $('#rsvp-attendance').value;
    if (name.length < 2 || name.length > 100 || message.length > 1000 || !['Hadir', 'Tidak hadir', 'Belum pasti'].includes(attendance)) { toast('Lengkapi nama dan konfirmasi kehadiran Anda.'); return; }
    const online = backendState.mode === 'guest';
    const wish = { name, message, attendance, partySize: online && attendance === 'Hadir' ? Number($('#rsvp-party-size').value) : 0 };
    $('#rsvp-error').textContent = ''; $('#rsvp-submit').disabled = true;
    try {
      if (online) {
        if (attendance === 'Hadir' && (!Number.isInteger(wish.partySize) || wish.partySize < 1 || wish.partySize > backendState.guest.quota)) throw new Error('Jumlah hadir melebihi kuota undangan.');
        const result = await backend.submit(wish);
        if (result?.saved !== true) throw new Error('Konfirmasi belum tersimpan. Silakan coba kembali.');
      } else {
        try { localStorage.setItem(storageKey, JSON.stringify(wish)); } catch { /* Penyimpanan opsional. */ }
      }
      showSavedWish(wish, online);
    } catch (error) { $('#rsvp-error').textContent = 'Konfirmasi belum tersimpan. ' + error.message; return; }
    finally { $('#rsvp-submit').disabled = false; }
    const text = 'Halo ' + c.couple + ',\n\nSaya ' + name + '.\nKonfirmasi kehadiran: ' + attendance + '.' + (online && attendance === 'Hadir' ? '\nJumlah hadir: ' + wish.partySize + ' orang.' : '') + '\n\n' + message + '\n\nTerima kasih atas undangannya.';
    $('#whatsapp-link').href = 'https://wa.me/' + c.whatsapp.replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
    $('#rsvp-result-text').textContent = 'Dari ' + name + ' · ' + attendance + '\n\n“' + message + '”';
    $('#rsvp-result-title').textContent = online ? 'Konfirmasi sudah diterima' : 'Ucapan Anda sudah siap';
    $('#rsvp-delivery-note').textContent = online ? 'Terima kasih! Anda juga dapat menyampaikan ucapan melalui WhatsApp.' : c.whatsapp ? 'Lanjutkan ke WhatsApp untuk menyampaikan ucapan kepada pengantin.' : 'Lanjutkan ke WhatsApp, lalu pilih kontak pengantin untuk mengirim ucapan Anda.';
    $('#rsvp-form').hidden = true; $('#rsvp-result').hidden = false; $('#whatsapp-link').focus({preventScroll:true});
  });
  $('#edit-rsvp').addEventListener('click', () => { $('#rsvp-result').hidden = true; $('#rsvp-form').hidden = false; $('#rsvp-message').focus({preventScroll:true}); });

  const revealObserver = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); } }), { threshold: .12 });
  $$('.reveal').forEach(node => revealObserver.observe(node));
  const navObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) {
      let directSection = false;
      $$('.dock-link').forEach(link => {
        const active = link.hash === '#' + entry.target.id;
        link.classList.toggle('is-active', active);
        if (active) { link.setAttribute('aria-current', 'location'); directSection = true; }
        else link.removeAttribute('aria-current');
      });
      $('#open-menu').classList.toggle('is-active', !directSection);
    } });
  }, { rootMargin: '-20% 0px -50% 0px' });
  $$('#home,#groom,#bride,#story,#events,#gallery,#rsvp,#closing').forEach(node => navObserver.observe(node));

  $('#open-invitation').addEventListener('click', () => {
    backend?.track('open');
    const button = $('#open-invitation'); button.disabled = true;
    $('#invitation').hidden = false;
    document.body.classList.add('is-open');
    $('#cover').classList.add('is-opening');
    window.scrollTo({ top: 0, behavior: 'instant' });
    $('#floating-controls').hidden = false;
    if (c.music.autoplay) audio.play().catch(() => syncMusic());
    setTimeout(() => { $('#cover').hidden = true; $('.hero-title').focus({ preventScroll: true }); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000);
  }, { once: true });
})();

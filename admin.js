(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const config = window.BACKEND_CONFIG || {};
  function configured() { try { const key = config.publishableKey || ''; return new URL(config.supabaseUrl).protocol === 'https:' && (key.startsWith('sb_publishable_') || (key.startsWith('ey') && JSON.parse(atob(key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).role === 'anon')); } catch { return false; } }
  const client = configured() && window.supabase
    ? window.supabase.createClient(config.supabaseUrl, config.publishableKey, { auth: { storage: sessionStorage, storageKey: 'invitation-admin', detectSessionInUrl: false } }) : null;
  let guests = [], analytics = { totals: {}, daily: [] }, currentUser = null, toastTimer, loadSequence = 0, activeTab = 'guests';
  const node = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
  const response = guest => Array.isArray(guest.invitation_rsvps) ? guest.invitation_rsvps[0] : guest.invitation_rsvps;
  const number = value => new Intl.NumberFormat('id-ID').format(value || 0);
  const formatTime = value => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(value));
  function notify(text) { $('#admin-toast').textContent = text; $('#admin-toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#admin-toast').classList.remove('visible'), 4000); }
  function linkFor(guest) { const url = new URL('./', document.baseURI); url.search = ''; url.hash = ''; url.searchParams.set('guest', guest.slug || guest.token); return url.href; }
  function whatsappFor(guest) {
    const invitation = window.INVITATION || {};
    const dateFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
    const schedule = (invitation.events || []).map(event => [
      event.title,
      dateFormat.format(new Date(event.date + 'T12:00:00+07:00')),
      event.start.replace(':', '.') + (event.end ? '–' + event.end.replace(':', '.') : '') + ' WIB',
      [event.venue, event.address].filter(Boolean).join(', ')
    ].join('\n')).join('\n\n');
    const text = ['Yth. ' + guest.name, 'Salam sejahtera,', invitation.greeting || 'Dengan penuh sukacita, kami mengundang Anda untuk menghadiri pernikahan kami.', invitation.couple || 'Monaeka & Rian', schedule,
      'Undangan lengkap dan konfirmasi kehadiran:\n' + linkFor(guest),
      'Mohon berkenan mengisi RSVP dan ucapan melalui tautan tersebut.',
      'Merupakan kebahagiaan bagi kami apabila Anda berkenan hadir dan memberikan doa restu. Terima kasih.', invitation.couple || 'Monaeka & Rian'
    ].filter(Boolean).join('\n\n');
    const url = new URL('https://wa.me/'); url.searchParams.set('text', text); return url.href;
  }
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function selectTab(value) {
    activeTab = value;
    for (const tab of tabs) {
      const selected = tab.dataset.tab === value;
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
      $('#' + tab.getAttribute('aria-controls')).hidden = !selected;
    }
    $('#guest-controls').hidden = value === 'stats'; $('#export').hidden = value === 'stats';
    $('#empty-state').hidden = value === 'stats' || filteredGuests().length !== 0;
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
    tab.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (next < 0) return; event.preventDefault(); selectTab(tabs[next].dataset.tab); tabs[next].focus();
    });
  });
  async function assertAdmin() {
    const { data, error } = await client.rpc('is_invitation_admin');
    if (error?.code === 'PGRST202') throw new Error('Fungsi pemeriksaan admin belum tersedia di Supabase. Jalankan migrasi database sesuai docs/SETUP-SUPABASE.md pada proyek yang terhubung.');
    if (error) throw new Error('Pemeriksaan akses admin gagal. Coba lagi. Detail: ' + error.message);
    if (data !== true) throw new Error('Akun ini belum memiliki akses admin undangan.');
  }
  function clearDashboard() {
    loadSequence++; guests = []; analytics = { totals: {}, daily: [] }; currentUser = null;
    $('#guest-rows').replaceChildren(); $('#rsvp-rows').replaceChildren(); $('#daily-chart').replaceChildren(); $('#dashboard').hidden = true; $('#login-panel').hidden = false; $('#logout').hidden = true;
    resetEditor(); $('#link-value').value = ''; $('#updated-at').textContent = '';
    for (const id of ['search', 'filter-group', 'filter-status']) $('#' + id).value = '';
    $('#filter-active').value = 'active'; selectTab('guests');
    if ($('#link-dialog').open) $('#link-dialog').close();
    for (const el of document.querySelectorAll('[id^="metric-"],[id^="analytics-"]')) el.textContent = '0';
  }
  async function loadData() {
    const sequence = ++loadSequence;
    $('#refresh').disabled = true; $('#dashboard-error').textContent = '';
    try {
      await assertAdmin();
      const all = [];
      for (let start = 0; ; start += 500) {
        const { data, error } = await client.from('invitation_guests').select('*, invitation_rsvps(*)').order('created_at', { ascending: false }).order('id').range(start, start + 499);
        if (error) throw error; all.push(...data); if (data.length < 500) break;
      }
      const { data, error } = await client.rpc('invitation_analytics');
      if (error) throw error;
      if (sequence !== loadSequence || !currentUser) return;
      guests = all; analytics = data; renderMetrics(); renderGroups(); renderRows(); renderAnalytics();
      $('#updated-at').textContent = 'Diperbarui ' + formatTime(new Date()) + ' WIB';
    } catch (error) { if (sequence === loadSequence) $('#dashboard-error').textContent = 'Data belum berhasil diperbarui. ' + error.message; }
    finally { if (sequence === loadSequence) $('#refresh').disabled = false; }
  }
  function renderMetrics() {
    const active = guests.filter(g => g.active);
    const yes = active.filter(g => response(g)?.attendance === 'Hadir');
    $('#metric-guests').textContent = number(active.length); $('#metric-quota').textContent = number(active.reduce((n, g) => n + g.quota, 0)) + ' orang diundang';
    $('#metric-yes').textContent = number(yes.length); $('#metric-people').textContent = number(yes.reduce((n, g) => n + response(g).party_size, 0)) + ' orang akan hadir';
    $('#metric-pending').textContent = number(active.filter(g => !response(g)).length);
    $('#metric-maybe').textContent = number(active.filter(g => response(g)?.attendance === 'Belum pasti').length) + ' belum pasti';
    $('#metric-no').textContent = number(active.filter(g => response(g)?.attendance === 'Tidak hadir').length) + ' tidak hadir';
    $('#metric-opened').textContent = number(analytics.totals.openedGuests);
  }
  function renderGroups() {
    const value = $('#filter-group').value;
    $('#filter-group').replaceChildren(new Option('Semua kelompok', ''));
    [...new Set(guests.map(g => g.group_name).filter(Boolean))].sort().forEach(group => $('#filter-group').add(new Option(group, group)));
    $('#filter-group').value = value;
  }
  function filteredGuests() {
    const query = $('#search').value.toLocaleLowerCase('id').trim(); const group = $('#filter-group').value; const status = $('#filter-status').value; const active = $('#filter-active').value;
    return guests.filter(g => (!query || (g.name + ' ' + g.group_name).toLocaleLowerCase('id').includes(query)) && (!group || g.group_name === group)
      && (!status || (status === 'pending' ? !response(g) : response(g)?.attendance === status)) && (active === 'all' || g.active === (active === 'active')));
  }
  function actionButton(text, handler) { const button = node('button', '', text); button.type = 'button'; button.addEventListener('click', handler); return button; }
  function actionLink(text, href, label, className = '') {
    const link = node('a', className, text); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.setAttribute('aria-label', label); return link;
  }
  async function copyLink(g) {
    const value = linkFor(g);
    try { await navigator.clipboard.writeText(value); notify('Tautan untuk ' + g.name + ' disalin.'); }
    catch { $('#link-value').value = value; $('#link-dialog').showModal(); $('#link-value').select(); }
  }
  function renderRows() {
    const list = filteredGuests(); $('#guest-rows').replaceChildren(); $('#rsvp-rows').replaceChildren(); $('#empty-state').hidden = activeTab === 'stats' || list.length !== 0;
    $('#guest-count').textContent = number(list.length) + ' dari ' + number(guests.length) + ' penerima';
    list.forEach(g => {
      const r = response(g); const row = node('tr');
      const name = node('td'); name.append(node('span', 'guest-name', g.name), node('span', 'row-meta', g.group_name || 'Tanpa kelompok'));
      if (!g.active) name.append(node('span', 'row-meta', 'Tautan nonaktif'));
      if (g.sent_at) name.append(node('span', 'row-meta', 'Ditandai terkirim · ' + formatTime(g.sent_at)));
      const status = node('td'); status.append(node('span', 'badge ' + (r?.attendance === 'Hadir' ? 'yes' : r?.attendance === 'Tidak hadir' ? 'no' : ''), r?.attendance || 'Belum merespons'));
      if (r?.attendance === 'Hadir') status.append(node('span', 'row-meta', r.party_size + ' orang hadir'));
      const message = node('td', '', r?.message || '—'); if (r?.name && r.name !== g.name) message.append(node('span', 'row-meta', 'Dari: ' + r.name));
      const actions = node('div', 'actions');
      actions.append(actionLink('Preview', linkFor(g), 'Preview undangan ' + g.name + ' (tab baru)'), actionButton('Salin', () => copyLink(g)));
      if (g.active) actions.append(actionLink('Kirim WA', whatsappFor(g), 'Siapkan undangan WhatsApp untuk ' + g.name, 'whatsapp-action'));
      else { const disabled = actionButton('Kirim WA', () => {}); disabled.disabled = true; disabled.title = 'Aktifkan tautan untuk mengirim undangan'; actions.append(disabled); }
      actions.append(actionButton('Ubah', () => editGuest(g)));
      const sentButton = actionButton(g.sent_at ? 'Batal terkirim' : 'Tandai terkirim', async () => {
        try { const { error } = await client.from('invitation_guests').update({ sent_at: g.sent_at ? null : new Date().toISOString() }).eq('id', g.id).select('id').single(); if (error) throw error; await loadData(); } catch (error) { notify('Belum tersimpan: ' + error.message); }
      });
      sentButton.className = 'muted-action'; actions.append(sentButton);
      const actionCell = node('td'); actionCell.append(actions); row.append(name, node('td', '', String(g.quota)), status, actionCell); $('#guest-rows').append(row);
      const replyRow = node('tr'); replyRow.append(name.cloneNode(true), status.cloneNode(true), message, node('td', '', r?.updated_at ? formatTime(r.updated_at) : '—')); $('#rsvp-rows').append(replyRow);
    });
  }
  function editGuest(g) {
    $('#guest-id').value = g.id; $('#guest-name').value = g.name; $('#guest-group').value = g.group_name; $('#guest-quota').value = g.quota; $('#guest-active').checked = g.active;
    $('#editor-title').textContent = 'Ubah tamu'; $('#cancel-edit').hidden = false; $('#guest-error').textContent = ''; $('#guest-dialog').showModal(); $('#guest-name').focus({ preventScroll: true });
  }
  function resetEditor() { $('#guest-form').reset(); $('#guest-id').value = ''; $('#cancel-edit').hidden = true; $('#editor-title').textContent = 'Tambah tamu'; $('#guest-error').textContent = ''; if ($('#guest-dialog').open) $('#guest-dialog').close(); }
  function renderAnalytics() {
    for (const key of ['visits', 'visitors', 'maps', 'calendar']) $('#analytics-' + key).textContent = number(analytics.totals[key]);
    const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
    const today = dayFormat.format(new Date()); const start = new Date(today + 'T12:00:00+07:00');
    const rows = Array.from({ length: 14 }, (_, i) => { const d = new Date(start); d.setUTCDate(d.getUTCDate() - 13 + i); const day = dayFormat.format(d); return { date: day, visits: analytics.daily.find(x => x.date === day)?.visits || 0 }; });
    const max = Math.max(1, ...rows.map(x => x.visits)); $('#daily-chart').replaceChildren();
    rows.forEach(item => { const row = node('div', 'chart-row'); const label = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(item.date + 'T12:00:00+07:00')); const track = node('span', 'chart-track'); track.setAttribute('aria-hidden', 'true'); const bar = node('span', 'chart-bar'); bar.style.width = (item.visits / max * 100) + '%'; track.append(bar); row.append(node('span', '', label), track, node('span', '', number(item.visits))); row.setAttribute('aria-label', label + ': ' + item.visits + ' kunjungan'); $('#daily-chart').append(row); });
  }
  function csvCell(value) { let text = String(value ?? ''); if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; }
  $('#export').addEventListener('click', () => {
    const lines = [['Nama', 'Kelompok', 'Kuota', 'Tautan aktif', 'Ditandai terkirim', 'Konfirmasi', 'Jumlah hadir', 'Ucapan', 'Waktu konfirmasi', 'Tautan personal']];
    filteredGuests().forEach(g => { const r = response(g); lines.push([g.name, g.group_name, g.quota, g.active ? 'Ya' : 'Tidak', g.sent_at || '', r?.attendance || 'Belum merespons', r?.party_size ?? '', r?.message || '', r?.updated_at || '', linkFor(g)]); });
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = node('a'); a.href = url; a.download = 'tamu-monaeka-rian.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); notify('CSV berisi tamu sesuai filter saat ini.');
  });
  $('#guest-form').addEventListener('submit', async event => {
    event.preventDefault(); $('#save-guest').disabled = true; $('#guest-error').textContent = '';
    try {
      const payload = { name: $('#guest-name').value.trim(), group_name: $('#guest-group').value.trim(), quota: Number($('#guest-quota').value), active: $('#guest-active').checked };
      if (payload.name.length < 2 || !Number.isInteger(payload.quota) || payload.quota < 1 || payload.quota > 20) throw new Error('Isi nama dan kuota 1 sampai 20 orang.');
      const id = $('#guest-id').value; const old = guests.find(g => g.id === id);
      if (old && payload.quota < (response(old)?.party_size || 0)) throw new Error('Kuota tidak boleh lebih kecil dari jumlah orang yang telah mengonfirmasi hadir.');
      const operation = id ? client.from('invitation_guests').update(payload).eq('id', id) : client.from('invitation_guests').insert(payload);
      const { error } = await operation.select('id').single(); if (error) throw error;
      resetEditor(); await loadData(); notify(id ? 'Data penerima diperbarui.' : 'Tamu ditambahkan. Tautan personal sudah tersedia.');
    } catch (error) { $('#guest-error').textContent = error.message; } finally { $('#save-guest').disabled = false; }
  });
  $('#add-guest').addEventListener('click', () => { resetEditor(); $('#guest-dialog').showModal(); $('#guest-name').focus(); });
  $('#close-editor').addEventListener('click', resetEditor); $('#cancel-edit').addEventListener('click', resetEditor); $('#refresh').addEventListener('click', loadData);
  for (const id of ['search', 'filter-group', 'filter-status', 'filter-active']) $('#' + id).addEventListener(id === 'search' ? 'input' : 'change', renderRows);
  $('#close-link').addEventListener('click', () => $('#link-dialog').close());
  async function enter(session) { await assertAdmin(); currentUser = session.user.id; $('#login-panel').hidden = true; $('#dashboard').hidden = false; $('#logout').hidden = false; $('#password').value = ''; await loadData(); }
  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault(); if (!client) return; $('#login-submit').disabled = true; $('#login-error').textContent = '';
    try { const { data, error } = await client.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value }); if (error) throw new Error('Email atau kata sandi tidak cocok, atau akun belum diaktifkan.'); await enter(data.session); }
    catch (error) { $('#login-error').textContent = error.message; await client.auth.signOut({ scope: 'local' }); clearDashboard(); }
    finally { $('#login-submit').disabled = false; }
  });
  $('#logout').addEventListener('click', async () => { clearDashboard(); await client.auth.signOut({ scope: 'local' }); notify('Anda telah keluar.'); });
  if (!client) { $('#setup-notice').hidden = false; $('#login-submit').disabled = true; }
  else {
    $('#login-submit').disabled = false;
    client.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') clearDashboard(); });
    client.auth.getSession().then(async ({ data, error }) => { if (error) throw error; if (data.session) await enter(data.session); }).catch(error => { clearDashboard(); $('#login-error').textContent = error.message; });
  }
})();

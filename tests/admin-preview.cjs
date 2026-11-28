// Creates an ignored local fixture for headless browser QA, with no live Supabase calls.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'node_modules/.cache/admin-preview');
fs.mkdirSync(dir, { recursive: true });
const mock = () => {
  window.qaErrors = [];
  window.addEventListener('error', event => window.qaErrors.push(event.message));
  window.addEventListener('unhandledrejection', event => window.qaErrors.push(String(event.reason)));
  window.qaGuests = [
    { id: '1', name: 'Bapak Budi & Keluarga', slug: 'bapak-budi', group_name: 'Keluarga', quota: 3, active: true, invitation_rsvps: [{ name: 'Budi', attendance: 'Hadir', party_size: 2, message: 'Selamat berbahagia!\nTuhan memberkati.', updated_at: '2026-11-28T03:00:00Z' }] },
    { id: '2', name: 'Ibu Sari', slug: 'ibu-sari', group_name: 'Teman', quota: 1, active: true, invitation_rsvps: [] },
    { id: '3', name: 'Keluarga <Pengujian>', slug: 'keluarga-pengujian', group_name: '', quota: 2, active: false, invitation_rsvps: [] }
  ];
  window.qaWrites = [];
  window.BACKEND_CONFIG = { supabaseUrl: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'test-admin' } } } }), onAuthStateChange() {}, signOut: async () => ({}) },
    rpc: async name => ({ data: name === 'is_invitation_admin' ? true : { totals: { openedGuests: 2, visits: 10, visitors: 3, maps: 2, calendar: 1 }, daily: [] }, error: null }),
    from() {
      let payload, id;
      return { select() { return this; }, order() { return this; }, range: async () => ({ data: window.qaGuests, error: null }),
        update(value) { payload = value; return this; }, insert(value) { payload = value; return this; }, eq(key, value) { id = value; return this; },
        async single() { window.qaWrites.push({ payload, id }); if (id) Object.assign(window.qaGuests.find(g => g.id === id), payload); return { data: { id: id || '4' }, error: null }; }
      };
    }
  }) };
};
const check = () => {
  window.addEventListener('load', () => setTimeout(async () => {
    const $ = selector => document.querySelector(selector);
    const results = [];
    const assert = (condition, label) => { if (!condition) throw new Error(label); results.push(label); };
    const tick = () => new Promise(resolve => setTimeout(resolve, 0));
    try {
      assert(!$('#dashboard').hidden, 'Dashboard loads');
      assert($('#guest-rows').children.length === 2, 'Active guests render');
      const preview = $('#guest-rows a');
      assert(preview.target === '_blank' && preview.rel.includes('noopener') && new URL(preview.href).searchParams.get('guest') === 'bapak-budi', 'Personal preview opens in new tab');
      const wa = $('#guest-rows .whatsapp-action');
      const message = new URL(wa.href).searchParams.get('text');
      assert(new URL(wa.href).hostname === 'wa.me' && message.includes('Yth. Bapak Budi & Keluarga') && message.includes('Monaeka Sitinjak') && message.includes('23 Januari 2027') && message.includes('09.00–11.00 WIB') && message.includes(preview.href), 'WhatsApp template contains recipient, schedule and personal link');
      assert(window.qaWrites.length === 0, 'Preview and WhatsApp do not mark invitation sent');
      $('#tab-rsvp').click();
      assert(!$('#rsvp-panel').hidden && $('#guest-panel').hidden && $('#rsvp-rows').textContent.includes('Tuhan memberkati.'), 'RSVP tab displays saved wishes');
      $('#tab-rsvp').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      assert(!$('#stats-panel').hidden && $('#guest-controls').hidden && $('#export').hidden && $('#daily-chart').children.length === 14, 'Keyboard switches to statistics');
      $('#tab-guests').click();
      $('#filter-active').value = 'all'; $('#filter-active').dispatchEvent(new Event('change'));
      assert($('#guest-rows').children.length === 3 && !$('#guest-rows pengujian') && $('#guest-rows').lastElementChild.querySelector('button[disabled]'), 'Revoked links cannot share and names render as text');
      $('#search').value = 'Sari'; $('#search').dispatchEvent(new Event('input'));
      assert($('#guest-rows').children.length === 1 && $('#rsvp-rows').children.length === 1, 'Search applies to both tables');
      $('#search').value = ''; $('#search').dispatchEvent(new Event('input'));
      $('#add-guest').click();
      assert($('#guest-dialog').open && $('#guest-id').value === '', 'Add guest opens compact dialog');
      $('#close-editor').click();
      [...$('#guest-rows').querySelectorAll('button')].find(button => button.textContent === 'Ubah').click();
      assert($('#guest-dialog').open && $('#guest-name').value === 'Bapak Budi & Keluarga' && $('#guest-id').value === '1', 'Edit guest opens populated dialog');
      $('#guest-group').value = 'Kerabat';
      $('#guest-form').dispatchEvent(new Event('submit', { cancelable: true })); await tick(); await tick();
      assert(!$('#guest-dialog').open && window.qaWrites[0].payload.group_name === 'Kerabat', 'Edit saves and closes dialog');
      [...$('#guest-rows').querySelectorAll('button')].find(button => button.textContent === 'Tandai terkirim').click(); await tick(); await tick();
      assert(Boolean(window.qaWrites[1].payload.sent_at), 'Manual sent marker still saves');
      assert(window.qaErrors.length === 0, 'No browser runtime errors');
      if (location.hash === '#rsvp') $('#tab-rsvp').click();
      if (location.hash === '#stats') $('#tab-stats').click();
      if (location.hash === '#dialog') $('#add-guest').click();
      document.documentElement.dataset.qa = JSON.stringify({ passed: results.length, results });
    } catch (error) { document.documentElement.dataset.qa = JSON.stringify({ failed: error.message, results, errors: window.qaErrors }); }
    const output = document.createElement('output');
    const report = JSON.parse(document.documentElement.dataset.qa);
    output.textContent = report.failed ? 'QA FAILED: ' + report.failed : 'QA PASS: ' + report.passed + ' checks';
    output.style.cssText = 'position:fixed;bottom:12px;right:12px;padding:8px 12px;background:#163526;color:#d0f7dc;font:14px Arial;z-index:100';
    document.body.append(output);
  }, 100));
};
const html = fs.readFileSync(path.join(root, 'admin/index.html'), 'utf8')
  .replace('<base href="../">', '<base href="/">')
  .replace('<script src="assets/vendor/supabase-2.119.2.js" defer></script><script src="backend-config.js" defer></script>', '<script>(' + mock.toString() + ')();</script>')
  .replace('</body>', '<script>(' + check.toString() + ')();</script></body>');
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('Fixture ready: http://127.0.0.1:8080/node_modules/.cache/admin-preview/');

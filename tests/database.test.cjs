const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

test('RSVP form requires database confirmation and preserves input on failure', async t => {
  const vm = require('node:vm');
  const source = await fs.readFile(path.join(__dirname, '../app.js'), 'utf8');
  const rsvpSource = source.slice(source.indexOf('  const backend = window.invitationBackend;'), source.indexOf('  const giftBanks = ['));
  async function form(state, submit) {
    const elements = new Map();
    const $ = selector => {
      if (!elements.has(selector)) elements.set(selector, {
        value: '', textContent: '', hidden: ['#rsvp-result', '#personal-wish'].includes(selector), disabled: false,
        listeners: {}, addEventListener(type, handler) { this.listeners[type] = handler; }, focus() {}
      });
      return elements.get(selector);
    };
    const context = { $, window: { invitationBackend: { configured: () => state.mode !== 'offline', ready: Promise.resolve(state), submit } }, toast() {} };
    // RSVP must never fall back to browser-only storage.
    Object.defineProperty(context, 'localStorage', { get() { throw new Error('Unexpected local RSVP storage'); } });
    vm.runInNewContext(rsvpSource, context);
    await Promise.resolve();
    $('#rsvp-name').value = 'Bapak Budi'; $('#rsvp-message').value = 'Bahagia selalu';
    $('#rsvp-attendance').value = 'Hadir'; $('#rsvp-party-size').value = '2';
    return { $, send: () => $('#rsvp-form').listeners.submit({ preventDefault() {} }) };
  }
  const guest = { mode: 'guest', guest: { name: 'Bapak Budi', quota: 2 } };
  await t.test('success appears only after database acknowledges the save', async () => {
    let confirm, payload;
    const pending = new Promise(resolve => { confirm = resolve; });
    const { $, send } = await form(guest, wish => { payload = wish; return pending; });
    const sending = send();
    assert.equal($('#rsvp-submit').disabled, true);
    assert.equal($('#rsvp-result').hidden, true);
    assert.equal($('#personal-wish').hidden, true);
    assert.equal(payload.message, 'Bahagia selalu'); assert.equal(payload.partySize, 2);
    confirm({ saved: true }); await sending;
    assert.equal($('#rsvp-result').hidden, false); assert.equal($('#rsvp-form').hidden, true);
    assert.equal($('#saved-wish-message').textContent, 'Bahagia selalu');
    await $('#edit-rsvp').listeners.click();
    assert.equal($('#rsvp-form').hidden, false); assert.equal($('#rsvp-message').value, 'Bahagia selalu');
  });
  await t.test('network failure or missing acknowledgement keeps form available for retry', async () => {
    for (const submit of [async () => { throw new Error('Jaringan terputus'); }, async () => ({ saved: false })]) {
      const { $, send } = await form(guest, submit); await send();
      assert.equal($('#rsvp-result').hidden, true); assert.equal($('#personal-wish').hidden, true);
      assert.equal($('#rsvp-form').hidden, false); assert.equal($('#rsvp-submit').disabled, false);
      assert.equal($('#rsvp-message').value, 'Bahagia selalu'); assert.match($('#rsvp-error').textContent, /belum tersimpan/);
    }
  });
  await t.test('unavailable, missing and revoked invitations cannot submit', async () => {
    for (const mode of ['offline', 'general', 'invalid', 'error']) {
      let submissions = 0;
      const { $, send } = await form({ mode }, async () => { submissions++; return { saved: true }; });
      assert.equal($('#rsvp-submit').disabled, true);
      // The handler also guards against a forced submit.
      $('#rsvp-submit').disabled = false; await send();
      assert.equal(submissions, 0); assert.equal($('#rsvp-result').hidden, true);
    }
  });
});

test('database invitation access, RSVP, quota and analytics', async t => {
  const db = new PGlite();
  const admin = '10000000-0000-4000-8000-000000000001';
  const stranger = '20000000-0000-4000-8000-000000000002';
  const visitor = '30000000-0000-4000-8000-000000000003';
  const session = '40000000-0000-4000-8000-000000000004';
  const token = 'a'.repeat(64), otherToken = 'b'.repeat(64);
  const q = async (sql, params = []) => (await db.query(sql, params)).rows;
  const scalar = async (sql, params = []) => Object.values((await q(sql, params))[0])[0];
  const role = async (name, uid = '') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]); await db.exec('set role ' + name); };
  try {
    await db.exec(`create role anon nologin; create role authenticated nologin;
      create schema auth; create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      insert into auth.users values('${admin}', 'admin@example.test'),('${stranger}', 'stranger@example.test');`);
    await db.exec(await fs.readFile(path.join(__dirname, '../supabase/migrations/202611280001_invitation_backend.sql'), 'utf8'));
    await q('insert into public.invitation_admins values ($1)', [admin]);
    const [g] = await q('insert into public.invitation_guests(name, quota, token) values ($1, 2, $2) returning id', ['Keluarga Pengujian', token]);
    await q('insert into public.invitation_guests(name, token) values ($1, $2)', ['Penerima Kedua', otherToken]);
    await db.exec(await fs.readFile(path.join(__dirname, '../supabase/migrations/202611280002_guest_name_links.sql'), 'utf8'));

    await t.test('anonymous cannot read or write private tables or admin list', async () => {
      await role('anon');
      for (const table of ['invitation_guests', 'invitation_rsvps', 'invitation_events', 'invitation_admins']) await assert.rejects(q('select * from public.' + table), /permission denied/);
      await assert.rejects(q("insert into public.invitation_guests(name) values('Intruder')"), /permission denied/);
      await assert.rejects(q("insert into public.invitation_admins values($1)", [stranger]), /permission denied/);
    });
    await t.test('guessing a token returns no guest and cannot save RSVP', async () => {
      assert.equal(await scalar('select public.get_invitation($1)', ['wrong']), null);
      assert.equal(await scalar('select public.get_invitation($1)', ['c'.repeat(64)]), null);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', ['c'.repeat(64), 'Wrong Name', '', 'Hadir', 1]), /tidak aktif/);
    });
    await t.test('valid capability reveals only one guest without private token or other rows', async () => {
      const data = await scalar('select public.get_invitation($1)', [token]);
      assert.equal(data.name, 'Keluarga Pengujian'); assert.equal(data.quota, 2); assert.equal(data.rsvp, null);
      assert.equal(data.token, undefined); assert.equal(data.id, undefined);
    });
    await t.test('server rejects RSVP above quota and invalid attendance', async () => {
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Hadir', 3]), /kuota/);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Tidak hadir', 1]), /kuota/);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'fake', 0]), /valid/);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Hadir', null]), /kuota/);
    });
    await t.test('RSVP persists and identical retries are idempotent', async () => {
      const params = [token, '  Pengujian  ', '<b>Bahagia selalu</b>', 'Hadir', 2];
      const first = await scalar('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', params);
      const second = await scalar('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', params);
      assert.deepEqual(first, second); assert.equal(first.saved, true);
      const data = await scalar('select public.get_invitation($1)', [token]); assert.equal(data.rsvp.partySize, 2); assert.equal(data.rsvp.name, 'Pengujian');
      const other = await scalar('select public.get_invitation($1)', [otherToken]); assert.equal(other.rsvp, null);
    });
    await t.test('RSVP updates are rate limited and admin cannot reduce quota below attendance', async () => {
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Tidak hadir', 0]), /10 detik/);
      await role('authenticated', admin);
      await assert.rejects(q('update public.invitation_guests set quota=1 where id=$1', [g.id]), /Kuota/);
    });
    await t.test('non-admin authenticated account cannot list, mutate or aggregate guest data', async () => {
      await role('authenticated', stranger);
      assert.equal(await scalar('select public.is_invitation_admin()'), false);
      assert.deepEqual(await q('select * from public.invitation_guests'), []);
      await assert.rejects(q("insert into public.invitation_guests(name) values('Intruder')"), /row-level security/);
      await assert.rejects(q('select public.invitation_analytics()'), /admin/);
    });
    await t.test('administrator can manage guests and random 64-character tokens are generated', async () => {
      await role('authenticated', admin); assert.equal(await scalar('select public.is_invitation_admin()'), true);
      const [generated] = await q("insert into public.invitation_guests(name) values('Generated Guest') returning token"); assert.match(generated.token, /^[a-f0-9]{64}$/);
      assert.equal((await q('select * from public.invitation_rsvps')).length, 1);
      const [savedRsvp] = await q('select r.name, r.message, r.attendance, r.party_size from public.invitation_guests g join public.invitation_rsvps r on r.guest_id = g.id where g.id = $1', [g.id]);
      assert.deepEqual(savedRsvp, { name: 'Pengujian', message: '<b>Bahagia selalu</b>', attendance: 'Hadir', party_size: 2 });
      assert.equal((await q('select * from public.invitation_guests')).length, 3);
    });
    await t.test('analytics deduplicates events and rejects unsupported kinds', async () => {
      await role('anon');
      for (let i = 0; i < 2; i++) assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', [token, visitor, session, 'visit', 'mobile']), true);
      assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', [token, visitor, session, 'open', 'mobile']), true);
      assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', [token, visitor, session, 'tracking-custom', 'mobile']), false);
      await role('authenticated', admin); const stats = await scalar('select public.invitation_analytics()');
      assert.equal(stats.totals.visits, 1); assert.equal(stats.totals.visitors, 1); assert.equal(stats.totals.openedGuests, 1); assert.equal(stats.daily.length, 1);
    });
    await t.test('after cooldown RSVP updates the existing row instead of duplicating', async () => {
      await role('postgres'); await q("update public.invitation_rsvps set updated_at=now()-interval '11 seconds' where guest_id=$1", [g.id]);
      await role('anon'); await q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Tidak hadir', 0]);
      const data = await scalar('select public.get_invitation($1)', [token]); assert.equal(data.rsvp.partySize, 0); assert.equal(data.rsvp.attendance, 'Tidak hadir');
      await role('authenticated', admin); assert.equal(await scalar('select count(*)::integer from public.invitation_rsvps'), 1);
    });
    await t.test('deactivated invitation revokes read, RSVP and analytics access', async () => {
      await q('update public.invitation_guests set active=false where id=$1', [g.id]); await role('anon');
      assert.equal(await scalar('select public.get_invitation($1)', [token]), null);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [token, 'Pengujian', '', 'Hadir', 1]), /tidak aktif/);
      assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', [token, visitor, session, 'maps', 'mobile']), false);
    });
    await t.test('existing guests receive name links; revoked links remain revoked', async () => {
      assert.equal(await scalar('select public.get_invitation($1)', ['keluarga-pengujian']), null);
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', ['keluarga-pengujian', 'Pengujian', '', 'Hadir', 1]), /tidak aktif/);
      assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', ['keluarga-pengujian', visitor, session, 'visit', 'mobile']), false);
      const named = await scalar('select public.get_invitation($1)', ['penerima-kedua']);
      assert.deepEqual(named, await scalar('select public.get_invitation($1)', [otherToken]));
      assert.equal(named.name, 'Penerima Kedua');
    });
    await t.test('name links retain quota checks, save RSVP and share analytics with legacy tokens', async () => {
      await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', ['penerima-kedua', 'Penerima Kedua', '', 'Hadir', 2]), /kuota/);
      const saved = await scalar('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', ['penerima-kedua', 'Penerima Kedua', 'Terima kasih', 'Hadir', 1]);
      assert.equal(saved.saved, true);
      const named = await scalar('select public.get_invitation($1)', ['penerima-kedua']);
      assert.equal(named.rsvp.partySize, 1);
      assert.deepEqual(named, await scalar('select public.get_invitation($1)', [otherToken]));
      for (const reference of ['penerima-kedua', otherToken]) assert.equal(await scalar('select public.record_invitation_event($1,$2,$3,$4,$5)', [reference, visitor, session, 'visit', 'mobile']), true);
      await role('authenticated', admin);
      assert.equal((await scalar('select public.invitation_analytics()')).totals.visits, 2);
    });
    await t.test('new guests get unique name links that survive edits', async () => {
      const insert = async name => (await q('insert into public.invitation_guests(name) values($1) returning id, slug', [name]))[0];
      const first = await insert('Bapak Budi');
      assert.equal(first.slug, 'bapak-budi');
      assert.equal((await insert('Bapak Budi')).slug, 'bapak-budi-2');
      assert.equal((await insert('Bapak Budi-2')).slug, 'bapak-budi-2-2');
      assert.equal((await insert('  BAPAK, Budi!  ')).slug, 'bapak-budi-3');
      assert.equal((await insert('José & Renée')).slug, 'jose-renee');
      assert.equal((await insert('王先生')).slug, 'tamu');
      assert.equal((await insert('😊😊')).slug, 'tamu-2');
      assert.equal((await insert('c'.repeat(64))).slug, 'tamu-' + 'c'.repeat(64));
      await q("update public.invitation_guests set name='Bapak Budi Santoso', slug='ganti-tautan' where id=$1", [first.id]);
      await role('anon');
      assert.equal((await scalar('select public.get_invitation($1)', ['bapak-budi'])).name, 'Bapak Budi Santoso');
      assert.equal(await scalar('select public.get_invitation($1)', ['ganti-tautan']), null);
    });
    await t.test('malformed names and unknown links cannot resolve or save', async () => {
      for (const reference of ['', '../admin', 'Bapak Budi', '-budi', 'budi--santoso', 'x'.repeat(121), 'tidak-terdaftar']) {
        assert.equal(await scalar('select public.get_invitation($1)', [reference]), null);
        await assert.rejects(q('select public.submit_invitation_rsvp($1,$2,$3,$4,$5)', [reference, 'Pengujian', '', 'Hadir', 1]), /tidak valid|tidak aktif/);
      }
    });
  } finally { await db.close(); }
});

test('frontend accepts name links and legacy tokens for invitation, RSVP and analytics', async () => {
  const vm = require('node:vm');
  const source = await fs.readFile(path.join(__dirname, '../backend.js'), 'utf8');
  for (const reference of ['bapak-budi', 'bapak-budi-2', 'a'.repeat(64), '../admin', 'budi--santoso', 'x'.repeat(121), '']) {
    const calls = [];
    const storage = { getItem: () => null, setItem: () => {} };
    const context = {
      window: {
        BACKEND_CONFIG: { supabaseUrl: 'https://example.supabase.co', publishableKey: 'sb_publishable_test', analyticsEnabled: true },
        supabase: { createClient: () => ({ rpc: async (name, params) => {
          calls.push({ name, params });
          return { data: name === 'get_invitation' ? { name: 'Bapak Budi', quota: 2 } : true, error: null };
        } }) }
      },
      location: { search: reference ? '?guest=' + encodeURIComponent(reference) : '' },
      URL, URLSearchParams, navigator: { doNotTrack: '0' }, innerWidth: 800,
      localStorage: storage, sessionStorage: storage,
      crypto: { randomUUID: () => '30000000-0000-4000-8000-000000000003' },
      document: { createElement: () => ({}), head: { append: () => {} } }
    };
    vm.runInNewContext(source, context);
    const backend = context.window.invitationBackend;
    const state = await backend.ready;
    const valid = ['bapak-budi', 'bapak-budi-2', 'a'.repeat(64)].includes(reference);
    assert.equal(state.mode, valid ? 'guest' : reference ? 'invalid' : 'general');
    if (valid) {
      await backend.submit({ name: 'Bapak Budi', message: '', attendance: 'Hadir', partySize: 2 });
      await backend.track('open');
      assert.ok(calls.some(call => call.name === 'submit_invitation_rsvp'));
      assert.ok(calls.some(call => call.name === 'record_invitation_event'));
      assert.ok(calls.every(call => call.params.p_token === reference));
    } else {
      await assert.rejects(backend.submit({}), /tautan personal/);
      assert.equal(calls.length, 0);
    }
  }
});

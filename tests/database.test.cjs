const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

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
  } finally { await db.close(); }
});

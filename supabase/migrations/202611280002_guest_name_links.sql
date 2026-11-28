-- Jalankan setelah 202611280001_invitation_backend.sql.
-- Tautan nama dibuat untuk tamu lama dan baru; token lama tetap berlaku.
begin;

alter table public.invitation_guests add column slug text unique;
alter table public.invitation_guests add constraint invitation_slug_format
  check (char_length(slug) between 1 and 120
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug !~ '^[a-f0-9]{64}$');

create function public.assign_invitation_slug() returns trigger
language plpgsql security definer set search_path = '' as $$
declare base text; candidate text; suffix integer := 1;
begin
  -- Pertahankan tautan yang sudah dibagikan ketika nama tamu diperbaiki.
  if tg_op = 'UPDATE' and old.slug is not null then
    new.slug := old.slug;
    return new;
  end if;
  base := regexp_replace(lower(normalize(new.name, NFKD)), U&'[\0300-\036f]', '', 'g');
  base := btrim(regexp_replace(base, '[^a-z0-9]+', '-', 'g'), '-');
  base := rtrim(left(base, 100), '-');
  if base = '' then base := 'tamu'; end if;
  if base ~ '^[a-f0-9]{64}$' then base := 'tamu-' || base; end if;
  -- Serialisasi pembuatan nama unik, termasuk untuk penyimpanan bersamaan.
  perform pg_advisory_xact_lock(20261128, 2);
  candidate := base;
  while exists(select 1 from public.invitation_guests where slug = candidate) loop
    suffix := suffix + 1;
    candidate := base || '-' || suffix::text;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;
revoke all on function public.assign_invitation_slug() from public, anon, authenticated;
create trigger assign_invitation_slug before insert or update on public.invitation_guests
for each row execute function public.assign_invitation_slug();

do $$
declare guest_id uuid;
begin
  for guest_id in select id from public.invitation_guests order by created_at, id loop
    update public.invitation_guests set slug = null where id = guest_id;
  end loop;
end;
$$;
alter table public.invitation_guests alter column slug set not null;

-- Parameter p_token menerima slug nama maupun token lama.
create or replace function public.get_invitation(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.invitation_guests; response jsonb;
begin
  if p_token is null or char_length(p_token) not between 1 and 120
    or p_token !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then return null; end if;
  select * into g from public.invitation_guests where (token = p_token or slug = p_token) and active;
  if not found then return null; end if;
  select jsonb_build_object('name', name, 'attendance', attendance, 'partySize', party_size, 'message', message, 'updatedAt', updated_at)
    into response from public.invitation_rsvps where guest_id = g.id;
  return jsonb_build_object('name', g.name, 'quota', g.quota, 'rsvp', response);
end;
$$;

create or replace function public.submit_invitation_rsvp(p_token text, p_name text, p_message text, p_attendance text, p_party_size integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.invitation_guests; previous public.invitation_rsvps; stamp timestamptz := now();
begin
  if p_token is null or char_length(p_token) not between 1 and 120
    or p_token !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Tautan undangan tidak valid.'; end if;
  select * into g from public.invitation_guests where (token = p_token or slug = p_token) and active for update;
  if not found then raise exception 'Tautan undangan tidak aktif atau tidak ditemukan.'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 100 then raise exception 'Nama harus terdiri dari 2 sampai 100 karakter.'; end if;
  if p_message is null or char_length(p_message) > 1000 then raise exception 'Ucapan maksimal 1000 karakter.'; end if;
  if p_attendance is null or p_attendance not in ('Hadir', 'Tidak hadir', 'Belum pasti') then raise exception 'Pilih konfirmasi kehadiran yang valid.'; end if;
  if p_party_size is null or (p_attendance = 'Hadir' and (p_party_size < 1 or p_party_size > g.quota)) or (p_attendance <> 'Hadir' and p_party_size <> 0) then raise exception 'Jumlah hadir tidak sesuai kuota undangan.'; end if;
  select * into previous from public.invitation_rsvps where guest_id = g.id;
  if found then
    if previous.name = btrim(p_name) and previous.message = btrim(p_message) and previous.attendance = p_attendance and previous.party_size = p_party_size then
      return jsonb_build_object('saved', true, 'updatedAt', previous.updated_at);
    end if;
    if previous.updated_at > stamp - interval '10 seconds' then raise exception 'Tunggu 10 detik sebelum memperbarui konfirmasi.'; end if;
  end if;
  insert into public.invitation_rsvps(guest_id, name, attendance, party_size, message, updated_at)
    values(g.id, btrim(p_name), p_attendance, p_party_size, btrim(p_message), stamp)
  on conflict (guest_id) do update set name = excluded.name, attendance = excluded.attendance,
    party_size = excluded.party_size, message = excluded.message, updated_at = excluded.updated_at;
  return jsonb_build_object('saved', true, 'updatedAt', stamp);
end;
$$;

create or replace function public.record_invitation_event(p_token text, p_visitor uuid, p_session uuid, p_kind text, p_device text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.invitation_guests;
begin
  if p_token is null or char_length(p_token) not between 1 and 120
    or p_token !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or p_visitor is null or p_session is null
    or p_kind is null or p_kind not in ('visit', 'open', 'maps', 'calendar')
    or p_device is null or p_device not in ('mobile', 'tablet', 'desktop') then return false; end if;
  select * into g from public.invitation_guests where (token = p_token or slug = p_token) and active for update;
  if not found then return false; end if;
  if (select count(*) from public.invitation_events where guest_id = g.id and created_at >= date_trunc('day', now())) >= 2000 then return false; end if;
  insert into public.invitation_events(guest_id, visitor_id, session_id, kind, device)
    values(g.id, p_visitor, p_session, p_kind, p_device) on conflict do nothing;
  return true;
end;
$$;

notify pgrst, 'reload schema';
commit;

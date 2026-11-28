-- Jalankan satu kali melalui Supabase SQL Editor / supabase db push.
begin;

create table public.invitation_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.invitation_guests (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  name text not null check (char_length(btrim(name)) between 2 and 100),
  group_name text not null default '' check (char_length(group_name) <= 80),
  quota integer not null default 1 check (quota between 1 and 20),
  active boolean not null default true,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint invitation_token_format check (token ~ '^[a-f0-9]{64}$')
);

create table public.invitation_rsvps (
  guest_id uuid primary key references public.invitation_guests(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  attendance text not null check (attendance in ('Hadir', 'Tidak hadir', 'Belum pasti')),
  party_size integer not null check (party_size between 0 and 20),
  message text not null default '' check (char_length(message) <= 1000),
  updated_at timestamptz not null default now(),
  constraint invitation_party_attendance check ((attendance = 'Hadir' and party_size >= 1) or (attendance <> 'Hadir' and party_size = 0))
);

create table public.invitation_events (
  id bigint generated always as identity primary key,
  guest_id uuid not null references public.invitation_guests(id) on delete cascade,
  visitor_id uuid not null,
  session_id uuid not null,
  kind text not null check (kind in ('visit', 'open', 'maps', 'calendar')),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  created_at timestamptz not null default now(),
  unique (guest_id, visitor_id, session_id, kind)
);
create index invitation_events_guest_date on public.invitation_events(guest_id, created_at);
create index invitation_events_date on public.invitation_events(created_at);

alter table public.invitation_admins enable row level security;
alter table public.invitation_guests enable row level security;
alter table public.invitation_rsvps enable row level security;
alter table public.invitation_events enable row level security;

create function public.is_invitation_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.invitation_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_invitation_admin() from public, anon, authenticated;
grant execute on function public.is_invitation_admin() to authenticated;

-- Pengguna terautentikasi tidak otomatis menjadi admin.
create policy invitation_guests_admin on public.invitation_guests
for all to authenticated using ((select public.is_invitation_admin())) with check ((select public.is_invitation_admin()));
create policy invitation_rsvps_admin on public.invitation_rsvps
for select to authenticated using ((select public.is_invitation_admin()));
create policy invitation_events_admin on public.invitation_events
for select to authenticated using ((select public.is_invitation_admin()));
revoke all on public.invitation_admins, public.invitation_guests, public.invitation_rsvps, public.invitation_events from public, anon, authenticated;
grant select, insert, update on public.invitation_guests to authenticated;
grant select on public.invitation_rsvps, public.invitation_events to authenticated;

create function public.check_invitation_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.quota < coalesce((select party_size from public.invitation_rsvps where guest_id = new.id), 0) then
    raise exception 'Kuota tidak boleh lebih kecil dari jumlah hadir yang telah dikonfirmasi.';
  end if;
  return new;
end;
$$;
revoke all on function public.check_invitation_quota() from public, anon, authenticated;
create trigger check_invitation_quota before update of quota on public.invitation_guests
for each row execute function public.check_invitation_quota();

-- Kode acak adalah kunci akses untuk satu undangan; tidak ada daftar tamu publik.
create function public.get_invitation(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.invitation_guests; response jsonb;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into g from public.invitation_guests where token = p_token and active;
  if not found then return null; end if;
  select jsonb_build_object('name', name, 'attendance', attendance, 'partySize', party_size, 'message', message, 'updatedAt', updated_at)
    into response from public.invitation_rsvps where guest_id = g.id;
  return jsonb_build_object('name', g.name, 'quota', g.quota, 'rsvp', response);
end;
$$;

create function public.submit_invitation_rsvp(p_token text, p_name text, p_message text, p_attendance text, p_party_size integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.invitation_guests; previous public.invitation_rsvps; stamp timestamptz := now();
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Tautan undangan tidak valid.'; end if;
  select * into g from public.invitation_guests where token = p_token and active for update;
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

create function public.record_invitation_event(p_token text, p_visitor uuid, p_session uuid, p_kind text, p_device text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare g public.invitation_guests;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_visitor is null or p_session is null
    or p_kind is null or p_kind not in ('visit', 'open', 'maps', 'calendar')
    or p_device is null or p_device not in ('mobile', 'tablet', 'desktop') then return false; end if;
  select * into g from public.invitation_guests where token = p_token and active for update;
  if not found then return false; end if;
  -- Batasi pertumbuhan per tautan. Event yang sama dalam satu sesi dideduplikasi.
  if (select count(*) from public.invitation_events where guest_id = g.id and created_at >= date_trunc('day', now())) >= 2000 then return false; end if;
  insert into public.invitation_events(guest_id, visitor_id, session_id, kind, device)
    values(g.id, p_visitor, p_session, p_kind, p_device) on conflict do nothing;
  return true;
end;
$$;

create function public.invitation_analytics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare totals jsonb; daily jsonb;
begin
  if not public.is_invitation_admin() then raise exception 'Akses admin diperlukan.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'visits', count(*) filter(where kind = 'visit'),
    'visitors', count(distinct visitor_id) filter(where kind = 'visit'),
    'opens', count(*) filter(where kind = 'open'),
    'openedGuests', count(distinct guest_id) filter(where kind = 'open'),
    'maps', count(*) filter(where kind = 'maps'),
    'calendar', count(*) filter(where kind = 'calendar')) into totals from public.invitation_events;
  select coalesce(jsonb_agg(jsonb_build_object('date', day::text, 'visits', visits, 'opens', opens) order by day), '[]'::jsonb) into daily from (
    select (created_at at time zone 'Asia/Jakarta')::date as day,
      count(*) filter(where kind = 'visit') as visits, count(*) filter(where kind = 'open') as opens
    from public.invitation_events where created_at >= now() - interval '14 days' group by 1
  ) q;
  return jsonb_build_object('totals', totals, 'daily', daily);
end;
$$;

revoke all on function public.get_invitation(text) from public, anon, authenticated;
revoke all on function public.submit_invitation_rsvp(text,text,text,text,integer) from public, anon, authenticated;
revoke all on function public.record_invitation_event(text,uuid,uuid,text,text) from public, anon, authenticated;
revoke all on function public.invitation_analytics() from public, anon, authenticated;
grant execute on function public.get_invitation(text), public.submit_invitation_rsvp(text,text,text,text,integer), public.record_invitation_event(text,uuid,uuid,text,text) to anon, authenticated;
grant execute on function public.invitation_analytics() to authenticated;
commit;

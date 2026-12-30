create extension if not exists postgis with schema extensions;

create table public.municipalities (
  id smallint primary key,
  name text not null unique,
  geom extensions.geometry(multipolygon, 4326) not null
);

create table public.report_types (
  code text primary key,
  ttl interval not null
);

insert into public.report_types (code, ttl) values
  ('police', '60 minutes'),
  ('accident', '2 hours'),
  ('traffic', '45 minutes'),
  ('hazard', '6 hours'),
  ('roadworks', '24 hours'),
  ('other', '2 hours');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null references public.report_types (code),
  lat double precision not null,
  lng double precision not null,
  municipality_id smallint not null references public.municipalities (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz
);

create index reports_active_idx on public.reports (municipality_id, expires_at) where closed_at is null;

create table public.report_votes (
  report_id uuid not null references public.reports (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  still_there boolean not null,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

create function public.prepare_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  select m.id into new.municipality_id
  from public.municipalities m
  where extensions.st_covers(m.geom, extensions.st_setsrid(extensions.st_makepoint(new.lng, new.lat), 4326))
  order by m.id
  limit 1;

  if new.municipality_id is null then
    raise exception 'outside_usk' using errcode = 'check_violation';
  end if;

  new.created_at := now();
  -- An unknown type yields null here and then fails on the foreign key / not null.
  new.expires_at := new.created_at + (select t.ttl from public.report_types t where t.code = new.type);
  return new;
end $$;

create trigger prepare_report before insert on public.reports
  for each row execute function public.prepare_report();

-- Definer: voters have no UPDATE privilege on reports.
create function public.close_rejected_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Serialises concurrent votes so each count sees the previous one. NO KEY UPDATE
  -- does not conflict with the KEY SHARE lock the vote's foreign key already holds.
  perform 1 from public.reports r where r.id = new.report_id for no key update;

  if (select count(*) from public.report_votes v
      where v.report_id = new.report_id and not v.still_there) >= 2 then
    update public.reports set closed_at = now() where id = new.report_id and closed_at is null;
  end if;
  return null;
end $$;

create trigger close_rejected_report after insert on public.report_votes
  for each row when (not new.still_there) execute function public.close_rejected_report();

alter table public.municipalities enable row level security;
alter table public.report_types enable row level security;
alter table public.reports enable row level security;
alter table public.report_votes enable row level security;

revoke all on public.municipalities, public.report_types, public.reports, public.report_votes
  from anon, authenticated;
revoke execute on function public.prepare_report(), public.close_rejected_report()
  from public, anon, authenticated;

-- Column grants keep reports anonymous: user_id is never readable by clients.
grant select on public.municipalities, public.report_types to authenticated;
grant select (id, type, lat, lng, municipality_id, created_at, expires_at, closed_at),
      insert (type, lat, lng)
  on public.reports to authenticated;
grant select, insert (report_id, still_there) on public.report_votes to authenticated;

create policy read_municipalities on public.municipalities for select to authenticated using (true);
create policy read_report_types on public.report_types for select to authenticated using (true);

-- Closed reports stay visible until expiry so realtime can deliver the closing update.
create policy read_unexpired_reports on public.reports for select to authenticated
  using (expires_at > now());
create policy create_own_report on public.reports for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy read_own_votes on public.report_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy vote_on_active_report on public.report_votes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.reports r
      where r.id = report_id and r.closed_at is null and r.expires_at > now()
    )
  );

create view public.active_reports with (security_invoker = true) as
  select id, type, lat, lng, municipality_id, created_at, expires_at
  from public.reports
  where closed_at is null and expires_at > now();

revoke all on public.active_reports from anon, authenticated;
grant select on public.active_reports to authenticated;

alter publication supabase_realtime add table public.reports;

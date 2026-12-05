-- =====================================================================
-- Etapa 1 – základ platformy
-- Organizace, profily, členství, nemovitosti, média, výstupy, úlohy,
-- kredity, feature flags + zabezpečení na úrovni řádků (RLS).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- Výčtové typy ----------
create type org_type as enum ('solo', 'agency', 'provider');
create type member_role as enum ('owner', 'team_lead', 'agent');
create type property_status as enum ('draft', 'active', 'sold', 'archived');
create type property_type as enum ('flat', 'house', 'land', 'commercial', 'other');
create type media_kind as enum ('photo', 'video', 'scan', 'document');
create type job_status as enum ('queued', 'running', 'succeeded', 'failed', 'cancelled', 'unavailable');

-- ---------- Organizace a lidé ----------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  type org_type not null default 'solo',
  country text not null default 'CZ',
  logo_path text,
  brand_color text,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  avatar_path text,
  locale text not null default 'cs',
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  leader_id uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table memberships (
  org_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  role member_role not null default 'agent',
  team_id uuid references teams (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on memberships (user_id);

-- ---------- Nemovitosti a soubory ----------
create table properties (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  owner_id uuid not null references profiles (id),
  title text not null check (char_length(title) between 1 and 200),
  street text,
  city text,
  postal_code text,
  country text not null default 'CZ',
  lat double precision,
  lng double precision,
  type property_type not null default 'flat',
  disposition text,               -- např. 3+kk
  area_m2 numeric(10, 2) check (area_m2 is null or area_m2 > 0),
  price numeric(14, 2) check (price is null or price >= 0),
  currency text not null default 'CZK',
  description text,
  status property_status not null default 'draft',
  cover_media_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index properties_org_idx on properties (org_id, updated_at desc);

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  uploaded_by uuid references profiles (id) on delete set null,
  kind media_kind not null,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  width int,
  height int,
  duration_s numeric,
  source text not null default 'upload',   -- upload | mobile | photographer
  created_at timestamptz not null default now()
);
create index media_property_idx on media_assets (property_id, created_at desc);

alter table properties
  add constraint properties_cover_fk foreign key (cover_media_id)
  references media_assets (id) on delete set null;

-- Výstupy (půdorysy, upravené fotky, videa…) – plní se od Etapy 2
create table outputs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  kind text not null,              -- floorplan_2d | model_3d | edited_photo | staged_photo | promo_video | tour_video
  job_id uuid,
  storage_path text,
  source_asset_ids uuid[] not null default '{}',
  -- Virtuální staging a generovaná videa MUSÍ být označena jako vizualizace
  is_visualization boolean not null default false,
  label_text text,
  created_at timestamptz not null default now(),
  constraint visualization_needs_label check (not is_visualization or label_text is not null)
);

-- Asynchronní úlohy (zpracování videa, AI úpravy…) – worker od Etapy 2
create table jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  property_id uuid references properties (id) on delete cascade,
  created_by uuid references profiles (id) on delete set null,
  type text not null,
  status job_status not null default 'queued',
  progress smallint not null default 0 check (progress between 0 and 100),
  input jsonb not null default '{}',
  result jsonb,
  error text,
  provider text,
  cost_credits int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index jobs_org_idx on jobs (org_id, created_at desc);

-- ---------- Peníze (struktura připravená, ceny se nastaví v administraci) ----------
create table plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  monthly_price numeric(10, 2),
  currency text not null default 'CZK',
  included_credits int not null default 0,
  seat_limit int,
  features jsonb not null default '{}',
  active boolean not null default true
);

create table pricing_rules (
  action text primary key,
  credits int not null check (credits >= 0),
  updated_at timestamptz not null default now()
);

create table credit_ledger (
  id bigint generated always as identity primary key,
  org_id uuid not null references organizations (id) on delete cascade,
  delta int not null,
  reason text not null,            -- grant | purchase | spend | refund | admin
  job_id uuid references jobs (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index credit_ledger_org_idx on credit_ledger (org_id);

create view org_credit_balance with (security_invoker = true) as
  select org_id, coalesce(sum(delta), 0)::int as balance
  from credit_ledger group by org_id;

-- ---------- Provoz ----------
create table feature_flags (
  key text primary key,
  enabled boolean not null default false,
  label text not null,
  stage smallint not null
);

insert into feature_flags (key, enabled, label, stage) values
  ('floorplans',   false, 'Půdorysy z videa a LiDARu', 2),
  ('editor_3d',    false, '3D model a vybavení',       2),
  ('photo_ai',     false, 'AI úprava fotografií',      3),
  ('staging',      false, 'Virtual staging',           3),
  ('promo_video',  false, 'Videa z fotografií',        4),
  ('tour_video',   false, '3D průlety',                4),
  ('marketplace',  false, 'Fotografové a kameramani',  5),
  ('sharing',      false, 'Sdílení s klientem',        1),
  ('team_invites', false, 'Pozvánky do týmu',          1);

create table audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles (id) on delete set null,
  org_id uuid references organizations (id) on delete cascade,
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

-- ---------- Pomocné funkce ----------
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger properties_touch before update on properties
  for each row execute function touch_updated_at();

-- Je přihlášený uživatel členem organizace? (security definer = obejde RLS na memberships, bez rekurze)
create or replace function is_org_member(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.org_id = target_org and m.user_id = auth.uid()
  );
$$;

create or replace function org_role(target_org uuid) returns member_role
language sql stable security definer set search_path = public as $$
  select m.role from memberships m
  where m.org_id = target_org and m.user_id = auth.uid();
$$;

-- Po registraci: profil + organizace + členství vlastníka.
-- Údaje přicházejí z metadata registrace (full_name, account_type, org_name).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  new_org uuid;
  acc_type org_type;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into profiles (id, full_name)
  values (new.id, nullif(meta ->> 'full_name', ''));

  acc_type := case meta ->> 'account_type'
    when 'agency' then 'agency'::org_type
    else 'solo'::org_type
  end;

  insert into organizations (name, type)
  values (
    coalesce(nullif(meta ->> 'org_name', ''), nullif(meta ->> 'full_name', ''), split_part(new.email, '@', 1)),
    acc_type
  )
  returning id into new_org;

  insert into memberships (org_id, user_id, role) values (new_org, new.id, 'owner');

  -- Uvítací kredity (výše se upraví v administraci / později přes plans)
  insert into credit_ledger (org_id, delta, reason, note)
  values (new_org, 0, 'grant', 'Založení účtu');

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Média musí patřit ke stejné organizaci jako nemovitost
create or replace function media_org_matches() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from properties p where p.id = new.property_id and p.org_id = new.org_id) then
    raise exception 'Soubor nepatří k organizaci nemovitosti';
  end if;
  if split_part(new.storage_path, '/', 1) <> new.org_id::text
     or split_part(new.storage_path, '/', 2) <> new.property_id::text then
    raise exception 'Neplatná cesta k souboru';
  end if;
  return new;
end $$;

create trigger media_org_check before insert or update on media_assets
  for each row execute function media_org_matches();

-- ---------- RLS ----------
alter table organizations  enable row level security;
alter table profiles       enable row level security;
alter table teams          enable row level security;
alter table memberships    enable row level security;
alter table properties     enable row level security;
alter table media_assets   enable row level security;
alter table outputs        enable row level security;
alter table jobs           enable row level security;
alter table plans          enable row level security;
alter table pricing_rules  enable row level security;
alter table credit_ledger  enable row level security;
alter table feature_flags  enable row level security;
alter table audit_log      enable row level security;

-- Organizace: vidí členové, upravuje vlastník
create policy org_select on organizations for select using (is_org_member(id));
create policy org_update on organizations for update
  using (org_role(id) = 'owner') with check (org_role(id) = 'owner');

-- Profil: vlastní + kolegové ze stejné organizace
create policy profile_select on profiles for select using (
  id = auth.uid() or exists (
    select 1 from memberships mine join memberships theirs on theirs.org_id = mine.org_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  )
);
create policy profile_update on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Příznak administrátora si uživatel nesmí nastavit sám (mění ho jen service role)
create or replace function protect_admin_flag() returns trigger
language plpgsql as $$
begin
  if new.is_platform_admin is distinct from old.is_platform_admin
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and current_user in ('authenticated', 'anon') then
    raise exception 'Změna oprávnění není povolena';
  end if;
  return new;
end $$;

create trigger profiles_protect_admin before update on profiles
  for each row execute function protect_admin_flag();

-- Členství a týmy: čtou členové organizace (zápis přes administraci / pozvánky v další verzi)
create policy membership_select on memberships for select using (is_org_member(org_id));
create policy team_select on teams for select using (is_org_member(org_id));
create policy team_write on teams for all
  using (org_role(org_id) = 'owner') with check (org_role(org_id) = 'owner');

-- Nemovitosti: vlastník a vedoucí vidí vše v organizaci, makléř své
create policy property_select on properties for select using (
  is_org_member(org_id) and (owner_id = auth.uid() or org_role(org_id) in ('owner', 'team_lead'))
);
create policy property_insert on properties for insert
  with check (is_org_member(org_id) and owner_id = auth.uid());
create policy property_update on properties for update
  using (is_org_member(org_id) and (owner_id = auth.uid() or org_role(org_id) in ('owner', 'team_lead')))
  with check (is_org_member(org_id));
create policy property_delete on properties for delete
  using (owner_id = auth.uid() or org_role(org_id) = 'owner');

-- Média a výstupy: kdo vidí nemovitost, vidí i její soubory
create policy media_select on media_assets for select
  using (exists (select 1 from properties p where p.id = property_id));
create policy media_insert on media_assets for insert
  with check (uploaded_by = auth.uid() and exists (select 1 from properties p where p.id = property_id));
create policy media_delete on media_assets for delete
  using (exists (select 1 from properties p where p.id = property_id));

create policy output_select on outputs for select
  using (exists (select 1 from properties p where p.id = property_id));

create policy job_select on jobs for select using (is_org_member(org_id));

-- Ceník a tarify: veřejně čitelné aktivní, zápis jen service role (administrace)
create policy plans_read on plans for select using (active);
create policy pricing_read on pricing_rules for select using (true);
create policy flags_read on feature_flags for select using (true);

create policy credits_select on credit_ledger for select using (is_org_member(org_id));
create policy audit_select on audit_log for select using (org_role(org_id) = 'owner');

-- ---------- Úložiště souborů ----------
-- Cesta: {org_id}/{property_id}/{uuid}-{název}
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800)   -- 50 MB na soubor (limit bezplatného tarifu Supabase; po přechodu na Pro lze zvýšit)
on conflict (id) do nothing;

create policy media_objects_read on storage.objects for select
  using (bucket_id = 'media' and is_org_member(((storage.foldername(name))[1])::uuid));
create policy media_objects_insert on storage.objects for insert
  with check (bucket_id = 'media' and is_org_member(((storage.foldername(name))[1])::uuid));
create policy media_objects_delete on storage.objects for delete
  using (bucket_id = 'media' and is_org_member(((storage.foldername(name))[1])::uuid));

-- ---------- Zpevnění (doporučení Supabase advisoru) ----------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_org_member(uuid) from public, anon;
revoke execute on function public.org_role(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.org_role(uuid) to authenticated;

-- Sdílení s klientem: odkaz s omezenou platností, bez registrace
create table shares (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  property_id uuid not null references properties (id) on delete cascade,
  created_by uuid references profiles (id) on delete set null,
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_'),
  media_ids uuid[] not null default '{}',
  output_ids uuid[] not null default '{}',
  message text,
  show_price boolean not null default true,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  view_count int not null default 0,
  last_viewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index shares_property_idx on shares (property_id, created_at desc);

alter table shares enable row level security;
create policy share_select on shares for select using (is_org_member(org_id));
create policy share_delete on shares for delete using (is_org_member(org_id));
-- Vytvoření a zrušení jen přes funkce níže

create or replace function create_share(p_property uuid, p_media uuid[], p_outputs uuid[], p_days int, p_message text, p_show_price boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
  prop properties%rowtype;
  tok text;
begin
  select * into prop from properties where id = p_property;
  if not found or not is_org_member(prop.org_id) then raise exception 'not_found'; end if;
  if p_days not between 1 and 365 then raise exception 'bad_days'; end if;

  insert into shares (org_id, property_id, created_by, media_ids, output_ids, message, show_price, expires_at)
  values (
    prop.org_id, prop.id, auth.uid(),
    coalesce((select array_agg(id) from media_assets where property_id = prop.id and id = any(p_media)), '{}'),
    coalesce((select array_agg(id) from outputs where property_id = prop.id and id = any(p_outputs)), '{}'),
    nullif(left(trim(p_message), 2000), ''),
    coalesce(p_show_price, true),
    now() + make_interval(days => p_days)
  )
  returning token into tok;
  return tok;
end $$;

create or replace function revoke_share(p_share uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update shares set revoked_at = now() where id = p_share and revoked_at is null and is_org_member(org_id);
end $$;

-- Veřejné čtení podle tokenu (pro klienta bez přihlášení)
create or replace function get_share(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shares%rowtype;
  prop properties%rowtype;
  agent jsonb;
  files jsonb;
begin
  select * into s from shares where token = p_token;
  if not found then return null; end if;
  if s.revoked_at is not null or s.expires_at < now() then
    return jsonb_build_object('expired', true);
  end if;

  update shares set view_count = view_count + 1, last_viewed_at = now() where id = s.id;
  select * into prop from properties where id = s.property_id;

  select jsonb_build_object('name', p.full_name, 'phone', p.phone, 'org', o.name)
    into agent
    from organizations o left join profiles p on p.id = s.created_by
    where o.id = s.org_id;

  select coalesce(jsonb_agg(f order by f.ord, f.created_at), '[]'::jsonb) into files from (
    select o.storage_path as path, 'photo'::text as kind, o.is_visualization, o.label_text, 0 as ord, o.created_at
      from outputs o where o.id = any(s.output_ids) and o.storage_path is not null
    union all
    select m.storage_path, m.kind::text, false, null::text, case when m.id = prop.cover_media_id then -1 else 1 end, m.created_at
      from media_assets m where m.id = any(s.media_ids)
  ) f;

  return jsonb_build_object(
    'expired', false,
    'expires_at', s.expires_at,
    'message', s.message,
    'property', jsonb_build_object(
      'title', prop.title, 'street', prop.street, 'city', prop.city, 'type', prop.type,
      'disposition', prop.disposition, 'area_m2', prop.area_m2,
      'price', case when s.show_price then prop.price end, 'currency', prop.currency,
      'description', prop.description),
    'agent', agent,
    'files', files
  );
end $$;

-- Soubory v aktivním sdílení smí klient (anon) otevřít přes podepsaný odkaz
create or replace function share_allows_object(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from shares s
    where s.revoked_at is null and s.expires_at > now()
      and (
        exists (select 1 from media_assets m where m.id = any(s.media_ids) and m.storage_path = p_name)
        or exists (select 1 from outputs o where o.id = any(s.output_ids) and o.storage_path = p_name)
      )
  );
$$;

create policy media_objects_shared_read on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'media' and share_allows_object(name));

revoke execute on function create_share(uuid, uuid[], uuid[], int, text, boolean) from public, anon;
revoke execute on function revoke_share(uuid) from public, anon;
revoke execute on function get_share(text) from public;
revoke execute on function share_allows_object(text) from public;
grant execute on function create_share(uuid, uuid[], uuid[], int, text, boolean) to authenticated;
grant execute on function revoke_share(uuid) to authenticated;
grant execute on function get_share(text) to anon, authenticated;
grant execute on function share_allows_object(text) to anon, authenticated;

update feature_flags set enabled = true where key = 'sharing';

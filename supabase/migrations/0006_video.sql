-- Video prohlídka z fotek (sestavuje se v prohlížeči, bez poplatků za použití)
create or replace function save_promo_video(p_property uuid, p_path text, p_sources uuid[], p_has_visualization boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prop properties%rowtype;
  out_id uuid;
begin
  select * into prop from properties where id = p_property;
  if not found or not is_org_member(prop.org_id) then raise exception 'not_found'; end if;
  if split_part(p_path, '/', 1) <> prop.org_id::text or split_part(p_path, '/', 2) <> prop.id::text then
    raise exception 'bad_path';
  end if;
  insert into outputs (org_id, property_id, kind, storage_path, source_asset_ids, is_visualization, label_text)
  values (prop.org_id, prop.id, 'promo_video', p_path, coalesce(p_sources, '{}'),
          coalesce(p_has_visualization, false),
          case when p_has_visualization then 'Obsahuje vizualizace – virtuální vybavení' end)
  returning id into out_id;
  return out_id;
end $$;

revoke execute on function save_promo_video(uuid, text, uuid[], boolean) from public, anon;
grant execute on function save_promo_video(uuid, text, uuid[], boolean) to authenticated;

update feature_flags set enabled = true where key = 'promo_video';

-- get_share: výstupy typu promo_video se klientovi ukážou jako video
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
    select o.storage_path as path, case when o.kind = 'promo_video' then 'video' else 'photo' end::text as kind,
           o.is_visualization, o.label_text, 0 as ord, o.created_at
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

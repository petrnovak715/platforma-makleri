-- Ruční doladění upravených fotek (jas, kontrast, sytost, teplota, narovnání)
alter table outputs add column if not exists base_storage_path text;
alter table outputs add column if not exists adjustments jsonb;

create or replace function save_output_adjustment(p_output uuid, p_path text, p_adj jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  o outputs%rowtype;
  old_path text;
begin
  select * into o from outputs where id = p_output for update;
  if not found or not is_org_member(o.org_id) then raise exception 'not_found'; end if;
  if o.kind <> 'edited_photo' then raise exception 'not_editable'; end if;
  if split_part(p_path, '/', 1) <> o.org_id::text or split_part(p_path, '/', 2) <> o.property_id::text then
    raise exception 'bad_path';
  end if;
  old_path := case when o.base_storage_path is not null and o.storage_path <> o.base_storage_path then o.storage_path end;
  update outputs
     set base_storage_path = coalesce(o.base_storage_path, o.storage_path),
         storage_path = p_path,
         adjustments = p_adj
   where id = p_output;
  return old_path;
end $$;

create or replace function reset_output_adjustment(p_output uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  o outputs%rowtype;
begin
  select * into o from outputs where id = p_output for update;
  if not found or not is_org_member(o.org_id) then raise exception 'not_found'; end if;
  if o.base_storage_path is null or o.storage_path = o.base_storage_path then return null; end if;
  update outputs set storage_path = o.base_storage_path, adjustments = null where id = p_output;
  return o.storage_path;
end $$;

revoke execute on function save_output_adjustment(uuid, text, jsonb) from public, anon;
revoke execute on function reset_output_adjustment(uuid) from public, anon;
grant execute on function save_output_adjustment(uuid, text, jsonb) to authenticated;
grant execute on function reset_output_adjustment(uuid) to authenticated;

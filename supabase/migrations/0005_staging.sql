-- Virtual staging (Decor8 AI). Výstup je vždy is_visualization = true se štítkem.
insert into pricing_rules (action, credits) values ('virtual_staging', 2) on conflict (action) do nothing;
update feature_flags set enabled = true where key = 'staging';

create or replace function start_staging(p_media uuid, p_room text, p_style text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m media_assets%rowtype;
  price int;
  bal int;
  new_job uuid;
begin
  select * into m from media_assets where id = p_media;
  if not found or not is_org_member(m.org_id) then raise exception 'not_found'; end if;
  if m.kind <> 'photo' then raise exception 'not_photo'; end if;

  select credits into price from pricing_rules where action = 'virtual_staging';
  price := coalesce(price, 2);

  perform pg_advisory_xact_lock(hashtext(m.org_id::text));
  select coalesce(sum(delta), 0) into bal from credit_ledger where org_id = m.org_id;
  if bal < price then raise exception 'insufficient_credits'; end if;

  insert into jobs (org_id, property_id, created_by, type, status, input, provider, cost_credits, started_at)
  values (m.org_id, m.property_id, auth.uid(), 'virtual_staging', 'running',
          jsonb_build_object('media_id', m.id, 'room', left(p_room, 40), 'style', left(p_style, 40)), 'decor8', price, now())
  returning id into new_job;

  if price > 0 then
    insert into credit_ledger (org_id, delta, reason, job_id, note)
    values (m.org_id, -price, 'spend', new_job, 'Virtual staging');
  end if;

  return jsonb_build_object('job_id', new_job, 'org_id', m.org_id, 'property_id', m.property_id,
                            'storage_path', m.storage_path, 'file_name', m.file_name);
end $$;

create or replace function finish_staging(p_job uuid, p_path text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  j jobs%rowtype;
  out_id uuid;
begin
  update jobs set status = 'succeeded', progress = 100, finished_at = now()
  where id = p_job and status = 'running' and type = 'virtual_staging' and is_org_member(org_id)
  returning * into j;
  if not found then raise exception 'job_not_running'; end if;

  if split_part(p_path, '/', 1) <> j.org_id::text or split_part(p_path, '/', 2) <> j.property_id::text then
    raise exception 'bad_path';
  end if;

  insert into outputs (org_id, property_id, kind, job_id, storage_path, source_asset_ids, is_visualization, label_text)
  values (j.org_id, j.property_id, 'staged_photo', j.id, p_path, array[(j.input ->> 'media_id')::uuid],
          true, 'Vizualizace – virtuální vybavení')
  returning id into out_id;

  update jobs set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('output_id', out_id) where id = j.id;
  return out_id;
end $$;

revoke execute on function start_staging(uuid, text, text) from public, anon;
revoke execute on function finish_staging(uuid, text) from public, anon;
grant execute on function start_staging(uuid, text, text) to authenticated;
grant execute on function finish_staging(uuid, text) to authenticated;

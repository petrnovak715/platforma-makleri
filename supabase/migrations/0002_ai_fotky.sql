-- Etapa 3a: AI úprava fotografií (pravdivé úpravy: světlo, barvy, perspektiva, objektiv)
-- Zápis do jobs/outputs/credit_ledger jen přes tyto funkce – uživatel je nemůže měnit napřímo.

insert into pricing_rules (action, credits) values ('photo_enhance', 1)
  on conflict (action) do nothing;

update feature_flags set enabled = true where key = 'photo_ai';

-- Úvodní kredity pro každý nový účet (a jednorázově pro stávající)
create or replace function grant_starter_credits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into credit_ledger (org_id, delta, reason, note) values (new.id, 20, 'grant', 'Úvodní kredity');
  return new;
end $$;

drop trigger if exists organizations_starter_credits on organizations;
create trigger organizations_starter_credits after insert on organizations
  for each row execute function grant_starter_credits();

insert into credit_ledger (org_id, delta, reason, note)
  select o.id, 20, 'grant', 'Úvodní kredity' from organizations o
  where not exists (select 1 from credit_ledger c where c.org_id = o.id and c.note = 'Úvodní kredity');

-- Smazání výstupu členem organizace
drop policy if exists output_delete on outputs;
create policy output_delete on outputs for delete using (is_org_member(org_id));

-- Start úlohy: ověří fotku, zamkne kredity a odečte cenu
create or replace function start_photo_enhance(p_media uuid) returns jsonb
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

  select credits into price from pricing_rules where action = 'photo_enhance';
  price := coalesce(price, 1);

  perform pg_advisory_xact_lock(hashtext(m.org_id::text));
  select coalesce(sum(delta), 0) into bal from credit_ledger where org_id = m.org_id;
  if bal < price then raise exception 'insufficient_credits'; end if;

  insert into jobs (org_id, property_id, created_by, type, status, input, provider, cost_credits, started_at)
  values (m.org_id, m.property_id, auth.uid(), 'photo_enhance', 'running',
          jsonb_build_object('media_id', m.id), 'autoenhance', price, now())
  returning id into new_job;

  if price > 0 then
    insert into credit_ledger (org_id, delta, reason, job_id, note)
    values (m.org_id, -price, 'spend', new_job, 'AI úprava fotky');
  end if;

  return jsonb_build_object('job_id', new_job, 'org_id', m.org_id, 'property_id', m.property_id,
                            'storage_path', m.storage_path, 'file_name', m.file_name);
end $$;

create or replace function job_set_provider_ref(p_job uuid, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update jobs set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('provider_image_id', p_ref), progress = 30
  where id = p_job and status = 'running' and is_org_member(org_id);
end $$;

-- Dokončení: jen jednou (běžící úloha), cesta musí ležet ve složce dané nemovitosti
create or replace function finish_photo_enhance(p_job uuid, p_path text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  j jobs%rowtype;
  out_id uuid;
begin
  update jobs set status = 'succeeded', progress = 100, finished_at = now()
  where id = p_job and status = 'running' and type = 'photo_enhance' and is_org_member(org_id)
  returning * into j;
  if not found then raise exception 'job_not_running'; end if;

  if split_part(p_path, '/', 1) <> j.org_id::text or split_part(p_path, '/', 2) <> j.property_id::text then
    raise exception 'bad_path';
  end if;

  insert into outputs (org_id, property_id, kind, job_id, storage_path, source_asset_ids, is_visualization)
  values (j.org_id, j.property_id, 'edited_photo', j.id, p_path, array[(j.input ->> 'media_id')::uuid], false)
  returning id into out_id;

  update jobs set result = coalesce(result, '{}'::jsonb) || jsonb_build_object('output_id', out_id) where id = j.id;
  return out_id;
end $$;

-- Selhání: označí úlohu a vrátí kredity
create or replace function fail_job(p_job uuid, p_error text) returns void
language plpgsql security definer set search_path = public as $$
declare
  j jobs%rowtype;
begin
  update jobs set status = 'failed', error = left(p_error, 500), finished_at = now()
  where id = p_job and status = 'running' and is_org_member(org_id)
  returning * into j;
  if found and j.cost_credits > 0 then
    insert into credit_ledger (org_id, delta, reason, job_id, note)
    values (j.org_id, j.cost_credits, 'refund', j.id, 'Vráceno – úprava se nepovedla');
  end if;
end $$;

revoke execute on function grant_starter_credits() from public, anon, authenticated;
revoke execute on function start_photo_enhance(uuid) from public, anon;
revoke execute on function job_set_provider_ref(uuid, text) from public, anon;
revoke execute on function finish_photo_enhance(uuid, text) from public, anon;
revoke execute on function fail_job(uuid, text) from public, anon;
grant execute on function start_photo_enhance(uuid) to authenticated;
grant execute on function job_set_provider_ref(uuid, text) to authenticated;
grant execute on function finish_photo_enhance(uuid, text) to authenticated;
grant execute on function fail_job(uuid, text) to authenticated;

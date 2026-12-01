-- Apply after approval, before deploying the new deletion flows.
-- Queue only paths actually detached by a committed portal operation.
-- Physical deletion is always via the Storage API, never storage.objects SQL.
begin;
alter table portal_private.material_cleanup_queue add column if not exists bucket text not null default 'materiais';

create or replace function portal_private.reference_paths(p_table text,p_row jsonb)
returns text[] language sql immutable set search_path='' as $$
 select case
  when p_table='portal_lesson_plans' then array(select x->>'path' from jsonb_array_elements(coalesce(p_row->'files','[]'::jsonb)) x where x->>'path' is not null)
  when p_table='app_settings' then case when p_row->>'key'='grammar_textbook' and nullif(p_row->>'value','') is not null then array[(p_row->>'value')::jsonb->>'path'] else array[]::text[] end
  else array_remove(array[p_row->>'file_path',p_row->>'file_path_en',p_row->>'correction_file_path'],null)
 end
$$;
revoke all on function portal_private.reference_paths(text,jsonb) from public,anon,authenticated;

create or replace function portal_private.file_referenced(p_bucket text,p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when p_bucket='lesson-planning' then exists(
  select 1 from public.portal_lesson_plans p where p.files @> jsonb_build_array(jsonb_build_object('path',p_path))
 ) when p_bucket='materiais' then (
  exists(select 1 from public.resources r where r.file_path=p_path)
  or exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
  or exists(select 1 from public.material_requests m where m.file_path=p_path)
  or exists(select 1 from public.text_submissions t where t.correction_file_path=p_path)
  or exists(select 1 from public.app_settings s where s.key='grammar_textbook' and p_path=any(portal_private.reference_paths('app_settings',to_jsonb(s))))
 ) else true end
$$;
revoke all on function portal_private.file_referenced(text,text) from public,anon,authenticated;

-- Take the same per-path locks as the existing cleanup queue and reference guards.
-- Lock both old and new references before the write; defer queuing until the
-- final transaction state is known (calendar RPCs can recreate shared links).
create or replace function portal_private.lock_file_lifecycle()
returns trigger language plpgsql security definer set search_path='' as $$
declare old_paths text[]:=array[]::text[]; new_paths text[]:=array[]::text[]; p text;
begin
 if tg_op<>'INSERT' then old_paths:=portal_private.reference_paths(tg_table_name,to_jsonb(old)); end if;
 if tg_op<>'DELETE' then new_paths:=portal_private.reference_paths(tg_table_name,to_jsonb(new)); end if;
 for p in select distinct path from unnest(old_paths||new_paths) paths(path) where path is not null order by path loop
  perform pg_advisory_xact_lock(hashtextextended(p,0));
  if p=any(new_paths) and exists(select 1 from portal_private.material_cleanup_queue q where q.path=p and q.finished_at is null) then
   raise exception 'Arquivo em processo de exclusão';
  end if;
 end loop;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function portal_private.lock_file_lifecycle() from public,anon,authenticated;

create or replace function portal_private.queue_detached_files()
returns trigger language plpgsql security definer set search_path='' as $$
declare p text; obj record; b text:=case when tg_table_name='portal_lesson_plans' then 'lesson-planning' else 'materiais' end;
begin
 if auth.uid() is null or not coalesce(public.is_admin(),false) then return null; end if;
 for p in select distinct path from unnest(portal_private.reference_paths(tg_table_name,to_jsonb(old))) paths(path) where path is not null order by path loop
  if portal_private.file_referenced(b,p) then continue; end if;
  -- Communications are signed email attachments, not portal records.
  if b='materiais' and p like 'comunicados/%' then continue; end if;
  select o.id,o.metadata into obj from storage.objects o where o.bucket_id=b and o.name=p;
  if not found then continue; end if;
  insert into portal_private.material_cleanup_queue(path,bucket,object_id,bytes,detached_links,requested_by)
   values(p,b,obj.id,case when obj.metadata->>'size' ~ '^[0-9]+$' then (obj.metadata->>'size')::bigint else 0 end,'[]'::jsonb,auth.uid())
   on conflict(path) do update set bucket=excluded.bucket,object_id=excluded.object_id,bytes=excluded.bytes,detached_links=excluded.detached_links,requested_by=excluded.requested_by,requested_at=now(),finished_at=null
   where material_cleanup_queue.finished_at is not null;
 end loop;
 return null;
end $$;
revoke all on function portal_private.queue_detached_files() from public,anon,authenticated;

do $$
declare t text;
begin
 foreach t in array array['resources','grammar_materials','material_requests','text_submissions','app_settings','portal_lesson_plans'] loop
  execute format('drop trigger if exists portal_lock_file_lifecycle on public.%I',t);
  execute format('create trigger portal_lock_file_lifecycle before insert or update or delete on public.%I for each row execute function portal_private.lock_file_lifecycle()',t);
  execute format('drop trigger if exists portal_queue_detached_files on public.%I',t);
  execute format('create constraint trigger portal_queue_detached_files after update or delete on public.%I deferrable initially deferred for each row execute function portal_private.queue_detached_files()',t);
 end loop;
end $$;

-- Supersedes previous permission guard: never delete a referenced object,
-- including a live textbook, even if it hasn't been queued.
create or replace function portal_private.file_cleanup_allowed(p_bucket text,p_path text,p_id uuid,p_write boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select (p_write or not portal_private.file_referenced(p_bucket,p_path))
 and (not exists(select 1 from portal_private.material_cleanup_queue q where q.path=p_path and q.finished_at is null)
 or (not p_write and exists(select 1 from portal_private.material_cleanup_queue q where q.bucket=p_bucket and q.path=p_path and q.object_id=p_id and q.finished_at is null)))
$$;
revoke all on function portal_private.file_cleanup_allowed(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function portal_private.file_cleanup_allowed(text,text,uuid,boolean) to authenticated;
drop policy if exists portal_cleanup_delete_guard on storage.objects;
create policy portal_cleanup_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id not in ('materiais','lesson-planning') or portal_private.file_cleanup_allowed(bucket_id,name,id,false));
drop policy if exists portal_cleanup_insert_guard on storage.objects;
create policy portal_cleanup_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id not in ('materiais','lesson-planning') or portal_private.file_cleanup_allowed(bucket_id,name,id,true));
drop policy if exists portal_cleanup_update_guard on storage.objects;
create policy portal_cleanup_update_guard on storage.objects as restrictive for update to authenticated using(bucket_id not in ('materiais','lesson-planning') or portal_private.file_cleanup_allowed(bucket_id,name,id,true)) with check(bucket_id not in ('materiais','lesson-planning') or portal_private.file_cleanup_allowed(bucket_id,name,id,true));

-- Reconcile only exact object identities. An already removed object is done;
-- a replacement at the same path is never deleted by an old queue entry.
create or replace function public.portal_admin_pending_file_cleanup()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado'; end if;
 update portal_private.material_cleanup_queue q set finished_at=now()
 where q.finished_at is null and not exists(select 1 from storage.objects o where o.bucket_id=q.bucket and o.name=q.path and o.id=q.object_id);
 return (select coalesce(jsonb_agg(jsonb_build_object('bucket',q.bucket,'path',q.path,'ready',not portal_private.file_referenced(q.bucket,q.path)) order by q.bucket,q.path),'[]'::jsonb)
 from portal_private.material_cleanup_queue q where q.finished_at is null);
end $$;
revoke all on function public.portal_admin_pending_file_cleanup() from public,anon,authenticated;
grant execute on function public.portal_admin_pending_file_cleanup() to authenticated;

-- Compatibility with the old storage UI: never return a planning path as a
-- materials path, and check the textbook reference as well.
create or replace function public.portal_admin_pending_cleanup()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 return (select coalesce(jsonb_agg(x->>'path'),'[]'::jsonb) from jsonb_array_elements(public.portal_admin_pending_file_cleanup()) x where x->>'bucket'='materiais' and x->>'ready'='true');
end $$;

-- Previous orphan recovery stays conservative (24h since upload/update).
-- A deleted reference is queued immediately by the triggers, independently of age.
create or replace function portal_private.lesson_cleanup_safe(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select (
  ((exists(select 1 from public.resources r where r.file_path=p_path) or p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' or p_path ~ '^turmas/[0-9a-f-]{36}/')
   and p_path !~ '^(grammar|grammar-books|comunicados)/' and p_path !~ '^[0-9a-f-]{36}/(requests|corrections)/')
  or (p_path ~ '^(grammar/|grammar-books/|[0-9a-f-]{36}/(requests|corrections|calendar)/)'
   and exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=p_path and o.created_at < now()-interval '24 hours' and o.updated_at < now()-interval '24 hours')
   and not exists(select 1 from public.resources r where r.file_path=p_path))
 )
 and not exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
 and not exists(select 1 from public.material_requests m where m.file_path=p_path)
 and not exists(select 1 from public.text_submissions t where t.correction_file_path=p_path)
 and not exists(select 1 from public.app_settings s where s.key='grammar_textbook' and p_path=any(portal_private.reference_paths('app_settings',to_jsonb(s))));
$$;
commit;

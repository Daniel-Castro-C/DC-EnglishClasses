-- Review and apply only with the release of PR #99.
-- Scans the catalog; no material is deleted or repaired automatically.
begin;

-- Preserve the existing file-lifecycle locks and RLS guards. Check new
-- references after taking the same path lock used by cleanup.
create or replace function portal_private.guard_material_cleanup_reference()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.file_path is not null and new.file_path <> '' then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.file_path,0));
  if exists(select 1 from portal_private.material_cleanup_queue q where q.path=new.file_path and q.finished_at is null) then
   raise exception 'Arquivo em processo de exclusão';
  end if;
  -- Legacy missing references may still be renamed or removed. A new or
  -- changed reference, however, must point to an actual catalog object.
  if tg_op='INSERT' or new.file_path is distinct from old.file_path then
   if not exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=new.file_path) then
    raise exception 'Arquivo não encontrado no armazenamento';
   end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function portal_private.guard_material_cleanup_reference() from public,anon,authenticated;

-- Defense in depth: a row-level database guard also covers privileged Storage
-- API calls that bypass RLS. Never delete Storage objects through SQL.
create or replace function portal_private.guard_referenced_storage_object()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if old.bucket_id='materiais' then
  if tg_op='UPDATE' and new.bucket_id=old.bucket_id and new.name=old.name then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.name,0));
  if portal_private.file_referenced(old.bucket_id,old.name) then
   raise exception 'Arquivo protegido: remova primeiro os vínculos ativos' using errcode='23503';
  end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function portal_private.guard_referenced_storage_object() from public,anon,authenticated;
drop trigger if exists portal_guard_referenced_storage_object on storage.objects;
create trigger portal_guard_referenced_storage_object before delete or update of name,bucket_id on storage.objects
 for each row execute function portal_private.guard_referenced_storage_object();

-- Live integrity check: counts references, not unique physical files.
create or replace function portal_private.material_integrity_scan()
returns jsonb language sql stable security definer set search_path = '' as $$
 with refs as (
  select r.id,r.lesson_id,r.name,r.type,r.file_path,
   p.full_name as student,
   jsonb_build_object('id',l.id,'student_id',l.student_id,'title',l.title,'topic',l.topic,'lesson_date',l.lesson_date,'archived_year',l.archived_year) as lesson,
   o.id is not null as present
  from public.resources r join public.lessons l on l.id=r.lesson_id
  join public.profiles p on p.id=l.student_id
  left join storage.objects o on o.bucket_id='materiais' and o.name=r.file_path
  where l.archived_year is null and nullif(r.file_path,'') is not null
 )
 select jsonb_build_object('total',count(*),'healthy',count(*) filter(where present),
  'missing',coalesce(jsonb_agg(to_jsonb(refs)-'present' order by student,lesson->>'lesson_date',name) filter(where not present),'[]'::jsonb),
  'checked_at',statement_timestamp()) from refs;
$$;
revoke all on function portal_private.material_integrity_scan() from public,anon,authenticated;

-- Only the most recent automatic check, counts only (no personal data).
create table if not exists portal_private.material_integrity_daily (
 singleton boolean primary key default true check(singleton),
 checked_at timestamptz not null,
 total integer not null,
 healthy integer not null
);
alter table portal_private.material_integrity_daily enable row level security;
revoke all on portal_private.material_integrity_daily from public,anon,authenticated;

create or replace function portal_private.record_material_integrity_daily()
returns void language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
 result:=portal_private.material_integrity_scan();
 insert into portal_private.material_integrity_daily(singleton,checked_at,total,healthy)
 values(true,(result->>'checked_at')::timestamptz,(result->>'total')::integer,(result->>'healthy')::integer)
 on conflict(singleton) do update set checked_at=excluded.checked_at,total=excluded.total,healthy=excluded.healthy;
end $$;
revoke all on function portal_private.record_material_integrity_daily() from public,anon,authenticated;

create or replace function portal_private.admin_material_integrity()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not coalesce(public.is_admin(),false)
  or (auth.jwt()->'app_metadata'->>'portal_password_change_required')='true' then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 return portal_private.material_integrity_scan() || jsonb_build_object('daily_checked_at',
  (select checked_at from portal_private.material_integrity_daily where singleton));
end $$;
revoke all on function portal_private.admin_material_integrity() from public,anon,authenticated;
grant usage on schema portal_private to authenticated;
grant execute on function portal_private.admin_material_integrity() to authenticated;
create or replace function public.portal_admin_material_integrity()
returns jsonb language sql stable security invoker set search_path = '' as $$
 select portal_private.admin_material_integrity();
$$;
revoke all on function public.portal_admin_material_integrity() from public,anon,authenticated;
grant execute on function public.portal_admin_material_integrity() to authenticated;

create extension if not exists pg_cron;
select cron.schedule('portal-material-integrity-daily','0 9 * * *','select portal_private.record_material_integrity_daily();');
select portal_private.record_material_integrity_daily();

commit;

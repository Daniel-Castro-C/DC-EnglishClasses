-- Allow older, unreferenced uploads to be recovered without weakening protection
-- for live guides, textbook files, communications or active submissions.
begin;
create or replace function portal_private.lesson_cleanup_safe(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select (
  (
   (exists(select 1 from public.resources r where r.file_path=p_path)
    or p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' or p_path ~ '^turmas/[0-9a-f-]{36}/')
   and p_path !~ '^(grammar|grammar-books|comunicados)/'
   and p_path !~ '^[0-9a-f-]{36}/(requests|corrections)/'
  ) or (
   p_path ~ '^(grammar/|[0-9a-f-]{36}/(requests|corrections)/)'
   and exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=p_path and o.created_at < now()-interval '24 hours' and o.updated_at < now()-interval '24 hours')
   and not exists(select 1 from public.resources r where r.file_path=p_path)
  )
 )
 and not exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
 and not exists(select 1 from public.material_requests m where m.file_path=p_path)
 and not exists(select 1 from public.text_submissions t where t.correction_file_path=p_path);
$$;
revoke all on function portal_private.lesson_cleanup_safe(text) from public,anon,authenticated;

-- Synchronize each new reference with prepare_cleanup; existing resource
-- references already have the same path lock and queue guard.
create or replace function portal_private.guard_orphan_cleanup_reference()
returns trigger language plpgsql security definer set search_path='' as $$
declare p text;
begin
 for p in select distinct path from unnest(array[to_jsonb(new)->>'file_path',to_jsonb(new)->>'file_path_en',to_jsonb(new)->>'correction_file_path']) as paths(path) where path is not null order by path loop
  perform pg_advisory_xact_lock(hashtextextended(p,0));
  if exists(select 1 from portal_private.material_cleanup_queue q where q.path=p and q.finished_at is null) then
   raise exception 'Arquivo em processo de exclusão';
  end if;
 end loop;
 return new;
end $$;
revoke all on function portal_private.guard_orphan_cleanup_reference() from public,anon,authenticated;

drop trigger if exists portal_guard_orphan_cleanup_reference on public.grammar_materials;
create trigger portal_guard_orphan_cleanup_reference before insert or update of file_path,file_path_en on public.grammar_materials for each row execute function portal_private.guard_orphan_cleanup_reference();
drop trigger if exists portal_guard_orphan_cleanup_reference on public.material_requests;
create trigger portal_guard_orphan_cleanup_reference before insert or update of file_path on public.material_requests for each row execute function portal_private.guard_orphan_cleanup_reference();
drop trigger if exists portal_guard_orphan_cleanup_reference on public.text_submissions;
create trigger portal_guard_orphan_cleanup_reference before insert or update of correction_file_path on public.text_submissions for each row execute function portal_private.guard_orphan_cleanup_reference();
commit;

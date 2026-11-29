-- Additive installation. No academic records, Storage objects, or active visual identity
-- are changed by the migration itself. All actions require an authenticated administrator.
begin;
create schema if not exists portal_private;

create table if not exists public.portal_history_checkpoints (
 student_id uuid not null references public.profiles(id) on delete cascade,
 year integer not null check(year between 2000 and 2100),
 last_number integer not null check(last_number between 0 and 10000),
 completed integer not null check(completed between 0 and 10000),
 award_floor bigint not null check(award_floor>=0),
 stats jsonb not null,
 created_at timestamptz not null default now(),
 primary key(student_id,year)
);
alter table public.portal_history_checkpoints enable row level security;
revoke all on public.portal_history_checkpoints from public,anon,authenticated;
grant select on public.portal_history_checkpoints to authenticated;
drop policy if exists portal_history_read on public.portal_history_checkpoints;
create policy portal_history_read on public.portal_history_checkpoints for select to authenticated
 using(student_id=(select auth.uid()) or (select public.is_admin()));

create table if not exists public.portal_group_history_checkpoints (
 group_id uuid not null references public.portal_groups(id) on delete cascade,
 year integer not null check(year between 2000 and 2100),
 last_number integer not null check(last_number between 0 and 10000),
 created_at timestamptz not null default now(),
 primary key(group_id,year)
);
alter table public.portal_group_history_checkpoints enable row level security;
revoke all on public.portal_group_history_checkpoints from public,anon,authenticated;
grant select on public.portal_group_history_checkpoints to authenticated;
drop policy if exists portal_group_history_read on public.portal_group_history_checkpoints;
create policy portal_group_history_read on public.portal_group_history_checkpoints for select to authenticated using((select public.is_admin()));
alter table public.lessons add column if not exists archived_year integer check(archived_year between 2000 and 2100);

-- Counting is independent from material availability and preserves a verified baseline.
create or replace function public.portal_progress_count_until(p_student uuid,p_end date)
returns bigint language plpgsql stable security invoker set search_path='' as $$
declare checkpoint record; cutoff date; base bigint:=0;
begin
 if auth.uid() is distinct from p_student and not coalesce(public.is_admin(),false) then raise exception 'Acesso negado'; end if;
 select h.* into checkpoint from public.portal_history_checkpoints h where h.student_id=p_student and make_date(h.year+1,1,1)<=p_end order by h.year desc limit 1;
 if found then cutoff:=make_date(checkpoint.year+1,1,1);base:=checkpoint.completed;else cutoff:='-infinity'::date;end if;
 return base+(select count(*) from public.lessons l where l.student_id=p_student and coalesce(l.calendar_status,'done')='done'
 and coalesce(l.lesson_date,(l.created_at at time zone 'America/Sao_Paulo')::date)>=cutoff and coalesce(l.lesson_date,(l.created_at at time zone 'America/Sao_Paulo')::date)<p_end)
 +(select count(*) from public.calendar_completed_days c where c.student_id=p_student and c.lesson_date>=cutoff and c.lesson_date<p_end
 and not exists(select 1 from public.lessons l where l.student_id=c.student_id and l.lesson_date=c.lesson_date));
end $$;
revoke all on function public.portal_progress_count_until(uuid,date) from public,anon,authenticated;
grant execute on function public.portal_progress_count_until(uuid,date) to authenticated;

create or replace function public.completed_lesson_count(p_student uuid)
returns bigint language sql stable security invoker set search_path='' as $$
 select public.portal_progress_count_until(p_student,'infinity'::date);
$$;
revoke all on function public.completed_lesson_count(uuid) from public,anon;
grant execute on function public.completed_lesson_count(uuid) to authenticated;

create or replace function public.portal_history_progress(p_student uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare h record; n bigint;
begin
 if auth.uid() is distinct from p_student and not coalesce(public.is_admin(),false) then raise exception 'Acesso negado'; end if;
 select * into h from public.portal_history_checkpoints where student_id=p_student order by year desc limit 1;
 n:=public.completed_lesson_count(p_student);
 return jsonb_build_object('completed',n,'award_floor',greatest(n,coalesce(h.award_floor,0)),'year',h.year,'last_number',h.last_number,'cutoff',case when h.year is not null then make_date(h.year+1,1,1) end);
end $$;
revoke all on function public.portal_history_progress(uuid) from public,anon,authenticated;
grant execute on function public.portal_history_progress(uuid) to authenticated;

-- Immutable snapshots of a closed year; later classes must never alter its retrospective.
create or replace function public.admin_retrospective_stats(p_student uuid,p_year integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare first_day date; next_year date; result jsonb; before_n bigint; through_n bigint; prior_floor bigint;
begin
 if not coalesce(public.is_admin(),false) or p_year not between 2000 and 2100 or not exists(select 1 from public.profiles p where p.id=p_student and p.role='student') then raise exception 'Acesso ou ano inválido';end if;
 select h.stats into result from public.portal_history_checkpoints h where h.student_id=p_student and h.year=p_year;
 if found then return result;end if;
 first_day:=make_date(p_year,1,1);next_year:=make_date(p_year+1,1,1);
 before_n:=public.portal_progress_count_until(p_student,first_day);
 through_n:=public.portal_progress_count_until(p_student,next_year);
 select greatest(before_n,coalesce(max(h.award_floor),0)) into prior_floor from public.portal_history_checkpoints h where h.student_id=p_student and h.year<p_year;
 return jsonb_build_object(
 'completed',greatest(0,through_n-before_n),
 'saved',(select count(*) from public.word_of_day_answers w where w.student_id=p_student and w.answer='nao_uso' and (w.updated_at at time zone 'America/Sao_Paulo')::date>=first_day and (w.updated_at at time zone 'America/Sao_Paulo')::date<next_year),
 'guides',(select count(*) from public.grammar_material_status g where g.student_id=p_student and g.status='estudado' and (g.updated_at at time zone 'America/Sao_Paulo')::date>=first_day and (g.updated_at at time zone 'America/Sao_Paulo')::date<next_year),
 'badges',(select count(*) from unnest(array[10,30,50,100,150,200]) b where b>prior_floor and b<=through_n),
 'grammarUnlocked',coalesce((select value='false' from public.app_settings where key='grammar_guides_locked'),false));
end $$;
revoke all on function public.admin_retrospective_stats(uuid,integer) from public,anon;
grant execute on function public.admin_retrospective_stats(uuid,integer) to authenticated;

create or replace function public.portal_admin_history_preview(p_student uuid,p_year integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare n bigint; last_n bigint; h record; prior_n bigint;
begin
 if not coalesce(public.is_admin(),false) or p_year not between 2000 and 2100 or not exists(select 1 from public.profiles where id=p_student and role='student') then raise exception 'Acesso negado';end if;
 select * into h from public.portal_history_checkpoints where student_id=p_student order by year desc limit 1;
 n:=public.portal_progress_count_until(p_student,make_date(p_year+1,1,1));
 prior_n:=public.portal_progress_count_until(p_student,make_date(p_year,1,1));
 select coalesce(max(case when title ~* '^(class|aula)[[:space:]]*#?[[:space:]]*[0-9]{1,5}$' then regexp_replace(title,'[^0-9]','','g')::int else null end),count(*)) into last_n from public.lessons where student_id=p_student and coalesce(lesson_date,(created_at at time zone 'America/Sao_Paulo')::date)<make_date(p_year+1,1,1);
 return jsonb_build_object('completed',n,'last_number',greatest(last_n,coalesce(h.last_number,0)),'award_floor',greatest(n,coalesce(h.award_floor,0)),'prior_completed',prior_n,'latest_year',h.year,'stats',public.admin_retrospective_stats(p_student,p_year));
end $$;
revoke all on function public.portal_admin_history_preview(uuid,integer) from public,anon,authenticated;
grant execute on function public.portal_admin_history_preview(uuid,integer) to authenticated;

create or replace function public.portal_admin_consolidate_history(p_student uuid,p_year integer,p_last integer,p_completed integer,p_backup boolean,p_review boolean,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cutoff date; prior_n bigint; old_n bigint; old_floor bigint; snapshot jsonb; old_year integer;
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 if p_year is null or p_year not between 2000 and extract(year from now() at time zone 'America/Sao_Paulo')::integer or p_last is null or p_last not between 0 and 10000 or p_completed is null or p_completed not between 0 and 10000 or p_backup is distinct from true or p_review is distinct from true or p_code is distinct from 'ENCERRAR' then raise exception 'Confirmação ou números inválidos';end if;
 perform 1 from public.profiles where id=p_student and role='student' for update;
 if not found then raise exception 'Aluno inválido';end if;
 lock table public.lessons in share row exclusive mode;
 lock table public.calendar_completed_days in share row exclusive mode;
 select max(year),coalesce(max(award_floor),0) into old_year,old_floor from public.portal_history_checkpoints where student_id=p_student;
 if old_year>=p_year then raise exception 'Este ano já foi consolidado ou é anterior ao último encerramento';end if;
 cutoff:=make_date(p_year+1,1,1);
 prior_n:=public.portal_progress_count_until(p_student,make_date(p_year,1,1));
 if p_completed<prior_n then raise exception 'O total informado não pode ser inferior ao histórico dos anos anteriores';end if;
 old_n:=public.completed_lesson_count(p_student);
 snapshot:=public.admin_retrospective_stats(p_student,p_year);
 snapshot:=jsonb_set(snapshot,'{completed}',to_jsonb(p_completed-prior_n));
 snapshot:=jsonb_set(snapshot,'{badges}',to_jsonb((select count(*) from unnest(array[10,30,50,100,150,200]) b where b>greatest(prior_n,old_floor) and b<=greatest(p_completed,public.portal_progress_count_until(p_student,cutoff)))));
 insert into public.portal_history_checkpoints(student_id,year,last_number,completed,award_floor,stats) values(p_student,p_year,p_last,p_completed,greatest(old_floor,old_n,p_completed),snapshot);
 -- No deletions. Old dates are retained for teacher audit; the student list and new counts ignore them.
 update public.lessons set archived_year=p_year,report_pending_dismissed=true where student_id=p_student and archived_year is null and coalesce(lesson_date,(created_at at time zone 'America/Sao_Paulo')::date)<cutoff;
 -- Preserve an already published review. New snapshots remain unpublished until the teacher releases them.
 insert into public.student_retrospectives(student_id,year,stats,published) values(p_student,p_year,snapshot,false) on conflict(student_id,year) do nothing;
 return public.portal_history_progress(p_student);
end $$;
revoke all on function public.portal_admin_consolidate_history(uuid,integer,integer,integer,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.portal_admin_consolidate_history(uuid,integer,integer,integer,boolean,boolean,text) to authenticated;

create or replace function public.portal_admin_consolidate_group(p_group uuid,p_year integer,p_last integer,p_code text)
returns void language plpgsql security definer set search_path='' as $$
declare members uuid[]; prior integer;
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 if p_year is null or p_year not between 2000 and extract(year from now() at time zone 'America/Sao_Paulo')::integer or p_last is null or p_last not between 0 and 10000 or p_code is distinct from 'ENCERRAR' then raise exception 'Confirmação inválida';end if;
 select g.members into strict members from public.portal_groups g where g.id=p_group for update;
 if exists(select 1 from unnest(members) as m(student_id) where not exists(select 1 from public.portal_history_checkpoints h where h.student_id=m.student_id and h.year=p_year)) then raise exception 'Consolide primeiro o histórico de todos os integrantes';end if;
 select max(year) into prior from public.portal_group_history_checkpoints where group_id=p_group;
 if prior>=p_year then raise exception 'Esta turma já foi consolidada';end if;
 insert into public.portal_group_history_checkpoints(group_id,year,last_number) values(p_group,p_year,p_last);
end $$;
revoke all on function public.portal_admin_consolidate_group(uuid,integer,integer,text) from public,anon,authenticated;
grant execute on function public.portal_admin_consolidate_group(uuid,integer,integer,text) to authenticated;

-- Archived lessons cannot be changed in a way that invalidates the frozen academic count.
create or replace function portal_private.guard_closed_lesson()
returns trigger language plpgsql security definer set search_path='' as $$
declare cutoff date;
begin
 if tg_op='DELETE' then
  if old.archived_year is not null and exists(select 1 from public.profiles p where p.id=old.student_id) then raise exception 'Aula arquivada: histórico consolidado';end if;
  return old;
 end if;
 if tg_op='UPDATE' and old.archived_year is not null then
  if new is distinct from old then raise exception 'Aula arquivada: histórico consolidado';end if;
  return new;
 end if;
 if tg_op='UPDATE' and new.archived_year is not null then
  -- Only allow an actual checkpoint to archive an existing record.
  if not exists(select 1 from public.portal_history_checkpoints h where h.student_id=new.student_id and h.year=new.archived_year and coalesce(new.lesson_date,(new.created_at at time zone 'America/Sao_Paulo')::date)<make_date(h.year+1,1,1)) then raise exception 'Checkpoint inválido';end if;
  return new;
 end if;
 if tg_op='INSERT' and new.archived_year is not null then raise exception 'Não se pode inserir aula arquivada';end if;
 select make_date(max(year)+1,1,1) into cutoff from public.portal_history_checkpoints where student_id=new.student_id;
 if cutoff is not null and coalesce(new.lesson_date,(new.created_at at time zone 'America/Sao_Paulo')::date)<cutoff then raise exception 'Data pertencente a um ano consolidado';end if;
 return new;
end $$;
revoke all on function portal_private.guard_closed_lesson() from public,anon,authenticated;
drop trigger if exists portal_guard_closed_lesson on public.lessons;
create trigger portal_guard_closed_lesson before insert or update or delete on public.lessons for each row execute function portal_private.guard_closed_lesson();

-- Resequence only the open part of the timeline, with independent group numbering.
create or replace function public.portal_calendar_resequence(p_student uuid,p_group uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare members uuid[]; checkpoint record; cutoff date:='-infinity'::date; base integer:=0;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Access denied';end if;
 if p_group is null then
  select year,last_number into checkpoint from public.portal_history_checkpoints where student_id=p_student order by year desc limit 1;
  if found then cutoff:=make_date(checkpoint.year+1,1,1);base:=checkpoint.last_number;end if;
  with ranked as (select id,row_number() over(order by coalesce(lesson_date,created_at::date),created_at,id)+base as n from public.lessons where student_id=p_student and coalesce(lesson_date,(created_at at time zone 'America/Sao_Paulo')::date)>=cutoff)
  update public.lessons l set title='Class #'||ranked.n from ranked where l.id=ranked.id and l.group_id is null and l.archived_year is null and l.title_automatic and l.title is distinct from 'Class #'||ranked.n;
 else
  select g.members into strict members from public.portal_groups g where g.id=p_group;
  select year,last_number into checkpoint from public.portal_group_history_checkpoints where group_id=p_group order by year desc limit 1;
  if found then cutoff:=make_date(checkpoint.year+1,1,1);base:=checkpoint.last_number;end if;
  with legacy as (
   select lesson_date,title,coalesce(topic,'') as topic from public.lessons where student_id=any(members) and group_id is null and lesson_date>=cutoff group by lesson_date,title,coalesce(topic,'') having count(distinct student_id)=cardinality(members)
  ), collective as (
   select l.id,l.lesson_date from public.lessons l where l.group_id=p_group and l.lesson_date>=cutoff
   union select l.id,l.lesson_date from public.lessons l join legacy v on l.lesson_date=v.lesson_date and l.title=v.title and coalesce(l.topic,'')=v.topic where l.group_id is null and l.student_id=any(members)
  ), ranked as (select id,dense_rank() over(order by lesson_date)+base as n from collective)
  update public.lessons l set title='Class #'||ranked.n from ranked where l.id=ranked.id and l.archived_year is null and l.title_automatic and l.title is distinct from 'Class #'||ranked.n;
 end if;
end $$;
revoke all on function public.portal_calendar_resequence(uuid,uuid) from public,anon;
grant execute on function public.portal_calendar_resequence(uuid,uuid) to authenticated;

-- Storage inventory: metadata only, admin-only, all physical objects counted once.
create table if not exists portal_private.material_cleanup_queue (
 path text primary key,object_id uuid not null,bytes bigint not null default 0,
 detached_links jsonb not null,requested_by uuid not null,requested_at timestamptz not null default now(),finished_at timestamptz
);
alter table portal_private.material_cleanup_queue enable row level security;
revoke all on portal_private.material_cleanup_queue from public,anon,authenticated;

create or replace function portal_private.lesson_cleanup_safe(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select (exists(select 1 from public.resources r where r.file_path=p_path) or p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' or p_path ~ '^turmas/[0-9a-f-]{36}/')
 and p_path !~ '^(grammar|comunicados)/'
 and not exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
 and not exists(select 1 from public.material_requests m where m.file_path=p_path)
 and not exists(select 1 from public.text_submissions t where t.correction_file_path=p_path);
$$;
revoke all on function portal_private.lesson_cleanup_safe(text) from public,anon,authenticated;
create or replace function public.portal_admin_storage_inventory()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 return jsonb_build_object('buckets',(select coalesce(jsonb_agg(to_jsonb(x) order by x.bytes desc),'[]'::jsonb) from
  (select b.id as bucket,count(o.id) as files,coalesce(sum(case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end),0) as bytes,count(o.id) filter(where (o.metadata->>'size') is null) as unknown_size from storage.buckets b left join storage.objects o on o.bucket_id=b.id group by b.id)x),
 'files',(select coalesce(jsonb_agg(to_jsonb(x) order by x.bytes desc),'[]'::jsonb) from
  (select o.id,o.name as path,case when o.metadata->>'size' ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end as bytes,o.created_at,
   coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'type',r.type,'student',p.full_name,'student_id',l.student_id,'group',g.name,'group_id',l.group_id,'date',l.lesson_date,'archived_year',l.archived_year)) from public.resources r join public.lessons l on l.id=r.lesson_id join public.profiles p on p.id=l.student_id left join public.portal_groups g on g.id=l.group_id where r.file_path=o.name),'[]'::jsonb) as links,
   portal_private.lesson_cleanup_safe(o.name) as eligible,exists(select 1 from portal_private.material_cleanup_queue q where q.path=o.name and q.finished_at is null) as pending
   from storage.objects o where o.bucket_id='materiais') x),
 'pending',(select coalesce(jsonb_agg(jsonb_build_object('path',q.path,'object_id',q.object_id,'bytes',q.bytes,'requested_at',q.requested_at)),'[]'::jsonb) from portal_private.material_cleanup_queue q where q.finished_at is null));
end $$;
revoke all on function public.portal_admin_storage_inventory() from public,anon,authenticated;
grant execute on function public.portal_admin_storage_inventory() to authenticated;

-- Once a physical object is queued for cleanup, no new lesson may reference it before removal finishes.
create or replace function portal_private.guard_material_cleanup_reference()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.file_path is not null then
  perform pg_advisory_xact_lock(hashtextextended(new.file_path,0));
  if exists(select 1 from portal_private.material_cleanup_queue q where q.path=new.file_path and q.finished_at is null) then raise exception 'Arquivo em processo de exclusão';end if;
 end if;
 return new;
end $$;
revoke all on function portal_private.guard_material_cleanup_reference() from public,anon,authenticated;
drop trigger if exists portal_guard_material_cleanup_reference on public.resources;
create trigger portal_guard_material_cleanup_reference before insert or update of file_path on public.resources for each row execute function portal_private.guard_material_cleanup_reference();

-- Prepare in a single metadata transaction; only the Storage API may remove physical files.
create or replace function public.portal_admin_prepare_cleanup(p_objects jsonb,p_backup boolean,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; obj record; v_path text; links jsonb; result jsonb:='[]'::jsonb;
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 if p_backup is distinct from true or p_code is distinct from 'EXCLUIR' or jsonb_typeof(p_objects) is distinct from 'array' or jsonb_array_length(p_objects) not between 1 and 100 then raise exception 'Confirmação ou seleção inválida';end if;
 for item in select value from jsonb_array_elements(p_objects) order by value->>'path' loop
  v_path:=item->>'path';if v_path is null then raise exception 'Caminho inválido';end if;
  perform pg_advisory_xact_lock(hashtextextended(v_path,0));
  select * into obj from storage.objects o where o.bucket_id='materiais' and o.name=v_path and o.id=(item->>'id')::uuid;
  if not found or not portal_private.lesson_cleanup_safe(v_path) then raise exception 'Arquivo protegido, alterado ou indisponível';end if;
  if exists(select 1 from portal_private.material_cleanup_queue q where q.path=v_path and q.finished_at is null) then raise exception 'Arquivo já está em limpeza';end if;
  select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into links from public.resources r where r.file_path=v_path;
  if jsonb_typeof(item->'link_ids') is distinct from 'array' or (select coalesce(jsonb_agg(r.id::text order by r.id::text),'[]'::jsonb) from public.resources r where r.file_path=v_path) is distinct from (select coalesce(jsonb_agg(x order by x),'[]'::jsonb) from jsonb_array_elements_text(item->'link_ids') x) then raise exception 'Os vínculos do arquivo mudaram. Atualize o inventário';end if;
  insert into portal_private.material_cleanup_queue(path,object_id,bytes,detached_links,requested_by)
   values(v_path,obj.id,case when obj.metadata->>'size' ~ '^[0-9]+$' then (obj.metadata->>'size')::bigint else 0 end,links,auth.uid())
   on conflict(path) do update set object_id=excluded.object_id,bytes=excluded.bytes,detached_links=excluded.detached_links,requested_by=excluded.requested_by,requested_at=now(),finished_at=null;
  delete from public.resources r where r.file_path=v_path;
  result:=result||jsonb_build_array(v_path);
 end loop;
 return result;
end $$;
revoke all on function public.portal_admin_prepare_cleanup(jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.portal_admin_prepare_cleanup(jsonb,boolean,text) to authenticated;

-- Retry only files whose exact Storage object still matches; never delete a replacement.
create or replace function public.portal_admin_pending_cleanup()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 update portal_private.material_cleanup_queue q set finished_at=now() where q.finished_at is null and not exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=q.path);
 return (select coalesce(jsonb_agg(q.path),'[]'::jsonb) from portal_private.material_cleanup_queue q join storage.objects o on o.bucket_id='materiais' and o.name=q.path and o.id=q.object_id where q.finished_at is null and not exists(select 1 from public.resources r where r.file_path=q.path) and not exists(select 1 from public.grammar_materials g where g.file_path=q.path or g.file_path_en=q.path) and not exists(select 1 from public.material_requests m where m.file_path=q.path) and not exists(select 1 from public.text_submissions t where t.correction_file_path=q.path));
end $$;
revoke all on function public.portal_admin_pending_cleanup() from public,anon,authenticated;
grant execute on function public.portal_admin_pending_cleanup() to authenticated;

create or replace function portal_private.cleanup_object_allowed(p_path text,p_id uuid,p_write boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from portal_private.material_cleanup_queue q where q.path=p_path and q.finished_at is null)
 or (not p_write and exists(select 1 from portal_private.material_cleanup_queue q where q.path=p_path and q.object_id=p_id and q.finished_at is null)
 and not exists(select 1 from public.resources r where r.file_path=p_path)
 and not exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
 and not exists(select 1 from public.material_requests m where m.file_path=p_path)
 and not exists(select 1 from public.text_submissions t where t.correction_file_path=p_path));
$$;
revoke all on function portal_private.cleanup_object_allowed(text,uuid,boolean) from public,anon;
grant execute on function portal_private.cleanup_object_allowed(text,uuid,boolean) to authenticated;
drop policy if exists portal_cleanup_delete_guard on storage.objects;
create policy portal_cleanup_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'materiais' or portal_private.cleanup_object_allowed(name,id,false));
drop policy if exists portal_cleanup_insert_guard on storage.objects;
create policy portal_cleanup_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'materiais' or portal_private.cleanup_object_allowed(name,id,true));
drop policy if exists portal_cleanup_update_guard on storage.objects;
create policy portal_cleanup_update_guard on storage.objects as restrictive for update to authenticated using(bucket_id<>'materiais' or portal_private.cleanup_object_allowed(name,id,true)) with check(bucket_id<>'materiais' or portal_private.cleanup_object_allowed(name,id,true));

-- Global identity defaults to the existing design. Only the professor can change it.
insert into public.app_settings(key,value) values('portal_visual_identity','2026') on conflict(key) do nothing;
create or replace function public.portal_set_visual_identity(p_identity text,p_confirm boolean)
returns text language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_admin(),false) or auth.uid() is null then raise exception 'Acesso negado';end if;
 if p_identity is null or p_identity not in ('2026','2027') or p_confirm is distinct from true then raise exception 'Confirmação inválida';end if;
 insert into public.app_settings(key,value) values('portal_visual_identity',p_identity) on conflict(key) do update set value=excluded.value;
 return p_identity;
end $$;
revoke all on function public.portal_set_visual_identity(text,boolean) from public,anon,authenticated;
grant execute on function public.portal_set_visual_identity(text,boolean) to authenticated;
commit;

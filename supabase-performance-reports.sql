-- Additive migration; run before enabling Signature 2027. Existing PDFs are untouched.
begin;
create table if not exists public.performance_report_drafts (
 lesson_id uuid primary key references public.lessons(id) on delete cascade,
 content jsonb not null check (jsonb_typeof(content)='object' and content->>'schema_version'='1' and octet_length(content::text)<=65536),
 updated_at timestamptz not null default now()
);
create table if not exists public.performance_reports (
 lesson_id uuid primary key references public.lessons(id) on delete cascade,
 content jsonb not null check (jsonb_typeof(content)='object' and content->>'schema_version'='1' and octet_length(content::text)<=65536 and coalesce(length(btrim(content->>'highlight')),0)>0),
 published_at timestamptz not null default now()
);
create table if not exists public.performance_report_progress (
 lesson_id uuid primary key references public.performance_reports(lesson_id) on delete cascade,
 reviewed boolean not null default false,
 homework_done boolean not null default false,
 updated_at timestamptz not null default now()
);
create table if not exists public.report_saved_vocabulary (
 student_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 term text not null check (length(btrim(term)) between 1 and 160),
 definition text not null default '' check (length(definition)<=500),
 example text not null default '' check (length(example)<=500),
 created_at timestamptz not null default now(),
 primary key(student_id,term)
);
alter table public.performance_report_drafts enable row level security;
alter table public.performance_reports enable row level security;
alter table public.performance_report_progress enable row level security;
alter table public.report_saved_vocabulary enable row level security;
revoke all on public.performance_report_drafts,public.performance_reports,public.performance_report_progress,public.report_saved_vocabulary from public,anon,authenticated;
grant select,insert,update,delete on public.performance_report_drafts,public.performance_reports to authenticated;
grant select,insert,update on public.performance_report_progress to authenticated;
grant select,insert,update,delete on public.report_saved_vocabulary to authenticated;
-- Use the portal's existing server-side administrator check. Password change guard matches existing policy.
create policy report_drafts_admin on public.performance_report_drafts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reports_read on public.performance_reports for select to authenticated using (
 public.is_admin() or (exists(select 1 from public.lessons l where l.id=lesson_id and l.student_id=(select auth.uid()))
 and exists(select 1 from public.app_settings s where s.key='portal_visual_identity' and s.value='2027'))
);
create policy reports_insert on public.performance_reports for insert to authenticated with check (
 public.is_admin() and exists(select 1 from public.lessons l where l.id=lesson_id and ((l.archived_year is null and coalesce(l.calendar_status,'done')='done') or exists(select 1 from public.performance_report_drafts d where d.lesson_id=l.id and coalesce((d.content->'_meta'->>'awaiting_validation')::boolean,false)))
 and (l.student_id=(select auth.uid()) or exists(select 1 from public.app_settings s where s.key='portal_visual_identity' and s.value='2027')))
);
create policy reports_update on public.performance_reports for update to authenticated using (public.is_admin()) with check (
 public.is_admin() and exists(select 1 from public.lessons l where l.id=lesson_id and ((l.archived_year is null and coalesce(l.calendar_status,'done')='done') or exists(select 1 from public.performance_report_drafts d where d.lesson_id=l.id and coalesce((d.content->'_meta'->>'awaiting_validation')::boolean,false)))
 and (l.student_id=(select auth.uid()) or exists(select 1 from public.app_settings s where s.key='portal_visual_identity' and s.value='2027')))
);
create policy reports_delete on public.performance_reports for delete to authenticated using (public.is_admin());
create policy report_progress_read on public.performance_report_progress for select to authenticated using (public.is_admin() or exists(select 1 from public.lessons l where l.id=lesson_id and l.student_id=(select auth.uid())));
create policy report_progress_insert on public.performance_report_progress for insert to authenticated with check (exists(select 1 from public.lessons l join public.performance_reports r on r.lesson_id=l.id where l.id=performance_report_progress.lesson_id and l.student_id=(select auth.uid())));
create policy report_progress_update on public.performance_report_progress for update to authenticated using (exists(select 1 from public.lessons l where l.id=lesson_id and l.student_id=(select auth.uid()))) with check (exists(select 1 from public.lessons l join public.performance_reports r on r.lesson_id=l.id where l.id=performance_report_progress.lesson_id and l.student_id=(select auth.uid())));
create policy report_vocabulary_owner on public.report_saved_vocabulary for all to authenticated using (student_id=(select auth.uid())) with check (student_id=(select auth.uid()));
create policy report_vocabulary_admin_read on public.report_saved_vocabulary for select to authenticated using (public.is_admin());
do $$
declare tbl text;
begin
 foreach tbl in array array['performance_report_drafts','performance_reports','performance_report_progress','report_saved_vocabulary'] loop
  execute format('create policy portal_require_password_change on public.%I as restrictive for all to authenticated using (((select auth.jwt())->''app_metadata''->>''portal_password_change_required'') is distinct from ''true'') with check (((select auth.jwt())->''app_metadata''->>''portal_password_change_required'') is distinct from ''true'')',tbl);
 end loop;
end $$;

-- The existing correction queue is the single source of truth. The prompt is captured from
-- the published report, not a client-supplied value. Legacy submissions have null metadata.
alter table public.text_submissions add column if not exists report_lesson_id uuid references public.lessons(id) on delete set null;
alter table public.text_submissions add column if not exists report_writing_prompt text;
alter table public.text_submissions add column if not exists report_lesson_context text;
create unique index if not exists text_submissions_one_report_writing on public.text_submissions(report_lesson_id) where report_lesson_id is not null;
create or replace function public.portal_report_writing_context() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare p text; ctx text;
begin
 new.report_writing_prompt:=null;new.report_lesson_context:=null;
 if new.report_lesson_id is null then return new; end if;
 select r.content->'writing'->>'prompt',concat_ws(' · ',l.title,l.topic,l.lesson_date::text)
 into p,ctx from public.performance_reports r join public.lessons l on l.id=r.lesson_id
 where l.id=new.report_lesson_id and l.student_id=new.student_id and l.student_id=(select auth.uid());
 if p is null or length(btrim(p))=0 then raise exception 'Writing assignment not found for this student'; end if;
 new.report_writing_prompt:=p;new.report_lesson_context:=ctx;return new;
end $$;
revoke execute on function public.portal_report_writing_context() from public,anon;
create trigger portal_report_writing_context before insert on public.text_submissions for each row execute function public.portal_report_writing_context();
-- Send existing in-portal notification when a report is first published or its contents change.
create or replace function public.portal_report_notify() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' or old.content is distinct from new.content then
  insert into public.notifications(student_id,type) select student_id,'new_report' from public.lessons where id=new.lesson_id;
 end if;
 return new;
end $$;
revoke execute on function public.portal_report_notify() from public,anon;
create trigger portal_report_notify after insert or update on public.performance_reports for each row execute function public.portal_report_notify();
commit;

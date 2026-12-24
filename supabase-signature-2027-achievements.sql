-- Signature 2027. Append-only badge ledger; official 29-badge catalogue.
create table public.student_badge_awards(
 student_id uuid not null references public.profiles(id) on delete cascade,
 badge_id text not null,
 awarded_at timestamptz not null default now(),
 source text not null check(source in ('automatic','teacher')),
 primary key(student_id,badge_id),
 check ((source='automatic' and badge_id in ('learning-journey-001','learning-journey-010','learning-journey-030','learning-journey-050','learning-journey-075','learning-journey-100','learning-journey-150','learning-journey-200','learning-journey-300','learning-journey-500','independent-learning-curious-mind','independent-learning-grammar-explorer','independent-learning-practice-makes-progress','independent-learning-beyond-the-classroom','independent-learning-grammar-master','writing-journey-first-draft','writing-journey-developing-a-voice','writing-journey-confident-writer','writing-journey-the-art-of-revision','commitment-consistency-01','commitment-consistency-02','commitment-consistency-03','commitment-consistency-04')) or (source='teacher' and badge_id in ('special-achievements-finding-your-voice','special-achievements-breaking-barriers','special-achievements-remarkable-progress','special-achievements-english-in-action','special-achievements-beyond-borders','special-achievements-outstanding-achievement')))
);
create table public.student_exercise_completions(
 student_id uuid not null references public.profiles(id) on delete cascade,
 exercise_key text not null check(char_length(exercise_key) between 1 and 200 and exercise_key=btrim(exercise_key)),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 completed_at timestamptz not null default now(),
 primary key(student_id,exercise_key)
);
alter table public.student_badge_awards enable row level security;
alter table public.student_exercise_completions enable row level security;
revoke all on public.student_badge_awards,public.student_exercise_completions from public,anon,authenticated;
grant select,insert on public.student_badge_awards,public.student_exercise_completions to authenticated;
create policy badges_read on public.student_badge_awards for select to authenticated using (student_id=(select auth.uid()) or (select public.is_admin()));
create policy badges_teacher_grant on public.student_badge_awards for insert to authenticated with check (source='teacher' and (select public.is_admin()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy exercises_read on public.student_exercise_completions for select to authenticated using (student_id=(select auth.uid()) or (select public.is_admin()));
create policy exercises_teacher_verify on public.student_exercise_completions for insert to authenticated with check ((select public.is_admin()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy portal_require_password_change on public.student_badge_awards as restrictive for all to authenticated using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true') with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
create policy portal_require_password_change on public.student_exercise_completions as restrictive for all to authenticated using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true') with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
alter table public.text_submissions add column revision_of uuid references public.text_submissions(id) on delete set null;
create index text_submissions_revision_of_idx on public.text_submissions(revision_of) where revision_of is not null;
create function public.validate_text_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.revision_of is null then return new; end if;
 if new.revision_of=new.id or not exists(
  select 1 from public.text_submissions parent
  where parent.id=new.revision_of and parent.student_id=new.student_id and parent.status='corrected'
   and parent.corrected_at is not null and parent.corrected_at<=now()
   and parent.correction_file_path is not null
   and regexp_replace(btrim(parent.content),'\s+',' ','g')<>regexp_replace(btrim(new.content),'\s+',' ','g')
 ) then raise exception 'A revisão deve ser uma nova versão de um texto seu já corrigido.'; end if;
 return new;
end $$;
revoke all on function public.validate_text_revision() from public,anon,authenticated;
create trigger text_submissions_validate_revision before insert or update of revision_of,student_id,content on public.text_submissions for each row execute function public.validate_text_revision();
-- Only aggregates and awards are returned; administrative calendar rows remain private.
create schema badge_internal;
revoke all on schema badge_internal from public,anon,authenticated;
grant usage on schema badge_internal to authenticated;
create function badge_internal.sync_achievements(p_student uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare history jsonb; metrics jsonb; v_classes bigint; v_guides bigint; v_exercises bigint; v_texts bigint; v_revisions bigint; v_streak bigint; v_years integer; v_since date; v_cutoff date; v_today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if auth.uid() is null or (auth.uid() is distinct from p_student and not coalesce(public.is_admin(),false))
 or (auth.jwt()->'app_metadata'->>'portal_password_change_required')='true'
 or not exists(select 1 from public.profiles p where p.id=p_student and p.role='student')
 then raise exception 'Acesso negado' using errcode='42501'; end if;
 history:=public.portal_history_progress(p_student);
 v_classes:=greatest(coalesce((history->>'completed')::bigint,0),coalesce((history->>'award_floor')::bigint,0));
 v_cutoff:=coalesce((history->>'cutoff')::date,'-infinity'::date);
 select count(distinct material_id) into v_guides from public.grammar_material_status where student_id=p_student and status='estudado';
 select count(*) into v_exercises from public.student_exercise_completions where student_id=p_student;
 select count(*),count(*) filter(where revision_of is not null) into v_texts,v_revisions from public.text_submissions where student_id=p_student;
 select student_since into v_since from public.student_academic_profiles where student_id=p_student;
 v_years:=case when v_since is not null then greatest(0,extract(year from age(v_today,v_since))::integer) else null end;
 -- Explicit recorded attendance only, with registered lesson status taking precedence.
 -- Past unresolved planned sessions and absences break the run; holidays/cancellations do not.
 -- Never infer a streak across an archived checkpoint.
 with calendar_events as (
  select (e.key)::date as event_date,e.value->>'status' as status,coalesce((e.value->>'skip')='true',false) as skip
  from public.admin_calendar_states c
  cross join lateral jsonb_each(case when jsonb_typeof(c.payload->'events')='object' then c.payload->'events' else '{}'::jsonb end) e
  where c.calendar_key=p_student::text and e.key ~ '^\d{4}-\d{2}-\d{2}$'
 ), registered as (
  select lesson_date as event_date,case when bool_or(coalesce(calendar_status,'done') in ('absent','owed')) then 'absent' when bool_and(coalesce(calendar_status,'done')='done') then 'done' else 'planned' end as status
  from public.lessons where student_id=p_student and lesson_date is not null group by lesson_date
 ), attendance_dates as (
  select event_date,status from registered
  union all select c.lesson_date,'done' from public.calendar_completed_days c where c.student_id=p_student and not exists(select 1 from registered r where r.event_date=c.lesson_date)
  union all select c.event_date,c.status from calendar_events c where not c.skip and c.status in ('done','absent','owed','planned') and not exists(select 1 from registered r where r.event_date=c.event_date) and not exists(select 1 from public.calendar_completed_days d where d.student_id=p_student and d.lesson_date=c.event_date)
 ), runs as (
  select event_date,status,sum(case when status='done' then 0 else 1 end) over(order by event_date) as segment from attendance_dates where event_date>=v_cutoff and event_date<=v_today
 ), lengths as (select count(*) n from runs where status='done' group by segment)
 select coalesce(max(n),0) into v_streak from lengths;
 metrics:=jsonb_build_object('completed_classes',v_classes,'completed_grammar_guides',v_guides,'completed_interactive_exercises',v_exercises,'submitted_texts',v_texts,'revised_texts_after_feedback',v_revisions,'consecutive_attended_classes',v_streak,'completed_membership_years',v_years);
 insert into public.student_badge_awards(student_id,badge_id,source)
 select p_student,b.id,'automatic'
 from (values
 ('learning-journey-001','completed_classes',1),
 ('learning-journey-010','completed_classes',10),
 ('learning-journey-030','completed_classes',30),
 ('learning-journey-050','completed_classes',50),
 ('learning-journey-075','completed_classes',75),
 ('learning-journey-100','completed_classes',100),
 ('learning-journey-150','completed_classes',150),
 ('learning-journey-200','completed_classes',200),
 ('learning-journey-300','completed_classes',300),
 ('learning-journey-500','completed_classes',500),
 ('independent-learning-curious-mind','completed_grammar_guides',1),
 ('independent-learning-grammar-explorer','completed_grammar_guides',10),
 ('independent-learning-practice-makes-progress','completed_interactive_exercises',10),
 ('independent-learning-beyond-the-classroom','completed_interactive_exercises',50),
 ('independent-learning-grammar-master','completed_grammar_guides',50),
 ('writing-journey-first-draft','submitted_texts',1),
 ('writing-journey-developing-a-voice','submitted_texts',5),
 ('writing-journey-confident-writer','submitted_texts',15),
 ('writing-journey-the-art-of-revision','revised_texts_after_feedback',1),
 ('commitment-consistency-01','consecutive_attended_classes',10),
 ('commitment-consistency-02','consecutive_attended_classes',25),
 ('commitment-consistency-03','completed_membership_years',1),
 ('commitment-consistency-04','completed_membership_years',2)
 ) b(id,metric,threshold)
 where (metrics->>b.metric)::bigint>=b.threshold on conflict do nothing;
 return jsonb_build_object('metrics',metrics,'awards',coalesce((select jsonb_agg(jsonb_build_object('badge_id',a.badge_id,'awarded_at',a.awarded_at,'source',a.source) order by a.awarded_at,a.badge_id) from public.student_badge_awards a where a.student_id=p_student),'[]'::jsonb));
end $$;
revoke all on function badge_internal.sync_achievements(uuid) from public,anon,authenticated;
grant execute on function badge_internal.sync_achievements(uuid) to authenticated;
create function public.portal_sync_achievements(p_student uuid) returns jsonb language sql security invoker set search_path='' as $$ select badge_internal.sync_achievements(p_student); $$;
revoke all on function public.portal_sync_achievements(uuid) from public,anon,authenticated;
grant execute on function public.portal_sync_achievements(uuid) to authenticated;

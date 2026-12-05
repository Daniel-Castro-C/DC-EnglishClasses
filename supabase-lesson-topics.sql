-- Lesson topic suggestions: students may insert and read their own suggestions.
-- Only a verified teacher (existing is_admin() helper) may update the status.
begin;
-- Store the first visit on the authenticated profile so the new badge is per account.
alter table public.profiles add column lesson_topics_seen_at timestamptz;
create table public.lesson_topic_suggestions (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.profiles(id) on delete cascade,
 topic text not null check (char_length(btrim(topic)) between 1 and 500),
 status text not null default 'pending' check (status in ('pending','covered')),
 created_at timestamptz not null default now()
);
create index lesson_topic_suggestions_student_created_idx on public.lesson_topic_suggestions(student_id, created_at desc);
alter table public.lesson_topic_suggestions enable row level security;
revoke all on public.lesson_topic_suggestions from public, anon, authenticated;
grant select on public.lesson_topic_suggestions to authenticated;
grant insert(student_id,topic) on public.lesson_topic_suggestions to authenticated;
grant update(status) on public.lesson_topic_suggestions to authenticated;
create policy topic_select on public.lesson_topic_suggestions for select to authenticated
 using (student_id = (select auth.uid()) or (select public.is_admin()));
create policy topic_insert on public.lesson_topic_suggestions for insert to authenticated
 with check (student_id = (select auth.uid()) and status = 'pending');
create policy topic_teacher_update on public.lesson_topic_suggestions for update to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()));
create policy portal_require_password_change on public.lesson_topic_suggestions as restrictive for all to authenticated
 using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true')
 with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
commit;

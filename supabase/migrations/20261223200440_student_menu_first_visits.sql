create table public.student_menu_visits (
 student_id uuid not null references public.profiles(id) on delete cascade,
 menu_key text not null check (menu_key in ('home','perfil','aulas','assuntos','gramatica','daniel','recursos:vocab','recursos:texto')),
 first_seen_at timestamptz not null default now(),
 primary key (student_id,menu_key)
);
alter table public.student_menu_visits enable row level security;
revoke all on public.student_menu_visits from public, anon, authenticated;
grant select, insert on public.student_menu_visits to authenticated;
create policy student_menu_visits_read_own on public.student_menu_visits for select to authenticated
 using ((select auth.uid())=student_id and exists (select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy student_menu_visits_insert_own on public.student_menu_visits for insert to authenticated
 with check ((select auth.uid())=student_id and exists (select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy portal_require_password_change on public.student_menu_visits as restrictive for all to authenticated
 using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true')
 with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
-- Recover only evidence of a prior visit; do not treat vocabulary answers (available globally) as visits.
insert into public.student_menu_visits(student_id,menu_key,first_seen_at)
select e.student_id,e.menu_key,min(e.seen_at)
from (
 select id student_id,'assuntos'::text menu_key,lesson_topics_seen_at seen_at from public.profiles where lesson_topics_seen_at is not null
 union all select student_id,'assuntos',created_at from public.lesson_topic_suggestions
 union all select student_id,'gramatica',updated_at from public.grammar_material_status
 union all select student_id,'daniel',created_at from public.daniel_questions
 union all select student_id,'recursos:texto',created_at from public.text_submissions
 union all select student_id,case action when 'download_material' then 'aulas' when 'preview_material' then 'aulas' when 'download_grammar' then 'gramatica' when 'material_request' then 'assuntos' when 'daniel_question' then 'daniel' else 'recursos:texto' end,created_at
 from public.activity_log where action in ('download_material','preview_material','download_grammar','material_request','daniel_question','text_submission','download_correction')
) e join public.profiles p on p.id=e.student_id and p.role='student'
where e.seen_at is not null group by e.student_id,e.menu_key
on conflict do nothing;

create table public.student_academic_profiles (
 student_id uuid primary key references public.profiles(id) on delete cascade,
 proficiency_level text check (proficiency_level in ('A1','A2','B1','B2','C1','C2')),
 class_format text check (class_format in ('individual','pair','group','mixed')),
 student_since date check (student_since >= date '1900-01-01' and student_since <= current_date)
);
create table public.student_learning_profiles (
 student_id uuid primary key references public.profiles(id) on delete cascade,
 main_goal text not null default '' check (char_length(main_goal)<=500),
 interests text not null default '' check (char_length(interests)<=500),
 priorities text not null default '' check (char_length(priorities)<=500)
);
alter table public.student_academic_profiles enable row level security;
alter table public.student_learning_profiles enable row level security;
revoke all on public.student_academic_profiles, public.student_learning_profiles from public, anon, authenticated;
grant select, insert, update on public.student_academic_profiles, public.student_learning_profiles to authenticated;
create policy academic_read on public.student_academic_profiles for select to authenticated
 using (student_id=(select auth.uid()) or (select public.is_admin()));
create policy academic_teacher_insert on public.student_academic_profiles for insert to authenticated
 with check ((select public.is_admin()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy academic_teacher_update on public.student_academic_profiles for update to authenticated
 using ((select public.is_admin()))
 with check ((select public.is_admin()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy learning_read on public.student_learning_profiles for select to authenticated
 using (student_id=(select auth.uid()) or (select public.is_admin()));
create policy learning_student_insert on public.student_learning_profiles for insert to authenticated
 with check (student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy learning_student_update on public.student_learning_profiles for update to authenticated
 using (student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'))
 with check (student_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=student_id and p.role='student'));
create policy portal_require_password_change on public.student_academic_profiles as restrictive for all to authenticated
 using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true')
 with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
create policy portal_require_password_change on public.student_learning_profiles as restrictive for all to authenticated
 using ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true')
 with check ((select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');

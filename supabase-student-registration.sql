-- Install after approval and before publishing the registration Edge Function.
-- The initial-password requirement is stored in server-owned Auth app_metadata,
-- never in user_metadata or a student-editable profile.
begin;
create or replace function portal_private.complete_initial_password_change()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.raw_app_meta_data->>'portal_password_change_required'='true'
    and nullif(old.encrypted_password,'') is not null
    and nullif(new.encrypted_password,'') is not null
    and new.encrypted_password is distinct from old.encrypted_password then
  new.raw_app_meta_data:=jsonb_set(coalesce(new.raw_app_meta_data,'{}'::jsonb),
   '{portal_password_change_required}','false'::jsonb,true);
 end if;
 return new;
end $$;
revoke all on function portal_private.complete_initial_password_change() from public,anon,authenticated;
drop trigger if exists portal_complete_initial_password_change on auth.users;
create trigger portal_complete_initial_password_change before update of encrypted_password on auth.users
 for each row execute function portal_private.complete_initial_password_change();

-- Block access with an initial-password session even through direct REST or
-- Storage requests. Existing users have no flag and keep their normal access.
-- The Auth password-recovery/update endpoints remain available. Public
-- branding settings and the independent landing page are not affected.
do $$
declare t text;
begin
 foreach t in array array['profiles','lessons','resources','grammar_materials','grammar_material_status','material_requests','daniel_questions','text_submissions','notifications','activity_log','calendar_completed_days','portal_history_checkpoints','student_retrospectives','word_of_day','word_of_day_answers','portal_groups','admin_calendar_states','portal_group_history_checkpoints','portal_lesson_plans'] loop
  execute format('drop policy if exists portal_require_password_change on public.%I',t);
  execute format('create policy portal_require_password_change on public.%I as restrictive for all to authenticated using ((select auth.jwt()->''app_metadata''->>''portal_password_change_required'') is distinct from ''true'') with check ((select auth.jwt()->''app_metadata''->>''portal_password_change_required'') is distinct from ''true'')',t);
 end loop;
end $$;
drop policy if exists portal_require_password_change on storage.objects;
create policy portal_require_password_change on storage.objects as restrictive for all to authenticated
 using (bucket_id not in ('materiais','avatars','welcome-assets','lesson-planning') or (select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true')
 with check (bucket_id not in ('materiais','avatars','welcome-assets','lesson-planning') or (select auth.jwt()->'app_metadata'->>'portal_password_change_required') is distinct from 'true');
commit;

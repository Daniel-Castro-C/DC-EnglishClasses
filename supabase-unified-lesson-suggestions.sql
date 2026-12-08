-- Additive migration for unified lesson suggestions; old rows and storage paths stay intact.
begin;
alter table public.material_requests
  add column if not exists topic text,
  add column if not exists date_preference text not null default 'none',
  add column if not exists status text not null default 'pending';
alter table public.material_requests
  add constraint material_requests_topic_length check (topic is null or char_length(btrim(topic)) between 1 and 500),
  add constraint material_requests_preference_valid check (date_preference in ('none','next','specific')),
  add constraint material_requests_status_valid check (status in ('pending','covered'));
-- Older production clients can continue sending requested_date without date_preference.
create or replace function public.portal_material_request_preference() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.requested_date is not null and new.date_preference='none' then new.date_preference:='specific'; end if;
  if (new.date_preference='specific') is distinct from (new.requested_date is not null) then
    raise exception 'Invalid lesson date preference';
  end if;
  return new;
end;
$$;
create trigger portal_material_request_preference before insert or update of requested_date,date_preference on public.material_requests for each row execute function public.portal_material_request_preference();
-- Keep existing owner/admin select and teacher delete policies and password restrictions.
revoke insert,update on public.material_requests from authenticated,anon;
grant insert(student_id,requested_date,notes,external_link,file_path,file_name,topic,date_preference) on public.material_requests to authenticated;
grant update(status) on public.material_requests to authenticated;
create policy material_requests_teacher_status on public.material_requests for update to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy material_requests_insert on public.material_requests to authenticated with check (student_id=(select auth.uid()) and status='pending');
update public.material_requests set date_preference='specific' where requested_date is not null and date_preference='none';
commit;

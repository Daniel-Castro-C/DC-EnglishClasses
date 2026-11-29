-- Preserve existing lesson/material IDs and validate replacement links consistently.
create or replace function public.portal_calendar_save_registered_statuses(
 p_group uuid,p_student uuid,p_schedule jsonb,p_changes jsonb,p_metadata jsonb,p_moves jsonb,p_deletions jsonb
) returns bigint language plpgsql security invoker set search_path='' as $$
declare item jsonb; c jsonb; lesson record; ids uuid[]; expected uuid[]; members uuid[]; day date; event jsonb; original text; target text; revision bigint;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Access denied'; end if;
 if (p_group is null)=(p_student is null) or jsonb_typeof(p_changes) is distinct from 'array'
  or jsonb_typeof(p_metadata) is distinct from 'array' or jsonb_array_length(p_metadata)=0
  or jsonb_typeof(p_moves) is distinct from 'array' or jsonb_typeof(p_deletions) is distinct from 'array' then raise exception 'Invalid status request'; end if;
 lock table public.lessons in share row exclusive mode;
 if p_group is not null then select g.members into strict members from public.portal_groups g where g.id=p_group for update;
 else members:=array[p_student]; end if;
 if jsonb_array_length(p_changes)<>cardinality(members)
  or (select count(distinct x->>'id') from jsonb_array_elements(p_changes) x)<>cardinality(members)
  or exists(select 1 from jsonb_array_elements(p_changes) x where not coalesce((x->>'id')::uuid=any(members),false)) then raise exception 'Invalid members'; end if;
 for item in select value from jsonb_array_elements(p_metadata) loop
  day:=(item->>'date')::date;
  if day is null or jsonb_typeof(item->'ids') is distinct from 'array' then raise exception 'Invalid lesson'; end if;
  select array_agg(value::uuid) into ids from jsonb_array_elements_text(item->'ids');
  if item->>'attendance'='true' and p_group is null then
   select array_agg(l.id) into expected from public.lessons l join public.portal_groups g on g.id=l.group_id
   where l.student_id=p_student and l.lesson_date=day and p_student=any(g.members);
   if cardinality(expected) is distinct from 1 then raise exception 'Ambiguous attendance'; end if;
  else expected:=public.portal_calendar_lesson_ids(p_group,p_student,day); end if;
  if ids is null or expected is null or cardinality(ids)<>cardinality(expected) or not (ids <@ expected and expected <@ ids) then raise exception 'Lesson changed; refresh'; end if;
  if exists(select 1 from public.lessons l where l.student_id=any(members) and l.lesson_date=day and not l.id=any(ids)) then raise exception 'Conflicting lesson'; end if;
  for lesson in select l.id,l.student_id,l.group_id from public.lessons l where l.id=any(ids) loop
   select x into strict c from jsonb_array_elements(p_changes) x where x->>'id'=lesson.student_id::text;
   event:=c->'payload'->'events'->day::text;
   if event->>'status' is null or event->>'status' not in ('planned','done','absent','owed','teacher','holiday','break','vacation','rescheduled') or event->>'skip'='true' then raise exception 'Invalid status'; end if;
   if item->>'attendance'='true' and (event->>'group_id' is distinct from lesson.group_id::text or event->>'status' not in ('planned','done','absent','owed')) then raise exception 'Invalid individual attendance'; end if;
   if p_group is not null and (event->>'group_id' is distinct from p_group::text or event->>'group_status' is distinct from p_schedule->'calendar_events'->day::text->>'status') then raise exception 'Collective status mismatch'; end if;
   original:=nullif(event->>'original','');
   if original is not null then
    if event->>'status' not in ('planned','done','absent') or nullif(event->>'rescheduled_from','') is not null or original::date>=day then raise exception 'Invalid replacement'; end if;
    if exists(select 1 from jsonb_array_elements(p_changes) x where
      coalesce(x->'payload'->'events'->original->>'status','') not in ('owed','absent','teacher')
      or x->'payload'->'events'->original->>'skip'='true'
      or (p_group is not null and (x->'payload'->'events'->original->>'group_id' is distinct from p_group::text or x->'payload'->'events'->original->>'status' not in ('owed','absent') or x->'payload'->'events'->original->>'group_status'='absent' or p_schedule->'calendar_events'->original->>'status'='absent'))
      or exists(select 1 from jsonb_each(x->'payload'->'events') e where e.key<>day::text and e.value->>'original'=original and coalesce(e.value->>'skip','false')<>'true' and e.value->>'status' in ('planned','done','absent'))) then raise exception 'Replacement unavailable'; end if;
   end if;
   if event->>'status'='rescheduled' then
    target:=nullif(event->>'rescheduled_to','');
    if target is null or target::date=day or c->'payload'->'events'->target->>'rescheduled_from' is distinct from day::text or c->'payload'->'events'->target->>'status' is distinct from 'planned'
     or exists(select 1 from public.lessons l where l.student_id=any(members) and l.lesson_date=target::date) then raise exception 'Invalid reschedule'; end if;
   end if;
   update public.lessons set calendar_status=event->>'status' where id=lesson.id;
  end loop;
 end loop;
 if jsonb_array_length(p_moves)>0 then revision:=public.portal_calendar_save_with_moves(p_group,p_student,p_schedule,p_changes,p_moves,p_deletions);
 elsif jsonb_array_length(p_deletions)>0 then revision:=public.portal_calendar_save_with_deletions(p_group,p_student,p_schedule,p_changes,p_deletions);
 elsif p_group is not null then perform public.portal_group_calendar_save(p_group,p_schedule,p_changes);
 else c:=p_changes->0;revision:=public.save_admin_calendar(p_student::text,c->'payload',(c->>'revision')::bigint);
 end if;
 return revision;
end $$;
revoke all on function public.portal_calendar_save_registered_statuses(uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.portal_calendar_save_registered_statuses(uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb) to authenticated;


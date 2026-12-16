-- Extend existing file lifecycle protection to all four textbook editions.
-- Preserve the legacy setting and its policy for backwards compatibility.
CREATE OR REPLACE FUNCTION portal_private.file_referenced(p_bucket text, p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when p_bucket='lesson-planning' then exists(
  select 1 from public.portal_lesson_plans p where p.files @> jsonb_build_array(jsonb_build_object('path',p_path))
 ) when p_bucket='materiais' then (
  exists(select 1 from public.resources r where r.file_path=p_path)
  or exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
  or exists(select 1 from public.material_requests m where m.file_path=p_path)
  or exists(select 1 from public.text_submissions t where t.correction_file_path=p_path)
  or exists(select 1 from public.app_settings s where s.key in ('grammar_textbook','grammar_textbook_a1a2_en','grammar_textbook_a1a2_pt','grammar_textbook_b1b2_en','grammar_textbook_c1plus_en') and p_path=any(portal_private.reference_paths('app_settings',to_jsonb(s))))
 ) else true end
$function$;

CREATE OR REPLACE FUNCTION portal_private.lesson_cleanup_safe(p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select (
  ((exists(select 1 from public.resources r where r.file_path=p_path) or p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/' or p_path ~ '^turmas/[0-9a-f-]{36}/')
   and p_path !~ '^(grammar|grammar-books|comunicados)/' and p_path !~ '^[0-9a-f-]{36}/(requests|corrections)/')
  or (p_path ~ '^(grammar/|grammar-books/|[0-9a-f-]{36}/(requests|corrections|calendar)/)'
   and exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=p_path and o.created_at < now()-interval '24 hours' and o.updated_at < now()-interval '24 hours')
   and not exists(select 1 from public.resources r where r.file_path=p_path))
 )
 and not exists(select 1 from public.grammar_materials g where g.file_path=p_path or g.file_path_en=p_path)
 and not exists(select 1 from public.material_requests m where m.file_path=p_path)
 and not exists(select 1 from public.text_submissions t where t.correction_file_path=p_path)
 and not exists(select 1 from public.app_settings s where s.key in ('grammar_textbook','grammar_textbook_a1a2_en','grammar_textbook_a1a2_pt','grammar_textbook_b1b2_en','grammar_textbook_c1plus_en') and p_path=any(portal_private.reference_paths('app_settings',to_jsonb(s))));
$function$;

CREATE OR REPLACE FUNCTION portal_private.reference_paths(p_table text, p_row jsonb)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case
  when p_table='portal_lesson_plans' then array(select x->>'path' from jsonb_array_elements(coalesce(p_row->'files','[]'::jsonb)) x where x->>'path' is not null)
  when p_table='app_settings' then case when p_row->>'key' in ('grammar_textbook','grammar_textbook_a1a2_en','grammar_textbook_a1a2_pt','grammar_textbook_b1b2_en','grammar_textbook_c1plus_en') and nullif(p_row->>'value','') is not null then array[(p_row->>'value')::jsonb->>'path'] else array[]::text[] end
  else array_remove(array[p_row->>'file_path',p_row->>'file_path_en',p_row->>'correction_file_path'],null)
 end
$function$;
create policy materiais_select_grammar_textbook_editions on storage.objects
for select to authenticated
using (
 bucket_id = 'materiais'
 and name ~ '^grammar-books/[a-f0-9-]{36}[.]pdf$'
 and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
 and exists (select 1 from public.app_settings s where s.key = 'grammar_guides_locked' and s.value = 'false')
 and exists (select 1 from public.app_settings s where case
  when s.key in ('grammar_textbook_a1a2_en','grammar_textbook_a1a2_pt','grammar_textbook_b1b2_en','grammar_textbook_c1plus_en') and left(s.value,1) = '{'
  then s.value::jsonb->>'path' = objects.name else false end)
);

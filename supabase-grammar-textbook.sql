-- Additive access policy for the complete textbook, separate from grammar units.
-- Existing admin storage policies already allow upload and delete.
-- The book path lives in app_settings. Only the published version is readable
-- by authenticated students while the grammar section is unlocked.
create policy "materiais_select_grammar_textbook" on storage.objects
for select to authenticated
using (
  bucket_id = 'materiais'
  and name ~ '^grammar-books/[a-f0-9-]{36}[.]pdf$'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'student')
  and exists (select 1 from public.app_settings s where s.key = 'grammar_guides_locked' and s.value = 'false')
  and exists (select 1 from public.app_settings s where
    case when s.key = 'grammar_textbook' and left(s.value,1) = '{'
      then s.value::jsonb->>'path' = objects.name else false end)
);

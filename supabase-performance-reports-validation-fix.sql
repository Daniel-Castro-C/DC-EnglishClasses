-- Permite publicar relatório de aula arquivada/dispensada quando há rascunho
-- aguardando validação (content._meta.awaiting_validation = true).
-- Sem isso, o botão "Validar relatório" da Central de pendências abre o editor,
-- mas a publicação é barrada pela política reports_insert/reports_update.
-- Aplicar uma vez no SQL Editor do Supabase.

drop policy if exists reports_insert on public.performance_reports;
create policy reports_insert on public.performance_reports for insert to authenticated with check (
 public.is_admin() and exists(select 1 from public.lessons l where l.id=lesson_id and ((l.archived_year is null and coalesce(l.calendar_status,'done')='done') or exists(select 1 from public.performance_report_drafts d where d.lesson_id=l.id and coalesce((d.content->'_meta'->>'awaiting_validation')::boolean,false)))
 and (l.student_id=(select auth.uid()) or exists(select 1 from public.app_settings s where s.key='portal_visual_identity' and s.value='2027')))
);

drop policy if exists reports_update on public.performance_reports;
create policy reports_update on public.performance_reports for update to authenticated using (public.is_admin()) with check (
 public.is_admin() and exists(select 1 from public.lessons l where l.id=lesson_id and ((l.archived_year is null and coalesce(l.calendar_status,'done')='done') or exists(select 1 from public.performance_report_drafts d where d.lesson_id=l.id and coalesce((d.content->'_meta'->>'awaiting_validation')::boolean,false)))
 and (l.student_id=(select auth.uid()) or exists(select 1 from public.app_settings s where s.key='portal_visual_identity' and s.value='2027')))
);

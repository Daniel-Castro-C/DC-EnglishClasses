-- Permit one additional public demonstration PDF without changing existing records.
begin;
alter table public.landing_demo_assets
  drop constraint landing_demo_assets_asset_key_check,
  add constraint landing_demo_assets_asset_key_check
    check (asset_key in ('feedback_slides','productivity_slides','feedback_report','productivity_report','teamwork_correction','music_slides','music_report','grammar_guide')),
  drop constraint landing_demo_assets_file_path_check,
  add constraint landing_demo_assets_file_path_check
    check (file_path ~ '^(feedback_slides|productivity_slides|feedback_report|productivity_report|teamwork_correction|music_slides|music_report|grammar_guide)/[a-f0-9]{32}[.]pdf$'
      and ((asset_key='grammar_guide') = (file_path like 'grammar_guide/%')));
alter policy landing_demo_materials_insert on storage.objects
  with check (
    bucket_id='landing-demo-materials'
    and name ~ '^(feedback_slides|productivity_slides|feedback_report|productivity_report|teamwork_correction|music_slides|music_report|grammar_guide)/[a-f0-9]{32}[.]pdf$'
    and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
  );
commit;

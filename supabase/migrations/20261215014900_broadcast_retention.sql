-- Attachment retention: protect legacy 30-day links, use 20 days for new uploads.
-- Only the Storage API removes objects; SQL only selects candidates.
begin;
create extension if not exists pg_net;
do $$
begin
 if not exists(select 1 from vault.secrets where name='portal_broadcast_cleanup_token') then
  perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'portal_broadcast_cleanup_token');
 end if;
end $$;

create or replace function portal_private.expired_broadcast_attachments()
returns table(path text) language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o
 where o.bucket_id='materiais'
 and (o.name like 'comunicados/v20/%' or o.name ~ '^comunicados/[0-9]+_[^/]+$')
 and greatest(o.created_at,o.updated_at) <
  now() - case when o.name like 'comunicados/v20/%' then interval '20 days 1 hour' else interval '31 days' end
 and not portal_private.file_referenced('materiais',o.name)
 order by o.created_at,o.name limit 100;
$$;
revoke all on function portal_private.expired_broadcast_attachments() from public,anon,authenticated;
-- Only service_role can invoke the public entrypoint; the separate scheduler
-- token is checked before returning any paths. No caller-chosen paths or dates.
create or replace function public.portal_broadcast_cleanup_candidates(p_token text)
returns table(path text) language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' or p_token is null or not exists(
  select 1 from vault.decrypted_secrets where name='portal_broadcast_cleanup_token' and decrypted_secret=p_token
 ) then raise exception 'Acesso negado' using errcode='42501'; end if;
 return query select c.path from portal_private.expired_broadcast_attachments() c;
end $$;
revoke all on function public.portal_broadcast_cleanup_candidates(text) from public,anon,authenticated;
grant execute on function public.portal_broadcast_cleanup_candidates(text) to service_role;

-- Database-level protection for communications even on privileged Storage API
-- requests, in addition to the existing cross-module reference guard.
create or replace function portal_private.guard_broadcast_retention()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.bucket_id='materiais' and old.name like 'comunicados/%' then
  if tg_op='UPDATE' and new.bucket_id=old.bucket_id and new.name=old.name then return new; end if;
  if greatest(old.created_at,old.updated_at) >= now() -
   (case when old.name like 'comunicados/v20/%' then interval '20 days 1 hour' else interval '31 days' end)
  then raise exception 'Anexo de comunicado ainda está dentro do prazo de proteção' using errcode='23503'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function portal_private.guard_broadcast_retention() from public,anon,authenticated;
drop trigger if exists portal_guard_broadcast_retention on storage.objects;
create trigger portal_guard_broadcast_retention before delete or update of name,bucket_id on storage.objects
 for each row execute function portal_private.guard_broadcast_retention();

create or replace function portal_private.schedule_broadcast_cleanup(p_dry_run boolean default false)
returns bigint language sql security definer set search_path='' as $$
 select net.http_post(
  url:='https://dgwbjgngewymzgedlzix.supabase.co/functions/v1/cleanup-broadcast-attachments',
  headers:=jsonb_build_object('Content-Type','application/json','x-cleanup-token',
    (select decrypted_secret from vault.decrypted_secrets where name='portal_broadcast_cleanup_token' limit 1)),
  body:=jsonb_build_object('dry_run',p_dry_run),
  timeout_milliseconds:=30000);
$$;
revoke all on function portal_private.schedule_broadcast_cleanup(boolean) from public,anon,authenticated,service_role;
-- 06:30 Brasília; once daily and retry next day if an API operation fails.
select cron.schedule('portal-broadcast-attachment-cleanup','30 9 * * *','select portal_private.schedule_broadcast_cleanup(false);');
commit;

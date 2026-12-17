-- Additive infrastructure; release remains locked until a separately approved migration.
create table public.library_commercial_settings (
 id integer primary key check(id=1),
 prices integer[] not null check(array_ndims(prices)=1 and array_lower(prices,1)=1 and cardinality(prices)=6 and array_position(prices,null) is null and 0 < all(prices) and 10000000 >= all(prices)),
 combo_pct integer not null check(combo_pct between 0 and 100),
 collection_pct integer not null check(collection_pct between 0 and 100),
 complete_pct integer not null check(complete_pct between 0 and 100),
 published boolean not null default false
);
insert into public.library_commercial_settings(id,prices,combo_pct,collection_pct,complete_pct) values (1,array[4990,1990,4990,1990,4990,1990],15,25,35);
create table public.library_commercial_offers (
 mask integer primary key check(mask between 1 and 63),
 offer_name text not null default '',
 access_group text not null default ''
);
create table public.library_commercial_checkouts (
 mask integer primary key references public.library_commercial_offers(mask),
 checkout_url text check(checkout_url is null or checkout_url ~ '^https://pay[.]kiwify[.]com[.]br/[A-Za-z0-9_-]+([?][^[:space:]]*)?$'),
 enabled boolean not null default false,
 kiwify_cents integer check(kiwify_cents between 0 and 60000000),
 check(not enabled or (checkout_url is not null and kiwify_cents is not null))
);
insert into public.library_commercial_offers(mask) select generate_series(1,63);
insert into public.library_commercial_checkouts(mask) select generate_series(1,63);
alter table public.library_commercial_settings enable row level security;
alter table public.library_commercial_offers enable row level security;
alter table public.library_commercial_checkouts enable row level security;
revoke all on public.library_commercial_settings,public.library_commercial_offers,public.library_commercial_checkouts from public,anon,authenticated;
grant select on public.library_commercial_settings to anon,authenticated;
grant update(prices,combo_pct,collection_pct,complete_pct) on public.library_commercial_settings to authenticated;
grant select on public.library_commercial_offers to authenticated;
grant update(offer_name,access_group) on public.library_commercial_offers to authenticated;
grant select on public.library_commercial_checkouts to anon,authenticated;
grant update(checkout_url,enabled,kiwify_cents) on public.library_commercial_checkouts to authenticated;
create policy library_settings_read on public.library_commercial_settings for select to anon,authenticated using(true);
create policy library_settings_admin on public.library_commercial_settings for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
create policy library_offers_admin_read on public.library_commercial_offers for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
create policy library_offers_admin_write on public.library_commercial_offers for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
create view public.library_commercial_quotes with(security_invoker=true) as
with sums as (
 select m.mask, (select sum(s.prices[i+1])::integer from generate_series(0,5) i where (m.mask & (1 << i)) <> 0) subtotal,
 greatest(case when (m.mask&3)=3 or (m.mask&12)=12 or (m.mask&48)=48 then s.combo_pct else 0 end,
 case when (m.mask&21)=21 or (m.mask&42)=42 then s.collection_pct else 0 end,
 case when m.mask=63 then s.complete_pct else 0 end) discount_pct
 from public.library_commercial_settings s cross join generate_series(1,63) m(mask)
), savings as (select *, ((subtotal::bigint*discount_pct+50)/100)::integer saving from sums)
select *,subtotal-saving total from savings;
revoke all on public.library_commercial_quotes from public,anon,authenticated;
grant select on public.library_commercial_quotes to anon,authenticated;
create policy library_checkouts_admin_read on public.library_commercial_checkouts for select to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
create policy library_checkouts_admin_write on public.library_commercial_checkouts for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
create policy library_checkouts_public_read on public.library_commercial_checkouts for select to anon,authenticated using(
 enabled and checkout_url is not null and exists(select 1 from public.library_commercial_settings where id=1 and published)
 and exists(select 1 from public.library_commercial_quotes q where q.mask=library_commercial_checkouts.mask and q.total=library_commercial_checkouts.kiwify_cents));

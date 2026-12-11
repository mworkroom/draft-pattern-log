-- Each object belongs to one account. The browser can request an atomic batch
-- for migration/import, or change one record without uploading a whole library.
do $migration$
declare
  tab text;
begin
  foreach tab in array array['sop_reviews','sop_templates','sop_categories','sop_versions','sop_preferences'] loop
    execute format('create table public.%I (
      owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
      id text not null check(length(id) between 1 and 256),
      value jsonb not null check(jsonb_typeof(value) = ''object'' and value ? ''id'' and jsonb_typeof(value->''id'') = ''string'' and value->>''id'' = id),
      primary key(owner_id,id))', tab);
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from public, anon, authenticated', tab);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tab);
    execute format('create policy own_records on public.%I for all to authenticated
      using (owner_id = (select auth.uid()) and not coalesce((select auth.jwt()->>''is_anonymous'')::boolean,false))
      with check (owner_id = (select auth.uid()) and not coalesce((select auth.jwt()->>''is_anonymous'')::boolean,false))', tab);
  end loop;
end $migration$;

alter table public.sop_templates
  add column category_id text generated always as (value->>'category') stored not null,
  add foreign key(owner_id,category_id) references public.sop_categories(owner_id,id) deferrable initially deferred;
alter table public.sop_versions
  add column template_id text generated always as (value->>'templateId') stored not null,
  add foreign key(owner_id,template_id) references public.sop_templates(owner_id,id) deferrable initially deferred;
create index sop_templates_category on public.sop_templates(owner_id,category_id);
create index sop_versions_template on public.sop_versions(owner_id,template_id);
alter table public.sop_preferences
  add column closing_id text generated always as (case when id='closing' then value->>'template' end) stored,
  add foreign key(owner_id,closing_id) references public.sop_templates(owner_id,id) deferrable initially deferred;
create index sop_preferences_closing on public.sop_preferences(owner_id,closing_id) where closing_id is not null;

create function public.sop_apply_changes(account uuid, changes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  change jsonb;
  tab text;
  prior jsonb;
  next_value jsonb;
begin
  if account is distinct from auth.uid() or account is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception 'SOP_LOGIN_REQUIRED';
  end if;
  if jsonb_typeof(changes) is distinct from 'array' then raise exception 'SOP_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 4231));
  for change in select jsonb_array_elements(changes) loop
    tab := change->>'table';
    if tab is null or tab not in ('sop_reviews','sop_templates','sop_categories','sop_versions','sop_preferences')
       or not (change ?& array['id','before','after']) then raise exception 'SOP_INVALID'; end if;
    execute format('select value from public.%I where owner_id=$1 and id=$2 for update',tab)
      into prior using account,change->>'id';
    next_value := nullif(change->'after','null'::jsonb);
    if prior is not distinct from next_value then continue; end if;
    if prior is distinct from nullif(change->'before','null'::jsonb) then raise exception 'SOP_CONFLICT'; end if;
    if next_value is null then
      execute format('delete from public.%I where owner_id=$1 and id=$2',tab) using account,change->>'id';
    elsif prior is null then
      execute format('insert into public.%I(owner_id,id,value) values($1,$2,$3)',tab) using account,change->>'id',next_value;
    else
      execute format('update public.%I set value=$3 where owner_id=$1 and id=$2',tab) using account,change->>'id',next_value;
    end if;
  end loop;
  if exists (
    select 1 from public.sop_preferences p
    join public.sop_templates t on (t.owner_id,t.id)=(p.owner_id,p.closing_id)
    join public.sop_categories c on (c.owner_id,c.id)=(t.owner_id,t.category_id)
    where p.owner_id=account and p.id='closing'
      and (c.value->>'part' is distinct from 'closing' or t.value->>'archived' is distinct from 'false')
  ) then raise exception 'SOP_INVALID_CLOSING'; end if;
end $$;
revoke all on function public.sop_apply_changes(uuid,jsonb) from public,anon;
grant execute on function public.sop_apply_changes(uuid,jsonb) to authenticated;

-- Fetch all four parts in one statement so an exported library is restorable
-- even if another tab is editing it during the download.
create function public.sop_export_library(account uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'format','sop-template-library','schemaVersion',1,
    'categories',coalesce((select jsonb_agg(value order by id) from public.sop_categories where owner_id=account),'[]'::jsonb),
    'templates',coalesce((select jsonb_agg(value order by id) from public.sop_templates where owner_id=account),'[]'::jsonb),
    'versions',coalesce((select jsonb_agg(value order by id) from public.sop_versions where owner_id=account),'[]'::jsonb),
    'closing',coalesce((select value->>'template' from public.sop_preferences where owner_id=account and id='closing'),'')
  ) where account=auth.uid() and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
$$;
revoke all on function public.sop_export_library(uuid) from public,anon;
grant execute on function public.sop_export_library(uuid) to authenticated;

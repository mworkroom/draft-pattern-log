-- Presets are individual account-owned preferences. Export them with their
-- referenced templates in the same snapshot used for the rest of the library.
create or replace function public.sop_export_library(account uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'format','sop-template-library','schemaVersion',1,
    'categories',coalesce((select jsonb_agg(value order by id) from public.sop_categories where owner_id=account),'[]'::jsonb),
    'templates',coalesce((select jsonb_agg(value order by id) from public.sop_templates where owner_id=account),'[]'::jsonb),
    'versions',coalesce((select jsonb_agg(value order by id) from public.sop_versions where owner_id=account),'[]'::jsonb),
    'closing',coalesce((select value->>'template' from public.sop_preferences where owner_id=account and id='closing'),''),
    'structureDefault',coalesce((
      select t.id from public.sop_preferences p
      join public.sop_templates t on (t.owner_id,t.id)=(p.owner_id,p.structure_id)
      join public.sop_categories c on (c.owner_id,c.id)=(t.owner_id,t.category_id)
      where p.owner_id=account and p.id='structure' and c.value->>'part'='structure' and t.value->>'archived'='false'
    ),''),
    'problemPresets',coalesce((
      select jsonb_agg(value order by id) from public.sop_preferences
      where owner_id=account and id like 'problem-preset:%'
    ),'[]'::jsonb)
  ) where account=auth.uid() and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
$$;

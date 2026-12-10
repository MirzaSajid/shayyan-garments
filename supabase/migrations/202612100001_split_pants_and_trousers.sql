-- Split the combined pants/trousers category into separate Pants and Trousers categories.

insert into public.store_categories (name, items)
values
  ('Pants', array['Baggy Pants','Cargo Pants','Wide-Leg Pants','Straight-Fit Pants','Slim-Fit Pants','Relaxed-Fit Pants','Jogger Pants','Parachute Pants','Chino Pants','Track Pants','Denim Pants','Linen Pants','Palazzo Pants']::text[]),
  ('Trousers', array['Baggy Trousers','Wide-Leg Trousers','Straight-Fit Trousers','Slim-Fit Trousers','Relaxed-Fit Trousers','Cargo Trousers','Chino Trousers','Formal Trousers','Palazzo Trousers','Pleated Trousers','Tapered Trousers','Striped Trousers']::text[])
on conflict ((lower(name))) do nothing;

update public.store_categories as trousers
set items = (
  select coalesce(array_agg(merged.item order by merged.position), '{}'::text[])
  from (
    select combined.item, min(combined.position) as position
    from unnest(trousers.items || coalesce((
      select legacy.items
      from public.store_categories legacy
      where lower(trim(legacy.name)) = 'pants & trousers'
    ), '{}'::text[])) with ordinality as combined(item, position)
    where lower(trim(combined.item)) like '%trouser%'
       or lower(trim(combined.item)) like '%formal%'
       or lower(trim(combined.item)) like '%pleated%'
       or lower(trim(combined.item)) like '%tapered%'
       or lower(trim(combined.item)) like '%striped%'
    group by lower(trim(combined.item)), combined.item
  ) merged
),
updated_at = now()
where lower(trim(trousers.name)) = 'trousers';

update public.store_categories as pants
set items = (
  select coalesce(array_agg(merged.item order by merged.position), '{}'::text[])
  from (
    select combined.item, min(combined.position) as position
    from unnest(pants.items || coalesce((
      select legacy.items
      from public.store_categories legacy
      where lower(trim(legacy.name)) = 'pants & trousers'
    ), '{}'::text[])) with ordinality as combined(item, position)
    where lower(trim(combined.item)) not like '%trouser%'
      and lower(trim(combined.item)) not like '%formal%'
      and lower(trim(combined.item)) not like '%pleated%'
      and lower(trim(combined.item)) not like '%tapered%'
      and lower(trim(combined.item)) not like '%striped%'
    group by lower(trim(combined.item)), combined.item
  ) merged
),
updated_at = now()
where lower(trim(pants.name)) = 'pants';

update public.products as product
set main_category = case
  when lower(trim(coalesce(product.subcategory, product.category, ''))) like '%trouser%'
    or lower(trim(coalesce(product.subcategory, product.category, ''))) like '%formal%'
    or lower(trim(coalesce(product.subcategory, product.category, ''))) like '%pleated%'
    or lower(trim(coalesce(product.subcategory, product.category, ''))) like '%tapered%'
    or lower(trim(coalesce(product.subcategory, product.category, ''))) like '%striped%'
    then 'Trousers'
  else 'Pants'
end,
subcategory = coalesce(nullif(product.subcategory, ''), product.category)
where lower(trim(product.main_category)) in ('pants & trousers', 'pants', 'trousers');

delete from public.store_categories
where lower(trim(name)) = 'pants & trousers';

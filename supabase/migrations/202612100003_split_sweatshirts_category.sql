-- Split Hoodies & Sweatshirts into separate Hoodies and Sweatshirts categories.

insert into public.store_categories (name, items)
select 'Hoodies',
  array['Pullover Hoodies','Zip-Up Hoodies','Oversized Hoodies','Graphic Hoodies','Plain Hoodies','Fleece Hoodies']::text[]
where not exists (
  select 1 from public.store_categories where lower(trim(name)) = 'hoodies'
);

insert into public.store_categories (name, items)
select 'Sweatshirts',
  array['Crewneck Sweatshirts','Printed Sweatshirts','Oversized Sweatshirts','Plain Sweatshirts','Graphic Sweatshirts','Fleece Sweatshirts','Zip-Up Sweatshirts']::text[]
where not exists (
  select 1 from public.store_categories where lower(trim(name)) = 'sweatshirts'
);

update public.store_categories as hoodies
set items = array[
  'Pullover Hoodies','Zip-Up Hoodies','Oversized Hoodies','Graphic Hoodies','Plain Hoodies','Fleece Hoodies'
]::text[],
updated_at = now()
where lower(trim(hoodies.name)) = 'hoodies';

update public.store_categories as sweatshirts
set items = array[
  'Crewneck Sweatshirts','Printed Sweatshirts','Oversized Sweatshirts','Plain Sweatshirts','Graphic Sweatshirts','Fleece Sweatshirts','Zip-Up Sweatshirts'
]::text[],
updated_at = now()
where lower(trim(sweatshirts.name)) = 'sweatshirts';

update public.store_categories
set items = array(
  select item
  from unnest(items) as item
  where lower(trim(item)) not like '%sweatshirt%'
)
where lower(trim(name)) = 'sweaters & knitwear';

update public.products as product
set main_category = 'Sweatshirts',
    subcategory = coalesce(nullif(product.subcategory, ''), product.category)
where lower(trim(coalesce(product.subcategory, product.category, ''))) like '%sweatshirt%'
   or lower(trim(product.main_category)) in ('hoodies & sweatshirts', 'sweatshirts');

update public.products as product
set main_category = 'Hoodies',
    subcategory = coalesce(nullif(product.subcategory, ''), product.category)
where lower(trim(coalesce(product.subcategory, product.category, ''))) like '%hoodie%'
  and lower(trim(product.main_category)) = 'hoodies & sweatshirts';

delete from public.store_categories
where lower(trim(name)) = 'hoodies & sweatshirts';

-- Run once in an existing project to add the product/category management fields.
alter table public.products
  add column if not exists main_category text,
  add column if not exists subcategory text,
  add column if not exists product_type text not null default '',
  add column if not exists description text not null default '',
  add column if not exists sku text,
  add column if not exists sale_price numeric(12, 2),
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists fabric_type text not null default '',
  add column if not exists fit_type text not null default '',
  add column if not exists featured boolean not null default false,
  add column if not exists new_arrival boolean not null default false,
  add column if not exists best_seller boolean not null default false;

alter table public.products
  drop constraint if exists products_sale_price_check,
  add constraint products_sale_price_check
    check (sale_price is null or (sale_price >= 0 and sale_price < price)),
  drop constraint if exists products_images_check,
  add constraint products_images_check
    check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 5);

create unique index if not exists products_sku_lower_idx
  on public.products (lower(sku))
  where sku is not null and length(trim(sku)) > 0;

update public.products
set images = jsonb_build_array(jsonb_build_object('url', image_url, 'color', null))
where image_url is not null
  and images = '[]'::jsonb;

with categories(name, items) as (
  values
    ('Shirts', array['Casual Shirts', 'Polo Shirts', 'Formal Shirts', 'Dress Shirts', 'Oxford Shirts', 'Denim Shirts', 'Linen Shirts', 'Printed Shirts', 'Oversized Shirts', 'China Collar Shirts']::text[]),
    ('Hoodies', array['Pullover Hoodies', 'Zip-Up Hoodies', 'Oversized Hoodies', 'Graphic Hoodies', 'Plain Hoodies', 'Fleece Hoodies']::text[]),
    ('Sweatshirts', array['Crewneck Sweatshirts', 'Printed Sweatshirts', 'Oversized Sweatshirts', 'Plain Sweatshirts', 'Graphic Sweatshirts', 'Fleece Sweatshirts', 'Zip-Up Sweatshirts']::text[]),
    ('Pants', array['Baggy Pants', 'Cargo Pants', 'Wide-Leg Pants', 'Straight-Fit Pants', 'Slim-Fit Pants', 'Relaxed-Fit Pants', 'Jogger Pants', 'Parachute Pants', 'Chino Pants', 'Track Pants', 'Denim Pants', 'Linen Pants', 'Palazzo Pants']::text[]),
    ('Trousers', array['Baggy Trousers', 'Wide-Leg Trousers', 'Straight-Fit Trousers', 'Slim-Fit Trousers', 'Relaxed-Fit Trousers', 'Cargo Trousers', 'Chino Trousers', 'Formal Trousers', 'Palazzo Trousers', 'Pleated Trousers', 'Tapered Trousers', 'Striped Trousers']::text[]),
    ('Jeans', array['Baggy Jeans', 'Wide-Leg Jeans', 'Straight-Fit Jeans', 'Slim-Fit Jeans', 'Skinny Jeans', 'Relaxed-Fit Jeans', 'Ripped Jeans', 'Washed Jeans', 'Cargo Jeans', 'Flared Jeans']::text[]),
    ('Jackets', array['Denim Jackets', 'Bomber Jackets', 'Leather Jackets', 'Varsity Jackets', 'Puffer Jackets', 'Windbreaker Jackets', 'Biker Jackets', 'Oversized Jackets', 'Utility Jackets']::text[]),
    ('T-Shirts', array['Basic T-Shirts', 'Oversized T-Shirts', 'Graphic T-Shirts', 'Printed T-Shirts', 'Plain T-Shirts', 'Polo T-Shirts', 'Drop Shoulder T-Shirts', 'Half Sleeve T-Shirts', 'Full Sleeve T-Shirts']::text[]),
    ('Shorts', array['Cargo Shorts', 'Denim Shorts', 'Cotton Shorts', 'Athletic Shorts', 'Casual Shorts', 'Bermuda Shorts', 'Sweat Shorts']::text[]),
    ('Tracksuits & Co-ords', array['Two-Piece Tracksuits', 'Hoodie & Jogger Sets', 'Sweatshirt & Trouser Sets', 'Casual Co-ord Sets', 'Summer Co-ord Sets', 'Oversized Matching Sets']::text[]),
    ('Sweaters & Knitwear', array['Crewneck Sweaters', 'V-Neck Sweaters', 'Knitted Sweaters', 'Cardigans', 'Turtleneck Sweaters', 'Sleeveless Sweaters']::text[]),
    ('Accessories', array['Caps', 'Beanies', 'Crossbody Bags', 'Backpacks', 'Wallets', 'Belts', 'Sunglasses', 'Socks']::text[])
)
insert into public.store_categories (name, items)
select categories.name, categories.items
from categories
where not exists (
  select 1
  from public.store_categories existing
  where lower(trim(existing.name)) = lower(categories.name)
);

with categories(name, items) as (
  values
    ('Shirts', array['Casual Shirts', 'Polo Shirts', 'Formal Shirts', 'Dress Shirts', 'Oxford Shirts', 'Denim Shirts', 'Linen Shirts', 'Printed Shirts', 'Oversized Shirts', 'China Collar Shirts']::text[]),
    ('Hoodies', array['Pullover Hoodies', 'Zip-Up Hoodies', 'Oversized Hoodies', 'Graphic Hoodies', 'Plain Hoodies', 'Fleece Hoodies']::text[]),
    ('Sweatshirts', array['Crewneck Sweatshirts', 'Printed Sweatshirts', 'Oversized Sweatshirts', 'Plain Sweatshirts', 'Graphic Sweatshirts', 'Fleece Sweatshirts', 'Zip-Up Sweatshirts']::text[]),
    ('Pants', array['Baggy Pants', 'Cargo Pants', 'Wide-Leg Pants', 'Straight-Fit Pants', 'Slim-Fit Pants', 'Relaxed-Fit Pants', 'Jogger Pants', 'Parachute Pants', 'Chino Pants', 'Track Pants', 'Denim Pants', 'Linen Pants', 'Palazzo Pants']::text[]),
    ('Trousers', array['Baggy Trousers', 'Wide-Leg Trousers', 'Straight-Fit Trousers', 'Slim-Fit Trousers', 'Relaxed-Fit Trousers', 'Cargo Trousers', 'Chino Trousers', 'Formal Trousers', 'Palazzo Trousers', 'Pleated Trousers', 'Tapered Trousers', 'Striped Trousers']::text[]),
    ('Jeans', array['Baggy Jeans', 'Wide-Leg Jeans', 'Straight-Fit Jeans', 'Slim-Fit Jeans', 'Skinny Jeans', 'Relaxed-Fit Jeans', 'Ripped Jeans', 'Washed Jeans', 'Cargo Jeans', 'Flared Jeans']::text[]),
    ('Jackets', array['Denim Jackets', 'Bomber Jackets', 'Leather Jackets', 'Varsity Jackets', 'Puffer Jackets', 'Windbreaker Jackets', 'Biker Jackets', 'Oversized Jackets', 'Utility Jackets']::text[]),
    ('T-Shirts', array['Basic T-Shirts', 'Oversized T-Shirts', 'Graphic T-Shirts', 'Printed T-Shirts', 'Plain T-Shirts', 'Polo T-Shirts', 'Drop Shoulder T-Shirts', 'Half Sleeve T-Shirts', 'Full Sleeve T-Shirts']::text[]),
    ('Shorts', array['Cargo Shorts', 'Denim Shorts', 'Cotton Shorts', 'Athletic Shorts', 'Casual Shorts', 'Bermuda Shorts', 'Sweat Shorts']::text[]),
    ('Tracksuits & Co-ords', array['Two-Piece Tracksuits', 'Hoodie & Jogger Sets', 'Sweatshirt & Trouser Sets', 'Casual Co-ord Sets', 'Summer Co-ord Sets', 'Oversized Matching Sets']::text[]),
    ('Sweaters & Knitwear', array['Crewneck Sweaters', 'V-Neck Sweaters', 'Knitted Sweaters', 'Cardigans', 'Turtleneck Sweaters', 'Sleeveless Sweaters']::text[]),
    ('Accessories', array['Caps', 'Beanies', 'Crossbody Bags', 'Backpacks', 'Wallets', 'Belts', 'Sunglasses', 'Socks']::text[])
)
update public.store_categories as existing
set items = (
  select array_agg(item order by first_position)
  from (
    select min(current_item.item) as item, min(current_item.position) as first_position
    from unnest(existing.items || categories.items) with ordinality as current_item(item, position)
    group by lower(trim(current_item.item))
  ) as distinct_items
)
from categories
where lower(trim(existing.name)) = lower(categories.name);

update public.store_categories
set season = 'All-season'
where season is distinct from 'All-season';

with category_aliases(legacy_name, canonical_name) as (
  values
    ('TRACK SUITS', 'Tracksuits & Co-ords'),
    ('TROUSERS', 'Trousers')
)
update public.store_categories as canonical
set items = coalesce((
      select array_agg(merged.item order by merged.position)
      from (
        select min(category_item.item) as item, min(category_item.position) as position
        from unnest(canonical.items || legacy.items) with ordinality as category_item(item, position)
        group by lower(trim(category_item.item))
      ) as merged
    ), '{}'::text[]),
    discount_percent = greatest(canonical.discount_percent, legacy.discount_percent),
    featured = canonical.featured or legacy.featured,
    image_url = coalesce(canonical.image_url, legacy.image_url),
    updated_at = now()
from category_aliases as alias
join public.store_categories as legacy
  on lower(trim(legacy.name)) = lower(alias.legacy_name)
where lower(trim(canonical.name)) = lower(alias.canonical_name);

insert into public.store_categories (name, items)
select 'Pants', array['Baggy Pants','Cargo Pants','Wide-Leg Pants','Straight-Fit Pants','Slim-Fit Pants','Relaxed-Fit Pants','Jogger Pants','Parachute Pants','Chino Pants','Track Pants','Denim Pants','Linen Pants','Palazzo Pants']::text[]
where not exists (select 1 from public.store_categories where lower(trim(name)) = 'pants');

insert into public.store_categories (name, items)
select 'Trousers', array['Baggy Trousers','Wide-Leg Trousers','Straight-Fit Trousers','Slim-Fit Trousers','Relaxed-Fit Trousers','Cargo Trousers','Chino Trousers','Formal Trousers','Palazzo Trousers','Pleated Trousers','Tapered Trousers','Striped Trousers']::text[]
where not exists (select 1 from public.store_categories where lower(trim(name)) = 'trousers');

update public.store_categories as trousers
set items = (
  select coalesce(array_agg(item order by position), '{}'::text[])
  from (
    select combined.item, combined.position
    from unnest(trousers.items || (
      select coalesce(array(
        select item
        from unnest(legacy.items) as item
        where lower(trim(item)) like '%trouser%'
           or lower(trim(item)) like '%pleated%'
           or lower(trim(item)) like '%tapered%'
           or lower(trim(item)) like '%striped%'
           or lower(trim(item)) like '%formal%'
      ), '{}'::text[])
      from public.store_categories legacy
      where lower(trim(legacy.name)) = 'pants & trousers'
    )) with ordinality as combined(item, position)
  ) distinct_items
),
updated_at = now()
where lower(trim(trousers.name)) = 'trousers';

update public.store_categories as pants
set items = (
  select coalesce(array_agg(distinct_item.item order by distinct_item.position), '{}'::text[])
  from (
    select combined.item, combined.position
    from unnest(pants.items || (
      select coalesce(array(
        select item
        from unnest(legacy.items) as item
        where lower(trim(item)) not like '%trouser%'
          and lower(trim(item)) not like '%pleated%'
          and lower(trim(item)) not like '%tapered%'
          and lower(trim(item)) not like '%striped%'
          and lower(trim(item)) not like '%formal%'
      ), '{}'::text[])
      from public.store_categories legacy
      where lower(trim(legacy.name)) = 'pants & trousers'
    )) with ordinality as combined(item, position)
  ) distinct_items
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
where lower(trim(product.main_category)) in ('pants & trousers', 'trousers', 'pants');

delete from public.store_categories
where lower(trim(name)) in ('pants & trousers', 'trousers', 'track suits')
  and lower(trim(name)) <> 'trousers';

update public.products as product
set main_category = category.name,
    subcategory = coalesce(nullif(product.subcategory, ''), product.category),
    product_type = coalesce(nullif(product.product_type, ''), product.category)
from public.store_categories as category
where product.main_category is null
  and product.category = any(category.items);

create or replace function public.storefront_delivered_product_sales()
returns table(product_id uuid, delivered_quantity bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select order_item.product_id, sum(order_item.quantity)::bigint
  from public.order_items as order_item
  join public.orders as customer_order on customer_order.id = order_item.order_id
  where customer_order.status = 'Delivered'
    and order_item.product_id is not null
  group by order_item.product_id;
$$;

revoke all on function public.storefront_delivered_product_sales() from public, anon, authenticated;
grant execute on function public.storefront_delivered_product_sales() to service_role;

create or replace function public.create_customer_order_with_best_price(
  p_customer_id uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_alternate_phone text,
  p_address text,
  p_area text,
  p_city text,
  p_province text,
  p_postal_code text,
  p_landmark text,
  p_notes text,
  p_advance_payment_method text,
  p_items jsonb,
  p_voucher_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  base_order jsonb;
  v_order_id uuid;
  items_subtotal numeric(12, 2);
  regular_subtotal numeric(12, 2);
  discount_amount numeric(12, 2);
  delivery_fee numeric(12, 2);
  order_total numeric(12, 2);
  calculated_advance_amount numeric(12, 2);
  selected_voucher public.customer_discount_vouchers%rowtype;
  voucher_applies boolean := false;
begin
  if nullif(pg_catalog.btrim(p_voucher_code), '') is not null then
    select voucher.*
      into selected_voucher
      from public.customer_discount_vouchers as voucher
      where voucher.customer_id = p_customer_id
        and voucher.voucher_code = pg_catalog.upper(pg_catalog.btrim(p_voucher_code))
        and voucher.redeemed_at is null
        and voucher.expires_at > pg_catalog.now()
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'This voucher is invalid, expired, already used, or belongs to another account.';
    end if;
  end if;

  base_order := public.create_customer_order_with_voucher(
    p_customer_id,
    p_name,
    p_email,
    p_phone,
    p_alternate_phone,
    p_address,
    p_area,
    p_city,
    p_province,
    p_postal_code,
    p_landmark,
    p_notes,
    p_advance_payment_method,
    p_items,
    null
  );
  v_order_id := (base_order ->> 'id')::uuid;
  if v_order_id is null then
    raise exception using errcode = 'P0001', message = 'The order total could not be calculated.';
  end if;

  select coalesce(sum(product.price * order_item.quantity), 0)
    into regular_subtotal
    from public.order_items as order_item
    join public.products as product on product.id = order_item.product_id
    where order_item.order_id = v_order_id;

  if selected_voucher.id is not null then
    select exists (
      select 1
      from public.order_items as order_item
      join public.products as product on product.id = order_item.product_id
      where order_item.order_id = v_order_id
        and round(product.price * (100 - selected_voucher.discount_percent) / 100, 2)
          < least(
            coalesce(product.sale_price, product.price),
            round(product.price * (
              100 - greatest(
                coalesce(product.discount_percent, 0),
                coalesce((
                  select category.discount_percent
                  from public.store_categories as category
                  where product.category = any(category.items)
                  order by category.sort_order, category.created_at
                  limit 1
                ), 0)
              )
            ) / 100, 2)
          )
    ) into voucher_applies;

    if not voucher_applies then
      raise exception using errcode = 'P0001', message = 'This voucher would not improve the discounts on your current items. Save it for another order.';
    end if;
  end if;

  update public.order_items as order_item
    set unit_price = least(
      coalesce(product.sale_price, product.price),
      round(product.price * (
        100 - greatest(
          coalesce(product.discount_percent, 0),
          coalesce((
            select category.discount_percent
            from public.store_categories as category
            where product.category = any(category.items)
            order by category.sort_order, category.created_at
            limit 1
          ), 0),
          case when voucher_applies then selected_voucher.discount_percent else 0 end
        )
      ) / 100, 2)
    )
    from public.products as product
    where order_item.order_id = v_order_id
      and order_item.product_id = product.id;

  select coalesce(sum(order_item.quantity * order_item.unit_price), 0)
    into items_subtotal
    from public.order_items as order_item
    where order_item.order_id = v_order_id;

  discount_amount := greatest(regular_subtotal - items_subtotal, 0);
  delivery_fee := case when items_subtotal >= 5000 then 0 else 399 end;
  order_total := items_subtotal + delivery_fee;
  calculated_advance_amount := round(order_total / 2, 2);

  update public.orders
    set total = order_total,
        advance_amount = calculated_advance_amount
    where id = v_order_id
      and customer_id = p_customer_id
      and payment_status = 'Pending verification';

  if not found then
    raise exception using errcode = 'P0001', message = 'The order could not be updated with its final prices.';
  end if;

  if selected_voucher.id is not null then
    update public.customer_discount_vouchers
      set redeemed_at = pg_catalog.now(),
          redeemed_order_id = v_order_id
      where id = selected_voucher.id
        and redeemed_at is null
        and expires_at > pg_catalog.now();

    if not found then
      raise exception using errcode = 'P0001', message = 'The voucher could not be redeemed. Please refresh checkout and try again.';
    end if;
  end if;

  return base_order || pg_catalog.jsonb_build_object(
    'items_subtotal', items_subtotal,
    'discount_amount', discount_amount,
    'discount_code', case when voucher_applies then selected_voucher.voucher_code else null end,
    'delivery_fee', delivery_fee,
    'total', order_total,
    'advance_amount', calculated_advance_amount
  );
end;
$$;

revoke all on function public.create_customer_order_with_best_price(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_customer_order_with_best_price(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) to service_role;

-- Consolidated fresh-project setup. Apply once to a new Supabase project.

-- Source: 202612030001_initial_crm_schema.sql
create extension if not exists pgcrypto;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price numeric(12, 2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('SG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  customer_id uuid not null references public.customers(id),
  total numeric(12, 2) not null check (total >= 0),
  status text not null default 'New' check (status in ('New', 'Processing', 'Dispatched', 'Out for delivery', 'Delivered', 'Cancelled')),
  payment_method text not null default 'Cash on delivery',
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0)
);

create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_customer_id_idx on public.orders(customer_id);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists products_category_idx on public.products(category);

alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on public.customers, public.products, public.orders, public.order_items to service_role;

create or replace function public.admin_overview()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'revenue',
      coalesce((select sum(total) from public.orders where created_at >= now() - interval '30 days' and status <> 'Cancelled'), 0),
    'ordersCount',
      (select count(*) from public.orders),
    'customersCount',
      (select count(*) from public.customers),
    'productsCount',
      (select count(*) from public.products),
    'productsSold',
      coalesce((select sum(quantity) from public.order_items), 0),
    'revenueByDay',
      coalesce((
        select jsonb_agg(jsonb_build_object('date', daily.day::date, 'total', coalesce(daily.total, 0)) order by daily.day)
        from (
          select days.day, sum(orders.total) as total
          from generate_series(current_date - 29, current_date, interval '1 day') as days(day)
          left join public.orders as orders
            on orders.created_at::date = days.day::date
            and orders.status <> 'Cancelled'
          group by days.day
        ) as daily
      ), '[]'::jsonb),
    'recentOrders',
      coalesce((
        select jsonb_agg(to_jsonb(recent) order by recent.created_at desc)
        from (
          select
            orders.id,
            orders.order_number,
            orders.total,
            orders.status,
            orders.payment_method,
            orders.created_at,
            jsonb_build_object('name', customers.name, 'phone', customers.phone) as customers,
            coalesce((
              select jsonb_agg(jsonb_build_object('product_name', items.product_name, 'quantity', items.quantity))
              from public.order_items as items
              where items.order_id = orders.id
            ), '[]'::jsonb) as order_items
          from public.orders as orders
          left join public.customers as customers on customers.id = orders.customer_id
          order by orders.created_at desc
          limit 10
        ) as recent
      ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_overview() from public, anon, authenticated;
grant execute on function public.admin_overview() to service_role;


-- Source: 202612030002_customer_auth_profiles.sql
alter table public.customers
  alter column phone drop not null;

create or replace function public.handle_new_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customers (id, name, email, phone)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Customer'
    ),
    new.email,
    null
  )
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email;

  return new;
end;
$$;

revoke all on function public.handle_new_customer() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_customer();


-- Source: 202612030003_authenticated_checkout.sql
alter table public.customers
  alter column phone drop not null;

alter table public.orders
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists notes text;

create or replace function public.create_customer_order(
  p_customer_id uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_address text,
  p_city text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
  selected_product public.products%rowtype;
  order_id uuid;
  order_number text;
  order_total numeric(12, 2) := 0;
begin
  if p_customer_id is null
    or nullif(trim(p_name), '') is null
    or nullif(trim(p_phone), '') is null
    or nullif(trim(p_address), '') is null
    or nullif(trim(p_city), '') is null then
    raise exception using errcode = '22023', message = 'Customer and delivery details are required.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'The cart has no items.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer)
    where submitted.product_id is null or submitted.quantity is null or submitted.quantity < 1
  ) then
    raise exception using errcode = '22023', message = 'The cart contains an invalid item.';
  end if;

  insert into public.customers (id, name, email, phone)
  values (p_customer_id, trim(p_name), p_email, trim(p_phone))
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        phone = excluded.phone;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id and product.active = true
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'A product in your cart is no longer available.';
    end if;
    if selected_product.stock < line.quantity then
      raise exception using errcode = 'P0001', message = 'Not enough stock for ' || selected_product.name || '.';
    end if;

    order_total := order_total + (selected_product.price * line.quantity);
  end loop;

  insert into public.orders as new_order (customer_id, total, status, payment_method, address, city, notes)
  values (p_customer_id, order_total, 'New', 'Cash on delivery', trim(p_address), trim(p_city), nullif(trim(p_notes), ''))
  returning new_order.id, new_order.order_number into order_id, order_number;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id;

    insert into public.order_items (order_id, product_name, quantity, unit_price)
    values (order_id, selected_product.name, line.quantity, selected_product.price);

    update public.products
      set stock = stock - line.quantity
      where id = line.product_id;
  end loop;

  return jsonb_build_object(
    'id', order_id,
    'order_number', order_number,
    'total', order_total,
    'status', 'New'
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, jsonb) to service_role;


-- Source: 202612040001_order_variants_and_delivery_details.sql
alter table public.products
  add column if not exists sizes text[] not null default array['S', 'M', 'L', 'XL', 'XXL']::text[],
  add column if not exists colors text[] not null default array['Black', 'White', 'Navy', 'Grey']::text[];

alter table public.order_items
  add column if not exists selected_size text,
  add column if not exists selected_color text;

alter table public.orders
  add column if not exists alternate_phone text,
  add column if not exists area text,
  add column if not exists province text,
  add column if not exists postal_code text,
  add column if not exists landmark text;

drop function if exists public.create_customer_order(uuid, text, text, text, text, text, text, jsonb);
drop function if exists public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb);

create function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
  selected_product public.products%rowtype;
  order_id uuid;
  order_number text;
  order_total numeric(12, 2) := 0;
begin
  if p_customer_id is null
    or nullif(trim(p_name), '') is null
    or nullif(trim(p_phone), '') is null
    or nullif(trim(p_address), '') is null
    or nullif(trim(p_city), '') is null
    or nullif(trim(p_province), '') is null then
    raise exception using errcode = '22023', message = 'Customer and required delivery details are missing.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'The cart has no items.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    where submitted.product_id is null
      or submitted.quantity is null
      or submitted.quantity < 1
      or nullif(trim(submitted.item_size), '') is null
      or nullif(trim(submitted.item_color), '') is null
  ) then
    raise exception using errcode = '22023', message = 'Choose a valid size and color for every item.';
  end if;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id and product.active = true
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'A product in your cart is no longer available.';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
      where submitted.product_id = line.product_id
        and (
          not (submitted.item_size = any(selected_product.sizes))
          or not (submitted.item_color = any(selected_product.colors))
        )
    ) then
      raise exception using errcode = 'P0001', message = 'A selected size or color is no longer available. Review your cart.';
    end if;
    if selected_product.stock < line.quantity then
      raise exception using errcode = 'P0001', message = 'Not enough stock for ' || selected_product.name || '.';
    end if;

    order_total := order_total + (selected_product.price * line.quantity);
  end loop;

  insert into public.customers (id, name, email, phone)
  values (p_customer_id, trim(p_name), p_email, trim(p_phone))
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        phone = excluded.phone;

  insert into public.orders as new_order (
    customer_id, total, status, payment_method, address, area, city, province,
    postal_code, landmark, alternate_phone, notes
  )
  values (
    p_customer_id, order_total, 'New', 'Cash on delivery', trim(p_address),
    nullif(trim(p_area), ''), trim(p_city), trim(p_province),
    nullif(trim(p_postal_code), ''), nullif(trim(p_landmark), ''),
    nullif(trim(p_alternate_phone), ''), nullif(trim(p_notes), '')
  )
  returning new_order.id, new_order.order_number into order_id, order_number;

  for line in
    select submitted.product_id, submitted.item_size, submitted.item_color, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id, submitted.item_size, submitted.item_color
    order by submitted.product_id, submitted.item_size, submitted.item_color
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id;

    insert into public.order_items (order_id, product_name, quantity, unit_price, selected_size, selected_color)
    values (order_id, selected_product.name, line.quantity, selected_product.price, line.item_size, line.item_color);
  end loop;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
  loop
    update public.products
      set stock = stock - line.quantity
      where id = line.product_id;
  end loop;

  return jsonb_build_object(
    'id', order_id,
    'order_number', order_number,
    'total', order_total,
    'status', 'New'
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;

create or replace function public.admin_overview()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'revenue',
      coalesce((select sum(total) from public.orders where created_at >= now() - interval '30 days' and status <> 'Cancelled'), 0),
    'ordersCount',
      (select count(*) from public.orders),
    'customersCount',
      (select count(*) from public.customers),
    'productsCount',
      (select count(*) from public.products),
    'productsSold',
      coalesce((select sum(quantity) from public.order_items), 0),
    'revenueByDay',
      coalesce((
        select jsonb_agg(jsonb_build_object('date', daily.day::date, 'total', coalesce(daily.total, 0)) order by daily.day)
        from (
          select days.day, sum(orders.total) as total
          from generate_series(current_date - 29, current_date, interval '1 day') as days(day)
          left join public.orders as orders
            on orders.created_at::date = days.day::date
            and orders.status <> 'Cancelled'
          group by days.day
        ) as daily
      ), '[]'::jsonb),
    'recentOrders',
      coalesce((
        select jsonb_agg(to_jsonb(recent) order by recent.created_at desc)
        from (
          select
            orders.id,
            orders.order_number,
            orders.total,
            orders.status,
            orders.payment_method,
            orders.created_at,
            orders.address,
            orders.area,
            orders.city,
            orders.province,
            orders.postal_code,
            orders.landmark,
            orders.alternate_phone,
            orders.notes,
            jsonb_build_object('name', customers.name, 'phone', customers.phone) as customers,
            coalesce((
              select jsonb_agg(jsonb_build_object(
                'product_name', items.product_name,
                'quantity', items.quantity,
                'selected_size', items.selected_size,
                'selected_color', items.selected_color
              ))
              from public.order_items as items
              where items.order_id = orders.id
            ), '[]'::jsonb) as order_items
          from public.orders as orders
          left join public.customers as customers on customers.id = orders.customer_id
          order by orders.created_at desc
          limit 10
        ) as recent
      ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_overview() from public, anon, authenticated;
grant execute on function public.admin_overview() to service_role;


-- Source: 202612040002_product_image_storage.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- Source: 202612040003_collection_cover_images.sql
create table if not exists public.collection_images (
  collection_name text primary key check (
    collection_name in (
      'Pants',
      'Trousers',
      'Shirts',
      'Casual Tops',
      'Innerwear & Basics',
      'Tracksuits'
    )
  ),
  image_url text not null,
  updated_at timestamptz not null default now()
);

alter table public.collection_images enable row level security;
grant select, insert, update, delete on public.collection_images to service_role;


-- Source: 202612040004_manage_store_categories.sql
create table if not exists public.store_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  items text[] not null default '{}',
  image_url text,
  sort_order bigint generated always as identity unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists store_categories_name_lower_idx
  on public.store_categories (lower(name));

alter table public.store_categories enable row level security;
grant select, insert, update, delete on public.store_categories to service_role;

create or replace function public.assign_store_category_items(p_category_id uuid, p_items text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.store_categories%rowtype;
begin
  if p_items is null or cardinality(p_items) = 0 then
    raise exception 'Choose at least one product type to move or add.';
  end if;

  if exists (
    select 1
    from unnest(p_items) as incoming(item)
    where item is null or length(trim(item)) = 0 or length(trim(item)) > 80
  ) then
    raise exception 'Product type names must be between 1 and 80 characters.';
  end if;

  if (select count(distinct lower(trim(item))) from unnest(p_items) as incoming(item)) <> cardinality(p_items) then
    raise exception 'Product type names must be unique.';
  end if;

  select * into target
  from public.store_categories
  where id = p_category_id
  for update;

  if not found then
    raise exception 'The selected category no longer exists.';
  end if;

  update public.store_categories other_category
  set items = array(
        select current_item.item
        from unnest(other_category.items) as current_item(item)
        where not exists (
          select 1
          from unnest(p_items) as incoming(item)
          where lower(trim(incoming.item)) = lower(trim(current_item.item))
        )
      ),
      updated_at = now()
  where other_category.id <> p_category_id
    and exists (
      select 1
      from unnest(other_category.items) as current_item(item)
      where lower(trim(current_item.item)) = any(
        array(select lower(trim(incoming.item)) from unnest(p_items) as incoming(item))
      )
    );

  update public.store_categories
  set items = (
        select coalesce(array_agg(item order by first_position), '{}')
        from (
          select min(combined.item) as item, min(combined.position) as first_position
          from unnest(target.items || p_items) with ordinality as combined(item, position)
          group by lower(trim(combined.item))
        ) distinct_items
      ),
      updated_at = now()
  where id = p_category_id;
end;
$$;

create or replace function public.move_store_category_items(p_category_id uuid, p_target_category_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  source_category public.store_categories%rowtype;
  target_category public.store_categories%rowtype;
begin
  if p_category_id = p_target_category_id then
    raise exception 'Choose a different category to receive these product types.';
  end if;

  select * into source_category
  from public.store_categories
  where id = p_category_id
  for update;
  if not found then
    raise exception 'The category to remove no longer exists.';
  end if;

  select * into target_category
  from public.store_categories
  where id = p_target_category_id
  for update;
  if not found then
    raise exception 'Choose a valid category to receive these product types.';
  end if;

  update public.store_categories
  set items = (
        select coalesce(array_agg(item order by first_position), '{}')
        from (
          select min(combined.item) as item, min(combined.position) as first_position
          from unnest(target_category.items || source_category.items) with ordinality as combined(item, position)
          group by lower(trim(combined.item))
        ) distinct_items
      ),
      updated_at = now()
  where id = p_target_category_id;

  delete from public.store_categories where id = p_category_id;
end;
$$;

revoke all on function public.assign_store_category_items(uuid, text[]) from public, anon, authenticated;
revoke all on function public.move_store_category_items(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_store_category_items(uuid, text[]) to service_role;
grant execute on function public.move_store_category_items(uuid, uuid) to service_role;


-- Source: 202612040005_pants_waist_sizes.sql
update public.products
set sizes = array['28', '30', '32', '34', '36', '38', '40']::text[]
where lower(trim(category)) = 'pants';


-- Source: 202612040006_delivery_charges.sql
create or replace function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
  selected_product public.products%rowtype;
  order_id uuid;
  order_number text;
  items_subtotal numeric(12, 2) := 0;
  delivery_fee numeric(12, 2) := 0;
  order_total numeric(12, 2) := 0;
begin
  if p_customer_id is null
    or nullif(trim(p_name), '') is null
    or nullif(trim(p_phone), '') is null
    or nullif(trim(p_address), '') is null
    or nullif(trim(p_city), '') is null
    or nullif(trim(p_province), '') is null then
    raise exception using errcode = '22023', message = 'Customer and required delivery details are missing.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'The cart has no items.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    where submitted.product_id is null
      or submitted.quantity is null
      or submitted.quantity < 1
      or nullif(trim(submitted.item_size), '') is null
      or nullif(trim(submitted.item_color), '') is null
  ) then
    raise exception using errcode = '22023', message = 'Choose a valid size and color for every item.';
  end if;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id and product.active = true
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'A product in your cart is no longer available.';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
      where submitted.product_id = line.product_id
        and (
          not (submitted.item_size = any(selected_product.sizes))
          or not (submitted.item_color = any(selected_product.colors))
        )
    ) then
      raise exception using errcode = 'P0001', message = 'A selected size or color is no longer available. Review your cart.';
    end if;
    if selected_product.stock < line.quantity then
      raise exception using errcode = 'P0001', message = 'Not enough stock for ' || selected_product.name || '.';
    end if;

    items_subtotal := items_subtotal + (selected_product.price * line.quantity);
  end loop;

  delivery_fee := case when items_subtotal < 5000 then 399 else 0 end;
  order_total := items_subtotal + delivery_fee;

  insert into public.customers (id, name, email, phone)
  values (p_customer_id, trim(p_name), p_email, trim(p_phone))
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        phone = excluded.phone;

  insert into public.orders as new_order (
    customer_id, total, status, payment_method, address, area, city, province,
    postal_code, landmark, alternate_phone, notes
  )
  values (
    p_customer_id, order_total, 'New', 'Cash on delivery', trim(p_address),
    nullif(trim(p_area), ''), trim(p_city), trim(p_province),
    nullif(trim(p_postal_code), ''), nullif(trim(p_landmark), ''),
    nullif(trim(p_alternate_phone), ''), nullif(trim(p_notes), '')
  )
  returning new_order.id, new_order.order_number into order_id, order_number;

  for line in
    select submitted.product_id, submitted.item_size, submitted.item_color, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id, submitted.item_size, submitted.item_color
    order by submitted.product_id, submitted.item_size, submitted.item_color
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id;

    insert into public.order_items (order_id, product_name, quantity, unit_price, selected_size, selected_color)
    values (order_id, selected_product.name, line.quantity, selected_product.price, line.item_size, line.item_color);
  end loop;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
  loop
    update public.products
      set stock = stock - line.quantity
      where id = line.product_id;
  end loop;

  return jsonb_build_object(
    'id', order_id,
    'order_number', order_number,
    'items_subtotal', items_subtotal,
    'delivery_fee', delivery_fee,
    'total', order_total,
    'status', 'New'
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;


-- Source: 202612040007_advance_payment_verification.sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'order-payment-proofs',
  'order-payment-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

alter table public.orders
  add column if not exists advance_payment_method text,
  add column if not exists advance_amount numeric(12, 2) check (advance_amount is null or advance_amount >= 0),
  add column if not exists payment_status text,
  add column if not exists payment_proof_path text,
  add column if not exists payment_verified_at timestamptz;

update public.orders
set payment_status = 'Not required'
where payment_status is null;

alter table public.orders
  alter column payment_status set default 'Pending verification',
  alter column payment_status set not null,
  add constraint orders_payment_status_check
    check (payment_status in ('Not required', 'Pending verification', 'Verified')),
  add constraint orders_advance_payment_method_check
    check (advance_payment_method is null or advance_payment_method in ('Easypaisa', 'Meezan Bank'));

drop function if exists public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, jsonb);

create function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
  selected_product public.products%rowtype;
  order_id uuid;
  order_number text;
  items_subtotal numeric(12, 2) := 0;
  delivery_fee numeric(12, 2) := 0;
  order_total numeric(12, 2) := 0;
  advance_amount numeric(12, 2) := 0;
begin
  if p_customer_id is null
    or nullif(trim(p_name), '') is null
    or nullif(trim(p_phone), '') is null
    or nullif(trim(p_address), '') is null
    or nullif(trim(p_city), '') is null
    or nullif(trim(p_province), '') is null then
    raise exception using errcode = '22023', message = 'Customer and required delivery details are missing.';
  end if;

  if p_advance_payment_method is null or p_advance_payment_method not in ('Easypaisa', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose Easypaisa or Meezan Bank for your 50% advance payment.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'The cart has no items.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    where submitted.product_id is null
      or submitted.quantity is null
      or submitted.quantity < 1
      or nullif(trim(submitted.item_size), '') is null
      or nullif(trim(submitted.item_color), '') is null
  ) then
    raise exception using errcode = '22023', message = 'Choose a valid size and color for every item.';
  end if;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id and product.active = true
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'A product in your cart is no longer available.';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
      where submitted.product_id = line.product_id
        and (
          not (submitted.item_size = any(selected_product.sizes))
          or not (submitted.item_color = any(selected_product.colors))
        )
    ) then
      raise exception using errcode = 'P0001', message = 'A selected size or color is no longer available. Review your cart.';
    end if;
    if selected_product.stock < line.quantity then
      raise exception using errcode = 'P0001', message = 'Not enough stock for ' || selected_product.name || '.';
    end if;

    items_subtotal := items_subtotal + (selected_product.price * line.quantity);
  end loop;

  delivery_fee := case when items_subtotal < 5000 then 399 else 0 end;
  order_total := items_subtotal + delivery_fee;
  advance_amount := round(order_total / 2, 2);

  insert into public.customers (id, name, email, phone)
  values (p_customer_id, trim(p_name), p_email, trim(p_phone))
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        phone = excluded.phone;

  insert into public.orders as new_order (
    customer_id, total, status, payment_method, address, area, city, province,
    postal_code, landmark, alternate_phone, notes, advance_payment_method,
    advance_amount, payment_status
  )
  values (
    p_customer_id, order_total, 'New',
    '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
    trim(p_address), nullif(trim(p_area), ''), trim(p_city), trim(p_province),
    nullif(trim(p_postal_code), ''), nullif(trim(p_landmark), ''),
    nullif(trim(p_alternate_phone), ''), nullif(trim(p_notes), ''),
    p_advance_payment_method, advance_amount, 'Pending verification'
  )
  returning new_order.id, new_order.order_number into order_id, order_number;

  for line in
    select submitted.product_id, submitted.item_size, submitted.item_color, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id, submitted.item_size, submitted.item_color
    order by submitted.product_id, submitted.item_size, submitted.item_color
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id;

    insert into public.order_items (order_id, product_name, quantity, unit_price, selected_size, selected_color)
    values (order_id, selected_product.name, line.quantity, selected_product.price, line.item_size, line.item_color);
  end loop;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
  loop
    update public.products
      set stock = stock - line.quantity
      where id = line.product_id;
  end loop;

  return jsonb_build_object(
    'id', order_id,
    'order_number', order_number,
    'items_subtotal', items_subtotal,
    'delivery_fee', delivery_fee,
    'total', order_total,
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', advance_amount,
    'payment_status', 'Pending verification',
    'payment_proof_uploaded', false,
    'status', 'New'
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;

create or replace function public.admin_verify_order_payment(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  verified_order public.orders%rowtype;
begin
  update public.orders
    set payment_status = 'Verified',
        status = 'Processing',
        payment_verified_at = pg_catalog.now()
    where id = p_order_id
      and payment_status = 'Pending verification'
      and payment_proof_path is not null
    returning * into verified_order;

  if not found then
    if not exists (select 1 from public.orders where id = p_order_id) then
      raise exception using errcode = 'P0001', message = 'Order not found.';
    end if;
    if exists (
      select 1 from public.orders
      where id = p_order_id
        and payment_status = 'Pending verification'
        and payment_proof_path is null
    ) then
      raise exception using errcode = 'P0001', message = 'Upload the payment proof before verifying this order.';
    end if;
    raise exception using errcode = 'P0001', message = 'This order is not awaiting payment verification.';
  end if;

  return jsonb_build_object(
    'id', verified_order.id,
    'order_number', verified_order.order_number,
    'status', verified_order.status,
    'payment_status', verified_order.payment_status,
    'payment_verified_at', verified_order.payment_verified_at
  );
end;
$$;

revoke all on function public.admin_verify_order_payment(uuid) from public, anon, authenticated;
grant execute on function public.admin_verify_order_payment(uuid) to service_role;


-- Source: 202612040008_jazzcash_and_delivery_threshold.sql
alter table public.orders
  drop constraint orders_advance_payment_method_check,
  add constraint orders_advance_payment_method_check
    check (advance_payment_method is null or advance_payment_method in ('Easypaisa', 'JazzCash', 'Meezan Bank'));

alter function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb)
  rename to create_customer_order_before_jazzcash;

create function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  base_order jsonb;
  order_id uuid;
  items_subtotal numeric(12, 2);
  delivery_fee numeric(12, 2);
  order_total numeric(12, 2);
  calculated_advance_amount numeric(12, 2);
  internal_payment_method text;
begin
  if p_advance_payment_method is null or p_advance_payment_method not in ('JazzCash', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose JazzCash or Meezan Bank for your 50% advance payment.';
  end if;

  internal_payment_method := case
    when p_advance_payment_method = 'JazzCash' then 'Easypaisa'
    else p_advance_payment_method
  end;

  base_order := public.create_customer_order_before_jazzcash(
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
    internal_payment_method,
    p_items
  );

  order_id := (base_order ->> 'id')::uuid;
  items_subtotal := (base_order ->> 'items_subtotal')::numeric;
  if order_id is null or items_subtotal is null then
    raise exception using errcode = 'P0001', message = 'The order total could not be calculated.';
  end if;

  delivery_fee := case when items_subtotal >= 5000 then 0 else 399 end;
  order_total := items_subtotal + delivery_fee;
  calculated_advance_amount := round(order_total / 2, 2);

  update public.orders
    set total = order_total,
        payment_method = '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
        advance_payment_method = p_advance_payment_method,
        advance_amount = calculated_advance_amount
    where id = order_id
      and customer_id = p_customer_id
      and payment_status = 'Pending verification';

  if not found then
    raise exception using errcode = 'P0001', message = 'The order could not be updated with its payment details.';
  end if;

  return base_order || jsonb_build_object(
    'delivery_fee', delivery_fee,
    'total', order_total,
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', calculated_advance_amount
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;


-- Source: 202612040009_customer_feedback.sql
create table if not exists public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  rating smallint not null check (rating between 1 and 5),
  message text not null check (char_length(btrim(message)) between 5 and 2000),
  status text not null default 'New' check (status in ('New', 'Reviewed')),
  created_at timestamptz not null default now()
);

create index if not exists customer_feedback_created_at_idx
  on public.customer_feedback (created_at desc);

alter table public.customer_feedback enable row level security;

revoke all on table public.customer_feedback from public, anon, authenticated;
grant select, insert, update, delete on table public.customer_feedback to service_role;


-- Source: 202612040010_product_seasons.sql
alter table public.products
  add column if not exists season text not null default 'All-season';

alter table public.products
  drop constraint if exists products_season_check,
  add constraint products_season_check
    check (season in ('Winter', 'Summer', 'All-season'));


-- Source: 202612040011_jacket_product_types.sql
-- Source: 202612040012_crm_seasons.sql
alter table public.store_categories
  add column if not exists season text not null default 'All-season';

alter table public.store_categories
  drop constraint if exists store_categories_season_check,
  add constraint store_categories_season_check
    check (season in ('Winter', 'Summer', 'All-season'));

with category_seasons as (
  select
    category.id,
    case
      when category.name ilike '%winter%' then 'Winter'
      when category.name ilike '%summer%' then 'Summer'
      when count(distinct product.season) = 1
        and min(product.season) in ('Winter', 'Summer') then min(product.season)
      else 'All-season'
    end as season
  from public.store_categories as category
  left join unnest(category.items) as category_item(item) on true
  left join public.products as product on product.category = category_item.item
  group by category.id, category.name
)
update public.store_categories as category
set season = category_seasons.season
from category_seasons
where category.id = category_seasons.id;

alter table public.order_items
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists season text not null default 'All-season';

alter table public.order_items
  drop constraint if exists order_items_season_check,
  add constraint order_items_season_check
    check (season in ('Winter', 'Summer', 'All-season'));

with product_matches as (
  select
    order_item.id,
    (array_agg(product.id))[1] as product_id,
    min(product.season) as season,
    count(*) as match_count
  from public.order_items as order_item
  join public.products as product
    on lower(trim(product.name)) = lower(trim(order_item.product_name))
  where order_item.product_id is null
  group by order_item.id
)
update public.order_items as order_item
set product_id = product_matches.product_id,
    season = product_matches.season
from product_matches
where order_item.id = product_matches.id
  and product_matches.match_count = 1;

create index if not exists order_items_product_id_idx on public.order_items(product_id);
create index if not exists order_items_season_idx on public.order_items(season);

create or replace function public.set_store_category_season(
  p_category_id uuid,
  p_season text,
  p_name text default null
)
returns public.store_categories
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.store_categories%rowtype;
begin
  if p_season not in ('Winter', 'Summer', 'All-season') then
    raise exception 'Choose Winter, Summer, or All-season for this category.';
  end if;

  if p_name is not null and (length(trim(p_name)) = 0 or length(trim(p_name)) > 60) then
    raise exception 'Category names must be between 1 and 60 characters.';
  end if;

  update public.store_categories
  set season = p_season,
      name = coalesce(nullif(trim(p_name), ''), name),
      updated_at = now()
  where id = p_category_id
  returning * into target;

  if not found then
    raise exception 'The selected category no longer exists.';
  end if;

  if p_season in ('Winter', 'Summer') then
    update public.products as product
    set season = p_season
    where product.category = any(target.items)
      and product.season <> p_season;
  end if;

  return target;
end;
$$;

create or replace function public.assign_store_category_items(p_category_id uuid, p_items text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.store_categories%rowtype;
begin
  if p_items is null or cardinality(p_items) = 0 then
    raise exception 'Choose at least one product type to move or add.';
  end if;

  if exists (
    select 1
    from unnest(p_items) as incoming(item)
    where item is null or length(trim(item)) = 0 or length(trim(item)) > 80
  ) then
    raise exception 'Product type names must be between 1 and 80 characters.';
  end if;

  if (select count(distinct lower(trim(item))) from unnest(p_items) as incoming(item)) <> cardinality(p_items) then
    raise exception 'Product type names must be unique.';
  end if;

  select * into target
  from public.store_categories
  where id = p_category_id
  for update;

  if not found then
    raise exception 'The selected category no longer exists.';
  end if;

  update public.store_categories other_category
  set items = array(
        select current_item.item
        from unnest(other_category.items) as current_item(item)
        where not exists (
          select 1
          from unnest(p_items) as incoming(item)
          where lower(trim(incoming.item)) = lower(trim(current_item.item))
        )
      ),
      updated_at = now()
  where other_category.id <> p_category_id
    and exists (
      select 1
      from unnest(other_category.items) as current_item(item)
      where lower(trim(current_item.item)) = any(
        array(select lower(trim(incoming.item)) from unnest(p_items) as incoming(item))
      )
    );

  update public.store_categories
  set items = (
        select coalesce(array_agg(item order by first_position), '{}')
        from (
          select min(combined.item) as item, min(combined.position) as first_position
          from unnest(target.items || p_items) with ordinality as combined(item, position)
          group by lower(trim(combined.item))
        ) distinct_items
      ),
      updated_at = now()
  where id = p_category_id;

  if target.season in ('Winter', 'Summer') then
    update public.products as product
    set season = target.season
    where exists (
      select 1
      from unnest(p_items) as incoming(item)
      where lower(trim(product.category)) = lower(trim(incoming.item))
    )
      and product.season <> target.season;
  end if;
end;
$$;

create or replace function public.move_store_category_items(p_category_id uuid, p_target_category_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  source_category public.store_categories%rowtype;
  target_category public.store_categories%rowtype;
begin
  if p_category_id = p_target_category_id then
    raise exception 'Choose a different category to receive these product types.';
  end if;

  select * into source_category
  from public.store_categories
  where id = p_category_id
  for update;
  if not found then
    raise exception 'The category to remove no longer exists.';
  end if;

  select * into target_category
  from public.store_categories
  where id = p_target_category_id
  for update;
  if not found then
    raise exception 'Choose a valid category to receive these product types.';
  end if;

  update public.store_categories
  set items = (
        select coalesce(array_agg(item order by first_position), '{}')
        from (
          select min(combined.item) as item, min(combined.position) as first_position
          from unnest(target_category.items || source_category.items) with ordinality as combined(item, position)
          group by lower(trim(combined.item))
        ) distinct_items
      ),
      updated_at = now()
  where id = p_target_category_id;

  if target_category.season in ('Winter', 'Summer') then
    update public.products as product
    set season = target_category.season
    where exists (
      select 1
      from unnest(source_category.items) as source_item(item)
      where lower(trim(product.category)) = lower(trim(source_item.item))
    )
      and product.season <> target_category.season;
  end if;

  delete from public.store_categories where id = p_category_id;
end;
$$;

create or replace function public.create_customer_order_before_jazzcash(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
  selected_product public.products%rowtype;
  order_id uuid;
  order_number text;
  items_subtotal numeric(12, 2) := 0;
  delivery_fee numeric(12, 2) := 0;
  order_total numeric(12, 2) := 0;
  advance_amount numeric(12, 2) := 0;
begin
  if p_customer_id is null
    or nullif(trim(p_name), '') is null
    or nullif(trim(p_phone), '') is null
    or nullif(trim(p_address), '') is null
    or nullif(trim(p_city), '') is null
    or nullif(trim(p_province), '') is null then
    raise exception using errcode = '22023', message = 'Customer and required delivery details are missing.';
  end if;

  if p_advance_payment_method is null or p_advance_payment_method not in ('Easypaisa', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose Easypaisa or Meezan Bank for your 50% advance payment.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'The cart has no items.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    where submitted.product_id is null
      or submitted.quantity is null
      or submitted.quantity < 1
      or nullif(trim(submitted.item_size), '') is null
      or nullif(trim(submitted.item_color), '') is null
  ) then
    raise exception using errcode = '22023', message = 'Choose a valid size and color for every item.';
  end if;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
    order by submitted.product_id
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id and product.active = true
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'A product in your cart is no longer available.';
    end if;
    if exists (
      select 1
      from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
      where submitted.product_id = line.product_id
        and (
          not (submitted.item_size = any(selected_product.sizes))
          or not (submitted.item_color = any(selected_product.colors))
        )
    ) then
      raise exception using errcode = 'P0001', message = 'A selected size or color is no longer available. Review your cart.';
    end if;
    if selected_product.stock < line.quantity then
      raise exception using errcode = 'P0001', message = 'Not enough stock for ' || selected_product.name || '.';
    end if;

    items_subtotal := items_subtotal + (selected_product.price * line.quantity);
  end loop;

  delivery_fee := case when items_subtotal < 5000 then 399 else 0 end;
  order_total := items_subtotal + delivery_fee;
  advance_amount := round(order_total / 2, 2);

  insert into public.customers (id, name, email, phone)
  values (p_customer_id, trim(p_name), p_email, trim(p_phone))
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email,
        phone = excluded.phone;

  insert into public.orders as new_order (
    customer_id, total, status, payment_method, address, area, city, province,
    postal_code, landmark, alternate_phone, notes, advance_payment_method,
    advance_amount, payment_status
  )
  values (
    p_customer_id, order_total, 'New',
    '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
    trim(p_address), nullif(trim(p_area), ''), trim(p_city), trim(p_province),
    nullif(trim(p_postal_code), ''), nullif(trim(p_landmark), ''),
    nullif(trim(p_alternate_phone), ''), nullif(trim(p_notes), ''),
    p_advance_payment_method, advance_amount, 'Pending verification'
  )
  returning new_order.id, new_order.order_number into order_id, order_number;

  for line in
    select submitted.product_id, submitted.item_size, submitted.item_color, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id, submitted.item_size, submitted.item_color
    order by submitted.product_id, submitted.item_size, submitted.item_color
  loop
    select product.*
      into selected_product
      from public.products as product
      where product.id = line.product_id;

    insert into public.order_items (
      order_id, product_id, season, product_name, quantity, unit_price, selected_size, selected_color
    )
    values (
      order_id, selected_product.id, selected_product.season, selected_product.name,
      line.quantity, selected_product.price, line.item_size, line.item_color
    );
  end loop;

  for line in
    select submitted.product_id, sum(submitted.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as submitted(product_id uuid, quantity integer, item_size text, item_color text)
    group by submitted.product_id
  loop
    update public.products
      set stock = stock - line.quantity
      where id = line.product_id;
  end loop;

  return jsonb_build_object(
    'id', order_id,
    'order_number', order_number,
    'items_subtotal', items_subtotal,
    'delivery_fee', delivery_fee,
    'total', order_total,
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', advance_amount,
    'payment_status', 'Pending verification',
    'payment_proof_uploaded', false,
    'status', 'New'
  );
end;
$$;

revoke all on function public.create_customer_order_before_jazzcash(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order_before_jazzcash(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;

drop function if exists public.admin_overview();

create function public.admin_overview(p_season text default 'All')
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'revenue',
      case
        when p_season = 'All' then coalesce((
          select sum(orders.total)
          from public.orders as orders
          where orders.created_at >= now() - interval '30 days'
            and orders.status <> 'Cancelled'
        ), 0)
        else coalesce((
          select sum(items.quantity * items.unit_price)
          from public.orders as orders
          join public.order_items as items on items.order_id = orders.id
          where orders.created_at >= now() - interval '30 days'
            and orders.status <> 'Cancelled'
            and items.season = p_season
        ), 0)
      end,
    'ordersCount',
      case when p_season = 'All' then (select count(*) from public.orders)
        else (select count(distinct orders.id)
              from public.orders as orders
              join public.order_items as items on items.order_id = orders.id
              where items.season = p_season)
      end,
    'customersCount',
      case
        when p_season = 'All' then (select count(*) from public.customers)
        else (select count(distinct orders.customer_id)
              from public.orders as orders
              join public.order_items as items on items.order_id = orders.id
              where items.season = p_season)
      end,
    'productsCount',
      case when p_season = 'All'
        then (select count(*) from public.products)
        else (select count(*) from public.products where season = p_season)
      end,
    'productsSold',
      coalesce((select sum(items.quantity)
                from public.order_items as items
                where p_season = 'All' or items.season = p_season), 0),
    'revenueByDay',
      coalesce((
        select jsonb_agg(
          jsonb_build_object('date', days.day::date, 'total',
            case
              when p_season = 'All' then coalesce((
                select sum(orders.total)
                from public.orders as orders
                where orders.created_at::date = days.day::date
                  and orders.status <> 'Cancelled'
              ), 0)
              else coalesce((
                select sum(items.quantity * items.unit_price)
                from public.orders as orders
                join public.order_items as items on items.order_id = orders.id
                where orders.created_at::date = days.day::date
                  and orders.status <> 'Cancelled'
                  and items.season = p_season
              ), 0)
            end
          ) order by days.day
        )
        from generate_series(current_date - 29, current_date, interval '1 day') as days(day)
      ), '[]'::jsonb),
    'recentOrders',
      coalesce((
        select jsonb_agg(to_jsonb(recent) order by recent.created_at desc)
        from (
          select
            orders.id,
            orders.order_number,
            case when p_season = 'All' then orders.total
              else (select coalesce(sum(items.quantity * items.unit_price), 0)
                    from public.order_items as items
                    where items.order_id = orders.id and items.season = p_season)
            end as total,
            orders.status,
            orders.payment_method,
            orders.created_at,
            orders.address,
            orders.area,
            orders.city,
            orders.province,
            orders.postal_code,
            orders.landmark,
            orders.alternate_phone,
            orders.notes,
            jsonb_build_object('name', customers.name, 'phone', customers.phone) as customers,
            coalesce((
              select jsonb_agg(jsonb_build_object(
                'product_name', items.product_name,
                'quantity', items.quantity,
                'selected_size', items.selected_size,
                'selected_color', items.selected_color,
                'season', items.season
              ))
              from public.order_items as items
              where items.order_id = orders.id
                and (p_season = 'All' or items.season = p_season)
            ), '[]'::jsonb) as order_items
          from public.orders as orders
          left join public.customers as customers on customers.id = orders.customer_id
          where p_season = 'All'
            or exists (
              select 1
              from public.order_items as items
              where items.order_id = orders.id and items.season = p_season
            )
          order by orders.created_at desc
          limit 10
        ) as recent
      ), '[]'::jsonb)
  );
$$;

create function public.admin_customers_by_season(p_season text default 'All')
returns setof public.customers
language sql
stable
set search_path = ''
as $$
  select customer.*
  from public.customers as customer
  where p_season = 'All'
    or exists (
      select 1
      from public.orders as orders
      join public.order_items as items on items.order_id = orders.id
      where orders.customer_id = customer.id
        and items.season = p_season
    )
  order by customer.created_at desc
  limit 500;
$$;

revoke all on function public.set_store_category_season(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_store_category_season(uuid, text, text) to service_role;
revoke all on function public.assign_store_category_items(uuid, text[]) from public, anon, authenticated;
revoke all on function public.move_store_category_items(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_store_category_items(uuid, text[]) to service_role;
grant execute on function public.move_store_category_items(uuid, uuid) to service_role;
revoke all on function public.admin_overview(text) from public, anon, authenticated;
grant execute on function public.admin_overview(text) to service_role;
revoke all on function public.admin_customers_by_season(text) from public, anon, authenticated;
grant execute on function public.admin_customers_by_season(text) to service_role;


-- Source: 202612040013_category_discounts.sql
alter table public.store_categories
  add column if not exists discount_percent integer not null default 0;

alter table public.store_categories
  drop constraint if exists store_categories_discount_percent_check,
  add constraint store_categories_discount_percent_check
    check (discount_percent between 0 and 100);

create or replace function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  base_order jsonb;
  order_id uuid;
  items_subtotal numeric(12, 2);
  delivery_fee numeric(12, 2);
  order_total numeric(12, 2);
  calculated_advance_amount numeric(12, 2);
  internal_payment_method text;
begin
  if p_advance_payment_method is null or p_advance_payment_method not in ('JazzCash', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose JazzCash or Meezan Bank for your 50% advance payment.';
  end if;

  internal_payment_method := case
    when p_advance_payment_method = 'JazzCash' then 'Easypaisa'
    else p_advance_payment_method
  end;

  base_order := public.create_customer_order_before_jazzcash(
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
    internal_payment_method,
    p_items
  );

  order_id := (base_order ->> 'id')::uuid;
  items_subtotal := (base_order ->> 'items_subtotal')::numeric;
  if order_id is null or items_subtotal is null then
    raise exception using errcode = 'P0001', message = 'The order total could not be calculated.';
  end if;

  update public.order_items as order_item
    set unit_price = round(
      product.price * (
        100 - coalesce((
          select category.discount_percent
          from public.store_categories as category
          where product.category = any(category.items)
          order by category.sort_order, category.created_at
          limit 1
        ), 0)
      ) / 100,
      2
    )
    from public.products as product
    where order_item.order_id = order_id
      and order_item.product_id = product.id;

  select coalesce(sum(order_item.quantity * order_item.unit_price), 0)
    into items_subtotal
    from public.order_items as order_item
    where order_item.order_id = order_id;

  delivery_fee := case when items_subtotal >= 5000 then 0 else 399 end;
  order_total := items_subtotal + delivery_fee;
  calculated_advance_amount := round(order_total / 2, 2);

  update public.orders
    set total = order_total,
        payment_method = '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
        advance_payment_method = p_advance_payment_method,
        advance_amount = calculated_advance_amount
    where id = order_id
      and customer_id = p_customer_id
      and payment_status = 'Pending verification';

  if not found then
    raise exception using errcode = 'P0001', message = 'The order could not be updated with its payment details.';
  end if;

  return base_order || jsonb_build_object(
    'items_subtotal', items_subtotal,
    'delivery_fee', delivery_fee,
    'total', order_total,
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', calculated_advance_amount
  );
end;
$$;

revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;


-- Source: 202612040014_product_discounts_and_spin_vouchers.sql
alter table public.products
  add column if not exists discount_percent integer not null default 0;

alter table public.products
  drop constraint if exists products_discount_percent_check,
  add constraint products_discount_percent_check
    check (discount_percent between 0 and 100);

create table public.customer_discount_spin_state (
  customer_id uuid primary key references auth.users(id) on delete cascade,
  spin_available boolean not null default false,
  total_spins integer not null default 0 check (total_spins >= 0),
  updated_at timestamptz not null default now()
);

create table public.customer_discount_spins (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  outcome_index smallint not null check (outcome_index between 0 and 7),
  discount_percent smallint not null check (discount_percent in (0, 5, 10, 15, 20)),
  created_at timestamptz not null default now()
);

create index customer_discount_spins_customer_created_idx
  on public.customer_discount_spins (customer_id, created_at desc);

create table public.customer_discount_vouchers (
  id uuid primary key default gen_random_uuid(),
  spin_id uuid not null unique references public.customer_discount_spins(id),
  customer_id uuid not null references auth.users(id) on delete cascade,
  voucher_code text not null unique,
  discount_percent smallint not null check (discount_percent in (5, 10, 15, 20)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_order_id uuid references public.orders(id),
  check (expires_at > created_at),
  check ((redeemed_at is null) = (redeemed_order_id is null))
);

create index customer_discount_vouchers_active_idx
  on public.customer_discount_vouchers (customer_id, expires_at)
  where redeemed_at is null;

insert into public.customer_discount_spin_state (customer_id, spin_available)
select id, false
from auth.users
on conflict (customer_id) do nothing;

create function public.initialize_customer_discount_spin_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customer_discount_spin_state (customer_id, spin_available)
  values (new.id, true)
  on conflict (customer_id) do nothing;
  return new;
end;
$$;

revoke all on function public.initialize_customer_discount_spin_state() from public, anon, authenticated;

create trigger on_auth_user_discount_spin_created
after insert on auth.users
for each row execute function public.initialize_customer_discount_spin_state();

alter table public.customer_discount_spin_state enable row level security;
alter table public.customer_discount_spins enable row level security;
alter table public.customer_discount_vouchers enable row level security;
grant select, insert, update on public.customer_discount_spin_state to service_role;
grant select, insert on public.customer_discount_spins to service_role;
grant select, insert, update on public.customer_discount_vouchers to service_role;
revoke all on public.customer_discount_spin_state from public, anon, authenticated;
revoke all on public.customer_discount_spins from public, anon, authenticated;
revoke all on public.customer_discount_vouchers from public, anon, authenticated;

create or replace function public.grant_discount_spin_after_payment_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.customer_id is not null
    and new.payment_status = 'Verified'
    and old.payment_status is distinct from new.payment_status then
    insert into public.customer_discount_spin_state (customer_id, spin_available, updated_at)
    values (new.customer_id, true, pg_catalog.now())
    on conflict (customer_id) do update
      set spin_available = true,
          updated_at = pg_catalog.now();
  end if;
  return new;
end;
$$;

revoke all on function public.grant_discount_spin_after_payment_verification() from public, anon, authenticated;

create trigger orders_grant_discount_spin_after_verification
after update of payment_status on public.orders
for each row
when (old.payment_status is distinct from new.payment_status and new.payment_status = 'Verified')
execute function public.grant_discount_spin_after_payment_verification();

create function public.record_customer_discount_spin(
  p_customer_id uuid,
  p_outcome_index integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  allowed_discounts integer[] := array[5, 0, 10, 0, 15, 0, 20, 5];
  discount_percent integer;
  spin_id uuid;
  voucher_code text;
  voucher_expires_at timestamptz;
begin
  if p_customer_id is null
    or p_outcome_index is null
    or p_outcome_index < 0
    or p_outcome_index > 7 then
    raise exception using errcode = '22023', message = 'The spin result is invalid.';
  end if;

  discount_percent := allowed_discounts[p_outcome_index + 1];
  if discount_percent is null then
    raise exception using errcode = '22023', message = 'The spin result is invalid.';
  end if;

  insert into public.customer_discount_spin_state (customer_id)
  values (p_customer_id)
  on conflict (customer_id) do nothing;

  perform 1
    from public.customer_discount_spin_state
    where customer_id = p_customer_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'Could not load spin eligibility.';
  end if;

  if exists (
    select 1
    from public.customer_discount_vouchers
    where customer_id = p_customer_id
      and redeemed_at is null
      and expires_at > pg_catalog.now()
  ) then
    raise exception using errcode = 'P0001', message = 'Use or wait for your current voucher before spinning again.';
  end if;

  if not exists (
    select 1
    from public.customer_discount_spin_state
    where customer_id = p_customer_id
      and spin_available = true
  ) then
    raise exception using errcode = 'P0001', message = 'Place an order and wait for payment verification to unlock another spin.';
  end if;

  update public.customer_discount_spin_state
    set spin_available = false,
        total_spins = total_spins + 1,
        updated_at = pg_catalog.now()
    where customer_id = p_customer_id;

  insert into public.customer_discount_spins (customer_id, outcome_index, discount_percent)
  values (p_customer_id, p_outcome_index, discount_percent)
  returning id into spin_id;

  if discount_percent > 0 then
    voucher_code := 'SG' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 10));
    voucher_expires_at := pg_catalog.now() + interval '30 days';
    insert into public.customer_discount_vouchers (
      spin_id, customer_id, voucher_code, discount_percent, expires_at
    )
    values (
      spin_id, p_customer_id, voucher_code, discount_percent, voucher_expires_at
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'spin_id', spin_id,
    'outcome_index', p_outcome_index,
    'discount_percent', discount_percent,
    'voucher_code', voucher_code,
    'expires_at', voucher_expires_at
  );
end;
$$;

revoke all on function public.record_customer_discount_spin(uuid, integer) from public, anon, authenticated;
grant execute on function public.record_customer_discount_spin(uuid, integer) to service_role;

create function public.create_customer_order_with_voucher(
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
  internal_payment_method text;
  selected_voucher public.customer_discount_vouchers%rowtype;
  voucher_applies boolean := false;
begin
  if p_advance_payment_method is null or p_advance_payment_method not in ('JazzCash', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose JazzCash or Meezan Bank for your 50% advance payment.';
  end if;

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

  internal_payment_method := case
    when p_advance_payment_method = 'JazzCash' then 'Easypaisa'
    else p_advance_payment_method
  end;

  base_order := public.create_customer_order_before_jazzcash(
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
    internal_payment_method,
    p_items
  );

  v_order_id := (base_order ->> 'id')::uuid;
  items_subtotal := (base_order ->> 'items_subtotal')::numeric;
  if v_order_id is null or items_subtotal is null then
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
        and selected_voucher.discount_percent > greatest(
          coalesce(product.discount_percent, 0),
          coalesce((
            select category.discount_percent
            from public.store_categories as category
            where product.category = any(category.items)
            order by category.sort_order, category.created_at
            limit 1
          ), 0)
        )
    ) into voucher_applies;

    if not voucher_applies then
      raise exception using errcode = 'P0001', message = 'This voucher would not improve the discounts on your current items. Save it for another order.';
    end if;
  end if;

  update public.order_items as order_item
    set unit_price = round(
      product.price * (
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
      ) / 100,
      2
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
        payment_method = '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
        advance_payment_method = p_advance_payment_method,
        advance_amount = calculated_advance_amount
    where id = v_order_id
      and customer_id = p_customer_id
      and payment_status = 'Pending verification';

  if not found then
    raise exception using errcode = 'P0001', message = 'The order could not be updated with its payment details.';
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
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', calculated_advance_amount
  );
end;
$$;

create or replace function public.create_customer_order(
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
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return public.create_customer_order_with_voucher(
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
end;
$$;

revoke all on function public.create_customer_order_with_voucher(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_customer_order_with_voucher(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) to service_role;
revoke all on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_order(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb) to service_role;


-- Source: 202612040015_fix_product_category_assignments.sql
-- Normalize product-type names without prepopulating storefront categories.

update public.store_categories
set items = array(
      select distinct canonical.item
      from unnest(items) as legacy(item)
      cross join lateral (
        select case
          when lower(trim(legacy.item)) in ('poloshirts', 'polo shirts') then 'Polo Shirts'
          when lower(trim(legacy.item)) = 'leather jackets' then 'Leather Jackets'
          when lower(trim(legacy.item)) = 'puffer jackets' then 'Puffer Jackets'
          else trim(legacy.item)
        end as item
      ) canonical
    ),
    updated_at = now();

update public.products
set category = 'Polo Shirts'
where lower(replace(replace(trim(category), ' ', ''), '-', '')) = 'poloshirts'
   or lower(trim(category)) = 'polo shirts';

update public.products
set category = 'Leather Jackets'
  , season = 'Winter'
where lower(trim(category)) = 'leather jackets'
   or lower(trim(name)) like '%leather jacket%';

update public.products
set category = 'Puffer Jackets'
  , season = 'Winter'
where lower(trim(category)) = 'puffer jackets'
   or lower(trim(name)) like '%puffer jacket%';


-- Source: 202612040016_featured_store_categories.sql
alter table public.store_categories
  add column if not exists featured boolean not null default false;

create index if not exists store_categories_featured_season_idx
  on public.store_categories (season, featured, sort_order);


-- Source: 202612040017_fix_order_creation_order_id_ambiguity.sql
create or replace function public.create_customer_order_with_voucher(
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
  internal_payment_method text;
  selected_voucher public.customer_discount_vouchers%rowtype;
  voucher_applies boolean := false;
begin
  if p_advance_payment_method is null or p_advance_payment_method not in ('JazzCash', 'Meezan Bank') then
    raise exception using errcode = '22023', message = 'Choose JazzCash or Meezan Bank for your 50% advance payment.';
  end if;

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

  internal_payment_method := case
    when p_advance_payment_method = 'JazzCash' then 'Easypaisa'
    else p_advance_payment_method
  end;

  base_order := public.create_customer_order_before_jazzcash(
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
    internal_payment_method,
    p_items
  );

  v_order_id := (base_order ->> 'id')::uuid;
  items_subtotal := (base_order ->> 'items_subtotal')::numeric;
  if v_order_id is null or items_subtotal is null then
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
        and selected_voucher.discount_percent > greatest(
          coalesce(product.discount_percent, 0),
          coalesce((
            select category.discount_percent
            from public.store_categories as category
            where product.category = any(category.items)
            order by category.sort_order, category.created_at
            limit 1
          ), 0)
        )
    ) into voucher_applies;

    if not voucher_applies then
      raise exception using errcode = 'P0001', message = 'This voucher would not improve the discounts on your current items. Save it for another order.';
    end if;
  end if;

  update public.order_items as order_item
    set unit_price = round(
      product.price * (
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
      ) / 100,
      2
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
        payment_method = '50% advance via ' || p_advance_payment_method || ' + Cash on delivery',
        advance_payment_method = p_advance_payment_method,
        advance_amount = calculated_advance_amount
    where id = v_order_id
      and customer_id = p_customer_id
      and payment_status = 'Pending verification';

  if not found then
    raise exception using errcode = 'P0001', message = 'The order could not be updated with its payment details.';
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
    'advance_payment_method', p_advance_payment_method,
    'advance_amount', calculated_advance_amount
  );
end;
$$;

revoke all on function public.create_customer_order_with_voucher(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_customer_order_with_voucher(uuid, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, text) to service_role;


-- Source: 202612040018_allow_jazzcash_advance_payment.sql
alter table public.orders
  drop constraint if exists orders_advance_payment_method_check;

alter table public.orders
  add constraint orders_advance_payment_method_check
    check (advance_payment_method is null or advance_payment_method in ('Easypaisa', 'JazzCash', 'Meezan Bank'));


-- Source: 202612040019_spin_discount_from_outcome.sql
drop function if exists public.record_customer_discount_spin(uuid, integer, integer);

create or replace function public.record_customer_discount_spin(
  p_customer_id uuid,
  p_outcome_index integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  allowed_discounts integer[] := array[5, 0, 10, 0, 15, 0, 20, 5];
  discount_percent integer;
  spin_id uuid;
  voucher_code text;
  voucher_expires_at timestamptz;
begin
  if p_customer_id is null
    or p_outcome_index is null
    or p_outcome_index < 0
    or p_outcome_index > 7 then
    raise exception using errcode = '22023', message = 'The spin result is invalid.';
  end if;

  discount_percent := allowed_discounts[p_outcome_index + 1];
  if discount_percent is null then
    raise exception using errcode = '22023', message = 'The spin result is invalid.';
  end if;

  insert into public.customer_discount_spin_state (customer_id)
  values (p_customer_id)
  on conflict (customer_id) do nothing;

  perform 1
    from public.customer_discount_spin_state
    where customer_id = p_customer_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'Could not load spin eligibility.';
  end if;

  if exists (
    select 1
    from public.customer_discount_vouchers
    where customer_id = p_customer_id
      and redeemed_at is null
      and expires_at > pg_catalog.now()
  ) then
    raise exception using errcode = 'P0001', message = 'Use or wait for your current voucher before spinning again.';
  end if;

  if not exists (
    select 1
    from public.customer_discount_spin_state
    where customer_id = p_customer_id
      and spin_available = true
  ) then
    raise exception using errcode = 'P0001', message = 'Place an order and wait for payment verification to unlock another spin.';
  end if;

  update public.customer_discount_spin_state
    set spin_available = false,
        total_spins = total_spins + 1,
        updated_at = pg_catalog.now()
    where customer_id = p_customer_id;

  insert into public.customer_discount_spins (customer_id, outcome_index, discount_percent)
  values (p_customer_id, p_outcome_index, discount_percent)
  returning id into spin_id;

  if discount_percent > 0 then
    voucher_code := 'SG' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 10));
    voucher_expires_at := pg_catalog.now() + interval '30 days';
    insert into public.customer_discount_vouchers (
      spin_id, customer_id, voucher_code, discount_percent, expires_at
    )
    values (
      spin_id, p_customer_id, voucher_code, discount_percent, voucher_expires_at
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'spin_id', spin_id,
    'outcome_index', p_outcome_index,
    'discount_percent', discount_percent,
    'voucher_code', voucher_code,
    'expires_at', voucher_expires_at
  );
end;
$$;

revoke all on function public.record_customer_discount_spin(uuid, integer) from public, anon, authenticated;
grant execute on function public.record_customer_discount_spin(uuid, integer) to service_role;

notify pgrst, 'reload schema';

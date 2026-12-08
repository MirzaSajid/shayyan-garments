create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text not null check (char_length(btrim(review)) between 5 and 2000),
  created_at timestamptz not null default now(),
  unique (product_id, customer_id)
);

create index if not exists product_reviews_product_created_at_idx
  on public.product_reviews (product_id, created_at desc);

alter table public.product_reviews enable row level security;

revoke all on table public.product_reviews from public, anon, authenticated;
grant select, insert, update, delete on public.product_reviews to service_role;

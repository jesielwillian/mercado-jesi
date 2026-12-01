-- Mercado Jesi | Favoritos da área do cliente
create table if not exists public.customer_favorites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(customer_id, product_id)
);

create index if not exists customer_favorites_customer_created_idx
  on public.customer_favorites(customer_id, created_at desc);

alter table public.customer_favorites enable row level security;
revoke all on public.customer_favorites from public, anon;
grant select, insert, delete on public.customer_favorites to authenticated;

drop policy if exists "Customer reads own favorites" on public.customer_favorites;
create policy "Customer reads own favorites"
  on public.customer_favorites for select to authenticated
  using (exists (
    select 1 from public.customers c
     where c.id = customer_id and c.profile_id = (select auth.uid())
  ));

drop policy if exists "Customer adds own favorites" on public.customer_favorites;
create policy "Customer adds own favorites"
  on public.customer_favorites for insert to authenticated
  with check (exists (
    select 1 from public.customers c
     where c.id = customer_id and c.profile_id = (select auth.uid())
  ));

drop policy if exists "Customer removes own favorites" on public.customer_favorites;
create policy "Customer removes own favorites"
  on public.customer_favorites for delete to authenticated
  using (exists (
    select 1 from public.customers c
     where c.id = customer_id and c.profile_id = (select auth.uid())
  ));

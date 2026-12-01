-- Permite ao cliente editar somente os próprios dados básicos e manter favoritos privados.

create policy "Customer creates own customer record" on public.customers
for insert to authenticated
with check (profile_id = (select auth.uid()));

create policy "Customer updates own customer record" on public.customers
for update to authenticated
using (profile_id = (select auth.uid()))
with check (profile_id = (select auth.uid()));

create table if not exists public.customer_favorites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(customer_id, product_id)
);

alter table public.customer_favorites enable row level security;
drop policy if exists "Customer manages own favorites" on public.customer_favorites;
create policy "Customer manages own favorites" on public.customer_favorites
for all to authenticated
using (exists (select 1 from public.customers c where c.id = customer_id and c.profile_id = (select auth.uid())))
with check (exists (select 1 from public.customers c where c.id = customer_id and c.profile_id = (select auth.uid())));

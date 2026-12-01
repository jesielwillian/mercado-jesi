-- Corrige o acesso administrativo aos cupons sem liberar a tabela publicamente.
-- A autorização acompanha exatamente os perfis aceitos pelo login administrativo.

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role()::text in (
    'owner', 'admin', 'manager', 'employee', 'operator'
  ), false)
$$;

-- Recria a política para garantir USING e WITH CHECK em todas as operações.
drop policy if exists "Staff manages coupons" on public.coupons;
create policy "Staff manages coupons"
  on public.coupons
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

grant select, insert, update, delete on public.coupons to authenticated;

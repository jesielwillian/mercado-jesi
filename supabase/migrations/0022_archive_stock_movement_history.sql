-- Arquivamento seguro do histórico de movimentações de estoque.
-- O saldo da tabela inventory não é alterado por esta rotina.
create table if not exists public.stock_movements_archive (
  id uuid primary key,
  product_id uuid not null,
  movement_type text not null,
  quantity numeric(12,3) not null,
  unit_cost numeric(12,2),
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid,
  created_at timestamptz not null,
  archived_at timestamptz not null default now(),
  archived_by uuid
);

alter table public.stock_movements_archive enable row level security;

drop policy if exists "Owners and admins read archived stock movements"
  on public.stock_movements_archive;
create policy "Owners and admins read archived stock movements"
  on public.stock_movements_archive
  for select
  using (public.current_app_role() in ('owner', 'admin'));

create or replace function public.archive_stock_movement_history(p_product_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archived_count integer := 0;
begin
  if auth.uid() is null
     or public.current_app_role() not in ('owner', 'admin') then
    raise exception 'Apenas proprietários e administradores podem limpar o histórico.'
      using errcode = '42501';
  end if;

  insert into public.stock_movements_archive (
    id, product_id, movement_type, quantity, unit_cost,
    reference_type, reference_id, notes, created_by, created_at,
    archived_at, archived_by
  )
  select
    id, product_id, movement_type, quantity, unit_cost,
    reference_type, reference_id, notes, created_by, created_at,
    now(), auth.uid()
  from public.stock_movements
  where (p_product_id is null or product_id = p_product_id);

  get diagnostics v_archived_count = row_count;

  delete from public.stock_movements
  where (p_product_id is null or product_id = p_product_id);

  return v_archived_count;
end;
$$;

revoke all on function public.archive_stock_movement_history(uuid) from public;
grant execute on function public.archive_stock_movement_history(uuid) to authenticated;

-- Preserve customer tracking and delivery history: tracked orders must be archived, not hard-deleted.
-- This is a database-side guard, independent from the admin UI and Edge Function.

create or replace function public.delete_order_after_gateway_verification(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Acesso não autorizado.' using errcode = '42501';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id
   for update;

  if v_order.id is null then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;

  if v_order.status in ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery') then
    raise exception 'Pedido em andamento não pode ser excluído. Arquive-o para preservar o rastreamento.' using errcode = '23514';
  end if;

  if v_order.tracking_code is not null then
    raise exception 'Pedido com código de rastreamento não pode ser excluído. Arquive-o para preservar o acompanhamento.' using errcode = '23514';
  end if;


  if exists (select 1 from public.cash_transactions where order_id = p_order_id) then
    raise exception 'Este pedido possui movimentação no caixa e não pode ser excluído.' using errcode = '23514';
  end if;


  if exists (
    select 1 from public.payments
     where order_id = p_order_id
       and (paid_at is not null or status not in ('pending', 'failed'))
  ) then
    raise exception 'Este pedido possui histórico financeiro e não pode ser excluído.' using errcode = '23514';
  end if;

  delete from public.orders where id = p_order_id;
  return jsonb_build_object('success', true);
end;
$$;


revoke all on function public.delete_order_after_gateway_verification(uuid) from public, anon, authenticated;
grant execute on function public.delete_order_after_gateway_verification(uuid) to service_role;


create or replace function public.delete_order_without_financial_history(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Acesso não autorizado.' using errcode = '42501';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id
   for update;

  if v_order.id is null then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;

  if v_order.status in ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery') then
    raise exception 'Pedido em andamento não pode ser excluído. Arquive-o para preservar o rastreamento.' using errcode = '23514';
  end if;

  if v_order.tracking_code is not null then
    raise exception 'Pedido com código de rastreamento não pode ser excluído. Arquive-o para preservar o acompanhamento.' using errcode = '23514';
  end if;


  if exists (select 1 from public.payments where order_id = p_order_id)
     or exists (select 1 from public.cash_transactions where order_id = p_order_id) then
    raise exception 'Este pedido possui histórico financeiro e não pode ser excluído. Arquive-o para preservar os registros.' using errcode = '23514';
  end if;

  delete from public.orders where id = p_order_id;
  return jsonb_build_object('success', true);
end;
$$;


revoke all on function public.delete_order_without_financial_history(uuid) from public, anon, authenticated;

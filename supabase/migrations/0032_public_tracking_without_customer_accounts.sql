-- Mercado Jesi: acompanhamento público por código secreto, sem conta de cliente.
-- O código é gerado com 16 bytes aleatórios (128 bits) na migration 0022.
-- Nunca expõe nome, telefone, e-mail ou endereço do comprador.

-- Remove os vínculos automáticos de clientes com contas do Supabase Auth.
drop trigger if exists customers_link_verified_email on public.customers;
drop trigger if exists customers_separate_orders_on_email_change on public.customers;

drop function if exists public.link_my_customer_account();
drop function if exists public.link_customer_to_verified_auth_email();
drop function if exists public.separate_customer_orders_when_email_changes();

-- A leitura direta do histórico continua restrita; o cliente consulta somente
-- os eventos do pedido que apresentar o código secreto válido.
drop policy if exists "Customer reads own order status history" on public.order_status_history;

create or replace function public.get_public_order_tracking_by_code(p_tracking_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_events jsonb;
  v_location jsonb;
begin
  if p_tracking_code is null
    or length(trim(p_tracking_code)) < 24
    or length(trim(p_tracking_code)) > 128 then
    return jsonb_build_object('found', false);
  end if;

  select o.* into v_order
    from public.orders o
   where o.tracking_code = trim(p_tracking_code)
   limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'status', h.new_status,
        'note', h.note,
        'created_at', h.created_at
      ) order by h.created_at
    ),
    '[]'::jsonb
  ) into v_events
    from public.order_status_history h
   where h.order_id = v_order.id;

  -- Só compartilha GPS durante a entrega, com coordenada recente e precisa.
  select case
    when dl.active = true
      and v_order.status::text = 'out_for_delivery'
      and dl.latitude between -90 and 90
      and dl.longitude between -180 and 180
      and dl.accuracy_m > 0
      and dl.accuracy_m <= 50
      and dl.recorded_at <= now() + interval '30 seconds'
      and dl.recorded_at >= now() - interval '2 minutes'
    then jsonb_build_object(
      'latitude', dl.latitude,
      'longitude', dl.longitude,
      'accuracy_m', dl.accuracy_m,
      'recorded_at', dl.recorded_at,
      'active', dl.active
    )
    else null
  end into v_location
    from public.delivery_locations dl
   where dl.order_id = v_order.id;

  return jsonb_build_object(
    'found', true,
    'order_number', v_order.order_number,
    'status', v_order.status::text,
    'fulfillment', v_order.fulfillment,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'delivered_at', v_order.delivered_at,
    'events', v_events,
    'location', v_location
  );
end;
$$;

revoke all on function public.get_public_order_tracking_by_code(text) from public, anon, authenticated;
grant execute on function public.get_public_order_tracking_by_code(text) to anon, authenticated;

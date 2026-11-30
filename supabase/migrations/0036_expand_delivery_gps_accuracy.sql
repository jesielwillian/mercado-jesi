-- Mercado Jesi: amplia a tolerância de precisão GPS para até ±1000 metros.
-- Atualiza gravação do entregador e leitura pública para ambientes que já aplicaram 0035.

-- Mercado Jesi: padroniza a precisão GPS aceita em todo o fluxo de entrega.
-- O limite é 1000 m no navegador, na gravação do entregador e na leitura pública.
-- Migration nova para atualizar também ambientes que já aplicaram 0028/0032.

create or replace function public.driver_update_delivery_location(
  p_order_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy double precision default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_courier uuid;
begin
  if p_lat is null or p_lng is null
    or p_lat not between -90 and 90
    or p_lng not between -180 and 180 then
    raise exception 'Coordenadas GPS inválidas';
  end if;
  if p_accuracy is null or p_accuracy <= 0 or p_accuracy > 1000 then
    raise exception 'Precisão GPS insuficiente. Aguarde uma posição de até 1000 metros';
  end if;

  select role::text into v_role
    from public.profiles
   where id = (select auth.uid()) and active = true;
  if v_role is distinct from 'delivery' then
    raise exception 'Acesso restrito a entregadores ativos';
  end if;

  select courier_user_id into v_courier
    from public.orders
   where id = p_order_id
     and fulfillment = 'delivery'
     and status = 'out_for_delivery';
  if v_courier is distinct from (select auth.uid()) then
    raise exception 'Pedido não atribuído a este entregador ou entrega não iniciada';
  end if;

  insert into public.delivery_locations(
    order_id, courier_user_id, latitude, longitude, accuracy_m, recorded_at, active
  ) values (
    p_order_id, (select auth.uid()), p_lat, p_lng, p_accuracy, now(), true
  )
  on conflict (order_id) do update set
    courier_user_id = excluded.courier_user_id,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    accuracy_m = excluded.accuracy_m,
    recorded_at = now(),
    active = true;
end;
$$;
revoke all on function public.driver_update_delivery_location(uuid,double precision,double precision,double precision) from public, anon;
grant execute on function public.driver_update_delivery_location(uuid,double precision,double precision,double precision) to authenticated;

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
      and dl.accuracy_m <= 1000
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

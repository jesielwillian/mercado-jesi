-- Mercado Jesi: consolida o modelo GPS ativo e rejeita coordenadas imprecisas.
-- Esta migration reaplica de forma idempotente a estrutura ativa de 0024_live_delivery_gps,
-- para cobrir ambientes em que a versão 0024 antiga tenha sido registrada primeiro.

alter type public.app_role add value if not exists 'delivery';
alter table public.orders
  add column if not exists courier_user_id uuid references public.profiles(id) on delete set null;

create table if not exists public.delivery_locations (
  order_id uuid primary key references public.orders(id) on delete cascade,
  courier_user_id uuid not null references public.profiles(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision,
  recorded_at timestamptz not null default now(),
  active boolean not null default true
);

create index if not exists delivery_locations_courier_active_idx
  on public.delivery_locations(courier_user_id, active, recorded_at desc);

alter table public.delivery_locations enable row level security;
revoke all on public.delivery_locations from anon, authenticated;
grant select on public.delivery_locations to authenticated;
drop policy if exists delivery_location_staff_read on public.delivery_locations;
create policy delivery_location_staff_read
  on public.delivery_locations for select to authenticated
  using (public.current_app_role()::text in ('owner','admin','manager','operator'));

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
  if p_accuracy is null or p_accuracy <= 0 or p_accuracy > 50 then
    raise exception 'Precisão GPS insuficiente. Aguarde uma posição de até 50 metros';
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

create or replace function public.driver_stop_delivery_location(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.delivery_locations
     set active = false, recorded_at = now()
   where order_id = p_order_id
     and courier_user_id = (select auth.uid());
  if not found then
    raise exception 'Entrega não encontrada para este entregador';
  end if;
end;
$$;
revoke all on function public.driver_stop_delivery_location(uuid) from public, anon;
grant execute on function public.driver_stop_delivery_location(uuid) to authenticated;

create or replace function public.driver_my_active_deliveries()
returns table(order_id uuid, order_number bigint, customer_name text, delivery_address jsonb, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.order_number, o.customer_name, o.delivery_address, o.status::text
    from public.orders as o
   where o.courier_user_id = (select auth.uid())
     and o.fulfillment = 'delivery'
     and o.status in ('confirmed','preparing','ready','out_for_delivery')
   order by o.created_at desc;
$$;
revoke all on function public.driver_my_active_deliveries() from public, anon;
grant execute on function public.driver_my_active_deliveries() to authenticated;

create or replace function public.driver_start_delivery(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles
     where id = (select auth.uid())
       and active = true
       and role::text = 'delivery'
  ) then
    raise exception 'Acesso restrito a entregadores ativos';
  end if;

  update public.orders
     set status = 'out_for_delivery', updated_at = now()
   where id = p_order_id
     and courier_user_id = (select auth.uid())
     and fulfillment = 'delivery'
     and status = 'ready';
  if not found then
    raise exception 'Pedido não atribuído ou não está pronto';
  end if;
end;
$$;
revoke all on function public.driver_start_delivery(uuid) from public, anon;
grant execute on function public.driver_start_delivery(uuid) to authenticated;

-- O cliente não recebe uma posição antiga como se fosse localização ao vivo.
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

  select * into v_order
    from public.orders
   where tracking_code = trim(p_tracking_code)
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
revoke all on function public.get_public_order_tracking_by_code(text) from public;
grant execute on function public.get_public_order_tracking_by_code(text) to anon, authenticated;

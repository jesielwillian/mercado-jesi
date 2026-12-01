-- Mercado Jesi: o rastreamento ativo não depende do histórico/dados do navegador.
-- O estado GPS fica no banco e pode ser retomado quando o entregador reabrir a loja.

-- Expõe somente o indicador necessário para a tela do entregador retomar um GPS
-- que já estava ativo. Uma pausa manual (active=false) continua respeitada.
drop function if exists public.driver_my_active_deliveries();

create or replace function public.driver_my_active_deliveries()
returns table(
  order_id uuid,
  order_number bigint,
  customer_name text,
  delivery_address jsonb,
  status text,
  gps_active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.id,
    o.order_number,
    o.customer_name,
    o.delivery_address,
    o.status::text,
    coalesce(dl.active, false) as gps_active
  from public.orders as o
  left join public.delivery_locations as dl on dl.order_id = o.id
  where o.courier_user_id = (select auth.uid())
    and o.fulfillment = 'delivery'
    and o.status in ('confirmed','preparing','ready','out_for_delivery')
  order by o.created_at desc;
$$;

revoke all on function public.driver_my_active_deliveries() from public, anon;
grant execute on function public.driver_my_active_deliveries() to authenticated;

-- O estado ativo permanece no banco até a entrega terminar ou o entregador
-- escolher explicitamente "Pausar GPS". Nenhuma limpeza do navegador altera isso.

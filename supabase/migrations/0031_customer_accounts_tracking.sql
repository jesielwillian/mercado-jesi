-- Contas individuais de clientes e acesso privado aos próprios pedidos.
-- O vínculo só pode ser feito com e-mail confirmado pelo Supabase Auth.

create or replace function public.link_my_customer_account()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_confirmed_at timestamptz;
  v_matches integer;
  v_customer_id uuid;
begin
  if v_user_id is null then
    raise exception 'Faça login para continuar.' using errcode = '28000';
  end if;

  select lower(trim(u.email)), u.email_confirmed_at
    into v_email, v_confirmed_at
    from auth.users u where u.id = v_user_id;

  if v_email is null or v_confirmed_at is null then
    raise exception 'Confirme seu e-mail antes de acessar os pedidos.' using errcode = '42501';
  end if;

  select count(*), min(c.id::text)::uuid
    into v_matches, v_customer_id
    from public.customers c
   where lower(trim(coalesce(c.email, ''))) = v_email
     and (c.profile_id is null or c.profile_id = v_user_id);

  if v_matches = 0 then
    return jsonb_build_object('linked', false, 'reason', 'no_customer');
  elsif v_matches > 1 then
    raise exception 'Encontramos mais de um cadastro com este e-mail. Entre em contato com o Mercado Jesi para conferir seu cadastro.';
  end if;

  update public.customers
     set profile_id = v_user_id
   where id = v_customer_id
     and (profile_id is null or profile_id = v_user_id);

  return jsonb_build_object('linked', true);
end;
$$;

revoke all on function public.link_my_customer_account() from public, anon;
grant execute on function public.link_my_customer_account() to authenticated;


-- Vincula automaticamente novos cadastros de compra a uma conta já confirmada
-- quando o e-mail é exatamente o mesmo. Isso também cobre compras futuras.
create or replace function public.link_customer_to_verified_auth_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_linked_email text;
begin
  if tg_op = 'UPDATE' and old.profile_id is not null then
    select lower(trim(u.email)) into v_linked_email
      from auth.users u where u.id = old.profile_id;
    if v_linked_email = lower(trim(coalesce(new.email, ''))) then
      new.profile_id := old.profile_id;
      return new;
    end if;
    -- E-mail diferente: não transfere automaticamente os pedidos antigos.
    new.profile_id := null;
  end if;

  if new.profile_id is null and nullif(lower(trim(coalesce(new.email, ''))), '') is not null then
    select u.id into v_profile_id
      from auth.users u
     where lower(trim(u.email)) = lower(trim(new.email))
       and u.email_confirmed_at is not null
     order by u.created_at
     limit 1;
    if v_profile_id is not null then
      new.profile_id := v_profile_id;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.separate_customer_orders_when_email_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archive_customer_id uuid;
begin
  if lower(trim(coalesce(old.email, ''))) = lower(trim(coalesce(new.email, ''))) then
    return new;
  end if;

  if exists (select 1 from public.orders o where o.customer_id = new.id) then
    insert into public.customers(full_name, email, phone, profile_id, created_at)
    values(old.full_name, old.email, old.phone, old.profile_id, old.created_at)
    returning id into v_archive_customer_id;

    update public.orders set customer_id = v_archive_customer_id
     where customer_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.link_customer_to_verified_auth_email() from public, anon, authenticated;
revoke all on function public.separate_customer_orders_when_email_changes() from public, anon, authenticated;
drop trigger if exists customers_link_verified_email on public.customers;
create trigger customers_link_verified_email
before insert or update of email on public.customers
for each row execute function public.link_customer_to_verified_auth_email();
drop trigger if exists customers_separate_orders_on_email_change on public.customers;
create trigger customers_separate_orders_on_email_change
after update of email on public.customers
for each row execute function public.separate_customer_orders_when_email_changes();

-- Histórico visível somente ao titular do pedido.
drop policy if exists "Customer reads own order status history" on public.order_status_history;
create policy "Customer reads own order status history"
  on public.order_status_history for select
  using (exists (
    select 1 from public.orders o
    join public.customers c on c.id = o.customer_id
    where o.id = order_id and c.profile_id = (select auth.uid())
  ));

-- Bloqueia o rastreamento público por código: agora o usuário precisa estar
-- autenticado e ser o titular do cadastro vinculado ao pedido.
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
  if auth.uid() is null or p_tracking_code is null
    or length(trim(p_tracking_code)) < 24
    or length(trim(p_tracking_code)) > 128 then
    return jsonb_build_object('found', false);
  end if;

  select o.* into v_order
    from public.orders o
    join public.customers c on c.id = o.customer_id
   where o.tracking_code = trim(p_tracking_code)
     and c.profile_id = auth.uid()
   limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'status', h.new_status, 'note', h.note, 'created_at', h.created_at
  ) order by h.created_at), '[]'::jsonb)
    into v_events
    from public.order_status_history h where h.order_id = v_order.id;

  select case when dl.active = true and v_order.status::text = 'out_for_delivery'
    and dl.latitude between -90 and 90 and dl.longitude between -180 and 180
    and dl.recorded_at >= now() - interval '2 minutes'
    then jsonb_build_object('latitude', dl.latitude, 'longitude', dl.longitude,
      'accuracy_m', dl.accuracy_m, 'recorded_at', dl.recorded_at)
    else null end
    into v_location
    from public.delivery_locations dl where dl.order_id = v_order.id;

  return jsonb_build_object('found', true, 'order_number', v_order.order_number,
    'status', v_order.status::text, 'fulfillment', v_order.fulfillment,
    'total', v_order.total, 'created_at', v_order.created_at,
    'updated_at', v_order.updated_at, 'events', v_events, 'location', v_location);
end;
$$;

revoke all on function public.get_public_order_tracking_by_code(text) from public, anon;
grant execute on function public.get_public_order_tracking_by_code(text) to authenticated;

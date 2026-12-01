-- Área do cliente: vínculo por e-mail confirmado e leitura restrita ao titular.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    'customer'
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        phone = coalesce(excluded.phone, public.profiles.phone);
  return new;
end;
$$;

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
    raise exception 'Confirme seu e-mail para acessar sua conta.' using errcode = '42501';
  end if;

  select count(*), min(c.id::text)::uuid
    into v_matches, v_customer_id
    from public.customers c
   where lower(trim(coalesce(c.email, ''))) = v_email
     and (c.profile_id is null or c.profile_id = v_user_id);

  if v_matches > 1 then
    raise exception 'Encontramos cadastros duplicados com este e-mail. Entre em contato com o Mercado Jesi.';
  end if;

  if v_matches = 1 then
    update public.customers
       set profile_id = v_user_id
     where id = v_customer_id
       and (profile_id is null or profile_id = v_user_id);
    return jsonb_build_object('linked', true);
  end if;

  return jsonb_build_object('linked', false);
end;
$$;

revoke all on function public.link_my_customer_account() from public, anon;
grant execute on function public.link_my_customer_account() to authenticated;

create or replace function public.link_customer_to_verified_auth_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
begin
  if new.profile_id is not null then
    return new;
  end if;

  if nullif(lower(trim(coalesce(new.email, ''))), '') is not null then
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

revoke all on function public.link_customer_to_verified_auth_email() from public, anon, authenticated;
drop trigger if exists customers_link_verified_email on public.customers;
create trigger customers_link_verified_email
before insert or update of email on public.customers
for each row execute function public.link_customer_to_verified_auth_email();

-- Reforça que somente o próprio cliente autenticado consulte seus dados.
drop policy if exists "Customer reads own customer record" on public.customers;
create policy "Customer reads own customer record" on public.customers
for select to authenticated
using (profile_id = (select auth.uid()));

drop policy if exists "Customer reads own orders" on public.orders;
create policy "Customer reads own orders" on public.orders
for select to authenticated
using (exists (
  select 1 from public.customers c
   where c.id = customer_id and c.profile_id = (select auth.uid())
));

drop policy if exists "Customer reads own order items" on public.order_items;
create policy "Customer reads own order items" on public.order_items
for select to authenticated
using (exists (
  select 1 from public.orders o
  join public.customers c on c.id = o.customer_id
  where o.id = order_id and c.profile_id = (select auth.uid())
));

-- Mercado Jesi | Área do cliente
-- Vincula contas autenticadas somente após confirmação do e-mail.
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
  v_name text;
  v_phone text;
  v_matches integer;
  v_customer_id uuid;
begin
  if v_user_id is null then
    raise exception 'Faça login para continuar.' using errcode = '28000';
  end if;

  select lower(trim(u.email)), u.email_confirmed_at
    into v_email, v_confirmed_at
    from auth.users u
   where u.id = v_user_id;

  if v_email is null or v_confirmed_at is null then
    raise exception 'Confirme seu e-mail antes de acessar sua conta.' using errcode = '42501';
  end if;

  select coalesce(nullif(trim(p.full_name), ''), split_part(v_email, '@', 1)),
         coalesce(p.phone, nullif(regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), ''))
    into v_name, v_phone
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.id = v_user_id;

  select count(*), min(c.id::text)::uuid
    into v_matches, v_customer_id
    from public.customers c
   where lower(trim(coalesce(c.email, ''))) = v_email
     and (c.profile_id is null or c.profile_id = v_user_id);

  if v_matches > 1 then
    raise exception 'Encontramos mais de um cadastro com este e-mail. Entre em contato com o Mercado Jesi para conferir seu cadastro.';
  elsif v_matches = 0 then
    insert into public.customers(profile_id, full_name, email, phone)
    values(v_user_id, v_name, v_email, v_phone)
    returning id into v_customer_id;
  else
    update public.customers
       set profile_id = v_user_id
     where id = v_customer_id
       and (profile_id is null or profile_id = v_user_id);
  end if;

  return jsonb_build_object('linked', true, 'customer_id', v_customer_id);
end;
$$;

revoke all on function public.link_my_customer_account() from public, anon;
grant execute on function public.link_my_customer_account() to authenticated;

-- Atualização restrita ao próprio perfil; o navegador não escolhe o profile_id.
create or replace function public.update_my_customer_profile(
  p_full_name text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := trim(coalesce(p_full_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_customer_id uuid;
begin
  if v_user_id is null then
    raise exception 'Faça login para continuar.' using errcode = '28000';
  end if;
  if length(v_name) < 2 then
    raise exception 'Informe seu nome completo.' using errcode = '22023';
  end if;
  if v_phone <> '' and length(v_phone) not between 10 and 13 then
    raise exception 'Informe um telefone válido com DDD.' using errcode = '22023';
  end if;

  update public.profiles
     set full_name = v_name,
         phone = nullif(v_phone, ''),
         updated_at = now()
   where id = v_user_id
     and role = 'customer';

  if not found then
    raise exception 'Perfil de cliente não encontrado.' using errcode = '42501';
  end if;

  update public.customers
     set full_name = v_name,
         phone = nullif(v_phone, '')
   where profile_id = v_user_id
   returning id into v_customer_id;

  if v_customer_id is null then
    raise exception 'Cadastro de cliente não vinculado. Saia e entre novamente.' using errcode = 'P0002';
  end if;

  return jsonb_build_object('customer_id', v_customer_id);
end;
$$;

revoke all on function public.update_my_customer_profile(text, text) from public, anon;
grant execute on function public.update_my_customer_profile(text, text) to authenticated;

-- Mercado Jesi | Corrige falhas no cadastro do Supabase Auth
-- Recria o trigger de perfil com operação idempotente para não derrubar signup.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, active)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    'customer',
    true
  )
  on conflict (id) do update
    set full_name = case
      when coalesce(trim(public.profiles.full_name), '') = ''
        then excluded.full_name
      else public.profiles.full_name
    end;

  return new;
end;
$$;

-- Garante que exista somente o trigger esperado para novos usuários.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Mercado Jesi | Estabiliza o cadastro público de clientes.
-- O usuário acabou de ser inserido em auth.users; basta criar seu perfil.
-- Não atualiza colunas existentes no ON CONFLICT, evitando dependência de
-- referências à tabela-alvo dentro da cláusula DO UPDATE.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role, active)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g'), ''),
    'customer',
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Garante o vínculo do único trigger de criação de perfil.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Recuperação de pedidos por telefone com confirmação por e-mail (Resend).
-- Os desafios e códigos ficam inacessíveis ao navegador; somente Edge Functions
-- com service_role podem consultá-los.
create table if not exists public.customer_order_lookup_challenges (
  id uuid primary key,
  phone_digits text not null,
  email text,
  customer_ids uuid[] not null default '{}'::uuid[],
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists customer_order_lookup_phone_created_idx
  on public.customer_order_lookup_challenges(phone_digits, created_at desc);

alter table public.customer_order_lookup_challenges enable row level security;
revoke all on public.customer_order_lookup_challenges from public, anon, authenticated;

-- Limpa a antiga função que dependia de autenticação por SMS.
drop function if exists public.get_my_orders_by_verified_phone();

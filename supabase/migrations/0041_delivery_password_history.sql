-- Histórico e recuperação segura da senha temporária pelo painel administrativo.
alter table public.delivery_password_requests
  drop constraint if exists delivery_password_requests_status_check;
alter table public.delivery_password_requests
  add constraint delivery_password_requests_status_check
  check (status in ('pending', 'approved', 'completed', 'cancelled'));

alter table public.delivery_password_requests
  add column if not exists completed_at timestamptz;

create table if not exists public.delivery_password_credentials (
  request_id uuid primary key references public.delivery_password_requests(id) on delete cascade,
  delivery_id uuid not null references public.profiles(id) on delete cascade,
  temporary_password text not null,
  generated_by uuid references public.profiles(id) on delete set null,
  generated_at timestamptz not null default now()
);

alter table public.delivery_password_credentials enable row level security;
revoke all on public.delivery_password_credentials from anon, authenticated;
grant all on public.delivery_password_credentials to service_role;

create index if not exists delivery_password_requests_history_idx
  on public.delivery_password_requests (status, resolved_at desc, requested_at desc);

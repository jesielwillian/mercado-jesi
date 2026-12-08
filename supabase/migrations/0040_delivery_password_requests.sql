create table if not exists public.delivery_password_requests (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.profiles(id) on delete cascade,
  delivery_name text not null default 'Entregador',
  delivery_phone text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'cancelled')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null
);

create index if not exists delivery_password_requests_status_requested_idx
  on public.delivery_password_requests (status, requested_at desc);

create unique index if not exists delivery_password_requests_one_pending_per_driver
  on public.delivery_password_requests (delivery_id)
  where status = 'pending';

alter table public.delivery_password_requests enable row level security;

drop policy if exists "Admins can read delivery password requests" on public.delivery_password_requests;
create policy "Admins can read delivery password requests"
  on public.delivery_password_requests
  for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.active = true
        and p.role in ('owner', 'admin')
    )
  );

grant select on public.delivery_password_requests to authenticated;
revoke insert, update, delete on public.delivery_password_requests from anon, authenticated;

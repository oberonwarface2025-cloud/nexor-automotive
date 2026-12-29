create type public.app_role as enum ('admin');
create type public.order_status as enum ('pending', 'approved', 'rejected', 'cancelled', 'refunded', 'chargeback');
create type public.version_status as enum ('draft', 'published', 'archived');

create table public.admin_allowlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);
grant all on public.admin_allowlist to service_role;
alter table public.admin_allowlist enable row level security;
insert into public.admin_allowlist (email) values ('weltomtavares01@gmail.com');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users read own roles and admins read all"
on public.user_roles for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.has_role((select auth.uid()), 'admin'))
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  price_cents integer,
  currency text not null default 'BRL',
  active boolean not null default false,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_price_nonnegative check (price_cents is null or price_cents >= 0)
);
grant select on public.products to anon;
grant select, insert, update on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;

create table public.product_versions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  version text not null,
  storage_path text not null,
  file_name text not null,
  file_size_bytes bigint not null,
  sha256 text,
  release_notes text not null default '',
  status public.version_status not null default 'draft',
  created_by uuid,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (product_id, version)
);
grant select, insert, update on public.product_versions to authenticated;
grant all on public.product_versions to service_role;
alter table public.product_versions enable row level security;

alter table public.products
  add constraint products_current_version_id_fkey
  foreign key (current_version_id) references public.product_versions(id) on delete set null;

create index product_versions_product_id_idx on public.product_versions (product_id);
create index product_versions_status_idx on public.product_versions (status);
create index products_current_version_id_idx on public.products (current_version_id);

create policy "Public reads active configured products"
on public.products for select to anon
using (active and price_cents is not null and current_version_id is not null);

create policy "Admins read products"
on public.products for select to authenticated
using (
  (select public.has_role((select auth.uid()), 'admin'))
  or (active and price_cents is not null and current_version_id is not null)
);

create policy "Admins create products"
on public.products for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins update products"
on public.products for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins read versions"
on public.product_versions for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins create versions"
on public.product_versions for insert to authenticated
with check ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins update versions"
on public.product_versions for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.customers to authenticated;
grant all on public.customers to service_role;
alter table public.customers enable row level security;

create policy "Admins read customers"
on public.customers for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name_snapshot text not null,
  amount_cents integer not null,
  currency text not null,
  status public.order_status not null default 'pending',
  status_detail text,
  mp_preference_id text,
  mp_payment_id text unique,
  order_access_token_hash text not null unique,
  checkout_attempt integer not null default 0,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_product_id_idx on public.orders (product_id);
create index orders_status_created_at_idx on public.orders (status, created_at desc);

create policy "Admins read orders"
on public.orders for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  event_key text not null unique,
  mp_payment_id text,
  status text,
  processing_status text not null default 'received',
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
grant select on public.payment_events to authenticated;
grant all on public.payment_events to service_role;
alter table public.payment_events enable row level security;
create index payment_events_order_id_idx on public.payment_events (order_id);
create index payment_events_mp_payment_id_idx on public.payment_events (mp_payment_id);

create policy "Admins read payment events"
on public.payment_events for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.download_links (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  version_id uuid not null references public.product_versions(id) on delete restrict,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);
grant select on public.download_links to authenticated;
grant all on public.download_links to service_role;
alter table public.download_links enable row level security;
create index download_links_order_id_idx on public.download_links (order_id);
create index download_links_version_id_idx on public.download_links (version_id);
create index download_links_expires_at_idx on public.download_links (expires_at);

create policy "Admins read download links"
on public.download_links for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid,
  actor_type text not null default 'system',
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create index audit_logs_actor_user_id_idx on public.audit_logs (actor_user_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);

create policy "Admins read audit logs"
on public.audit_logs for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_touch_updated_at before update on public.products
for each row execute function public.touch_updated_at();
create trigger customers_touch_updated_at before update on public.customers
for each row execute function public.touch_updated_at();
create trigger orders_touch_updated_at before update on public.orders
for each row execute function public.touch_updated_at();

create or replace function public.validate_product_activation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.active and (new.price_cents is null or new.price_cents <= 0) then
    raise exception 'Defina um preço válido antes de ativar a venda';
  end if;
  if new.active and not exists (
    select 1 from public.product_versions
    where id = new.current_version_id
      and product_id = new.id
      and status = 'published'
  ) then
    raise exception 'Publique uma versão antes de ativar a venda';
  end if;
  return new;
end;
$$;

create trigger products_validate_activation before insert or update on public.products
for each row execute function public.validate_product_activation();

create or replace function public.assign_admin_role()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if exists (select 1 from public.admin_allowlist where email = lower(new.email)) then
    insert into public.user_roles (user_id, role)
    values (new.id, 'admin')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.assign_admin_role() from public, anon;

create trigger on_auth_user_created_assign_admin
after insert on auth.users
for each row execute function public.assign_admin_role();

create policy "Admins read Nexor APK objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'nexor-apk'
  and (select public.has_role((select auth.uid()), 'admin'))
);

create policy "Admins upload Nexor APK objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'nexor-apk'
  and (select public.has_role((select auth.uid()), 'admin'))
);

create policy "Admins update Nexor APK objects"
on storage.objects for update to authenticated
using (
  bucket_id = 'nexor-apk'
  and (select public.has_role((select auth.uid()), 'admin'))
)
with check (
  bucket_id = 'nexor-apk'
  and (select public.has_role((select auth.uid()), 'admin'))
);

create policy "Admins delete Nexor APK objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'nexor-apk'
  and (select public.has_role((select auth.uid()), 'admin'))
);

insert into public.products (name, slug, description, active)
values ('Nexor Launcher', 'nexor-launcher', 'Launcher automotivo minimalista para centrais Android.', false);
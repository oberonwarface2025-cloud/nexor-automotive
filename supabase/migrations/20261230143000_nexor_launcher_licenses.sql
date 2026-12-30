-- Nexor Launcher licenses: one permanent ID can be activated on one installation only.
create table if not exists public.launcher_licenses (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
  code_suffix text not null check (char_length(code_suffix) = 4),
  code_ciphertext text,
  status text not null default 'active' check (status in ('active','revoked')),
  device_hash text,
  activated_at timestamptz,
  order_reference text unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint launcher_license_binding_pair check (
    (device_hash is null and activated_at is null) or
    (device_hash is not null and activated_at is not null)
  )
);
create index if not exists launcher_licenses_status_idx on public.launcher_licenses(status);
alter table public.launcher_licenses enable row level security;
revoke all on public.launcher_licenses from anon, authenticated;
grant all on public.launcher_licenses to service_role;

-- Row locking makes simultaneous activation attempts deterministic.
create or replace function public.activate_nexor_license(p_code_hash text, p_device_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  license_row public.launcher_licenses%rowtype;
begin
  if p_code_hash !~ '^[a-f0-9]{64}$' or p_device_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  select * into license_row from public.launcher_licenses
    where code_hash = p_code_hash for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if license_row.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'revoked');
  end if;
  if license_row.device_hash is null then
    update public.launcher_licenses
      set device_hash = p_device_hash, activated_at = now()
      where id = license_row.id;
    return jsonb_build_object('ok', true, 'reason', 'activated');
  end if;
  if license_row.device_hash = p_device_hash then
    return jsonb_build_object('ok', true, 'reason', 'already_activated');
  end if;
  return jsonb_build_object('ok', false, 'reason', 'already_used');
end;
$$;
revoke all on function public.activate_nexor_license(text,text) from public, anon, authenticated;
grant execute on function public.activate_nexor_license(text,text) to service_role;

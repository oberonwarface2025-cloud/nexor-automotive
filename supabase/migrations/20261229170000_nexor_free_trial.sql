-- Nexor Launcher: cadastro e APK de teste gratuito
-- Aplicar no projeto Supabase usado pelo site (Lovable Cloud), não no projeto exclusivo de pagamentos.
create table if not exists public.trial_leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  email text not null check (char_length(email) <= 254 and email = lower(email)),
  created_at timestamptz not null default now(),
  unique (email)
);
alter table public.trial_leads enable row level security;
drop policy if exists "Public can register trial lead" on public.trial_leads;
create policy "Public can register trial lead" on public.trial_leads for insert to anon, authenticated
  with check (char_length(trim(name)) between 2 and 100 and char_length(email) between 5 and 254 and email = lower(email));
drop policy if exists "Admins can read trial leads" on public.trial_leads;
create policy "Admins can read trial leads" on public.trial_leads for select to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role));

create table if not exists public.trial_config (
  id text primary key check (id = 'main'),
  apk_path text,
  file_name text,
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.trial_config (id, active) values ('main', false) on conflict (id) do nothing;
alter table public.trial_config enable row level security;
drop policy if exists "Public can read active trial config" on public.trial_config;
create policy "Public can read active trial config" on public.trial_config for select to anon, authenticated using (active = true);
drop policy if exists "Admins can manage trial config" on public.trial_config;
create policy "Admins can manage trial config" on public.trial_config for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role)) with check (public.has_role(auth.uid(), 'admin'::public.app_role));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nexor-trial-apk', 'nexor-trial-apk', true, 524288000, array['application/vnd.android.package-archive','application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = 524288000,
  allowed_mime_types = array['application/vnd.android.package-archive','application/octet-stream'];
drop policy if exists "Public can download trial APK" on storage.objects;
create policy "Public can download trial APK" on storage.objects for select to anon, authenticated using (bucket_id = 'nexor-trial-apk');
drop policy if exists "Admins can upload trial APK" on storage.objects;
create policy "Admins can upload trial APK" on storage.objects for insert to authenticated
  with check (bucket_id = 'nexor-trial-apk' and public.has_role(auth.uid(), 'admin'::public.app_role));
drop policy if exists "Admins can update trial APK" on storage.objects;
create policy "Admins can update trial APK" on storage.objects for update to authenticated
  using (bucket_id = 'nexor-trial-apk' and public.has_role(auth.uid(), 'admin'::public.app_role))
  with check (bucket_id = 'nexor-trial-apk' and public.has_role(auth.uid(), 'admin'::public.app_role));
drop policy if exists "Admins can delete trial APK" on storage.objects;
create policy "Admins can delete trial APK" on storage.objects for delete to authenticated
  using (bucket_id = 'nexor-trial-apk' and public.has_role(auth.uid(), 'admin'::public.app_role));

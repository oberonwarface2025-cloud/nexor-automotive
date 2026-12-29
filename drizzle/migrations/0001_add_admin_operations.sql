create or replace function public.get_admin_dashboard()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  result jsonb;
begin
  if not (select public.has_role((select auth.uid()), 'admin')) then
    raise exception 'Acesso negado';
  end if;

  select jsonb_build_object(
    'total_orders', count(*),
    'approved_orders', count(*) filter (where status = 'approved'),
    'pending_orders', count(*) filter (where status = 'pending'),
    'rejected_orders', count(*) filter (where status = 'rejected'),
    'refunded_orders', count(*) filter (where status in ('refunded', 'chargeback')),
    'approved_revenue_cents', coalesce(sum(amount_cents) filter (where status = 'approved'), 0),
    'total_customers', (select count(*) from public.customers)
  ) into result
  from public.orders;

  return result;
end;
$$;
revoke execute on function public.get_admin_dashboard() from public, anon;
grant execute on function public.get_admin_dashboard() to authenticated, service_role;

create or replace function public.publish_product_version(_version_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_product_id uuid;
begin
  if not (select public.has_role((select auth.uid()), 'admin')) then
    raise exception 'Acesso negado';
  end if;

  select product_id into target_product_id
  from public.product_versions
  where id = _version_id;

  if target_product_id is null then
    raise exception 'Versão não encontrada';
  end if;

  update public.product_versions
  set status = 'archived'
  where product_id = target_product_id
    and id <> _version_id
    and status = 'published';

  update public.product_versions
  set status = 'published', published_at = now()
  where id = _version_id;

  update public.products
  set current_version_id = _version_id
  where id = target_product_id;
end;
$$;
revoke execute on function public.publish_product_version(uuid) from public, anon;
grant execute on function public.publish_product_version(uuid) to authenticated, service_role;
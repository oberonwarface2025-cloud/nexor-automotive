import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getAdminOrders } from "@/lib/admin.functions";
import { formatDate, formatMoney, isOrderStatus, ORDER_STATUSES, orderStatusLabels } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError, StatusBadge } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/pedidos")({
  validateSearch: z.object({ status: z.string().default("all").catch("all"), page: z.number().int().default(1).catch(1) }),
  head: () => ({ meta: [
    { title: "Pedidos — Nexor Admin" },
    { name: "description", content: "Pedidos e pagamentos do Nexor Launcher." },
    { property: "og:title", content: "Pedidos — Nexor Admin" },
    { property: "og:description", content: "Pedidos e pagamentos." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminOrders,
});

function AdminOrders() {
  const { status, page } = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/pedidos" });
  const query = useQuery({ queryKey: ["admin-orders", status, page], queryFn: () => getAdminOrders({ data: { status, page } }) });
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / 50));
  return <>
    <PageHeader eyebrow="Vendas" title="Pedidos" description="Consulte o estado dos pagamentos e acesse os detalhes de cada pedido." />
    <div className="mb-5 flex flex-wrap gap-2">
      {["all", ...ORDER_STATUSES].map((value) => <button key={value} onClick={() => navigate({ search: (previous) => ({ ...previous, status: value, page: 1 }) })} className={`rounded-full border px-3 py-1.5 text-xs ${status === value ? "border-foreground text-foreground" : "border-border text-muted-foreground"}`}>{value === "all" ? "Todos" : isOrderStatus(value) ? orderStatusLabels[value] : value}</button>)}
    </div>
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar os pedidos." />}
    {query.data && (query.data.orders.length === 0 ? <EmptyState title="Nenhum pedido encontrado" description="Os pedidos criados no checkout aparecerão aqui." /> : <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-card text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Pedido</th><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Valor</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Data</th></tr></thead>
      <tbody>{query.data.orders.map((order) => <tr key={order.id} className="border-t border-border"><td className="px-4 py-4"><Link to="/admin/pedidos/$orderId" params={{ orderId: order.id }} className="font-medium hover:underline">{order.product_name_snapshot}</Link><span className="mt-1 block text-[11px] text-muted-foreground">{order.id}</span></td><td className="px-4 py-4 text-muted-foreground">{order.customerEmail}</td><td className="px-4 py-4">{formatMoney(order.amount_cents, order.currency)}</td><td className="px-4 py-4"><StatusBadge status={order.status} /></td><td className="px-4 py-4 text-muted-foreground">{formatDate(order.created_at)}</td></tr>)}</tbody></table>
    </div>)}
    {query.data && totalPages > 1 && <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground"><button disabled={page <= 1} onClick={() => navigate({ search: (previous) => ({ ...previous, page: page - 1 }) })} className="inline-flex items-center gap-1 disabled:opacity-40"><ChevronLeft size={15} />Anterior</button><span>Página {page} de {totalPages}</span><button disabled={page >= totalPages} onClick={() => navigate({ search: (previous) => ({ ...previous, page: page + 1 }) })} className="inline-flex items-center gap-1 disabled:opacity-40">Próxima<ChevronRight size={15} /></button></div>}
  </>;
}

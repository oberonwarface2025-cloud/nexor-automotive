import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getAdminCustomers } from "@/lib/admin.functions";
import { formatDate, formatMoney } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/clientes")({
  head: () => ({ meta: [
    { title: "Clientes — Nexor Admin" },
    { name: "description", content: "Clientes do Nexor Launcher." },
    { property: "og:title", content: "Clientes — Nexor Admin" },
    { property: "og:description", content: "Clientes do Nexor Launcher." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminCustomers,
});

function AdminCustomers() {
  const query = useQuery({ queryKey: ["admin-customers"], queryFn: () => getAdminCustomers() });
  return <>
    <PageHeader eyebrow="Relacionamento" title="Clientes" description="Compradores e o histórico resumido de pedidos." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar os clientes." />}
    {query.data && (query.data.length === 0 ? <EmptyState title="Nenhum cliente ainda" description="Os clientes serão criados quando iniciarem uma compra." /> : <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-card text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">E-mail</th><th className="px-4 py-3 font-medium">Pedidos</th><th className="px-4 py-3 font-medium">Faturamento aprovado</th><th className="px-4 py-3 font-medium">Desde</th></tr></thead><tbody>{query.data.map((customer) => <tr key={customer.id} className="border-t border-border"><td className="px-4 py-4">{customer.email}</td><td className="px-4 py-4">{customer.orderCount}</td><td className="px-4 py-4">{formatMoney(customer.approvedRevenueCents)}</td><td className="px-4 py-4 text-muted-foreground">{formatDate(customer.created_at)}</td></tr>)}</tbody></table></div>)}
  </>;
}

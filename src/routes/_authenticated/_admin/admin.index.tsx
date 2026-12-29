import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CircleDollarSign, Clock3, ReceiptText, Users } from "lucide-react";
import { getAdminDashboard } from "@/lib/admin.functions";
import { formatMoney } from "@/lib/commerce";
import { LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/")({
  head: () => ({ meta: [
    { title: "Visão geral — Nexor Admin" },
    { name: "description", content: "Visão geral das vendas do Nexor Launcher." },
    { property: "og:title", content: "Visão geral — Nexor Admin" },
    { property: "og:description", content: "Visão geral das vendas." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminDashboard,
});

function AdminDashboard() {
  const query = useQuery({ queryKey: ["admin-dashboard"], queryFn: () => getAdminDashboard() });
  return <>
    <PageHeader eyebrow="Nexor Launcher" title="Visão geral" description="Acompanhe vendas, faturamento aprovado e o estado dos pedidos." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar o dashboard." />}
    {query.data && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={CircleDollarSign} label="Faturamento aprovado" value={formatMoney(query.data.approved_revenue_cents)} />
        <Metric icon={ReceiptText} label="Pedidos" value={String(query.data.total_orders)} />
        <Metric icon={Clock3} label="Pendentes" value={String(query.data.pending_orders)} />
        <Metric icon={Users} label="Clientes" value={String(query.data.total_customers)} />
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Link to="/admin/pedidos" className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent"><span className="text-sm font-medium">Pedidos recentes</span><span className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">Consultar todos <ArrowUpRight size={14} /></span></Link>
        <Link to="/admin/produto" className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent"><span className="text-sm font-medium">Configurar produto</span><span className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">Preço e disponibilidade <ArrowUpRight size={14} /></span></Link>
        <Link to="/admin/versoes" className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent"><span className="text-sm font-medium">Versões do APK</span><span className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">Enviar e publicar <ArrowUpRight size={14} /></span></Link>
      </div>
    </>}
  </>;
}

function Metric({ icon: Icon, label, value }: { icon: typeof ReceiptText; label: string; value: string }) {
  return <div className="rounded-xl border border-border bg-card p-5"><Icon size={19} className="text-muted-foreground" /><p className="mt-5 text-2xl font-medium tracking-tight">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>;
}

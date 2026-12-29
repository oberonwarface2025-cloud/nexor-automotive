import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getAdminAudit } from "@/lib/admin.functions";
import { formatDate } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/auditoria")({
  head: () => ({ meta: [
    { title: "Auditoria — Nexor Admin" },
    { name: "description", content: "Histórico de ações administrativas e eventos do Nexor Launcher." },
    { property: "og:title", content: "Auditoria — Nexor Admin" },
    { property: "og:description", content: "Histórico de ações e eventos." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminAudit,
});

function AdminAudit() {
  const query = useQuery({ queryKey: ["admin-audit"], queryFn: () => getAdminAudit() });
  return <>
    <PageHeader eyebrow="Segurança" title="Auditoria" description="Registro somente de leitura das ações administrativas e eventos do sistema." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar a auditoria." />}
    {query.data && (query.data.length === 0 ? <EmptyState title="Nenhum evento registrado" description="As ações do painel e do sistema serão registradas aqui." /> : <div className="space-y-3">{query.data.map((item) => <article key={item.id} className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{item.action}</span><span className="text-xs text-muted-foreground">{formatDate(item.created_at)}</span></div><p className="mt-2 text-xs text-muted-foreground">{item.actor_type} · {item.entity_type} · {item.entity_id ?? "—"}</p>{item.metadata && Object.keys(item.metadata).length > 0 && <pre className="mt-3 overflow-x-auto rounded-md bg-background p-3 text-[11px] text-muted-foreground">{JSON.stringify(item.metadata)}</pre>}</article>)}</div>)}
  </>;
}

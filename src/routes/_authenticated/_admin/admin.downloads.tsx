import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban } from "lucide-react";
import { getAdminDownloads, revokeAdminDownload } from "@/lib/admin.functions";
import { formatDate } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/downloads")({
  head: () => ({ meta: [
    { title: "Downloads — Nexor Admin" },
    { name: "description", content: "Links temporários de download do Nexor Launcher." },
    { property: "og:title", content: "Downloads — Nexor Admin" },
    { property: "og:description", content: "Links temporários de download." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminDownloads,
});

function AdminDownloads() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-downloads"], queryFn: () => getAdminDownloads() });
  const revoke = useServerFn(revokeAdminDownload);
  const mutation = useMutation({ mutationFn: revoke, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-downloads"] }) });
  return <>
    <PageHeader eyebrow="Entrega" title="Downloads" description="Os tokens nunca são exibidos. Revogue links ativos quando necessário." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar os downloads." />}
    {query.data && (query.data.length === 0 ? <EmptyState title="Nenhum link gerado" description="Links serão criados somente após pagamentos aprovados." /> : <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-card text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Versão</th><th className="px-4 py-3 font-medium">Expira</th><th className="px-4 py-3 font-medium">Envio</th><th className="px-4 py-3 font-medium">Ação</th></tr></thead><tbody>{query.data.map((link) => { const active = !link.revoked_at && new Date(link.expires_at) > new Date(); return <tr key={link.id} className="border-t border-border"><td className="px-4 py-4">{link.customerEmail}</td><td className="px-4 py-4">{link.version}</td><td className="px-4 py-4 text-muted-foreground">{link.revoked_at ? "Revogado" : active ? formatDate(link.expires_at) : "Expirado"}</td><td className="px-4 py-4 text-muted-foreground">{link.last_sent_at ? formatDate(link.last_sent_at) : "Não enviado"}</td><td className="px-4 py-4">{active && <button disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { linkId: link.id } })} className="inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"><Ban size={14} />Revogar</button>}</td></tr>; })}</tbody></table></div>)}
  </>;
}

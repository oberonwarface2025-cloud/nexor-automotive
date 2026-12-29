import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Send } from "lucide-react";
import { useState } from "react";
import { getAdminOrderDetail, resendAdminDownload } from "@/lib/admin.functions";
import { formatDate, formatMoney } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError, StatusBadge } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/pedidos/$orderId")({
  head: () => ({ meta: [
    { title: "Detalhe do pedido — Nexor Admin" },
    { name: "description", content: "Detalhes do pedido e do pagamento." },
    { property: "og:title", content: "Detalhe do pedido — Nexor Admin" },
    { property: "og:description", content: "Detalhes do pedido e do pagamento." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminOrderDetail,
});

function AdminOrderDetail() {
  const { orderId } = Route.useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-order", orderId], queryFn: () => getAdminOrderDetail({ data: { orderId } }) });
  const resend = useServerFn(resendAdminDownload);
  const [message, setMessage] = useState("");
  const mutation = useMutation({ mutationFn: resend, onSuccess: (result) => {
    setMessage(result.sent ? "Link enviado ao comprador." : "Link gerado, mas o e-mail não foi enviado: configure o provedor de e-mail.");
    queryClient.invalidateQueries({ queryKey: ["admin-order", orderId] });
  } });
  return <>
    <Link to="/admin/pedidos" className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />Voltar aos pedidos</Link>
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar o pedido." />}
    {query.data === null && <EmptyState title="Pedido não encontrado" description="Confira o identificador informado." />}
    {query.data && <>
      <PageHeader eyebrow="Pedido" title={query.data.order.product_name_snapshot} description={query.data.order.id} action={<StatusBadge status={query.data.order.status} />} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-medium">Pagamento</h2><dl className="mt-4 space-y-3 text-sm"><Row label="Valor" value={formatMoney(query.data.order.amount_cents, query.data.order.currency)} /><Row label="Criado em" value={formatDate(query.data.order.created_at)} /><Row label="Pago em" value={formatDate(query.data.order.paid_at)} /><Row label="Payment ID" value={query.data.order.mp_payment_id ?? "—"} /><Row label="Detalhe" value={query.data.order.status_detail ?? "—"} /></dl></section>
        <section className="rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-medium">Cliente</h2><dl className="mt-4 space-y-3 text-sm"><Row label="E-mail" value={query.data.customer.email} /><Row label="Cliente desde" value={formatDate(query.data.customer.created_at)} /></dl><button disabled={query.data.order.status !== "approved" || mutation.isPending} onClick={() => mutation.mutate({ data: { orderId } })} className="button button-primary mt-5 w-full disabled:opacity-50"><Send size={15} />{mutation.isPending ? "Reenviando…" : "Reenviar download"}</button>{message && <p className="mt-3 text-xs text-muted-foreground">{message}</p>}</section>
      </div>
      <section className="mt-6 rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-medium">Eventos de pagamento</h2>{query.data.events.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhum evento registrado.</p> : <div className="mt-4 space-y-3">{query.data.events.map((event) => <div key={event.id} className="rounded-lg border border-border p-3 text-xs"><div className="flex flex-wrap justify-between gap-2"><span>{event.status ?? "—"} · {event.processing_status}</span><span className="text-muted-foreground">{formatDate(event.received_at)}</span></div>{event.error_message && <p className="mt-2 text-muted-foreground">{event.error_message}</p>}</div>)}</div>}</section>
      <section className="mt-6 rounded-xl border border-border bg-card p-5"><h2 className="text-sm font-medium">Links de download</h2>{query.data.downloads.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nenhum link gerado.</p> : <div className="mt-4 space-y-3">{query.data.downloads.map((link) => <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"><span>{link.revoked_at ? "Revogado" : new Date(link.expires_at) > new Date() ? "Ativo" : "Expirado"} · expira em {formatDate(link.expires_at)}</span><span className="text-muted-foreground">{link.last_sent_at ? `Enviado em ${formatDate(link.last_sent_at)}` : "Ainda não enviado"}</span></div>)}</div>}</section>
    </>}
  </>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="break-all text-right">{value}</dd></div>;
}

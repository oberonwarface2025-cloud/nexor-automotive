import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { useState } from "react";
import { ArrowLeft, Download, RefreshCw } from "lucide-react";
import { createDownloadAccess, getPurchaseStatus } from "@/lib/store.functions";
import { orderStatusLabels, type OrderStatus } from "@/lib/commerce";
import { EmptyState, QueryError, StatusBadge, LoadingBlock } from "@/components/nexor-admin";

export const Route = createFileRoute("/compra/retorno")({
  validateSearch: z.object({ pedido: z.string().default("").catch(""), acesso: z.string().default("").catch("") }),
  head: () => ({ meta: [
    { title: "Status da compra — Nexor Launcher" },
    { name: "description", content: "Consulte o status da sua compra do Nexor Launcher." },
    { property: "og:title", content: "Status da compra — Nexor Launcher" },
    { property: "og:description", content: "Consulte o status da sua compra." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ReturnPage,
});

function ReturnPage() {
  const { pedido, acesso } = Route.useSearch();
  const [downloadPath, setDownloadPath] = useState("");
  const statusQuery = useQuery({
    queryKey: ["purchase-status", pedido, acesso],
    queryFn: () => getPurchaseStatus({ data: { orderId: pedido, accessToken: acesso } }),
    enabled: Boolean(pedido && acesso),
    retry: false,
  });
  const createAccess = useServerFn(createDownloadAccess);
  const downloadMutation = useMutation({
    mutationFn: createAccess,
    onSuccess: (result) => setDownloadPath(result.downloadPath),
  });
  const status = statusQuery.data?.status as OrderStatus | undefined;

  return <main className="min-h-screen bg-background px-5 py-8 text-foreground">
    <div className="mx-auto max-w-2xl">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} />Voltar ao Nexor</Link>
      <div className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-10">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Nexor Launcher</p>
        <h1 className="mt-3 text-3xl font-medium">Status da compra</h1>
        {!pedido || !acesso ? <div className="mt-8"><EmptyState title="Link de compra incompleto" description="Use o link exato fornecido pelo checkout ou pelo e-mail de entrega." /></div> : <>
          {statusQuery.isPending && <div className="mt-8"><LoadingBlock /></div>}
          {statusQuery.error && <div className="mt-8"><QueryError message="Não foi possível consultar o pedido. Confira o link ou tente novamente." /></div>}
          {status && <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background p-5"><div><p className="text-sm text-muted-foreground">{statusQuery.data?.productName}</p><p className="mt-2 text-lg font-medium">{orderStatusLabels[status]}</p></div><StatusBadge status={status} /></div>
            {status === "approved" && <div className="mt-6"><p className="text-sm leading-6 text-muted-foreground">Pagamento confirmado no servidor. Você pode preparar um link temporário para baixar o APK.</p>
              {!downloadPath ? <button disabled={downloadMutation.isPending} onClick={() => downloadMutation.mutate({ data: { orderId: pedido, accessToken: acesso } })} className="button button-primary mt-5 w-full disabled:opacity-60">{downloadMutation.isPending ? "Preparando download…" : "Preparar download"}<Download size={17} /></button> : <a href={downloadPath} className="button button-primary mt-5 w-full">Baixar Nexor Launcher<Download size={17} /></a>}
              {downloadMutation.error && <div className="mt-4"><QueryError message="Não foi possível preparar o download. Tente novamente." /></div>}
            </div>}
            {status === "pending" && <p className="mt-5 text-sm leading-6 text-muted-foreground">O pagamento ainda não foi aprovado. O download será liberado somente após a confirmação do Mercado Pago.</p>}
            {(status === "rejected" || status === "cancelled") && <p className="mt-5 text-sm leading-6 text-muted-foreground">Este pagamento não foi aprovado. Você pode iniciar uma nova compra.</p>}
            {(status === "refunded" || status === "chargeback") && <p className="mt-5 text-sm leading-6 text-muted-foreground">Este pedido foi estornado e os links de download foram revogados.</p>}
            <button onClick={() => statusQuery.refetch()} className="mt-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><RefreshCw size={14} />Verificar novamente</button>
          </div>}
        </>}
      </div>
    </div>
  </main>;
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, ArrowUpRight, LockKeyhole, ShieldCheck } from "lucide-react";
import { createCheckout, getPublicProduct } from "@/lib/store.functions";
import { formatMoney } from "@/lib/commerce";
import { EmptyState, LoadingBlock, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/comprar")({
  head: () => ({ meta: [
    { title: "Comprar Nexor Launcher" },
    { name: "description", content: "Compre o Nexor Launcher com pagamento seguro pelo Mercado Pago." },
    { property: "og:title", content: "Comprar Nexor Launcher" },
    { property: "og:description", content: "Uma nova experiência para a sua central automotiva." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: BuyPage,
});

function BuyPage() {
  const productQuery = useQuery({ queryKey: ["public-product"], queryFn: () => getPublicProduct() });
  const checkout = useServerFn(createCheckout);
  const [email, setEmail] = useState("");
  const mutation = useMutation({
    mutationFn: checkout,
    onSuccess: (result) => { window.location.assign(result.checkoutUrl); },
  });
  const product = productQuery.data?.product;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    mutation.mutate({ data: { email, productSlug: "nexor-launcher", origin: window.location.origin } });
  }

  return <main className="min-h-screen bg-background px-5 py-8 text-foreground">
    <div className="mx-auto max-w-3xl">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft size={16} />Voltar ao Nexor</Link>
      <div className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-10">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground"><LockKeyhole size={14} />Compra segura</div>
        <h1 className="mt-4 text-4xl font-medium tracking-tight">Nexor Launcher</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">Uma experiência automotiva minimalista para a sua central Android.</p>
        {productQuery.isPending && <div className="mt-8"><LoadingBlock /></div>}
        {productQuery.error && <div className="mt-8"><QueryError message="Não foi possível carregar as informações do produto." /></div>}
        {!productQuery.isPending && !product && <div className="mt-8"><EmptyState title="A venda ainda não está disponível" description="O produto será liberado depois que o preço e o arquivo de instalação forem configurados pelo administrador." /></div>}
        {product && <div className="mt-8">
          <div className="rounded-xl border border-border bg-background p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-lg font-medium">{product.name}</h2><p className="mt-1 text-sm text-muted-foreground">Licença digital com entrega do APK após confirmação do pagamento.</p></div>
              <strong className="text-2xl font-medium">{formatMoney(product.price_cents, product.currency)}</strong>
            </div>
          </div>
          {!productQuery.data?.checkoutConfigured ? <div className="mt-5"><QueryError message="O checkout está temporariamente indisponível. Tente novamente mais tarde." /></div> : <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm">Seu e-mail
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com" className="mt-2 w-full rounded-md border border-input bg-background px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-ring" />
            </label>
            {mutation.error && <QueryError message={mutation.error instanceof Error ? mutation.error.message : "Não foi possível iniciar o checkout."} />}
            <button disabled={mutation.isPending} className="button button-primary w-full disabled:opacity-60">{mutation.isPending ? "Abrindo checkout…" : "Continuar para o Mercado Pago"}<ArrowUpRight size={17} /></button>
            <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground"><ShieldCheck size={14} />O pagamento será confirmado pelo servidor antes da liberação do download.</p>
          </form>}
        </div>}
      </div>
    </div>
  </main>;
}

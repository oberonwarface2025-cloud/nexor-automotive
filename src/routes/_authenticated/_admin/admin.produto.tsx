import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { getAdminProduct, updateAdminProduct } from "@/lib/admin.functions";
import { EmptyState, LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/produto")({
  head: () => ({ meta: [
    { title: "Produto e preço — Nexor Admin" },
    { name: "description", content: "Configuração do produto Nexor Launcher." },
    { property: "og:title", content: "Produto e preço — Nexor Admin" },
    { property: "og:description", content: "Configuração do produto." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminProduct,
});

function AdminProduct() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-product"], queryFn: () => getAdminProduct() });
  const update = useServerFn(updateAdminProduct);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  const mutation = useMutation({ mutationFn: update, onSuccess: () => {
    setMessage("Produto atualizado.");
    queryClient.invalidateQueries({ queryKey: ["admin-product"] });
    queryClient.invalidateQueries({ queryKey: ["public-product"] });
  } });

  useEffect(() => {
    if (!query.data?.product) return;
    setName(query.data.product.name);
    setDescription(query.data.product.description);
    setPrice(query.data.product.price_cents === null ? "" : (query.data.product.price_cents / 100).toFixed(2));
    setActive(query.data.product.active);
  }, [query.data?.product]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!query.data?.product) return;
    const normalized = price.trim().replace(",", ".");
    const priceCents = normalized === "" ? null : Math.round(Number(normalized) * 100);
    if (priceCents !== null && (!Number.isFinite(priceCents) || priceCents < 0)) {
      setMessage("Informe um preço válido ou deixe o campo vazio.");
      return;
    }
    setMessage("");
    mutation.mutate({ data: { productId: query.data.product.id, name, description, priceCents, active } });
  }

  return <>
    <PageHeader eyebrow="Catálogo" title="Produto e preço" description="A venda só pode ser ativada com preço válido e uma versão publicada." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar o produto." />}
    {query.data && !query.data.product && <EmptyState title="Produto não encontrado" description="O produto inicial do Nexor Launcher não está disponível." />}
    {query.data?.product && <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <form onSubmit={submit} className="rounded-xl border border-border bg-card p-6">
        <label className="block text-sm">Nome
          <input value={name} onChange={(event) => setName(event.target.value)} required className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
        </label>
        <label className="mt-5 block text-sm">Descrição
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
        </label>
        <label className="mt-5 block text-sm">Preço em BRL
          <input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" placeholder="Deixe vazio até definir o preço" className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
        </label>
        <label className="mt-5 flex items-center gap-3 text-sm"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-white" />Venda ativa</label>
        {mutation.error && <div className="mt-5"><QueryError message={mutation.error instanceof Error ? mutation.error.message : "Não foi possível salvar."} /></div>}
        {message && <p role="status" className="mt-5 text-sm text-muted-foreground">{message}</p>}
        <button disabled={mutation.isPending} className="button button-primary mt-6 disabled:opacity-60"><Save size={16} />{mutation.isPending ? "Salvando…" : "Salvar produto"}</button>
      </form>
      <aside className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-5"><ShieldCheck size={20} className="text-muted-foreground" /><h2 className="mt-4 text-sm font-medium">Integrações</h2><p className="mt-3 text-xs leading-5 text-muted-foreground">Mercado Pago: {query.data.integrations.mercadoPago ? "conectado" : "não conectado"}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">E-mail: {query.data.integrations.email ? "configurado" : "não configurado"}</p></div>
        <div className="rounded-xl border border-border bg-card p-5 text-xs leading-6 text-muted-foreground">A moeda atual é BRL. O servidor confirma valor, moeda e referência do pedido antes de liberar qualquer download.</div>
      </aside>
    </div>}
  </>;
}

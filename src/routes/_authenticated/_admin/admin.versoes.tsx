import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Upload, Rocket } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { createAdminVersion, getAdminProduct, publishAdminVersion } from "@/lib/admin.functions";
import { formatDate } from "@/lib/commerce";
import { EmptyState, LoadingBlock, PageHeader, QueryError } from "@/components/nexor-admin";

export const Route = createFileRoute("/_authenticated/_admin/admin/versoes")({
  head: () => ({ meta: [
    { title: "Versões — Nexor Admin" },
    { name: "description", content: "Gestão de versões do APK Nexor Launcher." },
    { property: "og:title", content: "Versões — Nexor Admin" },
    { property: "og:description", content: "Gestão de versões do APK." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminVersions,
});

function AdminVersions() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-product"], queryFn: () => getAdminProduct() });
  const createVersion = useServerFn(createAdminVersion);
  const publishVersion = useServerFn(publishAdminVersion);
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [error, setError] = useState("");
  const createMutation = useMutation({ mutationFn: createVersion, onSuccess: () => {
    setFile(null); setVersion(""); setReleaseNotes("");
    queryClient.invalidateQueries({ queryKey: ["admin-product"] });
  } });
  const publishMutation = useMutation({ mutationFn: publishVersion, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-product"] }) });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const product = query.data?.product;
    if (!product || !file) return;
    if (!file.name.toLowerCase().endsWith(".apk")) { setError("Selecione um arquivo APK."); return; }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const storagePath = `${product.id}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("nexor-apk").upload(storagePath, file, { contentType: file.type || "application/vnd.android.package-archive", upsert: false });
    if (uploadError) { setError("Não foi possível enviar o arquivo. Verifique sua permissão e tente novamente."); return; }
    try {
      await createMutation.mutateAsync({ data: { productId: product.id, version, storagePath, fileName: safeName, fileSizeBytes: file.size, releaseNotes } });
    } catch {
      setError("O arquivo foi enviado, mas a versão não foi registrada. Tente novamente.");
    }
  }

  return <>
    <PageHeader eyebrow="Entrega" title="Versões" description="Envie APKs para o bucket privado e publique a versão que será entregue aos compradores." />
    {query.isPending && <LoadingBlock />}
    {query.error && <QueryError message="Não foi possível carregar as versões." />}
    {query.data && !query.data.product && <EmptyState title="Produto não encontrado" description="Configure o produto antes de enviar uma versão." />}
    {query.data?.product && <>
      <form onSubmit={submit} className="rounded-xl border border-border bg-card p-6">
        <div className="grid gap-4 md:grid-cols-2"><label className="block text-sm">Versão
          <input required value={version} onChange={(event) => setVersion(event.target.value)} placeholder="Ex.: 1.0.0" className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
        </label><label className="block text-sm">Arquivo APK
          <input required type="file" accept=".apk,application/vnd.android.package-archive" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </label></div>
        <label className="mt-5 block text-sm">Notas da versão
          <textarea value={releaseNotes} onChange={(event) => setReleaseNotes(event.target.value)} rows={3} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
        </label>
        {error && <div className="mt-5"><QueryError message={error} /></div>}
        {createMutation.error && <div className="mt-5"><QueryError message="Não foi possível registrar a versão." /></div>}
        <button disabled={createMutation.isPending} className="button button-primary mt-6 disabled:opacity-60"><Upload size={16} />{createMutation.isPending ? "Enviando…" : "Enviar e registrar versão"}</button>
      </form>
      <section className="mt-8"><h2 className="mb-4 text-sm font-medium">Histórico de versões</h2>{query.data.versions.length === 0 ? <EmptyState title="Nenhum APK enviado" description="Nenhum arquivo foi inventado ou adicionado. Envie o APK real para começar." /> : <div className="space-y-3">{query.data.versions.map((item) => <article key={item.id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-3"><h3 className="text-base font-medium">{item.version}</h3><span className="rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground">{item.status}</span></div><p className="mt-2 text-xs text-muted-foreground">{item.file_name} · {Math.round(item.file_size_bytes / 1024 / 1024 * 10) / 10} MB · {formatDate(item.created_at)}</p>{item.release_notes && <p className="mt-3 text-sm text-muted-foreground">{item.release_notes}</p>}</div>{item.status !== "published" && <button disabled={publishMutation.isPending} onClick={() => publishMutation.mutate({ data: { versionId: item.id } })} className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs hover:bg-accent disabled:opacity-50"><Rocket size={14} />Publicar</button>}</article>)}</div>}</section>
    </>}
  </>;
}

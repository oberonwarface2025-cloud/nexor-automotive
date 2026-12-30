import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BarChart3, Box, CheckCircle2, CircleDollarSign, CreditCard, Download, FileClock, LayoutDashboard, LogOut, Package, Save, Settings2, ShoppingBag, Upload, Users, LoaderCircle, ShieldCheck, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Version = Tables<"product_versions">;
type Order = Pick<Tables<"orders">, "id" | "product_name_snapshot" | "amount_cents" | "status" | "created_at" | "customer_id"> & { buyer_email: string | null };
type Summary = { total_orders: number; approved_orders: number; pending_orders: number; rejected_orders: number; refunded_orders: number; approved_revenue_cents: number; total_customers: number };

export const Route = createFileRoute("/nexor-central/")({
  head: () => ({ meta: [{ title: "Painel administrativo | Nexor" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminDashboard,
});

const ADMIN_EMAIL = "weltomtavares01@gmail.com";
const PRODUCT_ID = "8cf38205-0f40-4e02-a7cc-d64e4c880b9e";
const PAYMENT_SUPABASE_URL = import.meta.env["VITE_PAYMENT_SUPABASE_URL"] as string;
const PAYMENT_SUPABASE_KEY = import.meta.env["VITE_PAYMENT_SUPABASE_PUBLISHABLE_KEY"] as string;

async function paymentAdminSalesRequest(): Promise<{ orders: Order[]; summary: Summary; product: Pick<Product, "name" | "price_cents" | "active"> }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente no painel.");
  if (!PAYMENT_SUPABASE_URL || !PAYMENT_SUPABASE_KEY) {
    throw new Error("Integração de pagamentos ainda não configurada no site.");
  }

  const response = await fetch(`${PAYMENT_SUPABASE_URL}/functions/v1/get-admin-sales`, {
    method: "GET",
    headers: {
      apikey: PAYMENT_SUPABASE_KEY,
      Authorization: `Bearer ${session.access_token}`,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error([result.error || "Não foi possível carregar as vendas do banco de pagamentos.", result.detail].filter(Boolean).join(" "));
  }
  return result as { orders: Order[]; summary: Summary; product: Pick<Product, "name" | "price_cents" | "active"> };
}

async function paymentAdminRequest(priceCents: number) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente no painel.");
  if (!PAYMENT_SUPABASE_URL || !PAYMENT_SUPABASE_KEY) {
    throw new Error("Integração de pagamentos ainda não configurada no site.");
  }
  const response = await fetch(`${PAYMENT_SUPABASE_URL}/functions/v1/update-product-price`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: PAYMENT_SUPABASE_KEY,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ price_cents: priceCents }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error([result.error || "Não foi possível sincronizar o preço com o checkout.", result.detail].filter(Boolean).join(" "));
  return result as { price_cents: number; active: boolean };
}
const menu = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "orders", label: "Pedidos", icon: ShoppingBag },
  { id: "product", label: "Produto e preço", icon: Package },
  { id: "versions", label: "Versões do APK", icon: Box },
  { id: "trial", label: "Teste grátis", icon: Download },
  { id: "payments", label: "Pagamentos", icon: CreditCard },
] as const;
type Section = (typeof menu)[number]["id"];

const money = (cents: number | null | undefined) =>
  cents == null ? "Não definido" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function AdminDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>("overview");
  const [product, setProduct] = useState<Product | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [price, setPrice] = useState("");
  const [versionName, setVersionName] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [apk, setApk] = useState<File | null>(null);
  const [trialApk, setTrialApk] = useState<File | null>(null);
  const [trialFileName, setTrialFileName] = useState("");
  const [trialActive, setTrialActive] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const [productResult, versionsResult, salesResult] = await Promise.all([
      supabase.from("products").select("*").eq("id", PRODUCT_ID).single(),
      supabase.from("product_versions").select("*").eq("product_id", PRODUCT_ID).order("created_at", { ascending: false }),
      paymentAdminSalesRequest(),
    ]);
    if (productResult.error) throw productResult.error;
    if (versionsResult.error) throw versionsResult.error;
    // O preço e o status vêm do mesmo banco usado pelo checkout, na mesma consulta das vendas.
    const synchronizedProduct = {
      ...productResult.data,
      price_cents: salesResult.product.price_cents,
      active: salesResult.product.active,
    };
    setProduct(synchronizedProduct);
    setPrice(salesResult.product.price_cents == null ? "" : (salesResult.product.price_cents / 100).toFixed(2).replace(".", ","));
    setVersions(versionsResult.data ?? []);
    setOrders(salesResult.orders ?? []);
    setSummary(salesResult.summary ?? {
      total_orders: 0, approved_orders: 0, pending_orders: 0, rejected_orders: 0,
      refunded_orders: 0, approved_revenue_cents: 0, total_customers: 0,
    });
    const { data: trialData } = await (supabase as any).from("trial_config").select("file_name,active").eq("id", "main").maybeSingle();
    setTrialFileName(trialData?.file_name ?? "");
    setTrialActive(Boolean(trialData?.active));
  }, []);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          window.location.replace("/nexor-central/acesso");
          return;
        }
        if (session.user.email?.toLowerCase() !== ADMIN_EMAIL) {
          await supabase.auth.signOut();
          window.location.replace("/nexor-central/acesso");
          return;
        }
        const { data: role, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
        if (roleError) throw roleError;
        if (!role) {
          await supabase.auth.signOut();
          window.location.replace("/nexor-central/acesso");
          return;
        }
        if (!alive) return;
        setUser(session.user);
        setAuthorized(true);
        await loadData();
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Não foi possível carregar o painel.");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void init();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) window.location.replace("/nexor-central/acesso");
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, [loadData]);

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const normalized = price.trim().replace(/\./g, "").replace(",", ".");
      const value = Number(normalized);
      if (!Number.isFinite(value) || value <= 0 || value > 999999) throw new Error("Informe um preço válido maior que zero.");
      const cents = Math.round(value * 100);
      const updated = await paymentAdminRequest(cents);
      setProduct({ ...product, price_cents: updated.price_cents, active: updated.active });
      setPrice((updated.price_cents / 100).toFixed(2).replace(".", ","));
      setNotice("Preço atualizado no banco usado pelo checkout. As próximas compras usarão esse valor.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o preço.");
    } finally { setBusy(false); }
  }

  async function uploadApk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || !user || !apk) return;
    setBusy(true); setError(""); setNotice("");
    let storagePath = "";
    try {
      if (!apk.name.toLowerCase().endsWith(".apk")) throw new Error("Selecione um arquivo com extensão .apk.");
      if (apk.size > 500 * 1024 * 1024) throw new Error("O APK ultrapassa o limite de 500 MB.");
      if (!versionName.trim()) throw new Error("Informe a versão, por exemplo 1.0.0.");
      storagePath = `${product.id}/${Date.now()}-${apk.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: uploadError } = await supabase.storage.from("nexor-apk").upload(storagePath, apk, {
        contentType: "application/vnd.android.package-archive",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { data: version, error: insertError } = await supabase.from("product_versions").insert({
        product_id: product.id,
        version: versionName.trim(),
        storage_path: storagePath,
        file_name: apk.name,
        file_size_bytes: apk.size,
        release_notes: releaseNotes.trim(),
        created_by: user.id,
        status: "draft",
      }).select("*").single();
      if (insertError) {
        await supabase.storage.from("nexor-apk").remove([storagePath]);
        throw insertError;
      }
      const { error: publishError } = await supabase.rpc("publish_product_version", { _version_id: version.id });
      if (publishError) throw publishError;
      const { error: activateError } = await supabase.from("products").update({
        active: product.price_cents != null && product.price_cents > 0,
      }).eq("id", product.id);
      if (activateError) throw activateError;
      setApk(null); setVersionName(""); setReleaseNotes("");
      setNotice("APK enviado e versão publicada. A venda fica ativa quando houver preço definido.");
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível enviar o APK.");
    } finally { setBusy(false); }
  }

  async function uploadTrialApk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !trialApk) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (!trialApk.name.toLowerCase().endsWith(".apk")) throw new Error("Selecione um arquivo .apk.");
      if (trialApk.size > 500 * 1024 * 1024) throw new Error("O APK ultrapassa o limite de 500 MB.");
      const path = `trial/${Date.now()}-${trialApk.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: uploadError } = await supabase.storage.from("nexor-trial-apk").upload(path, trialApk, { contentType: "application/vnd.android.package-archive", upsert: false });
      if (uploadError) throw uploadError;
      const { error: configError } = await (supabase as any).from("trial_config").upsert({ id: "main", apk_path: path, file_name: trialApk.name, active: true, updated_at: new Date().toISOString() });
      if (configError) { await supabase.storage.from("nexor-trial-apk").remove([path]); throw configError; }
      setTrialFileName(trialApk.name); setTrialActive(true); setTrialApk(null);
      setNotice("APK de teste publicado. O cadastro já pode liberar o download.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível publicar o APK de teste."); }
    finally { setBusy(false); }
  }

  async function toggleTrial(active: boolean) {
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: updateError } = await (supabase as any).from("trial_config").update({ active, updated_at: new Date().toISOString() }).eq("id", "main");
      if (updateError) throw updateError;
      setTrialActive(active); setNotice(active ? "Teste grátis ativado." : "Teste grátis pausado.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível alterar o teste grátis."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.replace("/nexor-central/acesso");
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-white"><div className="flex items-center gap-3 text-sm text-white/60"><LoaderCircle size={18} className="animate-spin" /> Validando acesso administrativo...</div></main>;
  if (!authorized || !user) return <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] px-5 text-white"><div className="max-w-md text-center"><ShieldCheck size={28} className="mx-auto text-white/40" /><h1 className="mt-4 text-xl">Acesso não autorizado</h1><p className="mt-2 text-sm text-white/45">{error || "Entre com o e-mail administrativo autorizado."}</p><Link to="/nexor-central/acesso" className="mt-6 inline-block rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black">Ir para o login</Link></div></main>;

  return (
    <main className="min-h-screen bg-[#0b0c0e] text-[#f2f2f0]">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-white/[0.07] bg-[#101214] p-5 lg:flex">
        <Link to="/" className="mb-12 flex items-center gap-3"><span className="text-3xl font-bold tracking-tighter">n↗</span><span className="text-sm font-semibold tracking-wide">NEXOR <small className="block text-[9px] font-normal tracking-[.2em] text-white/35">ADMIN</small></span></Link>
        <p className="mb-3 px-3 text-[10px] tracking-[.18em] text-white/30">GERENCIAMENTO</p>
        <nav className="space-y-1">{menu.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => { setSection(id); setNotice(""); setError(""); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-xs transition ${section === id ? "bg-white/10 text-white" : "text-white/45 hover:bg-white/[0.04] hover:text-white"}`}><Icon size={16} />{label}</button>)}</nav>
        <Link to="/nexor-central/licencas" className="mt-2 flex items-center gap-3 rounded-lg px-3 py-3 text-xs text-white/45 transition hover:bg-white/[0.04] hover:text-white"><KeyRound size={16}/>Licenças</Link>
        <div className="mt-auto border-t border-white/[0.07] pt-4"><button onClick={signOut} className="flex items-center gap-3 px-3 py-2 text-xs text-white/40 hover:text-white"><LogOut size={16} /> Sair da conta</button></div>
      </aside>
      <section className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:ml-64 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
          <div><Link to="/" className="mb-3 inline-flex items-center gap-2 text-xs text-white/35 hover:text-white"><ArrowLeft size={14} /> Site Nexor</Link><h1 className="text-2xl font-medium tracking-tight">{menu.find((item) => item.id === section)?.label}</h1><p className="mt-1 text-xs text-white/40">Conectado como {user.email}</p></div>
          <button onClick={signOut} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-white/60 hover:bg-white/5"><LogOut size={14} /> Sair</button>
        </header>
        <div className="mt-5 flex gap-2 overflow-x-auto lg:hidden">{menu.map(({ id, label }) => <button key={id} onClick={() => setSection(id)} className={`shrink-0 rounded-lg px-3 py-2 text-xs ${section === id ? "bg-white text-black" : "border border-white/10 text-white/55"}`}>{label}</button>)}<Link to="/nexor-central/licencas" className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/55">Licenças</Link></div>
        {error && <div role="alert" className="mt-6 rounded-xl border border-red-400/20 bg-red-400/[0.06] p-4 text-xs leading-5 text-red-100">{error}</div>}
        {notice && <div role="status" className="mt-6 rounded-xl border border-emerald-300/20 bg-emerald-300/[0.06] p-4 text-xs leading-5 text-emerald-100">{notice}</div>}

        {section === "overview" && <div className="mt-7">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { title: "Vendas aprovadas", value: summary?.approved_orders ?? "—", icon: CircleDollarSign },
              { title: "Pedidos pendentes", value: summary?.pending_orders ?? "—", icon: ShoppingBag },
              { title: "Clientes", value: summary?.total_customers ?? "—", icon: Users },
              { title: "Faturamento aprovado", value: summary ? money(summary.approved_revenue_cents) : "—", icon: BarChart3 },
            ].map(({ title, value, icon: Icon }) => <article key={title} className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><div className="flex items-center justify-between text-xs text-white/45"><span>{title}</span><Icon size={17} /></div><p className="mt-6 text-2xl font-medium">{value}</p><p className="mt-2 text-[11px] text-white/30">Dados carregados do Supabase</p></article>)}
          </div>
          <div className="mt-7 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
            <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><h2 className="text-sm font-medium">Pedidos recentes</h2><div className="mt-5 space-y-3">{orders.length ? orders.slice(0, 5).map((order) => <div key={order.id} className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-3 text-xs"><div><p className="text-white/80">{order.product_name_snapshot}</p><p className="mt-1 text-[10px] text-white/50">{order.buyer_email || "E-mail não disponível"}</p><p className="mt-1 text-[10px] text-white/35">{new Date(order.created_at).toLocaleString("pt-BR")}</p></div><div className="text-right"><p>{money(order.amount_cents)}</p><p className="mt-1 text-[10px] text-white/40">{order.status}</p></div></div>) : <p className="py-8 text-center text-xs text-white/35">Nenhum pedido registrado ainda.</p>}</div></section>
            <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><h2 className="text-sm font-medium">Produto publicado</h2><p className="mt-5 text-lg">{product?.name}</p><p className="mt-1 text-sm text-white/50">{money(product?.price_cents)}</p><div className="mt-4 flex items-center gap-2 text-xs">{product?.active ? <><CheckCircle2 size={15} className="text-emerald-300" /> Venda ativa</> : <><FileClock size={15} className="text-amber-200" /> Venda desativada</>}</div><button onClick={() => setSection("product")} className="mt-6 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-white/70 hover:bg-white/5">Configurar produto</button></section>
          </div>
        </div>}

        {section === "product" && <div className="mt-7 grid gap-5 xl:grid-cols-2">
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><div className="flex items-center gap-3"><Package size={19} className="text-white/55" /><h2 className="text-sm font-medium">Produto e preço</h2></div><p className="mt-2 text-xs leading-5 text-white/40">O valor salvo aqui será usado futuramente pelo checkout. Defina o preço em reais.</p>
            <form onSubmit={savePrice} className="mt-7 space-y-4"><label className="block text-xs text-white/55">Nome do produto<input readOnly value={product?.name ?? "Nexor Launcher"} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/70" /></label><label className="block text-xs text-white/55">Preço (R$)<input required inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="30,00" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-lg text-white outline-none focus:border-white/35" /></label><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-xs font-semibold text-black disabled:opacity-50"><Save size={15} /> Salvar preço</button></form>
            <div className="mt-6 rounded-lg border border-white/[0.07] p-4 text-xs text-white/45">Status da venda: <strong className={product?.active ? "text-emerald-300" : "text-amber-200"}>{product?.active ? "Ativa" : "Inativa"}</strong>. Para ativar, é necessário ter preço e uma versão publicada do APK.</div>
          </section>
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><div className="flex items-center gap-3"><ShieldCheck size={19} className="text-white/55" /><h2 className="text-sm font-medium">Armazenamento protegido</h2></div><p className="mt-4 text-xs leading-6 text-white/45">O APK é enviado para o bucket privado <code className="text-white/75">nexor-apk</code>. O arquivo não fica público: somente administradores autenticados podem gerenciá-lo. A liberação aos compradores deverá usar links temporários após confirmação do pagamento.</p><div className="mt-5 flex items-center gap-2 text-xs text-emerald-200"><CheckCircle2 size={15} /> Bucket privado localizado no Supabase</div></section>
        </div>}

        {section === "versions" && <div className="mt-7 grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <section className="h-fit rounded-xl border border-white/[0.08] bg-[#121517] p-6"><div className="flex items-center gap-3"><Upload size={19} className="text-white/55" /><h2 className="text-sm font-medium">Enviar nova versão APK</h2></div><p className="mt-2 text-xs leading-5 text-white/40">O upload será armazenado de forma privada e publicado como versão atual.</p>
            <form onSubmit={uploadApk} className="mt-6 space-y-4"><label className="block text-xs text-white/55">Número da versão<input required value={versionName} onChange={(event) => setVersionName(event.target.value)} placeholder="1.0.0" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-white/35" /></label><label className="block text-xs text-white/55">Arquivo APK<input required type="file" accept=".apk,application/vnd.android.package-archive" onChange={(event) => setApk(event.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/60 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold file:text-black" />{apk && <span className="mt-2 block text-[10px] text-white/40">{apk.name} · {(apk.size / 1024 / 1024).toFixed(1)} MB</span>}</label><label className="block text-xs text-white/55">Notas da versão<textarea value={releaseNotes} onChange={(event) => setReleaseNotes(event.target.value)} rows={3} placeholder="Melhorias e correções..." className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-white/35" /></label><button disabled={busy || !apk} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-xs font-semibold text-black disabled:opacity-50"><Upload size={15} /> {busy ? "Enviando..." : "Enviar e publicar APK"}</button></form>
          </section>
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><h2 className="text-sm font-medium">Histórico de versões</h2><div className="mt-5 space-y-3">{versions.length ? versions.map((version) => <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4"><div><p className="text-sm">Versão {version.version}</p><p className="mt-1 text-[10px] text-white/35">{version.file_name} · {(version.file_size_bytes / 1024 / 1024).toFixed(1)} MB</p><p className="mt-1 text-[10px] text-white/30">{new Date(version.created_at).toLocaleString("pt-BR")}</p></div><span className={`rounded-full border px-3 py-1 text-[10px] ${version.status === "published" ? "border-emerald-300/20 text-emerald-200" : "border-white/10 text-white/45"}`}>{version.status === "published" ? "Publicada" : version.status === "draft" ? "Rascunho" : "Arquivada"}</span></div>) : <p className="py-8 text-center text-xs text-white/35">Nenhuma versão enviada.</p>}</div></section>
        </div>}

        {section === "trial" && <div className="mt-7 grid gap-5 xl:grid-cols-2">
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><div className="flex items-center gap-3"><Download size={19}/><h2 className="text-sm font-medium">APK de teste gratuito</h2></div><p className="mt-3 text-xs leading-6 text-white/45">Este arquivo é independente do APK vendido. Substitua-o aqui sem alterar a versão paga.</p><div className="mt-5 rounded-lg border border-white/[0.07] p-4 text-xs"><p className="text-white/40">Arquivo atual</p><p className="mt-2 text-white/80">{trialFileName || "Nenhum APK publicado"}</p><p className={`mt-2 ${trialActive ? "text-emerald-200" : "text-amber-200"}`}>{trialActive ? "Teste disponível" : "Teste pausado"}</p></div><form onSubmit={uploadTrialApk} className="mt-6 space-y-4"><label className="block text-xs text-white/55">Selecionar APK de teste<input required type="file" accept=".apk,application/vnd.android.package-archive" onChange={event => setTrialApk(event.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-lg border border-white/10 bg-black/20 p-3 text-xs text-white/60 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold file:text-black"/></label><button disabled={busy || !trialApk} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-xs font-semibold text-black disabled:opacity-50"><Upload size={15}/>{busy ? "Enviando..." : "Publicar APK de teste"}</button></form><button disabled={busy || !trialFileName} onClick={() => void toggleTrial(!trialActive)} className="mt-4 rounded-lg border border-white/15 px-4 py-3 text-xs text-white/70 disabled:opacity-40">{trialActive ? "Pausar teste grátis" : "Ativar teste grátis"}</button></section>
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><h2 className="text-sm font-medium">Como funciona</h2><ol className="mt-5 space-y-4 text-xs leading-6 text-white/50"><li>1. O visitante acessa a página Teste grátis e informa nome e e-mail.</li><li>2. O cadastro é salvo no Supabase.</li><li>3. Após o cadastro, o site mostra o download do APK configurado aqui.</li><li>4. O período de uma hora deve ser aplicado pelo próprio APK de teste.</li></ol><p className="mt-5 rounded-lg border border-amber-300/15 bg-amber-300/[0.05] p-4 text-xs leading-5 text-amber-100/70">O link do arquivo de teste é público. O cadastro registra os interessados, mas não impede que alguém compartilhe o endereço do APK.</p></section>
        </div>}

        {section === "orders" && <section className="mt-7 rounded-xl border border-white/[0.08] bg-[#121517] p-6"><h2 className="text-sm font-medium">Todos os pedidos recentes</h2><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-white/35"><tr><th className="pb-3">Pedido</th><th className="pb-3">Comprador (e-mail)</th><th className="pb-3">Produto</th><th className="pb-3">Valor</th><th className="pb-3">Status</th><th className="pb-3">Data</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className="border-t border-white/[0.06] text-white/65"><td className="py-4 font-mono">{order.id.slice(0, 8)}</td><td className="pr-4 text-white/80">{order.buyer_email || "Não informado"}</td><td>{order.product_name_snapshot}</td><td>{money(order.amount_cents)}</td><td>{order.status}</td><td>{new Date(order.created_at).toLocaleString("pt-BR")}</td></tr>)}</tbody></table>{!orders.length && <p className="py-8 text-center text-xs text-white/35">Nenhum pedido registrado ainda.</p>}</div></section>}

        {section === "payments" && <div className="mt-7 grid gap-5 xl:grid-cols-2">
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><div className="flex items-center gap-3"><CreditCard size={19} /><h2 className="text-sm font-medium">Mercado Pago</h2></div><p className="mt-4 text-xs leading-6 text-white/45">O backend de checkout está implementado: Pix com QR Code e código copia e cola, cartão pelo Checkout Pro, webhook com conferência do pagamento na API do Mercado Pago e liberação do APK por link temporário. As três Edge Functions (create-checkout, mercadopago-webhook e order-access) já estão publicadas no projeto Supabase. Os segredos do Mercado Pago devem permanecer cadastrados somente no servidor.</p><div className="mt-5 rounded-lg border border-amber-300/15 bg-amber-300/[0.05] p-4 text-xs leading-5 text-amber-100/70">Não cole seu Access Token nesta tela nem em código do navegador. Ele precisa ser cadastrado como segredo de servidor (MERCADOPAGO_ACCESS_TOKEN). O token nunca deve ser gravado em tabela pública ou enviado ao frontend.</div><div className="mt-5 flex items-center gap-2 text-xs text-amber-100/60"><CheckCircle2 size={15} className="text-emerald-300" /> Edge Functions publicadas · aguardando teste real de pagamento</div></section>
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-6"><h2 className="text-sm font-medium">Fluxo de liberação</h2><ol className="mt-5 space-y-4 text-xs leading-5 text-white/50"><li>1. Cliente informa e-mail e escolhe Pix ou cartão.</li><li>2. Servidor cria a cobrança no Mercado Pago usando o preço salvo no Supabase.</li><li>3. Webhook consulta e valida o pagamento diretamente no Mercado Pago.</li><li>4. Somente após status aprovado o sistema gera um link temporário para o APK privado.</li></ol></section>
        </div>}
        <footer className="mt-10 flex items-center justify-between border-t border-white/[0.07] pt-5 text-[10px] text-white/25"><span className="inline-flex items-center gap-2"><LayoutDashboard size={13} /> Nexor Automotive · Supabase</span><span>{user.email}</span></footer>
      </section>
    </main>
  );
}

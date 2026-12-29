import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CreditCard, Download, LockKeyhole, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type PublicProduct = Pick<Tables<"products">, "name" | "description" | "price_cents" | "currency" | "active">;

export const Route = createFileRoute("/comprar")({
  head: () => ({ meta: [
    { title: "Comprar Nexor Launcher | Nexor Automotive" },
    { name: "description", content: "Adquira o Nexor Launcher para sua central multimídia Android." },
  ] }),
  component: PurchasePage,
});

function PurchasePage() {
  const [email, setEmail] = useState("");
  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    supabase.from("products").select("name,description,price_cents,currency,active").eq("slug", "nexor-launcher").eq("active", true).maybeSingle()
      .then(({ data }) => {
        if (active) setProduct(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const priceLabel = product?.price_cents != null
    ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: product.currency || "BRL" }).format(product.price_cents / 100)
    : "A definir";

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-7 text-[#f2f2f0] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between border-b border-white/[0.07] pb-5">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-wide"><span className="text-2xl font-bold">n↗</span> NEXOR <span className="text-[9px] font-normal tracking-[.2em] text-white/35">LAUNCHER</span></Link>
          <Link to="/admin/login" className="text-xs text-white/35 transition hover:text-white">Área administrativa <ArrowRight size={13} className="ml-1 inline" /></Link>
        </header>
        <div className="grid gap-12 py-14 lg:grid-cols-[1.1fr_.9fr] lg:gap-20 lg:py-20">
          <section>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[10px] tracking-[.16em] text-white/50"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> PRODUTO DIGITAL NEXOR</div>
            <h1 className="mt-7 text-4xl font-medium leading-[1.08] tracking-[-.055em] sm:text-6xl">Sua central.<br /><span className="text-white/40">Do seu jeito.</span></h1>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/55">{product?.description || "Uma experiência minimalista para centrais automotivas Android. Mais organização, acesso rápido aos aplicativos e personalização para deixar sua central com a sua identidade."}</p>
            <div className="mt-10 space-y-5">
              {[{ icon: Smartphone, title: "Feito para centrais Android", text: "Interface horizontal pensada para telas automotivas." }, { icon: Zap, title: "Acesso rápido", text: "Seus atalhos e recursos organizados em uma tela inicial." }, { icon: CheckCircle2, title: "Personalização", text: "Ajuste a aparência para combinar com seu veículo." }, { icon: Download, title: "Entrega digital", text: "Download do instalador após a confirmação do pagamento." }].map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/70"><Icon size={17} /></div><div><h2 className="text-sm font-medium">{title}</h2><p className="mt-1 text-xs leading-5 text-white/40">{text}</p></div></div>)}
            </div>
            <p className="mt-10 text-[11px] leading-5 text-white/30">A compatibilidade depende da versão do Android e das características da central multimídia. Verifique os requisitos antes de instalar.</p>
          </section>
          <aside className="h-fit rounded-2xl border border-white/10 bg-[#131618] p-6 sm:p-8">
            <p className="text-[10px] tracking-[.2em] text-white/40">COMPRA OFICIAL</p>
            <h2 className="mt-3 text-2xl font-medium">{product?.name || "Nexor Launcher"}</h2>
            <p className="mt-1 text-xs text-white/40">Licença digital · Pagamento único</p>
            <div className="my-7 border-t border-white/10" />
            <div className="flex items-end justify-between"><span className="text-xs text-white/45">Valor do produto</span><span className="text-lg font-medium text-white">{loading ? "Carregando..." : priceLabel}</span></div>
            <label className="mt-7 block text-xs text-white/55">E-mail para receber o acesso<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="voce@email.com" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" /></label>
            <button type="button" disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !product} className="mt-5 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-white/15 px-5 py-3.5 text-sm font-medium text-white/40" title="O checkout será ativado após configurar o Mercado Pago">Continuar para pagamento <ArrowRight size={16} /></button>
            <div className="mt-5 flex gap-3 rounded-lg border border-amber-300/15 bg-amber-300/[0.05] p-4"><LockKeyhole size={17} className="mt-0.5 shrink-0 text-amber-100/70" /><p className="text-[11px] leading-5 text-amber-100/65"><strong className="font-medium text-amber-100/85">Checkout em configuração.</strong> O preço é carregado do Supabase. A cobrança será habilitada após configurar o Mercado Pago e a confirmação segura no servidor.</p></div>
            <div className="mt-6 flex items-center justify-center gap-2 text-[10px] text-white/30"><ShieldCheck size={14} /> Pagamento validado e download protegido</div>
            <div className="mt-7 border-t border-white/[0.07] pt-5 text-[10px] leading-5 text-white/30"><p className="flex items-center gap-2"><Check size={12} /> Confirmação de pagamento antes da liberação</p><p className="mt-1 flex items-center gap-2"><Check size={12} /> Link de download individual e temporário</p></div>
          </aside>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] py-6 text-[10px] text-white/25"><Link to="/" className="inline-flex items-center gap-2 hover:text-white/60"><ArrowLeft size={13} /> Voltar ao site</Link><span>© {new Date().getFullYear()} Nexor Launcher</span><span>Produto digital para centrais Android</span></footer>
      </div>
    </main>
  );
}

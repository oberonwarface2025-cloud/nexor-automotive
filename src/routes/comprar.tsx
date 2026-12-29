import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, CheckCircle2, LockKeyhole, ShieldCheck, Smartphone } from "lucide-react";

export const Route = createFileRoute("/comprar")({
  head: () => ({
    meta: [
      { title: "Comprar Nexor Launcher" },
      { name: "description", content: "Conheça a compra oficial do Nexor Launcher para centrais automotivas Android." },
    ],
  }),
  component: PurchasePage,
});

function PurchasePage() {
  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-8 text-[#f2f2f0] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-white/55 transition hover:text-white">
          <ArrowLeft size={16} /> Voltar ao site
        </Link>

        <header className="mt-16 max-w-2xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[11px] tracking-[.16em] text-white/55">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> NEXOR LAUNCHER
          </div>
          <h1 className="text-4xl font-medium tracking-[-.055em] sm:text-6xl">Sua central. <span className="text-white/45">Do seu jeito.</span></h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/55">Uma experiência minimalista para centrais automotivas Android, com atalhos, música e personalização em uma interface feita para a estrada.</p>
        </header>

        <section className="mt-12 grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          <div className="rounded-2xl border border-white/10 bg-[#121416] p-7 sm:p-9">
            <div className="flex items-center gap-3 text-sm text-white/60"><Smartphone size={18} /> Aplicativo para central multimídia Android</div>
            <h2 className="mt-8 text-2xl font-medium tracking-tight">O que acompanha o Nexor</h2>
            <ul className="mt-6 space-y-4 text-sm text-white/65">
              {["Tela inicial automotiva minimalista e personalizável", "Atalhos para os aplicativos instalados", "Experiência pensada para telas horizontais", "Evolução contínua do produto"].map((item) => (
                <li key={item} className="flex items-start gap-3"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" />{item}</li>
              ))}
            </ul>
            <div className="mt-9 rounded-xl border border-white/[0.07] bg-black/20 p-4 text-xs leading-6 text-white/45">
              A compatibilidade depende da versão do Android e das características da central multimídia. Confira os requisitos antes de instalar.
            </div>
          </div>

          <aside className="flex flex-col rounded-2xl border border-white/10 bg-[#151719] p-7 sm:p-9">
            <span className="text-xs tracking-[.16em] text-white/40">COMPRA OFICIAL</span>
            <h2 className="mt-4 text-2xl font-medium">Nexor Launcher</h2>
            <p className="mt-2 text-sm text-white/45">Licença digital · Entrega por download</p>
            <div className="my-7 h-px bg-white/10" />
            <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.06] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-100"><LockKeyhole size={16} /> Vendas em preparação</div>
              <p className="mt-2 text-xs leading-6 text-white/55">O checkout será liberado quando o preço, o arquivo oficial e a integração de pagamento estiverem configurados. Nenhuma cobrança será iniciada nesta etapa.</p>
            </div>
            <button type="button" disabled className="mt-6 flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-white/10 px-5 py-3.5 text-sm font-medium text-white/35" aria-disabled="true">
              Compra temporariamente indisponível <ArrowUpRight size={16} />
            </button>
            <div className="mt-auto flex items-center gap-2 pt-8 text-[11px] text-white/35"><ShieldCheck size={15} /> Pagamento protegido será disponibilizado após configuração.</div>
          </aside>
        </section>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-white/30">
          <span>© {new Date().getFullYear()} Nexor Launcher</span>
          <span>Produto digital para centrais Android</span>
        </footer>
      </div>
    </main>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, BarChart3, Box, CircleDollarSign, Download, FileClock, LayoutDashboard, LogOut, Package, Settings2, ShoppingBag, Users } from "lucide-react";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Painel administrativo | Nexor" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminDashboard,
});

const menu = [
  { label: "Visão geral", icon: LayoutDashboard, active: true },
  { label: "Pedidos", icon: ShoppingBag },
  { label: "Clientes", icon: Users },
  { label: "Produto e preço", icon: Package },
  { label: "Versões do APK", icon: Box },
  { label: "Downloads", icon: Download },
  { label: "Relatórios", icon: BarChart3 },
  { label: "Configurações", icon: Settings2 },
];

function AdminDashboard() {
  return (
    <main className="min-h-screen bg-[#0b0c0e] text-[#f2f2f0]">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-white/[0.07] bg-[#101214] p-5 lg:flex">
        <Link to="/" className="mb-12 flex items-center gap-3"><span className="text-3xl font-bold tracking-tighter">n↗</span><span className="text-sm font-semibold tracking-wide">NEXOR <small className="block text-[9px] font-normal tracking-[.2em] text-white/35">ADMIN</small></span></Link>
        <p className="mb-3 px-3 text-[10px] tracking-[.18em] text-white/30">GERENCIAMENTO</p>
        <nav className="space-y-1">{menu.map(({ label, icon: Icon, active }) => <div key={label} className={`flex items-center gap-3 rounded-lg px-3 py-3 text-xs ${active ? "bg-white/10 text-white" : "text-white/45"}`}><Icon size={16} />{label}</div>)}</nav>
        <div className="mt-auto border-t border-white/[0.07] pt-4"><Link to="/admin/login" className="flex items-center gap-3 px-3 py-2 text-xs text-white/40 hover:text-white"><LogOut size={16} /> Tela de acesso</Link></div>
      </aside>
      <section className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:ml-64 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-6">
          <div><Link to="/" className="mb-3 inline-flex items-center gap-2 text-xs text-white/35 hover:text-white"><ArrowLeft size={14} /> Site Nexor</Link><h1 className="text-2xl font-medium tracking-tight">Visão geral</h1><p className="mt-1 text-xs text-white/40">Central de gerenciamento do Nexor Launcher</p></div>
          <Link to="/admin/login" className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-white/60 hover:bg-white/5">Acesso administrativo <ArrowUpRight size={14} /></Link>
        </header>
        <div className="mt-7 flex gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-4 text-xs leading-5 text-amber-100/75"><FileClock size={18} className="mt-0.5 shrink-0" /><p><strong className="font-medium text-amber-100">Painel em preparação.</strong> Esta é a estrutura visual do painel. Dados reais, ações de gerenciamento e proteção por sessão serão ativados ao conectar banco de dados e autenticação. Nenhum número abaixo é inventado.</p></div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[{ title: "Vendas aprovadas", icon: CircleDollarSign, value: "—", note: "Aguardando integração" }, { title: "Pedidos pendentes", icon: ShoppingBag, value: "—", note: "Aguardando integração" }, { title: "Clientes", icon: Users, value: "—", note: "Aguardando integração" }, { title: "Downloads", icon: Download, value: "—", note: "Aguardando integração" }].map(({ title, icon: Icon, value, note }) => <article key={title} className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><div className="flex items-center justify-between text-xs text-white/45"><span>{title}</span><Icon size={17} /></div><p className="mt-6 text-3xl font-medium">{value}</p><p className="mt-2 text-[11px] text-white/30">{note}</p></article>)}
        </div>
        <div className="mt-8 grid gap-5 xl:grid-cols-[1.4fr_.8fr]">
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-medium">Pedidos recentes</h2><span className="text-[10px] text-white/30">ÚLTIMAS VENDAS</span></div><div className="mt-8 flex min-h-40 flex-col items-center justify-center text-center"><ShoppingBag size={25} className="text-white/20" /><p className="mt-3 text-sm text-white/50">Nenhum pedido carregado</p><p className="mt-1 text-xs text-white/30">Os pedidos aparecerão aqui após a integração.</p></div></section>
          <section className="rounded-xl border border-white/[0.08] bg-[#121517] p-5"><h2 className="text-sm font-medium">Configuração do produto</h2><div className="mt-5 space-y-4 text-xs">{["Preço e moeda", "Arquivo APK oficial", "Versão atual", "Integração Mercado Pago", "Entrega de e-mail"].map((item) => <div key={item} className="flex items-center justify-between border-b border-white/[0.06] pb-3 text-white/50"><span>{item}</span><span className="rounded-full border border-amber-300/15 px-2 py-1 text-[9px] text-amber-100/60">Pendente</span></div>)}</div></section>
        </div>
        <footer className="mt-10 flex items-center gap-2 border-t border-white/[0.07] pt-5 text-[10px] text-white/25"><LayoutDashboard size={13} /> Nexor Automotive · Administração</footer>
      </section>
    </main>
  );
}

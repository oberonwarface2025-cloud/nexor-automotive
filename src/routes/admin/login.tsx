import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [{ title: "Acesso administrativo | Nexor" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminLogin,
});

function AdminLogin() {
  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
      <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center">
        <Link to="/" className="mb-12 inline-flex items-center gap-2 text-sm text-white/45 hover:text-white"><ArrowLeft size={16} /> Voltar ao site</Link>
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]"><LockKeyhole size={22} /></div>
        <p className="text-[11px] tracking-[.2em] text-white/40">NEXOR AUTOMOTIVE / ADMIN</p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">Acesso administrativo</h1>
        <p className="mt-3 text-sm leading-6 text-white/50">Área restrita para gerenciamento de vendas, clientes e versões do Nexor Launcher.</p>
        <form className="mt-9 space-y-4" onSubmit={(event) => event.preventDefault()}>
          <label className="block text-xs text-white/60">E-mail administrativo<input type="email" autoComplete="username" placeholder="seu-email@dominio.com" className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" /></label>
          <label className="block text-xs text-white/60">Senha<input type="password" autoComplete="current-password" placeholder="Sua senha" className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" /></label>
          <button type="submit" disabled className="w-full cursor-not-allowed rounded-lg bg-white/15 px-4 py-3 text-sm font-medium text-white/40">Login será ativado na configuração de autenticação</button>
        </form>
        <div className="mt-6 flex gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-4 text-xs leading-5 text-amber-100/70"><ShieldCheck size={17} className="mt-0.5 shrink-0" /><p>O formulário visual está pronto. A validação segura de credenciais e a sessão administrativa serão conectadas ao serviço de autenticação antes de liberar o acesso.</p></div>
      </div>
    </main>
  );
}

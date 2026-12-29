import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, LogOut, Package, ReceiptText, Users, GitBranch, Download, ScrollText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/_admin")({
  beforeLoad: async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw redirect({ to: "/admin/login" });
    const { data: isAdmin, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (error || !isAdmin) throw redirect({ to: "/admin/login" });
  },
  component: AdminLayout,
});

const links = [
  { to: "/admin", label: "Visão geral", icon: LayoutDashboard },
  { to: "/admin/pedidos", label: "Pedidos", icon: ReceiptText },
  { to: "/admin/clientes", label: "Clientes", icon: Users },
  { to: "/admin/produto", label: "Produto e preço", icon: Package },
  { to: "/admin/versoes", label: "Versões", icon: GitBranch },
  { to: "/admin/downloads", label: "Downloads", icon: Download },
  { to: "/admin/auditoria", label: "Auditoria", icon: ScrollText },
] as const;

function AdminLayout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/admin/login", replace: true });
  }
  return <div className="min-h-screen bg-background text-foreground">
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <Link to="/admin" className="text-xl font-semibold tracking-tight">nexor<span className="ml-2 text-[10px] font-normal uppercase tracking-[0.2em] text-muted-foreground">admin</span></Link>
        <nav aria-label="Navegação administrativa" className="flex flex-wrap gap-1">
          {links.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" activeProps={{ className: "bg-accent text-foreground" }}><Icon size={15} />{label}</Link>)}
        </nav>
        <button onClick={signOut} className="inline-flex items-center gap-2 self-start rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground lg:self-auto"><LogOut size={15} />Sair</button>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8"><Outlet /></main>
  </div>;
}

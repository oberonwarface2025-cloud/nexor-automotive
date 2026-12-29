import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "weltontavares01@gmail.com";

export const Route = createFileRoute("/minha-nexor")({
  head: () => ({ meta: [{ title: "Minha Nexor | Nexor Launcher" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: MinhaNexor,
});

function MinhaNexor() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        window.location.replace("/minha-nexor/acesso");
        return;
      }
      const { data: role, error } = await supabase.from("user_roles").select("role")
        .eq("user_id", session.user.id).eq("role", "admin").maybeSingle();
      if (!active) return;
      if (error) {
        setLoading(false);
        return;
      }
      if (session.user.email?.toLowerCase() === ADMIN_EMAIL && role) {
        window.location.replace("/nexor-central");
        return;
      }
      setEmail(session.user.email ?? "");
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.replace("/minha-nexor/acesso");
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">Carregando sua área Nexor...</main>;

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <div><p className="text-xs tracking-[.2em] text-white/40">NEXOR LAUNCHER</p><h1 className="mt-2 text-3xl font-medium">Minha Nexor</h1></div>
          <button onClick={signOut} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-white/65 hover:bg-white/5"><LogOut size={14}/> Sair</button>
        </header>
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="flex items-center gap-3"><UserRound size={20}/><div><h2 className="text-base">Olá!</h2><p className="mt-1 text-xs text-white/45">{email}</p></div></div>
          <p className="mt-6 text-sm leading-6 text-white/65">Sua conta foi autenticada como cliente. Esta área será usada para acompanhar sua licença, compras, atualizações e solicitações de suporte.</p>
          <p className="mt-3 text-xs text-white/35">Os recursos de pedidos e suporte serão disponibilizados após a integração segura dos dados da compra à sua conta.</p>
        </section>
      </div>
    </main>
  );
}

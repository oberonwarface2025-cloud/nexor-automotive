import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LogOut, UserRound, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ACCESS_SESSION_MARKER = "nexor.explicit-login-user";

const ADMIN_EMAIL = "weltomtavares01@gmail.com";

export const Route = createFileRoute("/minha-nexor/area")({
  head: () => ({ meta: [{ title: "Minha conta | Nexor Launcher" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: MinhaNexor,
});

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), 12000);
    promise.then(
      (value) => { window.clearTimeout(timer); resolve(value); },
      (error) => { window.clearTimeout(timer); reject(error); },
    );
  });
}

function MinhaNexor() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const initialLoadStarted = useRef(false);

  async function loadAccount() {
    setLoading(true);
    setError("");
    try {
      const { data: { session }, error: sessionError } = await withTimeout(
        supabase.auth.getSession(),
        "A autenticação está demorando para responder. Verifique sua conexão e tente novamente.",
      );
      if (sessionError) throw sessionError;
      const explicitUserId = window.sessionStorage.getItem(ACCESS_SESSION_MARKER);
      if (!session || !explicitUserId || explicitUserId !== session.user.id) {
        window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
        window.location.replace("/minha-nexor/acesso");
        return;
      }

      const { data: role, error: roleError } = await withTimeout(
        supabase.from("user_roles").select("role")
          .eq("user_id", session.user.id).eq("role", "admin").maybeSingle(),
        "Não foi possível validar o tipo da conta. Tente novamente.",
      );
      if (roleError) throw roleError;

      if (session.user.email?.toLowerCase() === ADMIN_EMAIL && role) {
        window.location.replace("/nexor-central");
        return;
      }
      setEmail(session.user.email ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar sua conta.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // React StrictMode pode executar o efeito duas vezes durante a montagem em desenvolvimento.
    // Evita duas validações simultâneas e alternância repetida entre carregamento e conteúdo.
    if (initialLoadStarted.current) return;
    initialLoadStarted.current = true;
    void loadAccount();
  }, []);

  async function signOut() {
    window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
    await supabase.auth.signOut({ scope: "local" });
    window.location.replace("/minha-nexor/acesso");
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">Carregando sua área Nexor...</main>;

  if (error) return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] px-5 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-7 text-center">
        <h1 className="text-xl font-medium">Não foi possível carregar sua área</h1>
        <p role="alert" className="mt-3 text-sm leading-6 text-white/55">{error}</p>
        <button onClick={() => void loadAccount()} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black"><RefreshCw size={15}/> Tentar novamente</button>
      </div>
    </main>
  );

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <div><p className="text-xs tracking-[.2em] text-white/40">NEXOR LAUNCHER</p><h1 className="mt-2 text-3xl font-medium">Minha conta</h1></div>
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

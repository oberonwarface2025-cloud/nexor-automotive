import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [
    { title: "Acesso administrativo — Nexor Launcher" },
    { name: "description", content: "Acesso restrito à administração do Nexor Launcher." },
    { property: "og:title", content: "Acesso administrativo — Nexor Launcher" },
    { property: "og:description", content: "Área restrita do Nexor Launcher." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminLogin,
});

const AUTHORIZED_EMAIL = "weltomtavares01@gmail.com";
type Mode = "login" | "signup" | "forgot";

function AdminLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
      if (isAdmin) await navigate({ to: "/admin" });
    });
  }, [navigate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin/reset-password` });
        if (resetError) throw resetError;
        setMessage("Se o e-mail estiver autorizado, você receberá as instruções de recuperação.");
        return;
      }
      if (mode === "signup") {
        if (email.trim().toLowerCase() !== AUTHORIZED_EMAIL) throw new Error("Este e-mail não está autorizado a criar o acesso administrativo.");
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/admin/login` },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage("Confirme o e-mail do administrador para concluir a criação do acesso.");
          return;
        }
        await navigate({ to: "/admin" });
        return;
      }
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (signInError) throw signInError;
      await navigate({ to: "/admin" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível concluir o acesso.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 text-foreground">
    <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-2xl">
      <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-foreground"><ShieldCheck size={24} /></div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Nexor Launcher</p>
      <h1 className="mt-2 text-2xl font-medium">{mode === "signup" ? "Criar acesso do administrador" : mode === "forgot" ? "Recuperar senha" : "Acesso administrativo"}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Área restrita. Somente o e-mail autorizado pode administrar o Nexor Launcher.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm">E-mail
          <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
        </label>
        {mode !== "forgot" && <label className="block text-sm">Senha
          <input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring" />
        </label>}
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}</p>}
        {message && <p role="status" className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">{message}</p>}
        <button disabled={busy} className="button button-primary w-full disabled:opacity-60">{busy ? "Aguarde…" : mode === "signup" ? "Criar acesso" : mode === "forgot" ? "Enviar recuperação" : "Entrar"}<ArrowRight size={16} /></button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
        <button onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setMessage(""); }} className="hover:text-foreground">{mode === "signup" ? "Já tenho acesso" : "Criar senha inicial"}</button>
        {mode !== "forgot" ? <button onClick={() => { setMode("forgot"); setError(""); setMessage(""); }} className="hover:text-foreground">Esqueci a senha</button> : <button onClick={() => setMode("login")} className="hover:text-foreground">Voltar ao login</button>}
      </div>
    </div>
  </main>;
}

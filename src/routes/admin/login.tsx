import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, ShieldCheck, Mail, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "weltomtavares01@gmail.com";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [{ title: "Acesso administrativo | Nexor" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AdminLogin,
});

function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedEmail !== ADMIN_EMAIL) {
      setError("Este e-mail não está autorizado para administrar o Nexor.");
      return;
    }
    if (mode !== "reset" && password.length < 8) {
      setError("Use uma senha com pelo menos 8 caracteres.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { emailRedirectTo: window.location.origin + "/admin/login" },
        });
        if (authError) throw authError;
        if (data.session) {
          setMessage("Acesso criado. Entrando no painel...");
          window.location.assign("/admin");
        } else {
          setMessage("Enviamos um link de confirmação para seu e-mail. Confirme o endereço e depois entre com sua senha.");
        }
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin + "/admin/login",
        });
        if (authError) throw authError;
        setMessage("Se o cadastro existir, enviaremos as instruções de recuperação para seu e-mail.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (authError) throw authError;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Não foi possível validar sua sessão.");
        const { data: role, error: roleError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("role", "admin")
          .maybeSingle();
        if (roleError) throw roleError;
        if (!role) {
          await supabase.auth.signOut();
          throw new Error("Sua conta ainda não recebeu a permissão administrativa. Confirme o e-mail e tente novamente.");
        }
        window.location.assign("/admin");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir o acesso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
      <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center">
        <Link to="/" className="mb-12 inline-flex items-center gap-2 text-sm text-white/45 hover:text-white"><ArrowLeft size={16} /> Voltar ao site</Link>
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]"><LockKeyhole size={22} /></div>
        <p className="text-[11px] tracking-[.2em] text-white/40">NEXOR AUTOMOTIVE / ADMIN</p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">{mode === "register" ? "Criar primeiro acesso" : mode === "reset" ? "Recuperar senha" : "Acesso administrativo"}</h1>
        <p className="mt-3 text-sm leading-6 text-white/50">Entre com o e-mail autorizado para gerenciar vendas, preço e versões do Nexor Launcher.</p>
        <form className="mt-9 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-xs text-white/60">E-mail administrativo<input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none focus:border-white/35" /></label>
          {mode !== "reset" && <label className="block text-xs text-white/60">Senha<input required minLength={8} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 8 caracteres" className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" /></label>}
          {error && <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/[0.06] p-3 text-xs leading-5 text-red-200">{error}</p>}
          {message && <p role="status" className="rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] p-3 text-xs leading-5 text-emerald-100">{message}</p>}
          <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-white/85 disabled:cursor-wait disabled:opacity-60">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
            {busy ? "Aguarde..." : mode === "register" ? "Criar acesso administrativo" : mode === "reset" ? "Enviar recuperação" : "Entrar no painel"}
          </button>
        </form>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-xs text-white/45">
          {mode !== "login" && <button type="button" onClick={() => { setMode("login"); setError(""); setMessage(""); }} className="hover:text-white">Voltar ao login</button>}
          {mode === "login" && <button type="button" onClick={() => { setMode("register"); setError(""); setMessage(""); }} className="hover:text-white">Primeiro acesso? Criar conta</button>}
          {mode === "login" && <button type="button" onClick={() => { setMode("reset"); setError(""); setMessage(""); }} className="hover:text-white">Esqueci minha senha</button>}
        </div>
        <div className="mt-7 flex gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-4 text-xs leading-5 text-white/50"><Mail size={17} className="mt-0.5 shrink-0" /><p>O acesso é restrito a {ADMIN_EMAIL}. No primeiro acesso, crie sua conta e confirme o e-mail recebido. A permissão de administrador é concedida pelo Supabase.</p></div>
      </div>
    </main>
  );
}

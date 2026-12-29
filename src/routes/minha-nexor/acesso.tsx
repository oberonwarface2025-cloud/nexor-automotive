import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, ShieldCheck, LoaderCircle, UserRound, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/minha-nexor/acesso")({
  head: () => ({
    meta: [
      { title: "Minha Nexor | Acesse sua conta" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AccountAccess,
});

const ACCESS_SESSION_MARKER = "nexor.explicit-login-user";

function AccountAccess() {
  useEffect(() => {
    // Qualquer visita ao formulário invalida a autorização temporária da área.
    window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
  }, []);
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function changeMode(nextMode: "login" | "register" | "reset") {
    setMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  }

  async function routeUser(userId?: string) {
    const id = userId ?? (await supabase.auth.getUser()).data.user?.id;
    if (!id) throw new Error("Não foi possível validar sua conta.");

    // A role vem da tabela protegida no Supabase. Nunca confiar em dados do formulário.
    const { data: role, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", id)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError) throw roleError;
    if (role) {
      window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
      window.location.assign("/nexor-central");
      return;
    }
    // Só libera a área após autenticação explícita feita neste formulário.
    window.sessionStorage.setItem(ACCESS_SESSION_MARKER, id);
    window.location.assign("/minha-nexor/area");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const normalizedEmail = email.trim().toLowerCase();

    if (mode === "register") {
      if (name.trim().length < 2) {
        setError("Informe seu nome completo para criar a conta.");
        return;
      }
      if (password.length < 8) {
        setError("Crie uma senha com pelo menos 8 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("As senhas não coincidem. Confira e tente novamente.");
        return;
      }
    } else if (mode === "login" && password.length < 1) {
      setError("Informe sua senha para entrar.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin + "/minha-nexor/acesso",
          },
        });
        if (authError) throw authError;

        if (data.session && data.user) {
          setMessage("Conta criada com sucesso. Abrindo sua área Nexor...");
          await routeUser(data.user.id);
        } else {
          setMessage("Cadastro iniciado! Enviamos um link de confirmação para seu e-mail. Confirme o endereço e depois entre com seu e-mail e senha.");
          setMode("login");
          setPassword("");
          setConfirmPassword("");
        }
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin + "/minha-nexor/acesso",
        });
        if (authError) throw authError;
        setMessage("Se existir uma conta com esse e-mail, enviaremos as instruções para redefinir sua senha.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (authError) throw authError;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Não foi possível validar sua sessão.");
        await routeUser(user.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir o acesso. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  const isRegister = mode === "register";
  const isReset = mode === "reset";

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
      <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center">
        <Link to="/" className="mb-10 inline-flex items-center gap-2 text-sm text-white/45 transition hover:text-white">
          <ArrowLeft size={16} /> Voltar ao site
        </Link>

        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
          <LockKeyhole size={22} />
        </div>

        <p className="text-[11px] tracking-[.2em] text-white/40">NEXOR LAUNCHER</p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">
          {isRegister ? "Crie sua conta" : isReset ? "Recuperar senha" : "Bem-vindo de volta"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-white/50">
          {isRegister
            ? "Cadastre seus dados para ter sua própria área Nexor."
            : isReset
              ? "Informe o e-mail cadastrado para receber o link de recuperação."
              : "Entre com seu e-mail e senha para acessar sua área Nexor."}
        </p>

        {!isReset && (
          <div className="mt-7 grid grid-cols-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => changeMode("login")}
              aria-pressed={mode === "login"}
              className={`rounded-lg px-3 py-2.5 text-sm transition ${mode === "login" ? "bg-white text-black" : "text-white/50 hover:text-white"}`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => changeMode("register")}
              aria-pressed={isRegister}
              className={`rounded-lg px-3 py-2.5 text-sm transition ${isRegister ? "bg-white text-black" : "text-white/50 hover:text-white"}`}
            >
              Criar conta
            </button>
          </div>
        )}

        <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
          {isRegister && (
            <label className="block text-xs text-white/60">
              Nome completo
              <span className="relative mt-2 block">
                <UserRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Como podemos chamar você?"
                  className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"
                />
              </span>
            </label>
          )}

          <label className="block text-xs text-white/60">
            E-mail
            <span className="relative mt-2 block">
              <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                required
                type="email"
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@email.com"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"
              />
            </span>
          </label>

          {!isReset && (
            <label className="block text-xs text-white/60">
              Senha
              <input
                required
                minLength={isRegister ? 8 : 1}
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegister ? "Crie uma senha (mínimo 8 caracteres)" : "Digite sua senha"}
                className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"
              />
            </label>
          )}

          {isRegister && (
            <label className="block text-xs text-white/60">
              Confirmar senha
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Digite a senha novamente"
                className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"
              />
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/[0.06] p-3 text-xs leading-5 text-red-200">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] p-3 text-xs leading-5 text-emerald-100">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3.5 text-sm font-semibold text-black transition hover:bg-white/85 disabled:cursor-wait disabled:opacity-60"
          >
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
            {busy ? "Aguarde..." : isRegister ? "Criar minha conta" : isReset ? "Enviar link de recuperação" : "Entrar na minha conta"}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-xs text-white/45">
          {mode === "login" && (
            <button type="button" onClick={() => changeMode("reset")} className="hover:text-white">
              Esqueci minha senha
            </button>
          )}
          {isReset && (
            <button type="button" onClick={() => changeMode("login")} className="hover:text-white">
              Voltar ao login
            </button>
          )}
        </div>

        <p className="mt-8 text-[10px] leading-5 text-white/30">
          Seus dados são usados para identificar sua conta e proteger o acesso à sua área Nexor.
        </p>
      </div>
    </main>
  );
}

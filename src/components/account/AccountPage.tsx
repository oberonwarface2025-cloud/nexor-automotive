import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, ShieldCheck, LoaderCircle, UserRound, Mail, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const ACCESS_SESSION_MARKER = "nexor.login-confirmed-v3";

function AccountPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authenticatedEmail, setAuthenticatedEmail] = useState("");
  const [checkingSession, setCheckingSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Uma sessão antiga do navegador, sozinha, nunca abre a área do cliente.
  // O marcador novo só é criado depois de um login concluído neste formulário.
  useEffect(() => {
    let active = true;
    const confirmedUserId = window.sessionStorage.getItem(ACCESS_SESSION_MARKER);

    // Sem uma autenticação explícita nesta aba, mostra o formulário imediatamente.
    // Não consulta a sessão persistida do Supabase em visitas comuns ao login.
    if (!confirmedUserId) {
      setCheckingSession(false);
      return () => { active = false; };
    }

    setCheckingSession(true);
    void (async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (!active) return;
        if (data.session && data.session.user.id === confirmedUserId) {
          setAuthenticatedEmail(data.session.user.email ?? "");
        } else {
          window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
        }
      } catch (cause) {
        if (active) {
          window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
          setError(cause instanceof Error ? cause.message : "Não foi possível verificar a sessão.");
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    })();

    return () => { active = false; };
  }, []);

  function changeMode(nextMode: "login" | "register" | "reset") {
    setMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  }

  async function finishAuthentication(userId: string, userEmail: string) {
    // A permissão administrativa vem do banco, nunca dos campos informados.
    const { data: adminRole, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError) throw roleError;

    if (adminRole) {
      window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
      void navigate({ to: "/nexor-central" });
      return;
    }

    window.sessionStorage.setItem(ACCESS_SESSION_MARKER, userId);
    setAuthenticatedEmail(userEmail);
    setPassword("");
    setConfirmPassword("");
    setMessage("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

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
    } else if (mode === "login" && !password) {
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
            emailRedirectTo: window.location.origin + "/minha-nexor",
          },
        });
        if (authError) throw authError;

        if (data.session && data.user) {
          await finishAuthentication(data.user.id, data.user.email ?? normalizedEmail);
        } else {
          setMessage("Cadastro iniciado. Enviamos um link de confirmação para seu e-mail. Confirme o endereço e depois entre com sua senha.");
          setMode("login");
          setPassword("");
          setConfirmPassword("");
        }
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: window.location.origin + "/minha-nexor",
        });
        if (authError) throw authError;
        setMessage("Se existir uma conta com esse e-mail, enviaremos as instruções para redefinir sua senha.");
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (authError) throw authError;
        if (!data.user) throw new Error("Não foi possível validar sua conta.");
        await finishAuthentication(data.user.id, data.user.email ?? normalizedEmail);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir o acesso. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    window.sessionStorage.removeItem(ACCESS_SESSION_MARKER);
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      setAuthenticatedEmail("");
      setPassword("");
      setMode("login");
      setMessage("Você saiu da sua conta.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível encerrar a sessão.");
    } finally {
      setBusy(false);
    }
  }

  const isRegister = mode === "register";
  const isReset = mode === "reset";

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">
        <span className="inline-flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Verificando sua conta...</span>
      </main>
    );
  }

  if (authenticatedEmail) {
    return (
      <main className="min-h-screen bg-[#0b0c0e] px-5 py-10 text-[#f2f2f0]">
        <div className="mx-auto max-w-4xl">
          <header className="flex items-center justify-between border-b border-white/10 pb-6">
            <div><p className="text-xs tracking-[.2em] text-white/40">NEXOR LAUNCHER</p><h1 className="mt-2 text-3xl font-medium">Minha conta</h1></div>
            <button onClick={() => void signOut()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs text-white/65 hover:bg-white/5 disabled:opacity-50"><LogOut size={14} /> Sair</button>
          </header>
          <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex items-center gap-3"><UserRound size={20} /><div><h2 className="text-base">Olá!</h2><p className="mt-1 text-xs text-white/45">{authenticatedEmail}</p></div></div>
            <p className="mt-6 text-sm leading-6 text-white/65">Sua conta foi autenticada. Esta área será usada para acompanhar sua licença, compras, atualizações e solicitações de suporte.</p>
            <p className="mt-3 text-xs text-white/35">Os recursos de pedidos e suporte serão disponibilizados após a integração segura dos dados da compra à sua conta.</p>
          </section>
          {error && <p role="alert" className="mt-4 text-xs text-red-200">{error}</p>}
        </div>
      </main>
    );
  }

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
            <button type="button" onClick={() => changeMode("login")} aria-pressed={mode === "login"} className={`rounded-lg px-3 py-2.5 text-sm transition ${mode === "login" ? "bg-white text-black" : "text-white/50 hover:text-white"}`}>
              Entrar
            </button>
            <button type="button" onClick={() => changeMode("register")} aria-pressed={isRegister} className={`rounded-lg px-3 py-2.5 text-sm transition ${isRegister ? "bg-white text-black" : "text-white/50 hover:text-white"}`}>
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
                <input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Como podemos chamar você?" className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" />
              </span>
            </label>
          )}

          <label className="block text-xs text-white/60">
            E-mail
            <span className="relative mt-2 block">
              <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
              <input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@email.com" className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" />
            </span>
          </label>

          {!isReset && (
            <label className="block text-xs text-white/60">
              Senha
              <input required minLength={isRegister ? 8 : 1} type="password" autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? "Crie uma senha (mínimo 8 caracteres)" : "Digite sua senha"} className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" />
            </label>
          )}

          {isRegister && (
            <label className="block text-xs text-white/60">
              Confirmar senha
              <input required minLength={8} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Digite a senha novamente" className="mt-2 w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" />
            </label>
          )}

          {error && <p role="alert" className="rounded-lg border border-red-400/20 bg-red-400/[0.06] p-3 text-xs leading-5 text-red-200">{error}</p>}
          {message && <p role="status" className="rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] p-3 text-xs leading-5 text-emerald-100">{message}</p>}

          <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-3.5 text-sm font-semibold text-black transition hover:bg-white/85 disabled:cursor-wait disabled:opacity-60">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
            {busy ? "Aguarde..." : isRegister ? "Criar minha conta" : isReset ? "Enviar link de recuperação" : "Entrar na minha conta"}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-xs text-white/45">
          {mode === "login" && <button type="button" onClick={() => changeMode("reset")} className="hover:text-white">Esqueci minha senha</button>}
          {isReset && <button type="button" onClick={() => changeMode("login")} className="hover:text-white">Voltar ao login</button>}
        </div>

        <p className="mt-8 text-[10px] leading-5 text-white/30">
          Seus dados são usados para identificar sua conta e proteger o acesso à sua área Nexor.
        </p>
      </div>
    </main>
  );
}


export default AccountPage;

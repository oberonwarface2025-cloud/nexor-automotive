import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin/reset-password")({
  head: () => ({ meta: [
    { title: "Redefinir senha — Nexor Launcher" },
    { name: "description", content: "Redefinição segura da senha administrativa." },
    { property: "og:title", content: "Redefinir senha — Nexor Launcher" },
    { property: "og:description", content: "Redefinição segura da senha administrativa." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("type") !== "recovery") {
      setError("O link de recuperação é inválido ou expirou. Solicite uma nova recuperação.");
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      else setError("O link de recuperação é inválido ou expirou. Solicite uma nova recuperação.");
    });
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setMessage("Senha atualizada. Você já pode entrar no painel.");
    setTimeout(() => navigate({ to: "/admin/login" }), 1200);
  }

  return <main className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
    <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-border bg-card p-7">
      <h1 className="text-2xl font-medium">Redefinir senha</h1>
      <p className="mt-2 text-sm text-muted-foreground">Escolha uma nova senha para o acesso administrativo.</p>
      {ready && <label className="mt-6 block text-sm">Nova senha
        <input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" />
      </label>}
      {error && <p role="alert" className="mt-5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">{message}</p>}
      {ready && <button disabled={busy} className="button button-primary mt-6 w-full disabled:opacity-60">{busy ? "Salvando…" : "Salvar nova senha"}</button>}
    </form>
  </main>;
}

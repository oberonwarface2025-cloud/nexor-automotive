import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Download, LoaderCircle, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type TrialConfig = { apk_path: string | null; file_name: string | null; active: boolean };
export const Route = createFileRoute("/teste-gratis")({
  head: () => ({ meta: [
    { title: "Teste grátis por 1 hora | Nexor Launcher" },
    { name: "description", content: "Cadastre-se para baixar e experimentar o Nexor Launcher por uma hora." },
    { name: "robots", content: "noindex,nofollow" },
  ] }),
  component: TrialPage,
});

function TrialPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [config, setConfig] = useState<TrialConfig | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.resolve(supabase.from("trial_config" as never).select("apk_path,file_name,active").eq("id", "main").maybeSingle())
      .then(({ data, error: cause }) => {
        if (!alive) return;
        if (cause) throw cause;
        const row = data as unknown as TrialConfig | null;
        setConfig(row);
        if (row?.active && row.apk_path) {
          const { data: urlData } = supabase.storage.from("nexor-trial-apk").getPublicUrl(row.apk_path, { download: row.file_name || true });
          setDownloadUrl(urlData.publicUrl);
        }
      })
      .catch(() => { if (alive) setConfig(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { error: insertError } = await (supabase as any).from("trial_leads").insert({
        name: name.trim(),
        email: email.trim().toLowerCase(),
      });
      if (insertError && insertError.code !== "23505") throw insertError;
      // The registration is valid even when the trial APK has not been published yet.
      if (config?.active && config.apk_path) {
        const { data: urlData } = supabase.storage.from("nexor-trial-apk").getPublicUrl(config.apk_path, { download: config.file_name || true });
        setDownloadUrl(urlData.publicUrl);
      }
      setSuccess(true);
    } catch (cause) {
      const dbError = cause && typeof cause === "object"
        ? cause as { code?: string; message?: string }
        : {};
      const dbMessage = (dbError.message ?? "").toLowerCase();

      // Registrar o motivo no console facilita o diagnóstico sem expor detalhes técnicos ao visitante.
      console.error("[Nexor] Falha ao registrar teste grátis:", cause);

      if (dbError.code === "42P01" || dbError.code === "PGRST205" || dbMessage.includes("trial_leads")) {
        setError("O cadastro do teste grátis ainda não está configurado no banco de dados. A equipe Nexor precisa concluir essa configuração antes de receber novas inscrições.");
      } else if (dbError.code === "42501" || dbMessage.includes("row-level security") || dbMessage.includes("permission denied")) {
        setError("O banco de dados ainda não autorizou o cadastro público do teste grátis. A configuração de acesso precisa ser corrigida.");
      } else if (dbMessage.includes("failed to fetch") || dbMessage.includes("network")) {
        setError("Não foi possível conectar ao serviço de cadastro. Verifique sua conexão e tente novamente.");
      } else {
        setError("Não foi possível concluir o cadastro. Confira os dados e tente novamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-screen bg-[#0b0c0e] px-5 py-7 text-[#f2f2f0] sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="flex items-center justify-between border-b border-white/[0.07] pb-5">
        <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-wide"><span className="text-2xl font-bold">n↗</span> NEXOR <span className="text-[9px] font-normal tracking-[.2em] text-white/35">LAUNCHER</span></Link>
        <Link to="/" className="inline-flex items-center gap-2 text-xs text-white/45 hover:text-white"><ArrowLeft size={14}/> Voltar ao site</Link>
      </header>
      <div className="grid gap-12 py-14 lg:grid-cols-[1fr_.85fr] lg:items-center lg:py-24">
        <section>
          <span className="inline-flex items-center gap-2 text-[10px] tracking-[.2em] text-white/45"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> EXPERIÊNCIA NEXOR</span>
          <h1 className="mt-6 text-4xl font-medium leading-[1.08] tracking-[-.055em] sm:text-6xl">Experimente.<br/><span className="text-white/45">Antes de decidir.</span></h1>
          <p className="mt-6 max-w-lg text-sm leading-7 text-white/55">Conheça o Nexor Launcher na sua própria central multimídia Android. O período de teste é de uma hora.</p>
          <div className="mt-9 space-y-4 text-xs text-white/55">
            <p className="flex items-center gap-3"><CheckCircle2 size={17}/> Teste grátis por 1 hora</p>
            <p className="flex items-center gap-3"><ShieldCheck size={17}/> Cadastro simples, sem compromisso</p>
            <p className="flex items-center gap-3"><Download size={17}/> Download liberado após o cadastro</p>
          </div>
        </section>
        <section className="rounded-2xl border border-white/10 bg-[#131618] p-6 sm:p-8">
          {success ? <div className="py-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-300/10 text-emerald-200"><CheckCircle2 size={25}/></span>
            <h2 className="mt-5 text-xl font-medium">Cadastro concluído</h2>
            <p className="mt-2 text-xs leading-6 text-white/45">{downloadUrl ? "Seu cadastro foi confirmado e o download está liberado. O período de uma hora é controlado pelo aplicativo de teste." : "Seu cadastro foi confirmado. O link para baixar o APK será disponibilizado nesta página assim que o arquivo de teste for publicado."}</p>
            {downloadUrl && <a href={downloadUrl} download={config?.file_name || "Nexor-Launcher-Teste.apk"} className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-5 py-3.5 text-sm font-semibold text-black">Baixar APK de teste <Download size={17}/></a>}
            <div className="mt-5 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-4 text-left">
              <p className="text-[10px] font-semibold tracking-[.16em] text-amber-200/80">SENHA DE ACESSO AO TESTE</p>
              <p className="mt-2 text-sm text-white/70">Após instalar e abrir o Nexor Launcher, informe a senha:</p>
              <p className="mt-2 select-all text-2xl font-semibold tracking-[.18em] text-white">123456</p>
              <p className="mt-2 text-[10px] leading-5 text-white/40">Esta senha libera o período de teste de uma hora.</p>
            </div>
          </div> : <>
            <p className="text-[10px] tracking-[.2em] text-white/40">ACESSO DE TESTE</p>
            <h2 className="mt-3 text-2xl font-medium">Comece por aqui.</h2>
            <p className="mt-2 text-xs leading-5 text-white/40">Informe seus dados para liberar o download.</p>
            <form onSubmit={submit} className="mt-7 space-y-4">
              <label className="block text-xs text-white/55">Nome<input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)} placeholder="Seu nome" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"/></label>
              <label className="block text-xs text-white/55">E-mail<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="voce@email.com" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35"/></label>
              <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-5 py-3.5 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40">{busy ? <><LoaderCircle size={16} className="animate-spin"/> Liberando acesso...</> : "Cadastrar e liberar teste grátis"} <ArrowUpRight size={17}/></button>
            </form>
            {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/[0.06] p-3 text-xs leading-5 text-red-100">{error}</p>}
            <p className="mt-5 text-[10px] leading-5 text-white/30">Ao enviar, você concorda com o uso dos dados informados para registrar a solicitação de teste do Nexor Launcher.</p>
          </>}
        </section>
      </div>
      <footer className="border-t border-white/[0.07] py-5 text-[10px] text-white/25">© {new Date().getFullYear()} Nexor Launcher · Teste gratuito por uma hora</footer>
    </div>
  </main>;
}

import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Copy, KeyRound, LoaderCircle, RefreshCw, ShieldCheck, Ban } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/nexor-central/licencas")({
  head: () => ({ meta: [{ title: "Licenças | Nexor Central" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: LicensesPage,
});

type License = { id: string; code_suffix: string; license_code: string | null; buyer_email: string | null; status: "active" | "revoked"; device_hash: string | null; activated_at: string | null; created_at: string; order_reference: string | null; revoked_at: string | null };

function LicensesPage() {
  const [licenses, setLicenses] = useState<License[]>([]);
  const [generated, setGenerated] = useState<string[]>([]);
  const [count, setCount] = useState("1");
  const [orderReference, setOrderReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [authorized, setAuthorized] = useState(false);

  const request = useCallback(async (body: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente no painel.");
    const endpoint = import.meta.env["VITE_PAYMENT_SUPABASE_URL"] as string | undefined;
    const apiKey = import.meta.env["VITE_PAYMENT_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
    if (!endpoint || !apiKey) {
      throw new Error("Serviço de licenças não configurado. Verifique as variáveis públicas do backend de pagamentos.");
    }
    let response: Response;
    try {
      response = await fetch(`${endpoint.replace(/\/+$/, "")}/functions/v1/launcher-license`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: apiKey,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error("Não foi possível conectar ao serviço de licenças. Verifique sua internet e tente novamente.");
    }
    const result = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) {
      const message = typeof result.error === "string" ? result.error : `Falha ao acessar o serviço de licenças (HTTP ${response.status}).`;
      throw new Error(message);
    }
    return result;
  }, []);

  const load = useCallback(async () => {
    const result = await request({ action: "list" });
    setLicenses(result.licenses ?? []);
  }, [request]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Entre no Nexor Central para continuar.");
        // The admin role is verified by the license Edge Function against the Lovable auth project.
        // Do not query user_roles through the payment Supabase client here.
        if (alive) { setAuthorized(true); await load(); }
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "Não foi possível carregar as licenças."); }
    })();
    return () => { alive = false; };
  }, [load]);

  async function generate() {
    setBusy(true); setError(""); setNotice(""); setGenerated([]);
    try {
      const amount = Math.max(1, Math.min(100, Number(count) || 1));
      const result = await request({ action: "issue", count: amount, order_reference: orderReference.trim() || null });
      setGenerated(result.licenses ?? []);
      setNotice(`${result.licenses?.length ?? 0} ID(s) gerado(s). Copie e guarde agora: o código completo não será exibido novamente.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao gerar IDs."); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    if (!window.confirm("Deseja realmente revogar esta licença? O aparelho vinculado perderá o acesso na próxima validação online.")) return;
    setBusy(true); setError(""); setNotice("");
    try { await request({ action: "revoke", id }); setNotice("Licença revogada."); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Falha ao revogar."); }
    finally { setBusy(false); }
  }

  if (!authorized && !error) return <main className="grid min-h-screen place-items-center bg-[#0b0c0e] text-white"><LoaderCircle className="animate-spin" /></main>;
  return <main className="min-h-screen bg-[#0b0c0e] px-5 py-8 text-[#f2f2f0] sm:px-8">
    <div className="mx-auto max-w-6xl">
      <Link to="/nexor-central/" className="mb-6 inline-flex items-center gap-2 text-xs text-white/45 hover:text-white"><ArrowLeft size={14}/> Voltar ao Nexor Central</Link>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div><p className="flex items-center gap-2 text-xs text-white/40"><ShieldCheck size={15}/> ADMINISTRAÇÃO</p><h1 className="mt-2 text-2xl font-medium">Licenças da Nexor Launcher</h1><p className="mt-1 text-xs text-white/40">Cada ID pode ser ativado em apenas um aparelho.</p></div>
        <button onClick={() => void load().catch(e => setError(e.message))} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-xs"><RefreshCw size={14}/> Atualizar</button>
      </header>
      {error && <p role="alert" className="mt-5 rounded-lg border border-red-300/20 bg-red-300/5 p-4 text-xs text-red-100">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-4 text-xs text-emerald-100">{notice}</p>}
      <section className="mt-7 rounded-xl border border-white/10 bg-[#121517] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-sm font-medium"><KeyRound size={17}/> Gerar IDs de acesso permanente</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-[140px_1fr_auto]">
          <label className="text-xs text-white/55">Quantidade<input type="number" min="1" max="100" value={count} onChange={e => setCount(e.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-3 text-white"/></label>
          <label className="text-xs text-white/55">Referência da venda/pedido (opcional)<input value={orderReference} onChange={e => setOrderReference(e.target.value)} placeholder="Ex.: pedido ou e-mail do comprador" className="mt-2 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-3 text-white"/></label>
          <button disabled={busy} onClick={() => void generate()} className="self-end rounded-lg bg-white px-5 py-3 text-xs font-semibold text-black disabled:opacity-50">{busy ? "Processando..." : "Gerar IDs"}</button>
        </div>
        {generated.length > 0 && <div className="mt-5 rounded-lg border border-emerald-300/20 p-4"><div className="mb-3 flex items-center justify-between"><p className="text-xs text-emerald-100">IDs gerados — copie agora</p><button onClick={() => void navigator.clipboard.writeText(generated.join("\n"))} className="inline-flex items-center gap-2 text-xs text-white/70"><Copy size={13}/> Copiar todos</button></div><div className="grid gap-2 sm:grid-cols-2">{generated.map(code => <div key={code} className="flex items-center justify-between gap-2 rounded-md bg-black/30 px-3 py-2 font-mono text-xs"><span>{code}</span><button onClick={() => void navigator.clipboard.writeText(code)} aria-label="Copiar ID"><Copy size={13}/></button></div>)}</div></div>}
      </section>
      <section className="mt-7 rounded-xl border border-white/10 bg-[#121517] p-5 sm:p-6">
        <h2 className="text-sm font-medium">IDs emitidos ({licenses.length})</h2>
        <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[980px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-white/35"><tr><th className="pb-3">E-mail do comprador</th><th className="pb-3">Credencial liberada</th><th className="pb-3">Situação</th><th className="pb-3">Pedido</th><th className="pb-3">Ativação</th><th className="pb-3">Ação</th></tr></thead><tbody>{licenses.map(item => <tr key={item.id} className="border-t border-white/[0.06]"><td className="py-3">{item.buyer_email || "Licença manual / sem comprador vinculado"}</td><td className="py-3 font-mono">{item.license_code ? <span className="inline-flex items-center gap-2">{item.license_code}<button onClick={() => void navigator.clipboard.writeText(item.license_code!)} aria-label="Copiar credencial" className="text-white/60 hover:text-white"><Copy size={13}/></button></span> : <span className="text-white/35">Não disponível</span>}</td><td className={item.status === "active" ? "text-emerald-200" : "text-red-200"}>{item.status === "active" ? (item.device_hash ? "Ativado" : "Disponível") : "Revogado"}</td><td>{item.order_reference || "—"}</td><td>{item.activated_at ? new Date(item.activated_at).toLocaleString("pt-BR") : "Ainda não ativado"}</td><td>{item.status === "active" && <button disabled={busy} onClick={() => void revoke(item.id)} className="inline-flex items-center gap-1 text-red-200/80 hover:text-red-100"><Ban size={13}/> Revogar</button>}</td></tr>)}</tbody></table>{licenses.length === 0 && <p className="py-8 text-center text-xs text-white/35">Nenhuma licença emitida ainda.</p>}</div>
      </section>
      <p className="mt-6 text-[11px] leading-5 text-white/35">As credenciais liberadas em compras são armazenadas criptografadas e exibidas somente neste painel administrativo. O e-mail identifica o comprador vinculado ao pedido. A revogação será aplicada no próximo acesso online do aparelho.</p>
    </div>
  </main>;
}

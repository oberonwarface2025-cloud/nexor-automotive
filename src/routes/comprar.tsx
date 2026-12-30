import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, CreditCard, Download, LockKeyhole, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { paymentSupabase } from "@/integrations/supabase/payment-client";

import type { Tables } from "@/integrations/supabase/types";

type PublicProduct = Pick<Tables<"products">, "name" | "description" | "price_cents" | "currency" | "active">;
type Checkout = { method: "pix"; order_id: string; access_token: string; qr_code: string | null; qr_code_base64: string | null; qr_error?: boolean; status?: string } | { method: "card"; checkout_url: string; order_id: string; access_token: string };
type OrderAccess = { status: string; approved: boolean; download_url?: string | null; payment_message?: string | null; download_message?: string | null; status_detail?: string | null; payment_status_detail?: string | null; payment_live_mode?: boolean | null; live_mode?: boolean | null; diagnostic_stage?: string; retrying?: boolean; error?: string };

export const Route = createFileRoute("/comprar")({
  head: () => ({ meta: [
    { title: "Comprar Nexor Launcher | Nexor Automotive" },
    { name: "description", content: "Adquira o Nexor Launcher para sua central multimídia Android." },
  ] }),
  component: PurchasePage,
});

function PurchasePage() {
  const [email, setEmail] = useState("");
  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [orderId, setOrderId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [orderStatus, setOrderStatus] = useState<OrderAccess | null>(null);
  const [copied, setCopied] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState("");
  const checkInFlight = useRef(false);

  const checkOrder = useCallback(async (id: string, token: string) => {
    if (checkInFlight.current) return;
    checkInFlight.current = true;
    try {
      const { data, error: invokeError } = await paymentSupabase.functions.invoke("order-access", {
        body: { order_id: id, access_token: token },
      });

      if (invokeError || data?.error) {
        console.warn("Nexor: consulta de pagamento será repetida automaticamente.", {
          message: invokeError?.message || data?.error || "Falha temporária",
        });
        setPaymentNotice("Estamos confirmando seu pagamento automaticamente. Não é necessário fazer nada; a página continuará verificando.");
        return;
      }

      setPaymentNotice("");
      setOrderStatus(data as OrderAccess);
      if ((data as OrderAccess)?.approved) setError("");
    } catch (cause) {
      console.warn("Nexor: falha temporária na consulta automática do pagamento.", cause);
      setPaymentNotice("Estamos aguardando o retorno do Mercado Pago. A confirmação será atualizada automaticamente.");
    } finally {
      checkInFlight.current = false;
    }
  }, []);

  const restorePixCheckout = useCallback(async (id: string, token: string) => {
    try {
      // A URL do pedido só carrega order_id/access_token. Após atualizar ou reabrir
      // a página, recuperamos o QR do pagamento já criado; nunca criamos outra cobrança.
      const { data, error: invokeError } = await paymentSupabase.functions.invoke("create-checkout", {
        body: { action: "refresh_pix", order_id: id, access_token: token },
      });

      if (invokeError || data?.error) {
        console.warn("Nexor: não foi possível recuperar os dados do Pix existente.", {
          message: invokeError?.message || data?.error || "Falha temporária",
        });
        return;
      }

      if (data?.method === "pix") {
        setCheckout(data as Checkout);
      }
    } catch (cause) {
      console.warn("Nexor: falha ao recuperar o QR Code do pedido existente.", cause);
    }
  }, []);

  useEffect(() => {
    let active = true;
    paymentSupabase.functions.invoke("create-checkout", { method: "GET" })
      .then(({ data, error: loadError }) => {
        if (loadError) throw loadError;
        if (active && data?.product) setProduct(data.product as PublicProduct);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Não foi possível carregar o preço.");
      })
      .finally(() => { if (active) setLoading(false); });
    const queryParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const queryOrderId = queryParams.get("order_id") ?? "";
    const queryAccessToken = queryParams.get("access_token") ?? "";
    const hashOrderId = hashParams.get("order_id") ?? "";
    const hashAccessToken = hashParams.get("access_token") ?? "";

    // O Checkout Pro retorna nesta URL dentro do popup. Fecha somente a janela
    // secundária; a página principal permanece aberta e continua consultando o pedido.
    if (queryOrderId && queryAccessToken && !hashOrderId && !hashAccessToken) {
      try {
        window.opener?.postMessage(
          { type: "nexor-payment-popup-return", order_id: queryOrderId },
          window.location.origin,
        );
      } catch {
        // A confirmação também é acompanhada pelo polling da página principal.
      }
      window.close();
      return () => { active = false; };
    }

    const id = queryOrderId || hashOrderId;
    const token = queryAccessToken || hashAccessToken;
    if (id && token) {
      setOrderId(id); setAccessToken(token);
      void checkOrder(id, token);
      void restorePixCheckout(id, token);
    }
    return () => { active = false; };
  }, [checkOrder, restorePixCheckout]);

  useEffect(() => {
    const terminal = ["rejected", "cancelled", "refunded", "chargeback"];
    if (!orderId || !accessToken || (orderStatus?.approved && orderStatus.download_url) || orderStatus?.live_mode === false || terminal.includes(orderStatus?.status ?? "")) return;
    const timer = window.setInterval(() => { void checkOrder(orderId, accessToken); }, 5000);
    return () => window.clearInterval(timer);
  }, [orderId, accessToken, orderStatus?.approved, orderStatus?.download_url, orderStatus?.live_mode, orderStatus?.status, checkOrder]);

  const priceLabel = product?.price_cents != null
    ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: product.currency || "BRL" }).format(product.price_cents / 100)
    : "A definir";

  async function startCheckout(method: "pix" | "card") {
    // Abrir a janela diretamente no clique evita que o navegador bloqueie o popup
    // depois da chamada assíncrona ao servidor.
    const cardPopup = method === "card"
      ? window.open("about:blank", "_blank", "popup=yes,width=520,height=760,resizable=yes,scrollbars=yes")
      : null;

    if (method === "card" && !cardPopup) {
      setError("O navegador bloqueou a janela de pagamento. Permita pop-ups para este site e tente novamente.");
      return;
    }

    if (cardPopup) {
      cardPopup.document.title = "Pagamento seguro | Nexor";
      cardPopup.document.body.innerHTML =
        '<main style="font-family:Arial,sans-serif;background:#0b0c0e;color:#f2f2f0;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px"><div><h2>Preparando pagamento seguro</h2><p style="color:#aaa">Você será direcionado ao ambiente protegido do Mercado Pago.</p></div></main>';
    }

    setBusy(true); setError(""); setCheckout(null); setOrderStatus(null);
    try {
      const { data, error: invokeError } = await paymentSupabase.functions.invoke("create-checkout", { body: { email, method } });
      if (invokeError) {
        // Supabase wraps non-2xx Edge Function responses in FunctionsHttpError.
        // Read the JSON body so the buyer sees the actual server-side reason.
        const context = (invokeError as { context?: Response }).context;
        if (context && typeof context.json === "function") {
          try {
            const details = await context.clone().json() as { error?: string; message?: string };
            throw new Error(details.error || details.message || invokeError.message);
          } catch (cause) {
            if (cause instanceof Error && cause.message !== invokeError.message) throw cause;
          }
        }
        throw invokeError;
      }
      if (data?.error) throw new Error(data.error);
      const result = data as Checkout;
      setOrderId(result.order_id); setAccessToken(result.access_token);
      window.history.replaceState(null, "", `/comprar#order_id=${encodeURIComponent(result.order_id)}&access_token=${encodeURIComponent(result.access_token)}`);
      if (result.method === "card") {
        if (!result.checkout_url) throw new Error("O Mercado Pago não retornou o endereço do checkout.");
        if (!cardPopup || cardPopup.closed) {
          throw new Error("A janela de pagamento foi fechada antes de abrir o Mercado Pago. Tente novamente.");
        }
        cardPopup.location.href = result.checkout_url;
        cardPopup.focus();
      } else {
        setCheckout(result);
        void checkOrder(result.order_id, result.access_token);
      }
    } catch (cause) {
      if (cardPopup && !cardPopup.closed) cardPopup.close();
      setError(cause instanceof Error ? cause.message : "Não foi possível iniciar o pagamento.");
    } finally { setBusy(false); }
  }

  async function copyPix() {
    if (!checkout || checkout.method !== "pix" || !checkout.qr_code) return;
    await navigator.clipboard.writeText(checkout.qr_code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  async function refreshPix() {
    if (!checkout || checkout.method !== "pix" || !orderId || !accessToken) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: invokeError } = await paymentSupabase.functions.invoke("create-checkout", {
        body: { action: "refresh_pix", order_id: orderId, access_token: accessToken },
      });
      if (invokeError) {
        const context = (invokeError as { context?: Response }).context;
        if (context && typeof context.json === "function") {
          const details = await context.clone().json().catch(() => ({})) as { error?: string };
          throw new Error(details.error || invokeError.message);
        }
        throw invokeError;
      }
      if (data?.error) throw new Error(data.error);
      setCheckout(data as Checkout);
      void checkOrder(orderId, accessToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o QR Code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b0c0e] px-5 py-7 text-[#f2f2f0] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between border-b border-white/[0.07] pb-5">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-wide"><span className="text-2xl font-bold">n↗</span> NEXOR <span className="text-[9px] font-normal tracking-[.2em] text-white/35">LAUNCHER</span></Link>
          <Link to="/admin/login" className="text-xs text-white/35 transition hover:text-white">Área administrativa <ArrowRight size={13} className="ml-1 inline" /></Link>
        </header>
        <div className="grid gap-12 py-14 lg:grid-cols-[1.1fr_.9fr] lg:gap-20 lg:py-20">
          <section>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[10px] tracking-[.16em] text-white/50"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> PRODUTO DIGITAL NEXOR</div>
            <h1 className="mt-7 text-4xl font-medium leading-[1.08] tracking-[-.055em] sm:text-6xl">Sua central.<br /><span className="text-white/40">Do seu jeito.</span></h1>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/55">{product?.description || "Uma experiência minimalista para centrais automotivas Android. Mais organização, acesso rápido aos aplicativos e personalização para deixar sua central com a sua identidade."}</p>
            <div className="mt-10 space-y-5">
              {[{ icon: Smartphone, title: "Feito para centrais Android", text: "Interface horizontal pensada para telas automotivas." }, { icon: Zap, title: "Acesso rápido", text: "Seus atalhos e recursos organizados em uma tela inicial." }, { icon: CheckCircle2, title: "Personalização", text: "Ajuste a aparência para combinar com seu veículo." }, { icon: Download, title: "Entrega digital", text: "Download liberado após a confirmação do pagamento." }].map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/70"><Icon size={17} /></div><div><h2 className="text-sm font-medium">{title}</h2><p className="mt-1 text-xs leading-5 text-white/40">{text}</p></div></div>)}
            </div>
            <p className="mt-10 text-[11px] leading-5 text-white/30">A compatibilidade depende da versão do Android e das características da central multimídia. Verifique os requisitos antes de instalar.</p>
          </section>
          <aside className="h-fit rounded-2xl border border-white/10 bg-[#131618] p-6 sm:p-8">
            <p className="text-[10px] tracking-[.2em] text-white/40">COMPRA OFICIAL</p>
            <h2 className="mt-3 text-2xl font-medium">{product?.name || "Nexor Launcher"}</h2>
            <p className="mt-1 text-xs text-white/40">Licença digital · Pagamento único</p>
            <div className="my-7 border-t border-white/10" />
            <div className="flex items-end justify-between"><span className="text-xs text-white/45">Valor do produto</span><span className="text-lg font-medium text-white">{loading ? "Carregando..." : priceLabel}</span></div>
            <label className="mt-7 block text-xs text-white/55">E-mail para identificar seu pedido<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="voce@email.com" className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-white/35" /></label>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" disabled={busy || !product || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)} onClick={() => void startCheckout("pix")} className="flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-3.5 text-sm font-semibold text-black transition hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-40">Pix</button>
              <button type="button" disabled={busy || !product || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)} onClick={() => void startCheckout("card")} className="flex items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-3.5 text-sm font-medium text-white transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"><CreditCard size={16} /> Crédito</button>
            </div>
            {busy && <p className="mt-4 text-center text-xs text-white/45">Preparando pagamento seguro...</p>}
            {error && <div role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/[0.06] p-3 text-xs leading-5 text-red-100">{error}</div>}
            {checkout?.method === "pix" && !orderStatus?.approved && <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
              <h3 className="text-sm font-medium">Pague com Pix</h3>
              {checkout.qr_code_base64 && <img src={`data:image/png;base64,${checkout.qr_code_base64}`} alt="QR Code Pix" className="mx-auto my-4 h-48 w-48 rounded-lg bg-white p-2" />}
              {checkout.qr_code || checkout.qr_code_base64 ? <p className="text-center text-xs text-white/45">Abra o aplicativo do seu banco e escaneie o QR Code.</p> : <div className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-center text-xs leading-5 text-amber-100">O Mercado Pago ainda não disponibilizou a imagem do QR Code. Atualize os dados deste mesmo Pix; não é necessário gerar outra cobrança.</div>}
              {checkout.qr_code && <button onClick={() => void copyPix()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-3 text-xs text-white hover:bg-white/5"><Copy size={14} /> {copied ? "Código copiado!" : "Copiar código Pix"}</button>}
              {(!checkout.qr_code && !checkout.qr_code_base64) && <button type="button" disabled={busy} onClick={() => void refreshPix()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-3 text-xs font-semibold text-black disabled:opacity-50">{busy ? "Atualizando..." : "Atualizar QR Code"}</button>}
              <p className="mt-4 text-center text-[11px] text-white/40">Aguardando confirmação do pagamento...</p>
            </div>}
            {paymentNotice && !orderStatus?.approved && <p role="status" className="mt-4 text-center text-[11px] leading-5 text-white/45">{paymentNotice}</p>}
            {orderStatus && <div role="status" className="mt-4 rounded-lg border border-white/10 bg-black/20 p-4 text-xs">
              {orderStatus.approved ? <><p className="flex items-center gap-2 text-emerald-200"><CheckCircle2 size={16} /> Pagamento aprovado!</p>{orderStatus.download_url ? <a href={orderStatus.download_url} className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 font-semibold text-black"><Download size={15} /> Baixar Nexor Launcher</a> : <p className="mt-2 text-white/50">{orderStatus.download_message || "Pagamento confirmado. A versão oficial ainda não está disponível para download."}</p>}</> : <><p className={orderStatus.live_mode === false ? "text-amber-100" : "text-white/55"}>{orderStatus.live_mode === false ? "Esta cobrança está no ambiente de TESTE do Mercado Pago. O Pix de teste não é liquidado por bancos reais. Para vender e receber Pix, configure o Access Token de PRODUÇÃO nas Edge Functions. Não faça outro pagamento com este QR Code." : orderStatus.payment_message || (orderStatus.status === "pending" ? "Aguardando confirmação do pagamento pelo Mercado Pago. Esta página verificará automaticamente." : "Status do pedido: " + orderStatus.status + ".")}</p>{(orderStatus.payment_status_detail || orderStatus.status_detail) && orderStatus.live_mode !== false && <p className="mt-2 text-[10px] text-white/35">Retorno do Mercado Pago: {orderStatus.payment_status_detail || orderStatus.status_detail}</p>}</>}
            </div>}
            <div className="mt-5 flex items-center justify-center gap-2 text-[10px] text-white/30"><ShieldCheck size={14} /> Pagamento processado pelo Mercado Pago</div>
            <div className="mt-6 border-t border-white/[0.07] pt-5 text-[10px] leading-5 text-white/30"><p className="flex items-center gap-2"><Check size={12} /> Liberação somente após confirmação do pagamento</p><p className="mt-1 flex items-center gap-2"><Check size={12} /> Link individual de download com validade de 15 minutos</p></div>
          </aside>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] py-6 text-[10px] text-white/25"><Link to="/" className="inline-flex items-center gap-2 hover:text-white/60"><ArrowLeft size={13} /> Voltar ao site</Link><span>© {new Date().getFullYear()} Nexor Launcher</span><span>Produto digital para centrais Android</span></footer>
      </div>
    </main>
  );
}

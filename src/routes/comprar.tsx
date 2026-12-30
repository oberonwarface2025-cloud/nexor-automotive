import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, CreditCard, Download, LockKeyhole, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { paymentSupabase } from "@/integrations/supabase/payment-client";

import type { Tables } from "@/integrations/supabase/types";

type PublicProduct = Pick<Tables<"products">, "name" | "description" | "price_cents" | "currency" | "active">;
type Checkout = { method: "pix"; order_id: string; access_token: string; qr_code: string | null; qr_code_base64: string | null; qr_error?: boolean; status?: string } | { method: "card"; amount: number; description: string; order_id: string; access_token: string };
type CardPaymentResult = { id: string | number; status: string; status_detail?: string | null; live_mode?: boolean | null };
type MercadoPagoBrickController = { unmount: () => void | Promise<void> };
type MercadoPagoBrickBuilder = {
  create: (
    brick: string,
    containerId: string,
    settings: {
      initialization: { amount: number; payer: { email: string } };
      callbacks: {
        onReady: () => void;
        onSubmit: (formData: Record<string, unknown>) => Promise<void>;
        onError: (error: unknown) => void;
      };
    },
  ) => Promise<MercadoPagoBrickController>;
};
type MercadoPagoInstance = { bricks: () => MercadoPagoBrickBuilder };
type MercadoPagoConstructor = new (publicKey: string, options?: { locale: string }) => MercadoPagoInstance;

declare global {
  interface Window {
    MercadoPago?: MercadoPagoConstructor;
  }
}

const MERCADO_PAGO_PUBLIC_KEY = "APP_USR-12bc683e-f8fb-4f9d-b912-96749618559c";

async function loadMercadoPagoSdk() {
  if (window.MercadoPago) return;

  let script = document.querySelector<HTMLScriptElement>('script[data-nexor-mercado-pago="true"]');
  if (!script) {
    script = document.createElement("script");
    script.src = "https://sdk.mercadopago.com/js/v2";
    script.async = true;
    script.dataset.nexorMercadoPago = "true";
    document.head.appendChild(script);
  }

  if (!window.MercadoPago) {
    await new Promise<void>((resolve, reject) => {
      if (window.MercadoPago) {
        resolve();
        return;
      }
      script?.addEventListener("load", () => resolve(), { once: true });
      script?.addEventListener("error", () => reject(new Error("Não foi possível carregar o formulário seguro do Mercado Pago.")), { once: true });
    });
  }

  if (!window.MercadoPago) {
    throw new Error("O formulário seguro do Mercado Pago não ficou disponível. Atualize a página e tente novamente.");
  }
}

function CardPaymentForm({
  amount,
  email,
  onSubmit,
  onPaymentResult,
  onError,
}: {
  amount: number;
  email: string;
  onSubmit: (formData: Record<string, unknown>) => Promise<CardPaymentResult>;
  onPaymentResult: (result: CardPaymentResult) => void;
  onError: (message: string) => void;
}) {
  const [loadingBrick, setLoadingBrick] = useState(true);

  useEffect(() => {
    let active = true;
    let controller: MercadoPagoBrickController | null = null;

    const renderBrick = async () => {
      try {
        await loadMercadoPagoSdk();
        if (!active) return;

        const MercadoPago = window.MercadoPago;
        if (!MercadoPago) throw new Error("Biblioteca do Mercado Pago indisponível.");

        const mp = new MercadoPago(MERCADO_PAGO_PUBLIC_KEY, { locale: "pt-BR" });
        controller = await mp.bricks().create("cardPayment", "nexor-card-payment-brick", {
          initialization: { amount, payer: { email } },
          callbacks: {
            onReady: () => {
              if (active) setLoadingBrick(false);
            },
            onSubmit: async (formData) => {
              try {
                const result = await onSubmit(formData);
                if (active) onPaymentResult(result);
              } catch (cause) {
                const message = cause instanceof Error ? cause.message : "Não foi possível processar o cartão.";
                if (active) onError(message);
                throw cause instanceof Error ? cause : new Error(message);
              }
            },
            onError: (cause) => {
              console.error("Nexor: erro no formulário de cartão do Mercado Pago.", cause);
              if (active) {
                setLoadingBrick(false);
                onError("O formulário de cartão apresentou um erro. Confira os dados ou atualize a página.");
              }
            },
          },
        });

        if (!active && controller) {
          await controller.unmount();
          controller = null;
        }
      } catch (cause) {
        console.error("Nexor: não foi possível carregar o Card Payment Brick.", cause);
        if (active) {
          setLoadingBrick(false);
          onError(cause instanceof Error ? cause.message : "Não foi possível carregar o formulário de cartão.");
        }
      }
    };

    void renderBrick();

    return () => {
      active = false;
      if (controller) void controller.unmount();
    };
  }, [amount, email, onSubmit, onPaymentResult, onError]);

  return (
    <div className="mt-5 rounded-xl border border-white/10 bg-white p-3 sm:p-4">
      {loadingBrick && <p className="mb-3 text-center text-xs text-slate-600">Carregando formulário seguro de cartão...</p>}
      <div id="nexor-card-payment-brick" />
      <p className="mt-3 text-center text-[10px] leading-5 text-slate-500">Os dados do cartão são tokenizados pelo Mercado Pago e processados com segurança.</p>
    </div>
  );
}
type OrderAccess = { status: string; approved: boolean; license_id?: string | null; license_message?: string | null; download_url?: string | null; payment_message?: string | null; download_message?: string | null; status_detail?: string | null; payment_status_detail?: string | null; payment_live_mode?: boolean | null; live_mode?: boolean | null; diagnostic_stage?: string; retrying?: boolean; error?: string };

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
    // Mostra imediatamente o último preço recebido e atualiza em segundo plano.
    // O servidor continua sendo a fonte oficial; o cache nunca é usado para criar cobranças.
    const productCacheKey = "nexor-public-product-v1";
    try {
      const cached = localStorage.getItem(productCacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as PublicProduct;
        if (parsed && typeof parsed.name === "string" && Number.isFinite(parsed.price_cents) && parsed.price_cents > 0) {
          setProduct(parsed);
          setLoading(false);
        }
      }
    } catch {
      localStorage.removeItem(productCacheKey);
    }
    paymentSupabase.functions.invoke("create-checkout", { method: "GET" })
      .then(({ data, error: loadError }) => {
        if (loadError) throw loadError;
        if (active && data?.product) {
          const freshProduct = data.product as PublicProduct;
          setProduct(freshProduct);
          try { localStorage.setItem(productCacheKey, JSON.stringify(freshProduct)); } catch { /* cache opcional */ }
        }
      })
      .catch((cause) => {
        if (active && !product) setError(cause instanceof Error ? cause.message : "Não foi possível carregar o preço.");
      })
      .finally(() => { if (active) setLoading(false); });
    const queryParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const id = queryParams.get("order_id") ?? hashParams.get("order_id") ?? "";
    const token = queryParams.get("access_token") ?? hashParams.get("access_token") ?? "";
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
    setBusy(true); setError(""); setCheckout(null); setOrderStatus(null); setPaymentNotice("");
    try {
      const { data, error: invokeError } = await paymentSupabase.functions.invoke("create-checkout", { body: { email, method } });
      if (invokeError) {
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
      setCheckout(result);
      if (result.method === "card") {
        setPaymentNotice("Preencha os dados do cartão abaixo para concluir a compra nesta página.");
      }
      void checkOrder(result.order_id, result.access_token);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível iniciar o pagamento.");
    } finally { setBusy(false); }
  }

  const submitCardPayment = useCallback(async (formData: Record<string, unknown>): Promise<CardPaymentResult> => {
    if (!orderId || !accessToken) throw new Error("Pedido não identificado. Inicie a compra novamente.");
    setError("");
    const { data, error: invokeError } = await paymentSupabase.functions.invoke("process-card-payment", {
      body: {
        order_id: orderId,
        access_token: accessToken,
        payment_attempt_id: crypto.randomUUID(),
        form_data: formData,
      },
    });

    if (invokeError) {
      const context = (invokeError as { context?: Response }).context;
      if (context && typeof context.json === "function") {
        try {
          const details = await context.clone().json() as { error?: string };
          if (details.error) throw new Error(details.error);
        } catch (cause) {
          if (cause instanceof Error && cause.message !== invokeError.message) throw cause;
        }
      }
      throw invokeError;
    }
    if (data?.error) throw new Error(String(data.error));
    return data as CardPaymentResult;
  }, [orderId, accessToken]);

  const handleCardPaymentResult = useCallback((result: CardPaymentResult) => {
    const status = String(result.status ?? "").toLowerCase();
    if (status === "approved") {
      setError("");
      setPaymentNotice("Pagamento aprovado. Estamos liberando seu download...");
    } else if (["pending", "in_process", "in_mediation"].includes(status)) {
      setError("");
      setPaymentNotice("Pagamento enviado ao Mercado Pago. Aguardando confirmação...");
    } else {
      setPaymentNotice("O Mercado Pago não aprovou esta tentativa. Você pode conferir os dados e tentar novamente.");
      setError(result.status_detail ? "Retorno do Mercado Pago: " + result.status_detail : "Pagamento não aprovado. Tente outro cartão.");
    }
    if (orderId && accessToken) void checkOrder(orderId, accessToken);
  }, [orderId, accessToken, checkOrder]);

  const handleCardBrickError = useCallback((message: string) => {
    setError(message);
  }, []);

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
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-wide"><span className="text-2xl font-bold">n</span> NEXOR <span className="text-[9px] font-normal tracking-[.2em] text-white/35">LAUNCHER</span></Link>
          <Link to="/admin/login" className="text-xs text-white/35 transition hover:text-white">Área administrativa <ArrowRight size={13} className="ml-1 inline" /></Link>
        </header>
        <div className="grid gap-8 py-7 lg:grid-cols-[1.1fr_.9fr] lg:items-start lg:gap-20 lg:py-12">
          <section className="order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[10px] tracking-[.16em] text-white/50"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> PRODUTO DIGITAL NEXOR</div>
            <h1 className="mt-7 text-4xl font-medium leading-[1.08] tracking-[-.055em] sm:text-6xl">Sua central.<br /><span className="text-white/40">Do seu jeito.</span></h1>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/55">{product?.description || "Uma experiência minimalista para centrais automotivas Android. Mais organização, acesso rápido aos aplicativos e personalização para deixar sua central com a sua identidade."}</p>
            <div className="mt-10 space-y-5">
              {[{ icon: Smartphone, title: "Feito para centrais Android", text: "Interface horizontal pensada para telas automotivas." }, { icon: Zap, title: "Acesso rápido", text: "Seus atalhos e recursos organizados em uma tela inicial." }, { icon: CheckCircle2, title: "Personalização", text: "Ajuste a aparência para combinar com seu veículo." }, { icon: Download, title: "Entrega digital", text: "Download liberado após a confirmação do pagamento." }].map(({ icon: Icon, title, text }) => <div key={title} className="flex gap-4"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/70"><Icon size={17} /></div><div><h2 className="text-sm font-medium">{title}</h2><p className="mt-1 text-xs leading-5 text-white/40">{text}</p></div></div>)}
            </div>
            <p className="mt-10 text-[11px] leading-5 text-white/30">A compatibilidade depende da versão do Android e das características da central multimídia. Verifique os requisitos antes de instalar.</p>
          </section>
          <aside className="order-1 h-fit rounded-2xl border border-white/10 bg-[#131618] p-5 sm:p-8 lg:order-2">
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
            {checkout?.method === "card" && !orderStatus?.approved && <div className="mt-5">
              <h3 className="text-sm font-medium">Pagamento com cartão</h3>
              <p className="mt-1 text-xs leading-5 text-white/45">Finalize sua compra sem sair do site da Nexor.</p>
              <CardPaymentForm
                amount={checkout.amount}
                email={email}
                onSubmit={submitCardPayment}
                onPaymentResult={handleCardPaymentResult}
                onError={handleCardBrickError}
              />
            </div>}
            {checkout?.method === "pix" && !orderStatus?.approved && <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
              <h3 className="text-sm font-medium">Pague com Pix</h3>
              {checkout.qr_code_base64 && <img src={`data:image/png;base64,${checkout.qr_code_base64}`} alt="QR Code Pix" className="mx-auto my-4 h-48 w-48 rounded-lg bg-white p-2" />}
              {checkout.qr_code || checkout.qr_code_base64 ? <p className="text-center text-xs text-white/45">Abra o aplicativo do seu banco e escaneie o QR Code.</p> : <div className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-center text-xs leading-5 text-amber-100">O Mercado Pago ainda não disponibilizou a imagem do QR Code. Atualize os dados deste mesmo Pix; não é necessário gerar outra cobrança.</div>}
              {checkout.qr_code && <button onClick={() => void copyPix()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-3 text-xs text-white hover:bg-white/5"><Copy size={14} /> {copied ? "Código copiado!" : "Copiar código Pix"}</button>}
              {(!checkout.qr_code && !checkout.qr_code_base64) && <button type="button" disabled={busy} onClick={() => void refreshPix()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-3 text-xs font-semibold text-black disabled:opacity-50">{busy ? "Atualizando..." : "Atualizar QR Code"}</button>}
              <div className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-emerald-300/20 bg-emerald-300/[0.07] px-3 py-3 text-center text-xs font-medium text-emerald-100">
                <ShieldCheck size={15} /> Pagamento processado pelo Mercado Pago
              </div>
            </div>}
            {paymentNotice && !orderStatus?.approved && checkout?.method !== "pix" && <p role="status" className="mt-4 text-center text-[11px] leading-5 text-white/45">{paymentNotice}</p>}
            {orderStatus && (checkout?.method !== "pix" || orderStatus.approved || !["pending", "in_process"].includes(orderStatus.status)) && <div role="status" className="mt-4 rounded-lg border border-white/10 bg-black/20 p-4 text-xs">
              {orderStatus.approved ? <><p className="flex items-center gap-2 text-emerald-200"><CheckCircle2 size={16} /> Pagamento aprovado!</p>{orderStatus.license_id ? <div className="mt-4 rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] p-4"><p className="text-[10px] tracking-[.16em] text-emerald-100/70">SUA CREDENCIAL PERMANENTE</p><p className="mt-2 break-all font-mono text-base font-semibold tracking-wider text-white">{orderStatus.license_id}</p><p className="mt-2 text-[11px] leading-5 text-white/50">Guarde este código. Ele será vinculado à primeira central multimídia em que for ativado e não poderá ser usado em outro aparelho.</p><button type="button" onClick={() => { void navigator.clipboard.writeText(orderStatus.license_id || ""); setCopied(true); }} className="mt-3 flex items-center gap-2 rounded-md border border-white/15 px-3 py-2 text-[11px] text-white hover:bg-white/5"><Copy size={13} /> {copied ? "Credencial copiada" : "Copiar credencial"}</button></div> : <p className="mt-2 text-white/50">{orderStatus.license_message || "Pagamento confirmado. Estamos emitindo sua credencial; atualize esta página em instantes."}</p>}{orderStatus.download_url && orderStatus.license_id && <a href={orderStatus.download_url} className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 font-semibold text-black"><Download size={15} /> Baixar Nexor Launcher</a>}</> : <><p className={orderStatus.live_mode === false ? "text-amber-100" : "text-white/55"}>{orderStatus.live_mode === false ? "Esta cobrança está no ambiente de TESTE do Mercado Pago. O Pix de teste não é liquidado por bancos reais. Para vender e receber Pix, configure o Access Token de PRODUÇÃO nas Edge Functions. Não faça outro pagamento com este QR Code." : orderStatus.payment_message || (orderStatus.status === "pending" ? "Aguardando confirmação do pagamento pelo Mercado Pago. Esta página verificará automaticamente." : "Status do pedido: " + orderStatus.status + ".")}</p>{(orderStatus.payment_status_detail || orderStatus.status_detail) && orderStatus.live_mode !== false && <p className="mt-2 text-[10px] text-white/35">Retorno do Mercado Pago: {orderStatus.payment_status_detail || orderStatus.status_detail}</p>}</>}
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

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsFor = (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = new Set([
    "https://nexorlauncher.lovable.app",
    Deno.env.get("APP_URL") ?? "",
  ]);
  const allowOrigin = allowed.has(origin)
    ? origin
    : (Deno.env.get("APP_URL") ?? "https://nexorlauncher.lovable.app");

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

const reply = (req: Request, data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json" },
  });

const hash = async (value: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const statusMap: Record<string, string> = {
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  refunded: "refunded",
  charged_back: "chargeback",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsFor(req) });
  }
  if (req.method !== "POST") {
    return reply(req, { error: "Método não permitido." }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id ?? "").trim();
    const accessToken = String(body?.access_token ?? "").trim();
    const paymentAttemptId = String(body?.payment_attempt_id ?? "").trim();
    const formData = body?.form_data ?? {};

    const cardToken = String(formData?.token ?? "").trim();
    const paymentMethodId = String(formData?.payment_method_id ?? "").trim();
    const installments = Number(formData?.installments);
    const issuerId = formData?.issuer_id == null ? null : Number(formData.issuer_id);
    const identification = formData?.payer?.identification ?? {};
    const identificationType = String(identification?.type ?? "").trim();
    const identificationNumber = String(identification?.number ?? "").replace(/\D/g, "");

    if (!orderId || !accessToken || !cardToken || !paymentMethodId) {
      return reply(req, { error: "Dados do pagamento incompletos. Confira os dados do cartão e tente novamente." }, 400);
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentAttemptId)) {
      return reply(req, { error: "Não foi possível identificar esta tentativa de pagamento. Tente novamente." }, 400);
    }
    if (!Number.isInteger(installments) || installments < 1 || installments > 24) {
      return reply(req, { error: "Quantidade de parcelas inválida." }, 400);
    }
    if (!identificationType || identificationNumber.length < 8 || identificationNumber.length > 14) {
      return reply(req, { error: "Confira o documento informado no formulário do cartão." }, 400);
    }
    if (issuerId !== null && (!Number.isInteger(issuerId) || issuerId < 0)) {
      return reply(req, { error: "Emissor do cartão inválido." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
    if (!supabaseUrl || !serviceKey || !mpToken) {
      console.error("process-card-payment: configuração de servidor ausente.");
      return reply(req, { error: "O pagamento está temporariamente indisponível. Tente novamente." }, 503);
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    const accessHash = await hash(accessToken);
    const { data: order, error: orderError } = await db
      .from("orders")
      .select("id,amount_cents,currency,status,mp_payment_id,customer_id,product_name_snapshot")
      .eq("id", orderId)
      .eq("order_access_token_hash", accessHash)
      .maybeSingle();

    if (orderError) throw orderError;
    if (!order) {
      return reply(req, { error: "Pedido não encontrado ou acesso inválido." }, 404);
    }
    if (order.status === "approved") {
      return reply(req, { error: "Este pedido já foi aprovado. Atualize a página para acessar o download." }, 409);
    }
    if (["refunded", "chargeback"].includes(String(order.status))) {
      return reply(req, { error: "Este pedido não pode receber um novo pagamento." }, 409);
    }

    const { data: customer, error: customerError } = await db
      .from("customers")
      .select("email")
      .eq("id", order.customer_id)
      .single();

    if (customerError || !customer?.email) {
      throw new Error("Não foi possível recuperar o e-mail do pedido.");
    }

    const notificationUrl = supabaseUrl.replace(/\/$/, "") + "/functions/v1/mercadopago-webhook";
    const amount = Number((Number(order.amount_cents) / 100).toFixed(2));
    const paymentPayload: Record<string, unknown> = {
      transaction_amount: amount,
      token: cardToken,
      description: String(order.product_name_snapshot ?? "Nexor Launcher"),
      installments,
      payment_method_id: paymentMethodId,
      payer: {
        email: String(customer.email),
        identification: {
          type: identificationType,
          number: identificationNumber,
        },
      },
      external_reference: String(order.id),
      notification_url: notificationUrl,
    };
    if (issuerId !== null) paymentPayload.issuer_id = issuerId;

    const mpResponse = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + mpToken,
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Idempotency-Key": paymentAttemptId,
      },
      body: JSON.stringify(paymentPayload),
    });
    const payment = await mpResponse.json().catch(() => ({}));

    if (!mpResponse.ok) {
      const detail = String(
        payment?.message ??
        payment?.cause?.[0]?.description ??
        payment?.error ??
        "O Mercado Pago não conseguiu processar este cartão."
      ).slice(0, 300);
      console.warn("process-card-payment: Mercado Pago recusou a criação do pagamento", {
        order_id: order.id,
        http_status: mpResponse.status,
        detail,
      });
      return reply(req, {
        error: detail,
        status_detail: String(payment?.cause?.[0]?.code ?? "").slice(0, 80) || null,
      }, 422);
    }

    const paymentId = String(payment?.id ?? "");
    const paymentStatus = String(payment?.status ?? "pending");
    const paymentStatusDetail = String(payment?.status_detail ?? "").slice(0, 120) || null;
    const amountMatches =
      Math.round(Number(payment?.transaction_amount ?? 0) * 100) === Number(order.amount_cents);
    const currencyMatches =
      String(payment?.currency_id ?? "").toUpperCase() === String(order.currency ?? "").toUpperCase();
    const referenceMatches = String(payment?.external_reference ?? "") === String(order.id);

    if (!/^\d+$/.test(paymentId) || !amountMatches || !currencyMatches || !referenceMatches) {
      console.error("process-card-payment: retorno do Mercado Pago não corresponde ao pedido", {
        order_id: order.id,
        payment_id: paymentId,
        amount_matches: amountMatches,
        currency_matches: currencyMatches,
        reference_matches: referenceMatches,
      });
      return reply(req, { error: "Não foi possível validar o pagamento retornado. A liberação foi bloqueada por segurança." }, 502);
    }

    const nextStatus = statusMap[paymentStatus] ?? "pending";
    const orderPatch: Record<string, unknown> = {
      mp_payment_id: paymentId,
      status_detail: paymentStatusDetail,
    };
    if (nextStatus === "approved") {
      orderPatch.status = "approved";
      orderPatch.paid_at = payment?.date_approved ?? new Date().toISOString();
    } else {
      orderPatch.status = nextStatus;
    }

    const { error: updateError } = await db
      .from("orders")
      .update(orderPatch)
      .eq("id", order.id);
    if (updateError) throw updateError;

    const { error: eventError } = await db.from("payment_events").upsert({
      event_key: "mp-payment:" + paymentId + ":" + paymentStatus,
      order_id: order.id,
      mp_payment_id: paymentId,
      status: paymentStatus,
      processing_status: "processed",
      processed_at: new Date().toISOString(),
    }, { onConflict: "event_key", ignoreDuplicates: true });

    if (eventError) {
      console.error("process-card-payment: pagamento salvo, mas falhou o registro de auditoria", {
        order_id: order.id,
        payment_id: paymentId,
        message: eventError.message,
      });
    }

    return reply(req, {
      id: paymentId,
      status: paymentStatus,
      status_detail: paymentStatusDetail,
      live_mode: typeof payment?.live_mode === "boolean" ? payment.live_mode : null,
    });
  } catch (error) {
    console.error("process-card-payment: erro interno", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return reply(req, { error: "Não foi possível processar o cartão. Tente novamente." }, 500);
  }
});

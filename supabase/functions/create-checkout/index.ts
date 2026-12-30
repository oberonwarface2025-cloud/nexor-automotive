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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getMercadoPagoPayment(token: string, paymentId: string) {
  const response = await fetch(
    "https://api.mercadopago.com/v1/payments/" + encodeURIComponent(paymentId),
    { headers: { Authorization: "Bearer " + token } },
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error("Não foi possível consultar o pagamento no Mercado Pago.");
  }
  return data;
}

async function loadPixData(token: string, paymentId: string) {
  let payment: Record<string, any> | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    payment = await getMercadoPagoPayment(token, paymentId);
    const transaction = payment?.point_of_interaction?.transaction_data;
    const qrCode = String(transaction?.qr_code ?? "").trim();
    const qrBase64 = String(transaction?.qr_code_base64 ?? "").trim();
    if (qrCode || qrBase64) {
      return { payment, qr_code: qrCode || null, qr_code_base64: qrBase64 || null };
    }
    if (attempt < 3) await sleep(500 * (attempt + 1));
  }
  return {
    payment,
    qr_code: null,
    qr_code_base64: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return reply(req, { error: "Banco de pagamentos não configurado no servidor." }, 503);
    }

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    if (req.method === "GET") {
      const { data: product, error } = await db
        .from("products")
        .select("name,description,price_cents,currency,active")
        .eq("slug", "nexor-launcher")
        .eq("active", true)
        .single();
      if (error || !product) {
        return reply(req, { error: "Produto indisponível para compra." }, 404);
      }
      return reply(req, { product });
    }

    if (req.method !== "POST") {
      return reply(req, { error: "Método não permitido." }, 405);
    }

    const body = await req.json().catch(() => ({}));
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
    if (!mpToken) {
      return reply(req, { error: "Integração de pagamentos não configurada no servidor." }, 503);
    }

    // Recupera os dados do mesmo Pix sem criar outra cobrança nem outro pedido.
    if (body.action === "refresh_pix") {
      const orderId = String(body.order_id ?? "");
      const accessToken = String(body.access_token ?? "");
      if (!orderId || !accessToken) {
        return reply(req, { error: "Pedido inválido para atualizar o Pix." }, 400);
      }

      const tokenHash = await hash(accessToken);
      const { data: order, error: orderError } = await db
        .from("orders")
        .select("id,amount_cents,currency,status,mp_payment_id")
        .eq("id", orderId)
        .eq("order_access_token_hash", tokenHash)
        .maybeSingle();

      if (orderError) throw orderError;
      if (!order) return reply(req, { error: "Pedido não encontrado ou link inválido." }, 404);
      if (!order.mp_payment_id) {
        return reply(req, { error: "A cobrança Pix ainda não possui um identificador. Gere um novo pagamento." }, 409);
      }

      const pix = await loadPixData(mpToken, String(order.mp_payment_id));
      const payment = pix.payment;
      if (!payment) return reply(req, { error: "Não foi possível recuperar o pagamento." }, 502);
      const matches =
        String(payment.external_reference ?? "") === String(order.id) &&
        Math.round(Number(payment.transaction_amount ?? 0) * 100) === order.amount_cents &&
        String(payment.currency_id ?? "") === String(order.currency);

      if (!matches) {
        return reply(req, { error: "O pagamento retornado não corresponde a este pedido." }, 409);
      }

      return reply(req, {
        method: "pix",
        order_id: order.id,
        access_token: accessToken,
        qr_code: pix.qr_code,
        qr_code_base64: pix.qr_code_base64,
        qr_error: !pix.qr_code && !pix.qr_code_base64,
        status: String(payment.status ?? order.status),
      });
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const method = body.method;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["pix", "card"].includes(method)) {
      return reply(req, { error: "Informe e-mail válido e forma de pagamento." }, 400);
    }

    const { data: product, error: productError } = await db
      .from("products")
      .select("id,name,description,price_cents,currency,active,current_version_id")
      .eq("slug", "nexor-launcher")
      .eq("active", true)
      .single();

    if (
      productError || !product?.current_version_id ||
      !product.price_cents || product.price_cents < 1
    ) {
      return reply(req, { error: "Produto indisponível para compra." }, 409);
    }

    const { data: customer, error: customerError } = await db
      .from("customers")
      .upsert({ email }, { onConflict: "email" })
      .select("id")
      .single();

    if (customerError || !customer) {
      throw new Error("Falha ao registrar comprador.");
    }

    const accessToken = crypto.randomUUID() + crypto.randomUUID();
    const accessHash = await hash(accessToken);
    const { data: order, error: orderError } = await db
      .from("orders")
      .insert({
        customer_id: customer.id,
        product_id: product.id,
        product_name_snapshot: product.name,
        amount_cents: product.price_cents,
        currency: product.currency || "BRL",
        order_access_token_hash: accessHash,
        status: "pending",
      })
      .select("id,amount_cents,currency")
      .single();

    if (orderError || !order) {
      throw new Error("Falha ao criar pedido.");
    }

    const appUrl = (Deno.env.get("APP_URL") ?? req.headers.get("origin") ?? "").replace(/\/$/, "");
    if (!appUrl.startsWith("https://")) {
      await db.from("orders")
        .update({ status: "rejected", status_detail: "APP_URL HTTPS ausente" })
        .eq("id", order.id);
      return reply(req, { error: "Configuração segura do endereço do site ausente." }, 503);
    }

    const notificationUrl = supabaseUrl.replace(/\/$/, "") + "/functions/v1/mercadopago-webhook";
    const amount = Number((order.amount_cents / 100).toFixed(2));

    // Para cartão, cria apenas o pedido. Os dados tokenizados são enviados
    // pelo Card Payment Brick à função segura process-card-payment.
    // O fluxo Pix abaixo permanece separado e inalterado.
    if (method === "card") {
      return reply(req, {
        method: "card",
        order_id: order.id,
        access_token: accessToken,
        amount,
        description: product.name,
      });
    }

    let response: Response;

    if (method === "pix") {
      response = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + mpToken,
          "Content-Type": "application/json",
          "X-Idempotency-Key": String(order.id),
        },
        body: JSON.stringify({
          transaction_amount: amount,
          description: product.name,
          payment_method_id: "pix",
          payer: { email },
          external_reference: String(order.id),
          notification_url: notificationUrl,
        }),
      });
    } else {
      response = await fetch("https://api.mercadopago.com/checkout/preferences", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + mpToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: [{
            id: product.id,
            title: product.name,
            description: product.description,
            quantity: 1,
            currency_id: order.currency,
            unit_price: amount,
          }],
          payer: { email },
          external_reference: String(order.id),
          notification_url: notificationUrl,
          back_urls: {
            success: appUrl + "/comprar?order_id=" + order.id + "&access_token=" + accessToken,
            pending: appUrl + "/comprar?order_id=" + order.id + "&access_token=" + accessToken,
            failure: appUrl + "/comprar?order_id=" + order.id + "&access_token=" + accessToken,
          },
          auto_return: "approved",
          payment_methods: {
            excluded_payment_types: [
              { id: "ticket" },
              { id: "bank_transfer" },
              { id: "atm" },
            ],
          },
        }),
      });
    }

    const mp = await response.json().catch(() => ({}));
    if (!response.ok) {
      const causeList = Array.isArray(mp.cause) ? mp.cause : [];
      const causeDetails = causeList
        .map((item: Record<string, unknown>) => String(item.description ?? item.code ?? "").trim())
        .filter(Boolean)
        .join(" | ");
      const detail = String(causeDetails || mp.message || mp.error || "Falha ao criar pagamento no Mercado Pago.")
        .replace(/[\\r\\n]+/g, " ")
        .slice(0, 450);
      console.error("create-checkout: Mercado Pago recusou a cobrança Pix", {
        order_id: order.id,
        http_status: response.status,
        mp_error: String(mp.error ?? "").slice(0, 120),
        mp_message: String(mp.message ?? "").slice(0, 250),
        mp_cause: causeList.slice(0, 5).map((item: Record<string, unknown>) => ({
          code: String(item.code ?? "").slice(0, 80),
          description: String(item.description ?? "").slice(0, 250),
          data: String(item.data ?? "").slice(0, 120),
        })),
      });
      await db.from("orders")
        .update({ status: "rejected", status_detail: ("MP HTTP " + response.status + ": " + detail).slice(0, 500) })
        .eq("id", order.id);
      return reply(req, {
        error: "Mercado Pago recusou a cobrança (HTTP " + response.status + "): " + detail,
        payment_error_code: String(mp.error ?? "").slice(0, 120) || null,
      }, 502);
    }

    if (method === "pix") {
      const paymentId = String(mp.id ?? "");
      if (!/^\d+$/.test(paymentId)) {
        await db.from("orders")
          .update({ status_detail: "Mercado Pago não retornou um ID válido para o pagamento Pix." })
          .eq("id", order.id);
        return reply(req, { error: "O Mercado Pago não retornou os dados do Pix. Nenhuma cobrança foi liberada." }, 502);
      }

      const { error: savePaymentError } = await db.from("orders")
        .update({ mp_payment_id: paymentId })
        .eq("id", order.id);

      if (savePaymentError) {
        console.error("create-checkout: não foi possível salvar o ID do pagamento", {
          order_id: order.id,
          payment_id: paymentId,
          error: savePaymentError.message,
        });
        return reply(req, { error: "A cobrança foi criada, mas não foi possível registrar o pagamento. Não tente pagar novamente; atualize o pedido." }, 503);
      }

      let pix = {
        payment: mp,
        qr_code: String(mp.point_of_interaction?.transaction_data?.qr_code ?? "").trim() || null,
        qr_code_base64: String(mp.point_of_interaction?.transaction_data?.qr_code_base64 ?? "").trim() || null,
      };

      if (!pix.qr_code && !pix.qr_code_base64) {
        try {
          pix = await loadPixData(mpToken, paymentId);
        } catch (error) {
          console.error("create-checkout: erro ao recuperar QR Pix", {
            order_id: order.id,
            payment_id: paymentId,
            error: error instanceof Error ? error.message : "unknown",
          });
        }
      }

      const paymentStatus = String(pix.payment?.status ?? mp.status ?? "pending");
      if (paymentStatus === "approved") {
        const { error: approvalError } = await db.from("orders")
          .update({
            status: "approved",
            status_detail: String(pix.payment?.status_detail ?? "").slice(0, 500) || null,
            paid_at: pix.payment?.date_approved ?? new Date().toISOString(),
          })
          .eq("id", order.id);
        if (approvalError) throw approvalError;
      }

      return reply(req, {
        method: "pix",
        order_id: order.id,
        access_token: accessToken,
        qr_code: pix.qr_code,
        qr_code_base64: pix.qr_code_base64,
        qr_error: !pix.qr_code && !pix.qr_code_base64,
        status: paymentStatus,
        expires_at: pix.payment?.date_of_expiration ?? mp.date_of_expiration ?? null,
      });
    }

    if (!mp.init_point) {
      await db.from("orders")
        .update({ status: "rejected", status_detail: "Mercado Pago não retornou o link do checkout." })
        .eq("id", order.id);
      return reply(req, { error: "O Mercado Pago não retornou o endereço para pagamento com cartão." }, 502);
    }

    const { error: preferenceSaveError } = await db.from("orders")
      .update({ mp_preference_id: String(mp.id) })
      .eq("id", order.id);

    if (preferenceSaveError) throw preferenceSaveError;

    return reply(req, {
      method: "card",
      order_id: order.id,
      access_token: accessToken,
      checkout_url: mp.init_point,
      sandbox_checkout_url: mp.sandbox_init_point ?? null,
    });
  } catch (error) {
    console.error("create-checkout", error);
    return reply(req, {
      error: error instanceof Error ? error.message : "Erro interno ao iniciar pagamento.",
    }, 500);
  }
});

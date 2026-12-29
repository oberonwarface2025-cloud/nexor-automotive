import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function getNotificationPaymentId(body: Record<string, any>, url: URL) {
  const queryId =
    url.searchParams.get("data.id") ??
    url.searchParams.get("id") ??
    "";
  const bodyId = body?.data?.id ?? body?.id ?? "";
  const resource = String(body?.resource ?? "");
  const resourceId = resource.match(/\/payments\/(\d+)/)?.[1] ?? "";
  const candidate = String(bodyId || queryId || resourceId || "").trim();
  return /^\d+$/.test(candidate) ? candidate : "";
}

async function signatureOK(req: Request, paymentId: string) {
  const secret = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET");
  if (!secret) return true;

  const signature = req.headers.get("x-signature") ?? "";
  const requestId = req.headers.get("x-request-id") ?? "";
  const parts = Object.fromEntries(
    signature.split(",").map((part) => {
      const [key, ...value] = part.trim().split("=");
      return [key, value.join("=")];
    }),
  );

  if (!parts.ts || !parts.v1 || !requestId) return false;

  const manifest =
    "id:" + paymentId +
    ";request-id:" + requestId +
    ";ts:" + parts.ts +
    ";";

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const bytes = new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(manifest)),
  );

  const digest = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (digest.length !== String(parts.v1).length) return false;

  let difference = 0;
  for (let index = 0; index < digest.length; index += 1) {
    difference |= digest.charCodeAt(index) ^ String(parts.v1).charCodeAt(index);
  }
  return difference === 0;
}

const statusMap: Record<string, string> = {
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  refunded: "refunded",
  charged_back: "chargeback",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return reply({ error: "Método não permitido." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");

    if (!supabaseUrl || !serviceKey || !mpToken) {
      console.error("mp-webhook: configuração do servidor incompleta.");
      return reply({ error: "Integração não configurada." }, 503);
    }

    const url = new URL(req.url);
    const body = await req.json().catch(() => ({}));
    const notificationType = String(body?.type ?? body?.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "");
    const action = String(body?.action ?? "");
    const queryPaymentId = String(url.searchParams.get("data.id") ?? "").trim();
    const bodyPaymentId = String(body?.data?.id ?? body?.id ?? "").trim();
    const paymentId = getNotificationPaymentId(body, url);

    // Mercado Pago reports type="payment" and action="payment.updated"/"payment.created".
    const isPaymentNotification =
      notificationType === "payment" ||
      notificationType.startsWith("payment.") ||
      action.startsWith("payment.");
    if (notificationType && !isPaymentNotification) {
      return reply({ received: true, ignored: true });
    }
    if (!paymentId) return reply({ received: true, ignored: true });
    if (queryPaymentId && bodyPaymentId && queryPaymentId !== bodyPaymentId) {
      console.error("mp-webhook: ID divergente entre URL e corpo.", { query_payment_id: queryPaymentId, body_payment_id: bodyPaymentId });
      return reply({ error: "Identificador da notificação divergente." }, 400);
    }

    const signaturePaymentId = queryPaymentId || paymentId;
    if (!await signatureOK(req, signaturePaymentId)) {
      console.error("mp-webhook: assinatura inválida.", { payment_id: paymentId });
      return reply({ error: "Assinatura inválida." }, 401);
    }

    const response = await fetch(
      "https://api.mercadopago.com/v1/payments/" + encodeURIComponent(paymentId),
      { headers: { Authorization: "Bearer " + mpToken } },
    );

    if (!response.ok) {
      console.error("mp-webhook: falha temporária ao consultar pagamento.", {
        payment_id: paymentId,
        status: response.status,
      });
      return reply({ error: "Não foi possível consultar o pagamento." }, 502);
    }

    const payment = await response.json();
    const orderId = String(payment.external_reference ?? "");
    if (!orderId) return reply({ received: true, ignored: true });

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    // Test-mode payments must never release the production APK, even if a test
    // payment simulator reports an approved status.
    if (payment.live_mode === false) {
      const { data: testOrder, error: testOrderError } = await db
        .from("orders")
        .select("id")
        .eq("id", orderId)
        .maybeSingle();
      if (testOrderError) throw testOrderError;
      if (testOrder) {
        const { error: eventError } = await db.from("payment_events").upsert({
          event_key: "mp-payment:" + paymentId + ":test-mode",
          order_id: testOrder.id,
          mp_payment_id: paymentId,
          status: String(payment.status ?? "pending"),
          processing_status: "ignored_test_mode",
          error_message: "Cobrança criada em ambiente de testes; não libera produto oficial.",
          processed_at: new Date().toISOString(),
        }, { onConflict: "event_key", ignoreDuplicates: true });
        if (eventError) throw eventError;
        await db.from("orders").update({
          mp_payment_id: paymentId,
          status_detail: "Pagamento em ambiente de testes (live_mode=false).",
        }).eq("id", testOrder.id);
      }
      return reply({ received: true, ignored: true, reason: "test_mode" });
    }
    const { data: order, error: orderError } = await db
      .from("orders")
      .select("id,amount_cents,currency,status")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError) throw orderError;
    if (!order) return reply({ received: true, ignored: true });

    const amountMatches =
      Math.round(Number(payment.transaction_amount ?? 0) * 100) === order.amount_cents;
    const currencyMatches = String(payment.currency_id ?? "") === String(order.currency);

    if (!amountMatches || !currencyMatches) {
      const { error: eventError } = await db.from("payment_events").upsert({
        event_key: "mp-payment:" + paymentId + ":amount-mismatch",
        order_id: order.id,
        mp_payment_id: paymentId,
        status: String(payment.status ?? ""),
        processing_status: "rejected",
        error_message: "Valor ou moeda divergente.",
        processed_at: new Date().toISOString(),
      }, { onConflict: "event_key", ignoreDuplicates: true });

      if (eventError) throw eventError;
      console.error("mp-webhook: valor ou moeda divergente.", {
        order_id: order.id,
        payment_id: paymentId,
      });
      return reply({ received: true, rejected: true }, 200);
    }

    const paymentStatus = String(payment.status ?? "pending");
    const nextStatus = statusMap[paymentStatus] ?? "pending";
    const eventKey = "mp-payment:" + paymentId + ":" + paymentStatus;

    const { error: eventError } = await db.from("payment_events").upsert({
      event_key: eventKey,
      order_id: order.id,
      mp_payment_id: paymentId,
      status: paymentStatus,
      processing_status: "processed",
      processed_at: new Date().toISOString(),
    }, { onConflict: "event_key", ignoreDuplicates: true });

    if (eventError) throw eventError;

    // Protege contra notificações atrasadas: approved não volta para pending/rejected,
    // e estados de estorno/chargeback nunca voltam a liberar o produto.
    const terminal = ["refunded", "chargeback"];
    const shouldUpdate =
      !terminal.includes(String(order.status)) &&
      (order.status !== "approved" || terminal.includes(nextStatus)) &&
      nextStatus !== "pending";

    if (shouldUpdate) {
      const patch: Record<string, unknown> = {
        status: nextStatus,
        status_detail: String(payment.status_detail ?? "").slice(0, 500) || null,
        mp_payment_id: paymentId,
      };

      if (nextStatus === "approved") {
        patch.paid_at = payment.date_approved ?? new Date().toISOString();
      }

      const { error: updateError } = await db
        .from("orders")
        .update(patch)
        .eq("id", order.id);

      if (updateError) throw updateError;
    } else if (!order.mp_payment_id) {
      const { error: saveIdError } = await db
        .from("orders")
        .update({ mp_payment_id: paymentId })
        .eq("id", order.id);
      if (saveIdError) throw saveIdError;
    }

    return reply({ received: true, status: nextStatus });
  } catch (error) {
    console.error("mp-webhook: falha ao processar notificação.", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return reply({ error: "Falha ao processar notificação." }, 500);
  }
});

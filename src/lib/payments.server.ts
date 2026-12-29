import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { issueDownloadLink, revokeOrderDownloadLinks, sendDownloadEmail } from "./delivery.server";
import {
  fetchMercadoPagoPayment,
  mercadoPagoConfigured,
  searchMercadoPagoPayments,
  type MercadoPagoPayment,
} from "./mercadopago.server";
import type { OrderStatus } from "./commerce";

function mapPaymentStatus(status: string | undefined): OrderStatus {
  switch (status) {
    case "approved": return "approved";
    case "rejected": return "rejected";
    case "cancelled": return "cancelled";
    case "refunded": return "refunded";
    case "charged_back": return "chargeback";
    default: return "pending";
  }
}

async function recordPaymentEvent(input: {
  orderId: string;
  paymentId: string;
  status: string;
  processingStatus: string;
  errorMessage?: string;
}) {
  const { error } = await supabaseAdmin.from("payment_events").upsert({
    order_id: input.orderId,
    event_key: `payment:${input.paymentId}:${input.status}`,
    mp_payment_id: input.paymentId,
    status: input.status,
    processing_status: input.processingStatus,
    error_message: input.errorMessage ?? null,
    processed_at: new Date().toISOString(),
  }, { onConflict: "event_key" });
  if (error) throw error;
}

async function writeSystemAudit(action: string, entityId: string, metadata: Record<string, string> = {}) {
  const { error } = await supabaseAdmin.from("audit_logs").insert({
    actor_type: "system",
    action,
    entity_type: "order",
    entity_id: entityId,
    metadata,
  });
  if (error) throw error;
}

async function fulfilApprovedOrder(orderId: string) {
  const delivery = await issueDownloadLink(orderId);
  const email = await sendDownloadEmail({
    email: delivery.email,
    downloadPath: delivery.path,
    version: delivery.version,
    expiresAt: delivery.expiresAt,
  });
  if (email.sent) {
    await supabaseAdmin.from("download_links").update({ last_sent_at: new Date().toISOString() }).eq("id", delivery.id);
  }
  await writeSystemAudit("order_fulfilled", orderId, {
    version: delivery.version,
    email_delivery: email.sent ? "sent" : email.reason,
  });
}

export async function confirmMercadoPagoPayment(payment: MercadoPagoPayment) {
  const orderId = payment.external_reference;
  if (!orderId) return { outcome: "ignored" as const };
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("id,status,amount_cents,currency,mp_payment_id")
    .eq("id", orderId)
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) return { outcome: "ignored" as const };

  const paymentId = String(payment.id);
  const rawStatus = payment.status ?? "unknown";
  const status = mapPaymentStatus(rawStatus);

  if (status === "approved") {
    const amount = payment.transaction_details?.total_paid_amount ?? payment.transaction_amount;
    const amountMatches = typeof amount === "number" && Math.round(amount * 100) === order.amount_cents;
    if (payment.currency_id !== order.currency || !amountMatches) {
      await recordPaymentEvent({
        orderId,
        paymentId,
        status: rawStatus,
        processingStatus: "validation_failed",
        errorMessage: "Valor ou moeda divergente do pedido",
      });
      await writeSystemAudit("payment_validation_failed", orderId);
      return { outcome: "validation_failed" as const };
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("orders")
      .update({
        status: "approved",
        status_detail: payment.status_detail ?? null,
        mp_payment_id: paymentId,
        paid_at: new Date().toISOString(),
      })
      .eq("id", orderId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (updateError) throw updateError;

    await recordPaymentEvent({ orderId, paymentId, status: rawStatus, processingStatus: "processed" });
    if (updated) {
      await fulfilApprovedOrder(orderId);
      return { outcome: "approved" as const };
    }
    return { outcome: "already_processed" as const };
  }

  if (status === "refunded" || status === "chargeback") {
    const { data: updated, error: updateError } = await supabaseAdmin
      .from("orders")
      .update({ status, status_detail: payment.status_detail ?? null })
      .eq("id", orderId)
      .eq("mp_payment_id", paymentId)
      .eq("status", "approved")
      .select("id")
      .maybeSingle();
    if (updateError) throw updateError;
    if (updated) {
      await revokeOrderDownloadLinks(orderId);
      await writeSystemAudit("delivery_revoked", orderId, { reason: status });
    }
    await recordPaymentEvent({ orderId, paymentId, status: rawStatus, processingStatus: "processed" });
    return { outcome: status };
  }

  const { error: updateError } = await supabaseAdmin
    .from("orders")
    .update({ status, status_detail: payment.status_detail ?? null, mp_payment_id: paymentId })
    .eq("id", orderId)
    .eq("status", "pending");
  if (updateError) throw updateError;
  await recordPaymentEvent({ orderId, paymentId, status: rawStatus, processingStatus: "processed" });
  return { outcome: status };
}

export async function syncOrderFromMercadoPago(orderId: string) {
  if (!mercadoPagoConfigured()) return;
  const payments = await searchMercadoPagoPayments(orderId);
  const approved = payments.find((payment) => payment.status === "approved");
  const payment = approved ?? payments[0];
  if (payment) await confirmMercadoPagoPayment(payment);
}

export async function confirmPaymentById(paymentId: string) {
  const payment = await fetchMercadoPagoPayment(paymentId);
  return confirmMercadoPagoPayment(payment);
}

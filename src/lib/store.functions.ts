import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { emailSchema, normalizeEmail, orderAccessSchema } from "./commerce";

export const getPublicProduct = createServerFn({ method: "GET" }).handler(async () => {
  const { supabasePublic } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabasePublic
    .from("products")
    .select("id,name,slug,description,price_cents,currency,active,current_version_id")
    .eq("slug", "nexor-launcher")
    .maybeSingle();
  if (error) throw error;
  return {
    product: data,
    checkoutConfigured: Boolean(process.env["MERCADOPAGO_CONNECTION_KEY"] && process.env["LOVABLE_API_KEY"]),
  };
});

export const createCheckout = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ email: emailSchema, productSlug: z.string().trim().default("nexor-launcher"), origin: z.string().max(200).optional() }).parse(data))
  .handler(async ({ data }) => {
    if (!process.env["MERCADOPAGO_CONNECTION_KEY"] || !process.env["LOVABLE_API_KEY"]) {
      throw new Error("O checkout ainda não está disponível.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = normalizeEmail(data.email);
    const { data: product, error: productError } = await supabaseAdmin
      .from("products")
      .select("id,name,price_cents,currency")
      .eq("slug", data.productSlug)
      .eq("active", true)
      .not("current_version_id", "is", null)
      .maybeSingle();
    if (productError) throw productError;
    if (!product || product.price_cents === null || product.price_cents <= 0) {
      throw new Error("A venda ainda não está disponível.");
    }

    const { data: customer, error: customerError } = await supabaseAdmin
      .from("customers")
      .upsert({ email }, { onConflict: "email" })
      .select("id")
      .single();
    if (customerError) throw customerError;

    const { createAccessToken, hashAccessToken } = await import("./delivery.server");
    const accessToken = createAccessToken();
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        customer_id: customer.id,
        product_id: product.id,
        product_name_snapshot: product.name,
        amount_cents: product.price_cents,
        currency: product.currency,
        order_access_token_hash: await hashAccessToken(accessToken),
      })
      .select("id")
      .single();
    if (orderError) throw orderError;

    try {
      const { createMercadoPagoPreference } = await import("./mercadopago.server");
      const preference = await createMercadoPagoPreference({
        orderId: order.id,
        accessToken,
        productName: product.name,
        amountCents: product.price_cents,
        currency: product.currency,
        buyerEmail: email,
        production: data.origin === "https://project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690.lovable.app",
      });
      const { error: preferenceError } = await supabaseAdmin
        .from("orders")
        .update({ mp_preference_id: preference.id, checkout_attempt: 1 })
        .eq("id", order.id);
      if (preferenceError) throw preferenceError;
      return { checkoutUrl: preference.init_point };
    } catch (error) {
      console.error("Não foi possível criar a preferência de checkout", error);
      throw new Error("Não foi possível iniciar o checkout. Tente novamente.");
    }
  });

export const getPurchaseStatus = createServerFn({ method: "POST" })
  .inputValidator((data) => orderAccessSchema.parse(data))
  .handler(async ({ data }) => {
    const { getOrderByAccess } = await import("./delivery.server");
    const order = await getOrderByAccess(data.orderId, data.accessToken);
    if (!order) throw new Error("Pedido não encontrado");
    const { syncOrderFromMercadoPago } = await import("./payments.server");
    await syncOrderFromMercadoPago(order.id);
    const refreshed = await getOrderByAccess(data.orderId, data.accessToken);
    if (!refreshed) throw new Error("Pedido não encontrado");
    return { status: refreshed.status, productName: refreshed.product_name_snapshot };
  });

export const createDownloadAccess = createServerFn({ method: "POST" })
  .inputValidator((data) => orderAccessSchema.parse(data))
  .handler(async ({ data }) => {
    const { getOrderByAccess, issueDownloadLink } = await import("./delivery.server");
    const order = await getOrderByAccess(data.orderId, data.accessToken);
    if (!order) throw new Error("Pedido não encontrado");
    if (order.status !== "approved") throw new Error("O pagamento ainda não foi confirmado");
    const link = await issueDownloadLink(order.id);
    return { downloadPath: link.path, expiresAt: link.expiresAt };
  });

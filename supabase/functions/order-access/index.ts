import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const reply = (req: Request, data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json" },
  });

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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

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

async function findMercadoPagoPayment(token: string, order: {
  id: string;
  mp_payment_id: string | null;
}) {
  // Primeiro tenta consultar pelo ID salvo no pedido.
  if (order.mp_payment_id) {
    const response = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(order.mp_payment_id)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (response.ok) return await response.json();
  }

  // Recuperação: localiza a cobrança pelo external_reference mesmo se o ID não foi salvo.
  const searchUrl = new URL("https://api.mercadopago.com/v1/payments/search");
  searchUrl.searchParams.set("external_reference", order.id);
  searchUrl.searchParams.set("sort", "date_created");
  searchUrl.searchParams.set("criteria", "desc");
  searchUrl.searchParams.set("range", "date_created");
  searchUrl.searchParams.set("begin_date", "NOW-30DAYS");
  searchUrl.searchParams.set("end_date", "NOW");
  searchUrl.searchParams.set("limit", "10");

  const searchResponse = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!searchResponse.ok) return null;

  const result = await searchResponse.json();
  const payments = Array.isArray(result?.results) ? result.results : [];
  return payments.find((payment: Record<string, unknown>) =>
    String(payment.external_reference ?? "") === order.id
  ) ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsFor(req) });
  }
  if (req.method !== "POST") {
    return reply(req, { error: "Método não permitido" }, 405);
  }

  try {
    const body = await req.json();
    const orderId = String(body?.order_id ?? "");
    const accessToken = String(body?.access_token ?? "");
    if (!orderId || !accessToken) {
      return reply(req, { error: "Acesso inválido" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      throw new Error("Configuração do banco indisponível.");
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });
    const digest = await hash(accessToken);
    const { data: order, error: orderError } = await db
      .from("orders")
      .select("id,status,product_id,amount_cents,currency,mp_payment_id")
      .eq("id", orderId)
      .eq("order_access_token_hash", digest)
      .maybeSingle();

    if (orderError) throw orderError;
    if (!order) {
      return reply(req, { error: "Pedido não encontrado ou link inválido" }, 404);
    }

    // Confirma diretamente com o Mercado Pago; o webhook não é a única via de confirmação.
    if (order.status === "pending") {
      const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
      if (!mpToken) throw new Error("Integração de pagamento indisponível.");

      const payment = await findMercadoPagoPayment(mpToken, {
        id: String(order.id),
        mp_payment_id: order.mp_payment_id ? String(order.mp_payment_id) : null,
      });

      if (payment) {
        const paymentMatches =
          String(payment.external_reference ?? "") === String(order.id) &&
          Math.round(Number(payment.transaction_amount ?? 0) * 100) === order.amount_cents &&
          String(payment.currency_id ?? "") === String(order.currency);

        if (!paymentMatches) {
          console.error("order-access: pagamento encontrado com dados divergentes", {
            order_id: order.id,
            payment_id: payment.id,
          });
          return reply(req, { status: "pending", approved: false });
        }

        const nextStatus = statusMap[String(payment.status ?? "")] ?? "pending";
        if (nextStatus !== "pending") {
          const patch: Record<string, unknown> = {
            status: nextStatus,
            status_detail: String(payment.status_detail ?? "").slice(0, 500) || null,
            mp_payment_id: String(payment.id),
          };
          if (nextStatus === "approved") {
            patch.paid_at = payment.date_approved ?? new Date().toISOString();
          }

          const { error: updateError } = await db
            .from("orders")
            .update(patch)
            .eq("id", order.id);
          if (updateError) throw updateError;
          order.status = nextStatus;
        }
      }
    }

    if (order.status !== "approved") {
      return reply(req, { status: order.status, approved: false });
    }

    const { data: product, error: productError } = await db
      .from("products")
      .select("current_version_id")
      .eq("id", order.product_id)
      .single();
    if (productError) throw productError;

    if (!product?.current_version_id) {
      return reply(req, {
        status: "approved",
        approved: true,
        download_url: null,
      });
    }

    const { data: version, error: versionError } = await db
      .from("product_versions")
      .select("storage_path,file_name")
      .eq("id", product.current_version_id)
      .eq("product_id", order.product_id)
      .eq("status", "published")
      .single();

    if (versionError || !version) {
      return reply(req, {
        status: "approved",
        approved: true,
        download_url: null,
      });
    }

    const { data: signed, error: signedError } = await db.storage
      .from("nexor-apk")
      .createSignedUrl(version.storage_path, 900, {
        download: version.file_name,
      });
    if (signedError) throw signedError;

    return reply(req, {
      status: "approved",
      approved: true,
      download_url: signed.signedUrl,
      download_expires_in: 900,
    });
  } catch (error) {
    console.error("order-access", error);
    return reply(req, { error: "Não foi possível consultar o pedido" }, 500);
  }
});

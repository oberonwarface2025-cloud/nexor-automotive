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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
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


const makeLicenseCode = () => {
  // Exactly eight numeric digits, matching the launcher activation validator.
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(10_000_000 + (value[0] % 90_000_000));
};

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

async function licenseCryptoKey(serviceKey: string) {
  const material = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("nexor-license-delivery-v1:" + serviceKey),
  );
  return crypto.subtle.importKey("raw", material, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptLicense(code: string, serviceKey: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await licenseCryptoKey(serviceKey);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(code));
  return "v1." + toBase64(iv) + "." + toBase64(new Uint8Array(encrypted));
}
async function decryptLicense(value: string, serviceKey: string) {
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("Formato de credencial armazenada inválido.");
  const key = await licenseCryptoKey(serviceKey);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(parts[1]) }, key, fromBase64(parts[2]));
  return new TextDecoder().decode(decrypted);
}
async function getOrCreateOrderLicense(db: ReturnType<typeof createClient>, orderId: string, serviceKey: string) {
  const { data: existing, error: readError } = await db.from("launcher_licenses")
    .select("id,code_ciphertext").eq("order_reference", orderId).maybeSingle();
  if (readError) throw readError;
  if (existing?.code_ciphertext) {
    const storedCode = await decryptLicense(String(existing.code_ciphertext), serviceKey);
    if (/^\\d{8}$/.test(storedCode)) return storedCode;

    // Replace legacy 20-character credentials already created for this order.
    const replacement = makeLicenseCode();
    const replacementHash = await hash(replacement);
    const replacementCiphertext = await encryptLicense(replacement, serviceKey);
    const { error: replaceError } = await db.from("launcher_licenses").update({
      code_hash: replacementHash,
      code_suffix: replacement.slice(-4),
      code_ciphertext: replacementCiphertext,
    }).eq("id", existing.id);
    if (replaceError) throw replaceError;
    return replacement;
  }

  const code = makeLicenseCode();
  const codeHash = await hash(code);
  const ciphertext = await encryptLicense(code, serviceKey);
  if (existing?.id) {
    const { error: replaceError } = await db.from("launcher_licenses").update({
      code_hash: codeHash,
      code_suffix: code.slice(-4),
      code_ciphertext: ciphertext,
    }).eq("id", existing.id);
    if (replaceError) throw replaceError;
    return code;
  }
  const { error: insertError } = await db.from("launcher_licenses").insert({
    code_hash: codeHash,
    code_suffix: code.slice(-4),
    order_reference: orderId,
    code_ciphertext: ciphertext,
  });
  if (!insertError) return code;

  // Unique order_reference makes concurrent polling/webhook retries idempotent.
  const { data: raced, error: raceError } = await db.from("launcher_licenses")
    .select("code_ciphertext").eq("order_reference", orderId).maybeSingle();
  if (raceError || !raced?.code_ciphertext) throw insertError;
  return await decryptLicense(String(raced.code_ciphertext), serviceKey);
}

const statusMap: Record<string, string> = {
  approved: "approved",
  rejected: "rejected",
  cancelled: "cancelled",
  refunded: "refunded",
  charged_back: "chargeback",
};

type MercadoPagoPayment = {
  id?: string | number;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  transaction_amount?: number | string;
  currency_id?: string;
  date_approved?: string | null;
  [key: string]: unknown;
};

async function requestMercadoPago(url: string, token: string) {
  let lastStatus = 0;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
      },
    });

    lastStatus = response.status;
    const payload = await response.json().catch(() => ({}));

    if (response.ok) {
      return { payment: payload as MercadoPagoPayment, httpStatus: response.status };
    }

    // 404: payment not found by ID; 429/5xx: transient, retry and then search by reference.
    if (response.status === 404 || (response.status < 500 && response.status !== 429)) {
      break;
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }

  return { payment: null, httpStatus: lastStatus };
}

async function findMercadoPagoPayment(
  token: string,
  order: { id: string; mp_payment_id: string | null },
) {
  let directStatus = 0;

  if (order.mp_payment_id) {
    const direct = await requestMercadoPago(
      "https://api.mercadopago.com/v1/payments/" + encodeURIComponent(order.mp_payment_id),
      token,
    );

    directStatus = direct.httpStatus;
    if (
      direct.payment &&
      String(direct.payment.external_reference ?? "") === order.id
    ) {
      return { payment: direct.payment, source: "payment_id", lookupStatus: directStatus };
    }
  }

  // Payment Search fallback: search by the unique order reference, including recent status updates.
  const searchUrl = new URL("https://api.mercadopago.com/v1/payments/search");
  searchUrl.searchParams.set("external_reference", order.id);
  searchUrl.searchParams.set("sort", "date_last_updated");
  searchUrl.searchParams.set("criteria", "desc");
  searchUrl.searchParams.set("range", "date_last_updated");
  searchUrl.searchParams.set("begin_date", "NOW-30DAYS");
  searchUrl.searchParams.set("end_date", "NOW");
  searchUrl.searchParams.set("limit", "50");
  searchUrl.searchParams.set("offset", "0");

  const search = await requestMercadoPago(searchUrl.toString(), token);
  const payments = Array.isArray((search.payment as any)?.results)
    ? (search.payment as any).results as MercadoPagoPayment[]
    : [];

  const matched = payments.find((payment) =>
    String(payment.external_reference ?? "") === order.id
  );

  return {
    payment: matched ?? null,
    source: matched ? "external_reference" : "not_found",
    lookupStatus: search.httpStatus || directStatus,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsFor(req) });
  }
  if (req.method !== "POST") {
    return reply(req, { error: "Método não permitido." }, 405);
  }

  let diagnosticStage = "request";
  try {
    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.order_id ?? "").trim();
    const accessToken = String(body?.access_token ?? "").trim();

    if (!orderId || !accessToken) {
      return reply(req, { error: "Acesso inválido." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const mpToken = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Configuração do banco indisponível.");
    }
    if (!mpToken) {
      console.error("order-access: MERCADOPAGO_ACCESS_TOKEN não configurado.");
      return reply(req, {
        status: "pending",
        approved: false,
        payment_message: "A confirmação automática está temporariamente indisponível. O sistema continuará tentando.",
        retrying: true,
      });
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    diagnosticStage = "load_order";
    const digest = await hash(accessToken);
    const { data: order, error: orderError } = await db
      .from("orders")
      .select("id,status,product_id,amount_cents,currency,mp_payment_id,status_detail")
      .eq("id", orderId)
      .eq("order_access_token_hash", digest)
      .maybeSingle();

    if (orderError) throw orderError;
    if (!order) {
      return reply(req, { error: "Pedido não encontrado ou link inválido." }, 404);
    }

    let paymentMessage: string | null = null;
    let paymentLiveMode: boolean | null = null;
    let paymentStatusDetail: string | null = null;

    // Reconcile every order that is not already refunded/charged back.
    // This also repairs stale local states (for example, a previous webhook failure
    // left the order rejected/cancelled while the official payment is now approved).
    // The Mercado Pago API response, verified against order reference, amount and
    // currency below, is the source of truth for the payment state.
    if (!["refunded", "chargeback"].includes(String(order.status))) {
      let lookup: Awaited<ReturnType<typeof findMercadoPagoPayment>>;
      try {
        lookup = await findMercadoPagoPayment(mpToken, {
          id: String(order.id),
          mp_payment_id: order.mp_payment_id ? String(order.mp_payment_id) : null,
        });
      } catch (lookupError) {
        console.warn("order-access: falha temporária ao consultar o Mercado Pago; nova tentativa automática", {
          order_id: order.id,
          message: lookupError instanceof Error ? lookupError.message : "unknown",
        });
        return reply(req, {
          status: order.status,
          approved: false,
          payment_message: "Estamos aguardando a confirmação do Mercado Pago. A consulta será repetida automaticamente.",
          retrying: true,
          checked_at: new Date().toISOString(),
        });
      }

      const payment = lookup.payment;

      if (!payment) {
        paymentMessage = "Ainda aguardando a confirmação do Mercado Pago. A consulta automática continuará ativa.";
        console.warn("order-access: pagamento ainda não localizado", {
          order_id: order.id,
          had_payment_id: Boolean(order.mp_payment_id),
          lookup_source: lookup.source,
          lookup_http_status: lookup.lookupStatus,
        });
      } else {
        paymentLiveMode = typeof payment.live_mode === "boolean" ? payment.live_mode : null;
        paymentStatusDetail = String(payment.status_detail ?? "").slice(0, 120) || null;
        const paymentAmountCents = Math.round(Number(payment.transaction_amount ?? 0) * 100);
        const orderAmountCents = Number(order.amount_cents);
        const paymentCurrency = String(payment.currency_id ?? "").toUpperCase();
        const orderCurrency = String(order.currency ?? "").toUpperCase();
        const paymentMatches =
          String(payment.external_reference ?? "") === String(order.id) &&
          Number.isFinite(paymentAmountCents) &&
          paymentAmountCents === orderAmountCents &&
          paymentCurrency === orderCurrency;

        if (!paymentMatches) {
          paymentMessage = "Encontramos uma cobrança, mas os dados não conferem com este pedido. A liberação foi bloqueada por segurança.";
          console.error("order-access: divergência ao reconciliar pagamento", {
            order_id: order.id,
            payment_id: String(payment.id ?? ""),
            external_reference_matches: String(payment.external_reference ?? "") === String(order.id),
            payment_amount_cents: paymentAmountCents,
            order_amount_cents: orderAmountCents,
            payment_currency: paymentCurrency,
            order_currency: orderCurrency,
          });
        } else if (paymentLiveMode === false) {
          // Test-mode payments cannot represent a real Pix receipt. Never release the
          // production APK from a payment created with test credentials.
          paymentMessage = "Esta cobrança foi criada no ambiente de testes do Mercado Pago. O Pix de teste não é liquidado por um banco real. Para receber Pix de verdade, é necessário usar o Access Token de produção.";
          console.warn("order-access: cobrança em ambiente de testes; download oficial bloqueado", {
            order_id: order.id,
            payment_id: String(payment.id ?? ""),
            status: String(payment.status ?? "pending"),
            status_detail: paymentStatusDetail,
          });
          if (payment.id) {
            const { error: saveIdError } = await db
              .from("orders")
              .update({
                mp_payment_id: String(payment.id),
                status_detail: paymentStatusDetail,
              })
              .eq("id", order.id);
            if (saveIdError) throw saveIdError;
          }
        } else {
          const paymentStatus = String(payment.status ?? "pending");
          const nextStatus = statusMap[paymentStatus] ?? "pending";
          const paymentId = String(payment.id ?? order.mp_payment_id ?? "");

          // Persist the verified payment ID and mirror the API state. Never regress
          // an approved order because of a delayed pending/rejected notification.
          // Refunds and chargebacks are the only states allowed to revoke approval.
          const patch: Record<string, unknown> = {
            mp_payment_id: paymentId || null,
            status_detail: paymentStatusDetail,
          };
          const currentStatus = String(order.status);
          const isRevocation = nextStatus === "refunded" || nextStatus === "chargeback";
          const alreadyApproved = currentStatus === "approved";

          if (!alreadyApproved || isRevocation) {
            patch.status = nextStatus;
          }
          if (nextStatus === "approved") {
            patch.status = "approved";
            patch.paid_at = payment.date_approved ?? new Date().toISOString();
          }

          const { error: updateError } = await db
            .from("orders")
            .update(patch)
            .eq("id", order.id);

          if (updateError) throw updateError;

          if (nextStatus === "refunded" || nextStatus === "chargeback") {
            const { error: revokeError } = await db.from("launcher_licenses")
              .update({ status: "revoked", revoked_at: new Date().toISOString() })
              .eq("order_reference", order.id)
              .eq("status", "active");
            if (revokeError) throw revokeError;
          }
          if (!alreadyApproved || isRevocation) {
            order.status = nextStatus;
          }
          order.status_detail = paymentStatusDetail;
          order.mp_payment_id = paymentId || null;

          console.info("order-access: pagamento consultado", {
            order_id: order.id,
            payment_id: paymentId,
            payment_status: paymentStatus,
            payment_status_detail: paymentStatusDetail,
            live_mode: paymentLiveMode,
            amount_matches: paymentMatches,
          });

          const eventStatus = paymentStatus;
          const { error: eventError } = await db.from("payment_events").upsert({
            event_key: "mp-payment:" + paymentId + ":" + eventStatus,
            order_id: order.id,
            mp_payment_id: paymentId || null,
            status: eventStatus,
            processing_status: "processed",
            processed_at: new Date().toISOString(),
          }, { onConflict: "event_key", ignoreDuplicates: true });

          if (eventError) {
            // Audit history must never prevent a verified payment status update.
            console.error("order-access: status sincronizado, mas houve falha na trilha de auditoria", {
              order_id: order.id,
              payment_id: paymentId,
              message: eventError.message,
            });
          }

          if (nextStatus === "pending") {
            paymentMessage = paymentStatusDetail
              ? "O Mercado Pago ainda informa o status " + paymentStatus + " (" + paymentStatusDetail + "). A consulta automática continuará."
              : "O Mercado Pago ainda informa o status " + paymentStatus + ". A consulta automática continuará.";
          }
        }
      }
    }

    if (order.status !== "approved") {
      return reply(req, {
        status: order.status,
        approved: false,
        payment_message: paymentMessage,
        status_detail: paymentStatusDetail ?? order.status_detail ?? null,
        live_mode: paymentLiveMode,
        checked_at: new Date().toISOString(),
      });
    }

    // Issue one permanent license per approved order. The unique order_reference
    // and encrypted stored code make retries safe without exposing plaintext in the database.
    diagnosticStage = "issue_order_license";
    let licenseId: string;
    try {
      licenseId = await getOrCreateOrderLicense(db, String(order.id), serviceKey);
    } catch (licenseError) {
      console.error("order-access: pagamento aprovado, mas a credencial não pôde ser emitida.", {
        order_id: order.id,
        message: licenseError instanceof Error ? licenseError.message : "unknown",
      });
      return reply(req, {
        status: "approved",
        approved: true,
        license_id: null,
        license_message: "Pagamento aprovado. Estamos finalizando a emissão da sua credencial. Atualize esta página em instantes.",
      });
    }

    // O APK oficial é o mesmo arquivo já publicado para o teste grátis.
    diagnosticStage = "create_download_link";
    const downloadUrl = "https://c--75e461f2-a468-4774-8850-8f9830e13ddd-prod.lovable.cloud/storage/v1/object/public/nexor-trial-apk/trial/1798582997572-Launcher-V1-0-ATT-d33086a.apk?download=Launcher-V1-0-ATT-d33086a.apk";

    return reply(req, {
      status: "approved",
      approved: true,
      license_id: licenseId,
      download_url: downloadUrl,
      download_expires_in: null,
    });
  } catch (error) {
    console.error("order-access: falha ao consultar pedido", {
      stage: diagnosticStage,
      message: error instanceof Error ? error.message : "unknown",
    });

    // Treat temporary server/MP failures as retryable states. The browser keeps
    // polling automatically and never shows a raw "Edge Function non-2xx" error.
    return reply(req, {
      status: "pending",
      approved: false,
      retrying: true,
      payment_message: "Estamos aguardando a confirmação do Mercado Pago. A verificação automática continuará sem precisar de nenhuma ação.",
      diagnostic_stage: diagnosticStage,
      checked_at: new Date().toISOString(),
    }, 200);
  }
});

const GATEWAY_URL = "https://connector-gateway.lovable.dev/mercadopago";
const PROJECT_HOST = "project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690.lovable.app";
const DEV_HOST = "project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690-dev.lovable.app";

export class MercadoPagoRequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MercadoPagoRequestError";
    this.status = status;
  }
}

type MercadoPagoInit = {
  method?: "GET" | "POST";
  body?: unknown;
  idempotencyKey?: string;
};

export type MercadoPagoPayment = {
  id: number | string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  transaction_amount?: number;
  currency_id?: string;
  transaction_details?: { total_paid_amount?: number };
};

export function mercadoPagoConfigured() {
  return Boolean(process.env["LOVABLE_API_KEY"] && process.env["MERCADOPAGO_CONNECTION_KEY"]);
}

async function mercadoPago<T>(path: string, init: MercadoPagoInit = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["MERCADOPAGO_CONNECTION_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new Error("Mercado Pago não configurado");
  }

  const response = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error(`Mercado Pago ${path} falhou [${response.status}]: ${body}`);
    throw new MercadoPagoRequestError(response.status, `Mercado Pago ${path} falhou [${response.status}]`);
  }
  return response.json() as Promise<T>;
}

function checkoutOrigins(orderId: string, accessToken: string) {
  const query = `pedido=${encodeURIComponent(orderId)}&acesso=${encodeURIComponent(accessToken)}`;
  const returnUrl = `https://${PROJECT_HOST}/compra/retorno?${query}`;
  return {
    back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
    notification_url: `https://${DEV_HOST}/api/public/mercadopago-webhook`,
  };
}

export function productionCheckoutOrigins(orderId: string, accessToken: string) {
  const urls = checkoutOrigins(orderId, accessToken);
  return {
    ...urls,
    notification_url: `https://${PROJECT_HOST}/api/public/mercadopago-webhook`,
  };
}

export async function createMercadoPagoPreference(input: {
  orderId: string;
  accessToken: string;
  productName: string;
  amountCents: number;
  currency: string;
  buyerEmail: string;
  production?: boolean;
}) {
  const urls = input.production
    ? productionCheckoutOrigins(input.orderId, input.accessToken)
    : checkoutOrigins(input.orderId, input.accessToken);
  const response = await mercadoPago<{ id: string; init_point: string }>("checkout/preferences", {
    method: "POST",
    idempotencyKey: `preference-${input.orderId}-1`,
    body: {
      items: [{
        title: input.productName,
        quantity: 1,
        unit_price: input.amountCents / 100,
        currency_id: input.currency,
      }],
      external_reference: input.orderId,
      notification_url: urls.notification_url,
      back_urls: urls.back_urls,
      auto_return: "approved",
      payer: { email: input.buyerEmail },
    },
  });
  return response;
}

export async function fetchMercadoPagoPayment(paymentId: string) {
  return mercadoPago<MercadoPagoPayment>(`v1/payments/${paymentId}`);
}

export async function searchMercadoPagoPayments(orderId: string) {
  const query = new URLSearchParams({
    external_reference: orderId,
    sort: "date_created",
    criteria: "desc",
  });
  const response = await mercadoPago<{ results?: MercadoPagoPayment[] }>(`v1/payments/search?${query.toString()}`);
  return response.results ?? [];
}

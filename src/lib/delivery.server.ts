import { supabaseAdmin } from "@/integrations/supabase/client.server";

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createAccessToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashAccessToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToHex(new Uint8Array(digest));
}

export async function getOrderByAccess(orderId: string, accessToken: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const tokenHash = await hashAccessToken(accessToken);
  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("id,status,product_id,customer_id,product_name_snapshot")
    .eq("id", orderId)
    .eq("order_access_token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function issueDownloadLink(orderId: string) {
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("id,status,product_id,customer_id")
    .eq("id", orderId)
    .single();
  if (orderError) throw orderError;
  if (order.status !== "approved") throw new Error("O pagamento ainda não foi confirmado");

  const { data: product, error: productError } = await supabaseAdmin
    .from("products")
    .select("current_version_id")
    .eq("id", order.product_id)
    .single();
  if (productError) throw productError;
  if (!product.current_version_id) throw new Error("Nenhuma versão publicada está disponível");

  const { data: version, error: versionError } = await supabaseAdmin
    .from("product_versions")
    .select("id,version,file_name")
    .eq("id", product.current_version_id)
    .eq("status", "published")
    .single();
  if (versionError) throw versionError;

  const { data: customer, error: customerError } = await supabaseAdmin
    .from("customers")
    .select("email")
    .eq("id", order.customer_id)
    .single();
  if (customerError) throw customerError;

  const token = createAccessToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const { data: link, error: linkError } = await supabaseAdmin
    .from("download_links")
    .insert({
      order_id: orderId,
      version_id: version.id,
      token_hash: await hashAccessToken(token),
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (linkError) throw linkError;

  return {
    id: link.id,
    token,
    path: `/download/${token}`,
    email: customer.email,
    version: version.version,
    fileName: version.file_name,
    expiresAt,
  };
}

export async function resolveDownload(token: string) {
  const tokenHash = await hashAccessToken(token);
  const { data: link, error: linkError } = await supabaseAdmin
    .from("download_links")
    .select("id,order_id,version_id,expires_at,revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (linkError) throw linkError;
  if (!link || link.revoked_at || new Date(link.expires_at).getTime() <= Date.now()) return null;

  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .select("status")
    .eq("id", link.order_id)
    .single();
  if (orderError) throw orderError;
  if (order.status !== "approved") return null;

  const { data: version, error: versionError } = await supabaseAdmin
    .from("product_versions")
    .select("storage_path,file_name")
    .eq("id", link.version_id)
    .single();
  if (versionError) throw versionError;

  const { data: signed, error: signedError } = await supabaseAdmin.storage
    .from("nexor-apk")
    .createSignedUrl(version.storage_path, 300, { download: version.file_name });
  if (signedError) throw signedError;

  await supabaseAdmin.from("audit_logs").insert({
    actor_type: "system",
    action: "download_signed",
    entity_type: "download_link",
    entity_id: link.id,
    metadata: {},
  });
  return signed.signedUrl;
}

export async function revokeOrderDownloadLinks(orderId: string) {
  const { error } = await supabaseAdmin
    .from("download_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .is("revoked_at", null);
  if (error) throw error;
}

function publicAppOrigin() {
  const configured = process.env["NEXOR_PUBLIC_APP_URL"];
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:") return url.origin;
    } catch {
      // Use the stable production host below.
    }
  }
  return "https://project--3bd4f0ed-ccf7-4c5c-b5db-36a9adbad690.lovable.app";
}

export async function sendDownloadEmail(input: {
  email: string;
  downloadPath: string;
  version: string;
  expiresAt: string;
}) {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["NEXOR_EMAIL_FROM"];
  if (!apiKey || !from) return { sent: false as const, reason: "EMAIL_NOT_CONFIGURED" as const };

  const downloadUrl = `${publicAppOrigin()}${input.downloadPath}`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [input.email],
      subject: "Seu download do Nexor Launcher",
      html: `<p>Seu pagamento foi confirmado.</p><p>Versão: ${input.version}</p><p><a href="${downloadUrl}">Baixar o Nexor Launcher</a></p><p>Este link expira em ${input.expiresAt}.</p>`,
    }),
  });
  if (!response.ok) {
    console.error(`Envio de e-mail falhou [${response.status}]`);
    return { sent: false as const, reason: "EMAIL_FAILED" as const };
  }
  return { sent: true as const, reason: null };
}

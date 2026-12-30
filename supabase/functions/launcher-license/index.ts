import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-nexor-admin-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
async function licenseCryptoKey(serviceKey: string) {
  const material = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("nexor-license-delivery-v1:" + serviceKey),
  );
  return crypto.subtle.importKey("raw", material, { name: "AES-GCM" }, false, ["decrypt"]);
}
async function decryptLicense(value: string, serviceKey: string) {
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("Formato de credencial armazenada inválido.");
  const key = await licenseCryptoKey(serviceKey);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(parts[1]) }, key, fromBase64(parts[2]));
  return new TextDecoder().decode(decrypted);
}

const makeCode = () => {
  // Eight numeric digits; use a cryptographically secure random value.
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(10_000_000 + (value[0] % 90_000_000));
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRole) return json({ error: "Serviço de licenças não configurado." }, 503);
    const db = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");

    // Admin actions require a real Supabase session and the existing admin role.
    if (action === "issue" || action === "list" || action === "revoke") {
      const bearer = req.headers.get("authorization") ?? "";
      const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
      const authUrl = Deno.env.get("LOVABLE_SUPABASE_URL");
      const authKey = Deno.env.get("LOVABLE_SUPABASE_PUBLISHABLE_KEY");
      if (!token) return json({ error: "Não autorizado." }, 401);
      if (!authUrl || !authKey) {
        return json({ error: "Configuração de autenticação administrativa ausente no servidor." }, 503);
      }
      // Admin login and user_roles live in Lovable Cloud; license records live in the payment Supabase project.
      const authClient = createClient(authUrl, authKey, { auth: { persistSession: false } });
      const { data: authData, error: authError } = await authClient.auth.getUser(token);
      if (authError || !authData.user) return json({ error: "Sessão administrativa inválida ou expirada." }, 401);
      // Restrict license administration to the verified owner account.
      // The user identity is still validated cryptographically by the Lovable Auth project above.
      const adminEmail = String(authData.user.email ?? "").trim().toLowerCase();
      if (adminEmail !== "weltomtavares01@gmail.com") {
        return json({ error: "Acesso administrativo não autorizado." }, 403);
      }

      if (action === "issue") {
        const count = Math.max(1, Math.min(100, Number(body?.count) || 1));
        const orderReference = String(body?.order_reference ?? "").trim().slice(0, 120) || null;
        const issued: string[] = [];
        for (let i = 0; i < count; i++) {
          const code = makeCode();
          const { error } = await db.from("launcher_licenses").insert({
            code_hash: await sha256(code),
            code_suffix: code.slice(-4),
            order_reference: count === 1 ? orderReference : null,
          });
          if (error) throw error;
          issued.push(code);
        }
        return json({ ok: true, licenses: issued });
      }
      if (action === "revoke") {
        const id = String(body?.id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "ID de licença inválido." }, 400);
        const { error } = await db.from("launcher_licenses").update({ status: "revoked", revoked_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;
        return json({ ok: true });
      }
      const { data: rows, error } = await db.from("launcher_licenses")
        .select("id,code_suffix,code_ciphertext,status,device_hash,activated_at,created_at,order_reference,revoked_at")
        .order("created_at", { ascending: false }).limit(500);
      if (error) throw error;

      const orderIds = [...new Set((rows ?? [])
        .map((item) => item.order_reference)
        .filter((value): value is string => Boolean(value)))];
      const buyerByOrder = new Map<string, string>();
      if (orderIds.length > 0) {
        const { data: orders, error: ordersError } = await db.from("orders")
          .select("id,customer:customers(email)")
          .in("id", orderIds);
        if (ordersError) throw ordersError;
        for (const order of orders ?? []) {
          const email = (order.customer as { email?: string | null } | null)?.email;
          if (email) buyerByOrder.set(String(order.id), String(email));
        }
      }

      const licenses = await Promise.all((rows ?? []).map(async (item) => {
        let licenseCode: string | null = null;
        if (item.code_ciphertext) {
          try {
            licenseCode = await decryptLicense(String(item.code_ciphertext), serviceRole);
          } catch {
            licenseCode = null;
          }
        }
        return {
          id: item.id,
          code_suffix: item.code_suffix,
          license_code: licenseCode,
          buyer_email: item.order_reference ? buyerByOrder.get(String(item.order_reference)) ?? null : null,
          status: item.status,
          device_hash: item.device_hash,
          activated_at: item.activated_at,
          created_at: item.created_at,
          order_reference: item.order_reference,
          revoked_at: item.revoked_at,
        };
      }));
      return json({ ok: true, licenses });
    }

    if (action !== "activate" && action !== "check") return json({ error: "Ação inválida." }, 400);
    const code = String(body?.license_id ?? "").trim().toUpperCase();
    const installationId = String(body?.installation_id ?? "").trim();
    if (!/^\d{8}$/.test(code) ||
        installationId.length < 24 || installationId.length > 160) {
      return json({ ok: false, reason: "invalid" }, 400);
    }
    const codeHash = await sha256(code);
    const deviceHash = await sha256(installationId);
    const { data, error } = await db.rpc("activate_nexor_license", {
      p_code_hash: codeHash,
      p_device_hash: deviceHash,
    });
    if (error) throw error;
    const result = data as { ok?: boolean; reason?: string };
    return json({ ok: result?.ok === true, reason: result?.reason ?? "invalid" });
  } catch (error) {
    console.error("launcher-license:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Não foi possível validar a licença agora. Tente novamente com internet." }, 503);
  }
});

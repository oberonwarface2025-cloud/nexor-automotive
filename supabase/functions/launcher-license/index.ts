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
const makeCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const raw = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return raw.match(/.{1,5}/g)!.join("-");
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

    // Issuing is server/admin-only. The admin secret is never shipped in the APK.
    if (action === "issue") {
      const expected = Deno.env.get("NEXOR_LICENSE_ADMIN_SECRET");
      const supplied = req.headers.get("x-nexor-admin-secret") ?? "";
      if (!expected || supplied.length < 24 || supplied !== expected) return json({ error: "Não autorizado." }, 401);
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

    if (action !== "activate" && action !== "check") return json({ error: "Ação inválida." }, 400);
    const code = String(body?.license_id ?? "").trim().toUpperCase();
    const installationId = String(body?.installation_id ?? "").trim();
    if (!/^[A-HJ-NP-Z2-9]{5}(?:-[A-HJ-NP-Z2-9]{5}){3}$/.test(code) ||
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

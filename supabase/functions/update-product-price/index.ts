import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsFor = (req: Request) => {
  // The endpoint is protected by an authenticated admin JWT; reflect the
  // requesting website origin so custom domains and Lovable preview domains
  // can complete the browser preflight request.
  const origin = req.headers.get("origin") ?? "https://nexorlauncher.lovable.app";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
};

const reply = (req: Request, data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsFor(req), "Content-Type": "application/json" },
  });

async function isAuthorizedAdmin(req: Request): Promise<{ ok: boolean; reason?: string }> {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const lovableUrl = Deno.env.get("LOVABLE_SUPABASE_URL");
  const lovableKey = Deno.env.get("LOVABLE_SUPABASE_PUBLISHABLE_KEY");
  if (!token) return { ok: false, reason: "Sessão não enviada pelo site." };
  if (!lovableUrl || !lovableKey) return { ok: false, reason: "Configuração de autenticação ausente no servidor." };

  const userResponse = await fetch(`${lovableUrl}/auth/v1/user`, {
    headers: { apikey: lovableKey, Authorization: `Bearer ${token}` },
  });
  if (!userResponse.ok) return { ok: false, reason: `Sessão recusada pelo sistema de login (HTTP ${userResponse.status}).` };
  const user = await userResponse.json();
  if (!user?.id) return { ok: false, reason: "O login não retornou um usuário válido." };
  if (String(user.email ?? "").toLowerCase() !== "weltomtavares01@gmail.com") {
    return { ok: false, reason: "O e-mail da sessão não é o e-mail administrativo autorizado." };
  }

  const roleUrl = new URL(`${lovableUrl}/rest/v1/user_roles`);
  roleUrl.searchParams.set("select", "user_id");
  roleUrl.searchParams.set("user_id", `eq.${user.id}`);
  roleUrl.searchParams.set("role", "eq.admin");
  roleUrl.searchParams.set("limit", "1");
  const roleResponse = await fetch(roleUrl, {
    headers: { apikey: lovableKey, Authorization: `Bearer ${token}` },
  });
  if (!roleResponse.ok) return { ok: false, reason: `Não foi possível confirmar a permissão de administrador (HTTP ${roleResponse.status}).` };
  const roles = await roleResponse.json();
  if (!Array.isArray(roles) || roles.length !== 1) {
    return { ok: false, reason: "A conta está logada, mas não possui a função admin na tabela user_roles." };
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });
  if (!["GET", "POST"].includes(req.method)) return reply(req, { error: "Método não permitido." }, 405);

  try {
    const authorization = await isAuthorizedAdmin(req);
    if (!authorization.ok) {
      console.warn("update-product-price authorization:", authorization.reason);
      return reply(req, { error: "Acesso administrativo não autorizado.", detail: authorization.reason }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply(req, { error: "Banco de pagamentos não configurado no servidor." }, 503);

    const db = createClient(url, serviceKey, { auth: { persistSession: false } });

    if (req.method === "GET") {
      const { data, error } = await db.from("products")
        .select("price_cents,active")
        .eq("slug", "nexor-launcher")
        .single();
      if (error || !data) return reply(req, { error: "Produto Nexor não encontrado no banco de pagamentos." }, 404);
      return reply(req, data);
    }

    const body = await req.json().catch(() => ({}));
    const priceCents = Number(body.price_cents);
    if (!Number.isSafeInteger(priceCents) || priceCents < 1 || priceCents > 99999900) {
      return reply(req, { error: "Informe um preço válido em centavos." }, 400);
    }

    const { data, error } = await db.from("products")
      .update({ price_cents: priceCents })
      .eq("slug", "nexor-launcher")
      .select("price_cents,active")
      .single();
    if (error || !data) {
      console.error("update-product-price", error);
      return reply(req, { error: "Não foi possível atualizar o preço do produto." }, 500);
    }
    return reply(req, data);
  } catch (error) {
    console.error("update-product-price", error);
    return reply(req, { error: "Erro interno ao atualizar o preço." }, 500);
  }
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsFor = (req: Request) => {
  const origin = req.headers.get("origin") ?? "https://nexorlauncher.lovable.app";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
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
  const authUrl = Deno.env.get("LOVABLE_SUPABASE_URL");
  const authKey = Deno.env.get("LOVABLE_SUPABASE_PUBLISHABLE_KEY");

  if (!token) return { ok: false, reason: "Sessão administrativa não enviada." };
  if (!authUrl || !authKey) return { ok: false, reason: "Configuração de autenticação ausente no servidor." };

  const userResponse = await fetch(`${authUrl}/auth/v1/user`, {
    headers: { apikey: authKey, Authorization: `Bearer ${token}` },
  });
  if (!userResponse.ok) return { ok: false, reason: "Sessão administrativa inválida ou expirada." };

  const user = await userResponse.json();
  if (!user?.id || String(user.email ?? "").toLowerCase() !== "weltomtavares01@gmail.com") {
    return { ok: false, reason: "Conta sem autorização administrativa." };
  }

  const roleUrl = new URL(`${authUrl}/rest/v1/user_roles`);
  roleUrl.searchParams.set("select", "user_id");
  roleUrl.searchParams.set("user_id", `eq.${user.id}`);
  roleUrl.searchParams.set("role", "eq.admin");
  roleUrl.searchParams.set("limit", "1");

  const roleResponse = await fetch(roleUrl, {
    headers: { apikey: authKey, Authorization: `Bearer ${token}` },
  });
  if (!roleResponse.ok) return { ok: false, reason: "Não foi possível verificar a permissão administrativa." };

  const roles = await roleResponse.json();
  if (!Array.isArray(roles) || roles.length !== 1) {
    return { ok: false, reason: "A conta não possui a função admin." };
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });
  if (req.method !== "GET") return reply(req, { error: "Método não permitido." }, 405);

  try {
    const authorization = await isAuthorizedAdmin(req);
    if (!authorization.ok) {
      console.warn("get-admin-sales authorization:", authorization.reason);
      return reply(req, { error: "Acesso administrativo não autorizado.", detail: authorization.reason }, 401);
    }

    const paymentUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!paymentUrl || !serviceKey) {
      return reply(req, { error: "Banco de pagamentos não configurado no servidor." }, 503);
    }

    const db = createClient(paymentUrl, serviceKey, { auth: { persistSession: false } });
    const { data: product, error: productError } = await db
      .from("products")
      .select("name,price_cents,active")
      .eq("slug", "nexor-launcher")
      .single();
    if (productError || !product) {
      return reply(req, { error: "Produto Nexor não encontrado no banco de pagamentos." }, 404);
    }

    const pageSize = 500;
    const maxRows = 10000;
    const allOrders: Record<string, any>[] = [];

    for (let from = 0; from < maxRows; from += pageSize) {
      const { data, error } = await db
        .from("orders")
        .select("id,product_name_snapshot,amount_cents,status,created_at,customer_id,customer:customers(email)")
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);

      if (error) throw error;
      const page = data ?? [];
      allOrders.push(...page);
      if (page.length < pageSize) break;
    }

    const orders = allOrders.map((order) => ({
      id: String(order.id),
      product_name_snapshot: String(order.product_name_snapshot ?? "Nexor Launcher"),
      amount_cents: Number(order.amount_cents ?? 0),
      status: String(order.status ?? "pending"),
      created_at: String(order.created_at),
      customer_id: String(order.customer_id),
      buyer_email: order.customer?.email ? String(order.customer.email) : null,
    }));

    const approved = orders.filter((order) => order.status === "approved");
    const uniqueCustomers = new Set(orders.map((order) => order.customer_id));
    const summary = {
      total_orders: orders.length,
      approved_orders: approved.length,
      pending_orders: orders.filter((order) => order.status === "pending").length,
      rejected_orders: orders.filter((order) => order.status === "rejected").length,
      refunded_orders: orders.filter((order) => order.status === "refunded").length,
      approved_revenue_cents: approved.reduce((total, order) => total + order.amount_cents, 0),
      total_customers: uniqueCustomers.size,
    };

    return reply(req, { orders, summary, product });
  } catch (error) {
    console.error("get-admin-sales:", error);
    return reply(req, { error: "Não foi possível carregar as vendas do banco de pagamentos." }, 500);
  }
});

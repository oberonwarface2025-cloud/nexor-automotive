import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isOrderStatus } from "./commerce";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type AdminContext = { supabase: SupabaseClient<Database>; userId: string };

async function assertAdmin(context: AdminContext) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("Acesso negado");
  return context;
}

async function audit(context: AdminContext, action: string, entityType: string, entityId: string, metadata: Record<string, string> = {}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("audit_logs").insert({
    actor_user_id: context.userId,
    actor_type: "admin",
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
  });
  if (error) throw error;
}

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context);
    const { data, error } = await admin.supabase.rpc("get_admin_dashboard");
    if (error) throw error;
    return data as {
      total_orders: number;
      approved_orders: number;
      pending_orders: number;
      rejected_orders: number;
      refunded_orders: number;
      approved_revenue_cents: number;
      total_customers: number;
    };
  });

export const getAdminOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ status: z.string().default("all"), page: z.number().int().default(1) }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    const page = Math.max(1, data.page);
    const from = (page - 1) * 50;
    let query = admin.supabase
      .from("orders")
      .select("id,customer_id,product_name_snapshot,amount_cents,currency,status,created_at,paid_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, from + 49);
    if (isOrderStatus(data.status)) query = query.eq("status", data.status);
    const { data: orders, error, count } = await query;
    if (error) throw error;
    const customerIds = [...new Set((orders ?? []).map((order) => order.customer_id))];
    const customers = customerIds.length
      ? await admin.supabase.from("customers").select("id,email").in("id", customerIds)
      : { data: [], error: null };
    if (customers.error) throw customers.error;
    const emailById = new Map((customers.data ?? []).map((customer) => [customer.id, customer.email]));
    return {
      total: count ?? 0,
      orders: (orders ?? []).map((order) => ({ ...order, customerEmail: emailById.get(order.customer_id) ?? "" })),
    };
  });

export const getAdminOrderDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string() }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    if (!/^[0-9a-f-]{36}$/i.test(data.orderId)) return null;
    const { data: order, error } = await admin.supabase.from("orders").select("*").eq("id", data.orderId).maybeSingle();
    if (error) throw error;
    if (!order) return null;
    const [{ data: customer, error: customerError }, { data: events, error: eventsError }, { data: links, error: linksError }] = await Promise.all([
      admin.supabase.from("customers").select("id,email,created_at").eq("id", order.customer_id).single(),
      admin.supabase.from("payment_events").select("id,mp_payment_id,status,processing_status,error_message,received_at,processed_at").eq("order_id", order.id).order("received_at", { ascending: false }),
      admin.supabase.from("download_links").select("id,version_id,expires_at,revoked_at,last_sent_at,created_at").eq("order_id", order.id).order("created_at", { ascending: false }),
    ]);
    if (customerError) throw customerError;
    if (eventsError) throw eventsError;
    if (linksError) throw linksError;
    return { order, customer, events: events ?? [], downloads: links ?? [] };
  });

export const getAdminCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context);
    const { data: customers, error } = await admin.supabase.from("customers").select("id,email,created_at").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    const ids = (customers ?? []).map((customer) => customer.id);
    const orders = ids.length
      ? await admin.supabase.from("orders").select("customer_id,status,amount_cents,currency").in("customer_id", ids)
      : { data: [], error: null };
    if (orders.error) throw orders.error;
    return (customers ?? []).map((customer) => {
      const customerOrders = (orders.data ?? []).filter((order) => order.customer_id === customer.id);
      return {
        ...customer,
        orderCount: customerOrders.length,
        approvedRevenueCents: customerOrders.filter((order) => order.status === "approved").reduce((sum, order) => sum + order.amount_cents, 0),
      };
    });
  });

export const getAdminProduct = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context);
    const { data: product, error } = await admin.supabase.from("products").select("*").eq("slug", "nexor-launcher").maybeSingle();
    if (error) throw error;
    const { data: versions, error: versionsError } = await admin.supabase.from("product_versions").select("id,product_id,version,file_name,file_size_bytes,release_notes,status,created_at,published_at").order("created_at", { ascending: false });
    if (versionsError) throw versionsError;
    return {
      product,
      versions: versions ?? [],
      integrations: {
        mercadoPago: Boolean(process.env["MERCADOPAGO_CONNECTION_KEY"] && process.env["LOVABLE_API_KEY"]),
        email: Boolean(process.env["RESEND_API_KEY"] && process.env["NEXOR_EMAIL_FROM"]),
      },
    };
  });

export const updateAdminProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    productId: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
    priceCents: z.number().int().nonnegative().nullable(),
    active: z.boolean(),
  }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    const { error } = await admin.supabase.from("products").update({
      name: data.name,
      description: data.description,
      price_cents: data.priceCents,
      active: data.active,
    }).eq("id", data.productId);
    if (error) throw error;
    await audit(admin, "product_updated", "product", data.productId, { active: String(data.active) });
    return { ok: true };
  });

export const createAdminVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    productId: z.string().uuid(),
    version: z.string().trim().min(1).max(50),
    storagePath: z.string().trim().min(1).max(500),
    fileName: z.string().trim().min(1).max(255),
    fileSizeBytes: z.number().int().positive(),
    releaseNotes: z.string().trim().max(5000).default(""),
    sha256: z.string().trim().max(128).optional(),
  }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    if (!data.fileName.toLowerCase().endsWith(".apk") || !data.storagePath.startsWith(`${data.productId}/`) || data.storagePath.includes("..")) {
      throw new Error("Arquivo ou caminho inválido");
    }
    const { data: version, error } = await admin.supabase.from("product_versions").insert({
      product_id: data.productId,
      version: data.version,
      storage_path: data.storagePath,
      file_name: data.fileName,
      file_size_bytes: data.fileSizeBytes,
      release_notes: data.releaseNotes,
      sha256: data.sha256 ?? null,
      created_by: admin.userId,
    }).select("id").single();
    if (error) throw error;
    await audit(admin, "version_created", "product_version", version.id, { version: data.version });
    return { id: version.id };
  });

export const publishAdminVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ versionId: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    const { error } = await admin.supabase.rpc("publish_product_version", { _version_id: data.versionId });
    if (error) throw error;
    await audit(admin, "version_published", "product_version", data.versionId);
    return { ok: true };
  });

export const getAdminDownloads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context);
    const { data: links, error } = await admin.supabase.from("download_links").select("id,order_id,version_id,expires_at,revoked_at,last_sent_at,created_at").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    const orderIds = [...new Set((links ?? []).map((link) => link.order_id))];
    const versionIds = [...new Set((links ?? []).map((link) => link.version_id))];
    const [{ data: orders, error: ordersError }, { data: versions, error: versionsError }] = await Promise.all([
      orderIds.length ? admin.supabase.from("orders").select("id,customer_id").in("id", orderIds) : Promise.resolve({ data: [], error: null }),
      versionIds.length ? admin.supabase.from("product_versions").select("id,version").in("id", versionIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (ordersError) throw ordersError;
    if (versionsError) throw versionsError;
    const customerIds = [...new Set((orders ?? []).map((order) => order.customer_id))];
    const { data: customers, error: customersError } = customerIds.length
      ? await admin.supabase.from("customers").select("id,email").in("id", customerIds)
      : { data: [], error: null };
    if (customersError) throw customersError;
    const orderById = new Map((orders ?? []).map((order) => [order.id, order]));
    const versionById = new Map((versions ?? []).map((version) => [version.id, version.version]));
    const emailById = new Map((customers ?? []).map((customer) => [customer.id, customer.email]));
    return (links ?? []).map((link) => {
      const order = orderById.get(link.order_id);
      return { ...link, customerEmail: order ? emailById.get(order.customer_id) ?? "" : "", version: versionById.get(link.version_id) ?? "" };
    });
  });

export const resendAdminDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    const { issueDownloadLink, sendDownloadEmail } = await import("./delivery.server");
    const delivery = await issueDownloadLink(data.orderId);
    const email = await sendDownloadEmail({ email: delivery.email, downloadPath: delivery.path, version: delivery.version, expiresAt: delivery.expiresAt });
    if (email.sent) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("download_links").update({ last_sent_at: new Date().toISOString() }).eq("id", delivery.id);
    }
    await audit(admin, "download_resent", "order", data.orderId, { email_delivery: email.sent ? "sent" : email.reason });
    return { sent: email.sent, reason: email.reason };
  });

export const revokeAdminDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ linkId: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const admin = await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("download_links").update({ revoked_at: new Date().toISOString() }).eq("id", data.linkId).is("revoked_at", null);
    if (error) throw error;
    await audit(admin, "download_revoked", "download_link", data.linkId);
    return { ok: true };
  });

export const getAdminAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await assertAdmin(context);
    const { data, error } = await admin.supabase.from("audit_logs").select("id,actor_type,action,entity_type,entity_id,metadata,created_at").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return data ?? [];
  });

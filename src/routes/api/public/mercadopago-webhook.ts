import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/mercadopago-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const type = url.searchParams.get("type") ?? url.searchParams.get("topic");
        if (type !== "payment") return Response.json({ ok: true });
        const paymentId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
        if (!paymentId || !/^\d+$/.test(paymentId)) return Response.json({ ok: true });
        try {
          const { confirmPaymentById } = await import("@/lib/payments.server");
          await confirmPaymentById(paymentId);
          return Response.json({ ok: true });
        } catch (error) {
          const { MercadoPagoRequestError } = await import("@/lib/mercadopago.server");
          if (error instanceof MercadoPagoRequestError && error.status === 404) return Response.json({ ok: true });
          console.error("Falha ao processar notificação do Mercado Pago", error);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});

import { z } from "zod";

export const ORDER_STATUSES = ["pending", "approved", "rejected", "cancelled", "refunded", "chargeback"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending: "Pendente",
  approved: "Aprovado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
  chargeback: "Chargeback",
};

export const emailSchema = z.string().trim().max(320).email();
export const orderAccessSchema = z.object({
  orderId: z.string(),
  accessToken: z.string().min(20),
});

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function formatMoney(cents: number | null, currency = "BRL") {
  if (cents === null) return "Preço não definido";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(cents / 100);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export function isOrderStatus(value: string): value is OrderStatus {
  return ORDER_STATUSES.includes(value as OrderStatus);
}

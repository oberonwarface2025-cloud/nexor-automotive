import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Clock3, XCircle } from "lucide-react";
import { orderStatusLabels, type OrderStatus } from "@/lib/commerce";

export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {eyebrow && <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</p>}
      <h1 className="text-3xl font-medium tracking-tight text-foreground">{title}</h1>
      {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>}
    </div>
    {action}
  </div>;
}

export function StatusBadge({ status }: { status: string }) {
  const known = status in orderStatusLabels ? status as OrderStatus : "pending";
  const Icon = known === "approved" ? CheckCircle2 : known === "pending" ? Clock3 : known === "rejected" || known === "cancelled" ? XCircle : AlertCircle;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${known === "approved" ? "border-emerald-500/30 text-emerald-300" : known === "pending" ? "border-amber-500/30 text-amber-300" : "border-border text-muted-foreground"}`}>
    <Icon size={13} />{orderStatusLabels[known]}
  </span>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="rounded-xl border border-dashed border-border bg-card/40 p-8 text-center">
    <h2 className="text-base font-medium text-foreground">{title}</h2>
    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
  </div>;
}

export function QueryError({ message }: { message: string }) {
  return <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground">{message}</div>;
}

export function LoadingBlock() {
  return <div className="rounded-xl border border-border bg-card/40 p-8 text-sm text-muted-foreground">Carregando…</div>;
}

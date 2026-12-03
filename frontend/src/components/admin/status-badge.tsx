import { STATUS_LABELS } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

const STYLES: Record<OrderStatus, string> = {
  PENDING: "bg-amber-100 text-warn",
  CONFIRMED: "bg-cyan-300 text-aubergine-950",
  OUT_FOR_DELIVERY: "bg-aubergine-100 text-aubergine-700",
  DELIVERED: "bg-green-100 text-success",
  CANCELLED: "bg-red-100 text-danger",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge ${STYLES[status]}`}>{STATUS_LABELS[status]}</span>;
}

import { money } from "./format";
import type { Order } from "./types";

/** Same wording the API uses, so an order can be re-sent from the order page later. */
export function whatsappUrl(order: Order, number: string, shopName: string): string | null {
  const digits = number.trim().replace(/^\+/, "");
  if (!/^\d{8,15}$/.test(digits)) return null;
  const lines = [`Hello ${shopName}! I would like to place an order.`, "", `Order: ${order.order_number}`, ""];
  order.items.forEach((item, i) => {
    lines.push(`${i + 1}. ${item.product_name} x${item.quantity} = Tk ${money(Number(item.unit_price) * item.quantity).slice(1)}`);
  });
  lines.push("", `Total: Tk ${money(order.subtotal).slice(1)} (Cash on Delivery)`, "");
  lines.push(`Name: ${order.customer_name}`, `Phone: ${order.phone}`, `Address: ${order.address}, ${order.area}`);
  if (order.note) lines.push(`Note: ${order.note}`);
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

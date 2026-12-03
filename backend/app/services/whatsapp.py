from decimal import Decimal
from urllib.parse import quote

from app.config import get_settings
from app.models import Order


def money(value: Decimal) -> str:
    return f"{value:,.0f}" if value == value.to_integral_value() else f"{value:,.2f}"


def build_message(order: Order) -> str:
    settings = get_settings()
    lines = [f"Hello {settings.shop_name}! I would like to place an order.", "", f"Order: {order.order_number}", ""]
    for index, item in enumerate(order.items, 1):
        lines.append(f"{index}. {item.product_name} x{item.quantity} = Tk {money(item.unit_price * item.quantity)}")
    lines += ["", f"Total: Tk {money(order.subtotal)} (Cash on Delivery)", ""]
    lines += [f"Name: {order.customer_name}", f"Phone: {order.phone}", f"Address: {order.address}, {order.area}"]
    if order.note:
        lines.append(f"Note: {order.note}")
    return "\n".join(lines)


def build_url(message: str) -> str | None:
    number = get_settings().whatsapp_number.strip().lstrip("+")
    if not number.isdigit():
        return None
    return f"https://wa.me/{number}?text={quote(message)}"

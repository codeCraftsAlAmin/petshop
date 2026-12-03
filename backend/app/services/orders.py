"""Cart validation and order placement. Prices and stock always come from the database."""

import secrets
import uuid
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Order, OrderItem, Product, now
from app.schemas import CartItemIn, CheckoutIn

TRANSITIONS: dict[str, set[str]] = {
    "PENDING": {"CONFIRMED", "CANCELLED"},
    "CONFIRMED": {"OUT_FOR_DELIVERY", "CANCELLED"},
    "OUT_FOR_DELIVERY": {"DELIVERED", "CANCELLED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
}
_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def merge(items: list[CartItemIn]) -> dict[uuid.UUID, int]:
    merged: dict[uuid.UUID, int] = {}
    for item in items:
        merged[item.product_id] = min(99, merged.get(item.product_id, 0) + item.quantity)
    return merged


async def validate_cart(db: AsyncSession, items: list[CartItemIn]) -> dict:
    wanted = merge(items)
    rows = await db.scalars(select(Product).where(Product.id.in_(wanted)))
    products = {p.id: p for p in rows.unique()}
    lines, subtotal, ok = [], Decimal(0), True
    for product_id, requested in wanted.items():
        p = products.get(product_id)
        if p is None or not p.is_active or not p.category.is_active:
            ok = False
            lines.append(_missing_line(product_id, requested, p))
            continue
        qty = min(requested, p.stock)
        state = "ok" if qty == requested else ("out_of_stock" if qty == 0 else "reduced")
        ok = ok and state == "ok"
        total = p.price * qty
        subtotal += total
        lines.append(
            {
                "product_id": p.id,
                "slug": p.slug,
                "name": p.name,
                "image_url": p.image_url,
                "pet_type": p.pet_type,
                "unit_price": p.price,
                "stock": p.stock,
                "requested": requested,
                "quantity": qty,
                "line_total": total,
                "status": state,
            }
        )
    return {"lines": lines, "subtotal": subtotal, "ok": ok}


def _missing_line(product_id: uuid.UUID, requested: int, p: Product | None) -> dict:
    return {
        "product_id": product_id,
        "slug": p.slug if p else "",
        "name": p.name if p else "Unavailable product",
        "image_url": None,
        "pet_type": p.pet_type if p else "all",
        "unit_price": p.price if p else Decimal(0),
        "stock": 0,
        "requested": requested,
        "quantity": 0,
        "line_total": Decimal(0),
        "status": "unavailable",
    }


def _order_number() -> str:
    stamp = now().strftime("%y%m%d")
    return f"PS-{stamp}-{''.join(secrets.choice(_ALPHABET) for _ in range(5))}"


async def place_order(db: AsyncSession, user_id: uuid.UUID, data: CheckoutIn) -> Order:
    wanted = merge(data.items)
    order_id = uuid.uuid4()
    items: list[OrderItem] = []
    subtotal = Decimal(0)
    problems: list[str] = []

    # Sorted order keeps concurrent checkouts from deadlocking on the same rows.
    for product_id in sorted(wanted, key=str):
        qty = wanted[product_id]
        p = await db.get(Product, product_id)
        if p is None or not p.is_active or not p.category.is_active:
            problems.append("An item in your cart is no longer available.")
            continue
        # One atomic UPDATE: the stock check and the decrement can't be split by another order.
        result = await db.execute(
            update(Product)
            .where(Product.id == product_id, Product.stock >= qty, Product.is_active.is_(True))
            .values(stock=Product.stock - qty)
        )
        if result.rowcount != 1:
            problems.append(f"Only {max(p.stock, 0)} left of {p.name}." if p.stock else f"{p.name} is out of stock.")
            continue
        items.append(
            OrderItem(order_id=order_id, product_id=p.id, product_name=p.name, unit_price=p.price, quantity=qty)
        )
        subtotal += p.price * qty

    if problems:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, " ".join(problems))

    for _ in range(5):
        order = Order(
            id=order_id,
            order_number=_order_number(),
            user_id=user_id,
            status="PENDING",
            subtotal=subtotal,
            customer_name=data.customer_name,
            phone=data.phone,
            address=data.address,
            area=data.area,
            note=data.note,
            items=items,
        )
        try:
            async with db.begin_nested():  # a savepoint, so a number clash doesn't undo the stock change
                db.add(order)
                await db.flush()
            return order
        except IntegrityError:
            db.expunge(order)
    raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Please try again")


async def change_status(
    db: AsyncSession, order_id: uuid.UUID, new_status: str, *, owner: uuid.UUID | None = None
) -> Order:
    """Moves an order along its allowed path. Cancelling puts the stock back, exactly once."""
    stmt = select(Order).where(Order.id == order_id).with_for_update()
    if owner is not None:
        stmt = stmt.where(Order.user_id == owner)
    order = await db.scalar(stmt)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    if new_status not in TRANSITIONS[order.status]:
        raise HTTPException(status.HTTP_409_CONFLICT, f"An order that is {order.status} can't become {new_status}.")
    if new_status == "CANCELLED":
        for item in order.items:
            if item.product_id is not None:
                await db.execute(
                    update(Product).where(Product.id == item.product_id).values(stock=Product.stock + item.quantity)
                )
    order.status = new_status
    order.updated_at = now()
    return order

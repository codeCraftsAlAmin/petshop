"""Customer orders. Every query is scoped to the signed-in user, so other people's orders return 404."""

import math
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache import Store, invalidate_catalog
from app.db import get_db
from app.deps import authed, check_limit, get_store
from app.models import Order
from app.schemas import CheckoutIn, CheckoutOut, OrderOut, OrderPage
from app.security import client_ip
from app.services import audit, orders, whatsapp
from app.sessions import SessionData

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=CheckoutOut, status_code=201)
async def checkout(
    data: CheckoutIn,
    request: Request,
    session: SessionData = Depends(authed),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
    idempotency_key: str | None = Header(default=None, min_length=8, max_length=64),
):
    await check_limit(request, store, "checkout", str(session.user_id), 10, 3600)
    idem_key = f"idem:{session.user_id}:{idempotency_key}" if idempotency_key else None
    if idem_key:
        # A double click or a retry returns the order we already made instead of a second one.
        previous = await store.get(idem_key)
        if previous and previous != "pending":
            existing = await db.scalar(
                select(Order).where(Order.id == uuid.UUID(previous), Order.user_id == session.user_id)
            )
            if existing:
                return _checkout_out(existing)
        if previous == "pending" or not await store.set_nx(idem_key, "pending", 60):
            raise HTTPException(409, "Your order is already being placed.")

    order = await orders.place_order(db, session.user_id, data)
    audit.record(
        db, session.user_id, "order.create", "order", order.id, {"number": order.order_number}, client_ip(request)
    )
    await db.commit()
    await invalidate_catalog(store)  # stock changed
    if idem_key:
        await store.set(idem_key, str(order.id), 24 * 3600)
    return _checkout_out(order)


def _checkout_out(order: Order) -> dict:
    message = whatsapp.build_message(order)
    return {"order": order, "whatsapp_url": whatsapp.build_url(message), "whatsapp_message": message}


@router.get("", response_model=OrderPage)
async def my_orders(
    page: int = Query(default=1, ge=1, le=1000),
    session: SessionData = Depends(authed),
    db: AsyncSession = Depends(get_db),
):
    size = 10
    total = await db.scalar(select(func.count()).select_from(Order).where(Order.user_id == session.user_id)) or 0
    rows = await db.scalars(
        select(Order)
        .where(Order.user_id == session.user_id)
        .order_by(Order.created_at.desc(), Order.id)
        .limit(size)
        .offset((page - 1) * size)
    )
    return {"items": list(rows), "total": total, "page": page, "pages": max(1, math.ceil(total / size))}


@router.get("/{order_id}", response_model=OrderOut)
async def my_order(order_id: uuid.UUID, session: SessionData = Depends(authed), db: AsyncSession = Depends(get_db)):
    order = await db.scalar(select(Order).where(Order.id == order_id, Order.user_id == session.user_id))
    if order is None:
        raise HTTPException(404, "Order not found")
    return order


@router.post("/{order_id}/cancel", response_model=OrderOut)
async def cancel_order(
    order_id: uuid.UUID,
    request: Request,
    session: SessionData = Depends(authed),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    existing = await db.scalar(select(Order).where(Order.id == order_id, Order.user_id == session.user_id))
    if existing is None:
        raise HTTPException(404, "Order not found")
    if existing.status != "PENDING":
        raise HTTPException(
            409, "Only orders that haven't been confirmed yet can be cancelled here. Please message us on WhatsApp."
        )
    order = await orders.change_status(db, order_id, "CANCELLED", owner=session.user_id)
    audit.record(db, session.user_id, "order.cancel", "order", order.id, ip=client_ip(request))
    await db.commit()
    await invalidate_catalog(store)
    return order

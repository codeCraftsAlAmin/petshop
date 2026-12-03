"""Shop management. Every route needs an ADMIN session and a valid CSRF token for writes."""

import datetime as dt
import math
import uuid
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager

from app.cache import Store, invalidate_catalog
from app.config import get_settings
from app.db import get_db
from app.deps import admin, get_store
from app.models import AuditLog, Category, Order, Product, User, now
from app.schemas import (
    AdminCategoryOut,
    AdminOrderOut,
    AdminOrderPage,
    AdminProductOut,
    AdminProductPage,
    AuditOut,
    CategoryIn,
    CategoryPatch,
    OrderStatus,
    ProductIn,
    ProductPatch,
    StatusIn,
    UploadSignature,
)
from app.security import client_ip
from app.services import audit, catalog, cloudinary, orders
from app.sessions import SessionData

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin)])
PAGE = 20


def _category_out(c: Category, count: int) -> dict:
    return {**catalog.category_dict(c, count), "sort_order": c.sort_order, "is_active": c.is_active}


def _product_out(p: Product) -> dict:
    return {
        **catalog.product_dict(p),
        "is_active": p.is_active,
        "image_public_id": p.image_public_id,
        "created_at": p.created_at,
    }


def _order_out(o: Order, email: str) -> dict:
    return {
        "id": o.id,
        "order_number": o.order_number,
        "status": o.status,
        "subtotal": o.subtotal,
        "customer_name": o.customer_name,
        "phone": o.phone,
        "address": o.address,
        "area": o.area,
        "note": o.note,
        "created_at": o.created_at,
        "items": o.items,
        "customer_email": email,
    }


# Dashboard -----------------------------------------------------------------------------------


@router.get("/dashboard")
async def dashboard(db: AsyncSession = Depends(get_db)):
    since = now() - dt.timedelta(days=14)
    by_status = dict((await db.execute(select(Order.status, func.count()).group_by(Order.status))).all())
    recent_rows = (
        await db.execute(select(Order.created_at, Order.subtotal, Order.status).where(Order.created_at >= since))
    ).all()
    days: dict[str, dict] = {}
    for i in range(14):
        day = (now() - dt.timedelta(days=13 - i)).date().isoformat()
        days[day] = {"date": day, "orders": 0, "revenue": Decimal(0)}
    for created, subtotal, status_ in recent_rows:
        bucket = days.get(created.date().isoformat())
        if bucket is not None and status_ != "CANCELLED":
            bucket["orders"] += 1
            bucket["revenue"] += subtotal
    low = await db.scalars(
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .where(Product.is_active.is_(True), Product.stock <= 5)
        .options(contains_eager(Product.category))
        .order_by(Product.stock, Product.name)
        .limit(10)
    )
    latest = (
        await db.execute(
            select(Order, User.email).join(User, User.id == Order.user_id).order_by(Order.created_at.desc()).limit(6)
        )
    ).all()
    revenue = await db.scalar(
        select(func.coalesce(func.sum(Order.subtotal), 0)).where(
            Order.status == "DELIVERED", Order.created_at >= now() - dt.timedelta(days=30)
        )
    )
    return {
        "by_status": {
            s: by_status.get(s, 0) for s in ("PENDING", "CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED")
        },
        "revenue_30d": revenue,
        "product_count": await db.scalar(select(func.count()).select_from(Product).where(Product.is_active.is_(True))),
        "daily": list(days.values()),
        "low_stock": [_product_out(p) for p in low.unique()],
        "latest_orders": [AdminOrderOut.model_validate(_order_out(o, e)) for o, e in latest],
    }


# Categories ----------------------------------------------------------------------------------


@router.get("/categories", response_model=list[AdminCategoryOut])
async def list_categories(db: AsyncSession = Depends(get_db)):
    counts = select(Product.category_id, func.count().label("n")).group_by(Product.category_id).subquery()
    rows = await db.execute(
        select(Category, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.category_id == Category.id)
        .order_by(Category.sort_order, Category.name)
    )
    return [_category_out(c, n) for c, n in rows]


@router.post("/categories", response_model=AdminCategoryOut, status_code=201)
async def create_category(
    data: CategoryIn,
    request: Request,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    slug = await catalog.unique_slug(db, Category, data.name)
    category = Category(
        name=data.name,
        slug=slug,
        group_name=data.group,
        description=data.description,
        sort_order=data.sort_order,
        is_active=data.is_active,
    )
    db.add(category)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "A category with that name already exists.") from None
    audit.record(
        db, session.user_id, "category.create", "category", category.id, {"name": category.name}, client_ip(request)
    )
    await db.commit()
    await invalidate_catalog(store)
    return _category_out(category, 0)


@router.patch("/categories/{category_id}", response_model=AdminCategoryOut)
async def update_category(
    category_id: uuid.UUID,
    data: CategoryPatch,
    request: Request,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    category = await db.get(Category, category_id)
    if category is None:
        raise HTTPException(404, "Category not found")
    changes = data.model_dump(exclude_unset=True)
    if "group" in changes:
        category.group_name = changes.pop("group")
    for field, value in changes.items():
        if value is None and field in ("name", "sort_order", "is_active"):
            continue
        setattr(category, field, value)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "A category with that name already exists.") from None
    audit.record(
        db,
        session.user_id,
        "category.update",
        "category",
        category.id,
        data.model_dump(exclude_unset=True),
        client_ip(request),
    )
    count = await db.scalar(select(func.count()).select_from(Product).where(Product.category_id == category.id))
    await db.commit()
    await invalidate_catalog(store)
    return _category_out(category, count or 0)


@router.delete("/categories/{category_id}", status_code=204)
async def delete_category(
    category_id: uuid.UUID,
    request: Request,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    category = await db.get(Category, category_id)
    if category is None:
        raise HTTPException(404, "Category not found")
    if await db.scalar(select(func.count()).select_from(Product).where(Product.category_id == category_id)):
        raise HTTPException(409, "Move or delete this category's products first.")
    audit.record(
        db, session.user_id, "category.delete", "category", category.id, {"name": category.name}, client_ip(request)
    )
    await db.delete(category)
    await db.commit()
    await invalidate_catalog(store)


# Products ------------------------------------------------------------------------------------


@router.get("/products", response_model=AdminProductPage)
async def list_products(
    q: str | None = Query(default=None, max_length=80),
    active: bool | None = None,
    low_stock: bool = False,
    page: int = Query(default=1, ge=1, le=1000),
    db: AsyncSession = Depends(get_db),
):
    base = select(Product).join(Category, Product.category_id == Category.id)
    base = catalog.apply_filters(base, q=q)
    if active is not None:
        base = base.where(Product.is_active.is_(active))
    if low_stock:
        base = base.where(Product.stock <= 5)
    total = await db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    rows = await db.scalars(
        base.options(contains_eager(Product.category))
        .order_by(Product.created_at.desc(), Product.id)
        .limit(PAGE)
        .offset((page - 1) * PAGE)
    )
    return {
        "items": [_product_out(p) for p in rows.unique()],
        "total": total,
        "page": page,
        "pages": max(1, math.ceil(total / PAGE)),
    }


async def _check_image(url: str | None, public_id: str | None) -> None:
    problem = cloudinary.image_problem(url, public_id)
    if problem:
        raise HTTPException(422, problem)


@router.post("/products", response_model=AdminProductOut, status_code=201)
async def create_product(
    data: ProductIn,
    request: Request,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    await _check_image(data.image_url, data.image_public_id)
    if await db.get(Category, data.category_id) is None:
        raise HTTPException(422, "Choose an existing category.")
    if data.compare_at_price is not None and data.compare_at_price <= data.price:
        raise HTTPException(422, "The old price must be higher than the current price.")
    product = Product(**data.model_dump(), slug=await catalog.unique_slug(db, Product, data.name))
    db.add(product)
    await db.flush()
    await db.refresh(product, ["category"])
    audit.record(
        db, session.user_id, "product.create", "product", product.id, {"name": product.name}, client_ip(request)
    )
    await db.commit()
    await invalidate_catalog(store)
    return _product_out(product)


@router.patch("/products/{product_id}", response_model=AdminProductOut)
async def update_product(
    product_id: uuid.UUID,
    data: ProductPatch,
    request: Request,
    tasks: BackgroundTasks,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    product = await db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Product not found")
    changes = data.model_dump(exclude_unset=True)
    if "image_url" in changes or "image_public_id" in changes:
        await _check_image(changes.get("image_url"), changes.get("image_public_id"))
    if changes.get("category_id") and await db.get(Category, changes["category_id"]) is None:
        raise HTTPException(422, "Choose an existing category.")
    for required in ("name", "price", "stock", "description", "pet_type", "category_id", "is_active", "is_featured"):
        if required in changes and changes[required] is None:
            raise HTTPException(422, f"{required} can't be empty.")
    new_price = changes.get("price", product.price)
    new_compare = changes.get("compare_at_price", product.compare_at_price)
    if new_compare is not None and new_compare <= new_price:
        raise HTTPException(422, "The old price must be higher than the current price.")
    old_image = product.image_public_id
    for field, value in changes.items():
        setattr(product, field, value)
    if "name" in changes:
        product.slug = await catalog.unique_slug(db, Product, changes["name"], exclude=product.id)
    audit.record(
        db,
        session.user_id,
        "product.update",
        "product",
        product.id,
        {k: str(v) for k, v in changes.items() if k not in ("description",)},
        client_ip(request),
    )
    await db.flush()
    await db.refresh(product, ["category"])
    await db.commit()
    await invalidate_catalog(store)
    if old_image and old_image != product.image_public_id:
        tasks.add_task(cloudinary.destroy, old_image)
    return _product_out(product)


@router.delete("/products/{product_id}", status_code=204)
async def delete_product(
    product_id: uuid.UUID,
    request: Request,
    tasks: BackgroundTasks,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    product = await db.get(Product, product_id)
    if product is None:
        raise HTTPException(404, "Product not found")
    audit.record(
        db, session.user_id, "product.delete", "product", product.id, {"name": product.name}, client_ip(request)
    )
    image = product.image_public_id
    await db.delete(product)  # past orders keep their own copy of the name and price
    await db.commit()
    await invalidate_catalog(store)
    if image:
        tasks.add_task(cloudinary.destroy, image)


@router.post("/uploads/sign", response_model=UploadSignature)
async def sign_upload(request: Request, session: SessionData = Depends(admin), db: AsyncSession = Depends(get_db)):
    if not get_settings().cloudinary_enabled:
        raise HTTPException(501, "Image uploads aren't configured yet. Add the Cloudinary settings on the server.")
    audit.record(db, session.user_id, "upload.sign", "upload", "-", ip=client_ip(request))
    await db.commit()
    return cloudinary.upload_signature()


# Orders --------------------------------------------------------------------------------------


@router.get("/orders", response_model=AdminOrderPage)
async def list_orders(
    status: OrderStatus | None = None,
    q: str | None = Query(default=None, max_length=60),
    page: int = Query(default=1, ge=1, le=1000),
    db: AsyncSession = Depends(get_db),
):
    base = select(Order, User.email).join(User, User.id == Order.user_id)
    if status:
        base = base.where(Order.status == status)
    if q:
        like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        base = base.where(
            Order.order_number.ilike(like, escape="\\")
            | Order.phone.ilike(like, escape="\\")
            | Order.customer_name.ilike(like, escape="\\")
        )
    total = await db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    rows = (
        await db.execute(base.order_by(Order.created_at.desc(), Order.id).limit(PAGE).offset((page - 1) * PAGE))
    ).all()
    return {
        "items": [_order_out(o, e) for o, e in rows],
        "total": total,
        "page": page,
        "pages": max(1, math.ceil(total / PAGE)),
    }


@router.get("/orders/{order_id}", response_model=AdminOrderOut)
async def get_order(order_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    row = (
        await db.execute(select(Order, User.email).join(User, User.id == Order.user_id).where(Order.id == order_id))
    ).first()
    if row is None:
        raise HTTPException(404, "Order not found")
    return _order_out(*row)


@router.patch("/orders/{order_id}/status", response_model=AdminOrderOut)
async def set_order_status(
    order_id: uuid.UUID,
    data: StatusIn,
    request: Request,
    session: SessionData = Depends(admin),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    order = await orders.change_status(db, order_id, data.status)
    audit.record(db, session.user_id, "order.status", "order", order.id, {"status": data.status}, client_ip(request))
    email = await db.scalar(select(User.email).where(User.id == order.user_id))
    await db.commit()
    if data.status == "CANCELLED":
        await invalidate_catalog(store)
    return _order_out(order, email or "")


# Audit log -----------------------------------------------------------------------------------


@router.get("/audit-logs", response_model=list[AuditOut])
async def audit_logs(limit: int = Query(default=30, ge=1, le=100), db: AsyncSession = Depends(get_db)):
    return list(await db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)))

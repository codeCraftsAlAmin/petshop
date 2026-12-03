"""Read side of the shop: categories, product search and listing."""

import math
import re
import unicodedata
import uuid

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager

from app.models import Category, Product

SORTS = {
    "newest": lambda: (Product.created_at.desc(), Product.id),
    "price_asc": lambda: (Product.price.asc(), Product.id),
    "price_desc": lambda: (Product.price.desc(), Product.id),
    "name": lambda: (func.lower(Product.name).asc(), Product.id),
}


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")[:100] or "item"


def category_dict(category: Category, count: int = 0) -> dict:
    return {
        "id": category.id,
        "name": category.name,
        "slug": category.slug,
        "group": category.group_name,
        "description": category.description,
        "product_count": count,
    }


def product_dict(p: Product) -> dict:
    return {
        "id": p.id,
        "slug": p.slug,
        "name": p.name,
        "description": p.description,
        "pet_type": p.pet_type,
        "price": p.price,
        "compare_at_price": p.compare_at_price,
        "stock": p.stock,
        "in_stock": p.stock > 0,
        "image_url": p.image_url,
        "is_featured": p.is_featured,
        "category": {
            "id": p.category.id,
            "name": p.category.name,
            "slug": p.category.slug,
            "group": p.category.group_name,
        },
    }


def _like(token: str) -> str:
    escaped = token.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def apply_filters(
    stmt: Select,
    *,
    q: str | None = None,
    category: str | None = None,
    group: str | None = None,
    pet_type: str | None = None,
    min_price=None,
    max_price=None,
    in_stock: bool = False,
    featured: bool = False,
) -> Select:
    if q:
        for token in q.split()[:5]:
            stmt = stmt.where(Product.name.ilike(_like(token), escape="\\"))
    if category:
        stmt = stmt.where(Category.slug == category)
    if group:
        stmt = stmt.where(Category.group_name == group)
    if pet_type:
        stmt = stmt.where(Product.pet_type.in_((pet_type, "all")))
    if min_price is not None:
        stmt = stmt.where(Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Product.price <= max_price)
    if in_stock:
        stmt = stmt.where(Product.stock > 0)
    if featured:
        stmt = stmt.where(Product.is_featured.is_(True))
    return stmt


async def list_products(db: AsyncSession, *, sort: str, page: int, page_size: int, **filters) -> dict:
    base = select(Product).join(Category, Product.category_id == Category.id)
    base = base.where(Product.is_active.is_(True), Category.is_active.is_(True))
    base = apply_filters(base, **filters)

    total = await db.scalar(select(func.count()).select_from(base.order_by(None).subquery())) or 0
    rows = await db.scalars(
        base.options(contains_eager(Product.category))
        .order_by(*SORTS[sort]())
        .limit(page_size)
        .offset((page - 1) * page_size)
    )
    return {
        "items": [product_dict(p) for p in rows.unique()],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, math.ceil(total / page_size)),
    }


async def get_product_by_slug(db: AsyncSession, slug: str) -> dict | None:
    row = await db.scalar(
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .where(Product.slug == slug, Product.is_active.is_(True), Category.is_active.is_(True))
        .options(contains_eager(Product.category))
    )
    if row is None:
        return None
    related = await db.scalars(
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .where(
            Product.category_id == row.category_id,
            Product.id != row.id,
            Product.is_active.is_(True),
            Product.stock > 0,
        )
        .options(contains_eager(Product.category))
        .order_by(Product.created_at.desc())
        .limit(4)
    )
    return {**product_dict(row), "related": [product_dict(p) for p in related.unique()]}


async def list_categories(db: AsyncSession) -> list[dict]:
    counts = (
        select(Product.category_id, func.count().label("n"))
        .where(Product.is_active.is_(True))
        .group_by(Product.category_id)
        .subquery()
    )
    rows = await db.execute(
        select(Category, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.category_id == Category.id)
        .where(Category.is_active.is_(True))
        .order_by(Category.sort_order, Category.name)
    )
    return [category_dict(c, n) for c, n in rows]


async def unique_slug(db: AsyncSession, model, text: str, exclude: uuid.UUID | None = None) -> str:
    base = slugify(text)
    slug, n = base, 1
    while True:
        stmt = select(model.id).where(model.slug == slug)
        if exclude is not None:
            stmt = stmt.where(model.id != exclude)
        if await db.scalar(stmt) is None:
            return slug
        n += 1
        slug = f"{base}-{n}"

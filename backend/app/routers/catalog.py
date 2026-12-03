"""Public, read-only shop endpoints. Results are cached in Redis and invalidated on admin changes."""

import hashlib
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache import Store, cached_json
from app.config import get_settings
from app.db import get_db
from app.deps import get_store, ip_limit
from app.schemas import CartIn, CartOut, CategoryOut, Group, PetType, ProductDetail, ProductPage, PublicSettings
from app.services import catalog, orders

router = APIRouter(tags=["catalog"])
CACHE_TTL = 60
PUBLIC_CACHE = "public, s-maxage=30, stale-while-revalidate=120"


@router.get("/settings/public", response_model=PublicSettings)
async def public_settings(response: Response):
    response.headers["Cache-Control"] = PUBLIC_CACHE
    s = get_settings()
    return PublicSettings(shop_name=s.shop_name, whatsapp_number=s.whatsapp_number)


@router.get("/categories", response_model=list[CategoryOut])
async def categories(response: Response, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)):
    response.headers["Cache-Control"] = PUBLIC_CACHE
    return await cached_json(store, "categories", CACHE_TTL, lambda: catalog.list_categories(db))


@router.get("/products", response_model=ProductPage)
async def products(
    response: Response,
    q: str | None = Query(default=None, max_length=80),
    category: str | None = Query(default=None, max_length=100),
    group: Group | None = None,
    pet_type: PetType | None = None,
    min_price: Decimal | None = Query(default=None, ge=0, le=1_000_000),
    max_price: Decimal | None = Query(default=None, ge=0, le=1_000_000),
    in_stock: bool = False,
    featured: bool = False,
    sort: Literal["newest", "price_asc", "price_desc", "name"] = "newest",
    page: int = Query(default=1, ge=1, le=1000),
    page_size: int = Query(default=12, ge=1, le=48),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    response.headers["Cache-Control"] = PUBLIC_CACHE
    filters = dict(
        q=(q or "").strip() or None,
        category=category,
        group=group,
        pet_type=pet_type,
        min_price=min_price,
        max_price=max_price,
        in_stock=in_stock,
        featured=featured,
    )
    key = hashlib.sha1(repr((sorted(filters.items(), key=str), sort, page, page_size)).encode()).hexdigest()  # noqa: S324
    return await cached_json(
        store,
        f"products:{key}",
        CACHE_TTL,
        lambda: catalog.list_products(db, sort=sort, page=page, page_size=page_size, **filters),
    )


@router.get("/products/{slug}", response_model=ProductDetail)
async def product_detail(
    slug: str, response: Response, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)
):
    if len(slug) > 140:
        raise HTTPException(404, "Product not found")

    async def load():
        return await catalog.get_product_by_slug(db, slug)

    data = await cached_json(store, f"product:{slug}", CACHE_TTL, load)
    if data is None:
        raise HTTPException(404, "Product not found")
    response.headers["Cache-Control"] = PUBLIC_CACHE
    return data


@router.post("/cart/validate", response_model=CartOut, dependencies=[Depends(ip_limit("cart", 120, 60))])
async def validate_cart(data: CartIn, db: AsyncSession = Depends(get_db)):
    """Fresh prices and stock for a cart that lives in the browser. Never cached."""
    return await orders.validate_cart(db, data.items)

"""Demo catalog for local development (never run this on production data).

    python -m scripts.seed_demo
Creates categories, sample products, an admin (admin@example.com / Admin-demo-2026!) and a customer
(customer@example.com / Customer-demo-2026).
"""

import asyncio
from decimal import Decimal

from sqlalchemy import select

from app import db
from app.models import Category, Product, User
from app.security import hash_password
from app.services.catalog import slugify

CATEGORIES = [
    ("Cat Food", "food", "Dry, wet and kitten food"),
    ("Dog Food", "food", "Puppy and adult dog food"),
    ("Bird Food", "food", "Seeds and mixes"),
    ("Treats & Snacks", "food", "Rewards for good pets"),
    ("Beds & Houses", "accessories", "Comfortable places to rest"),
    ("Bowls & Feeders", "accessories", "Food and water"),
    ("Collars & Leashes", "accessories", "Walk in style"),
    ("Toys", "accessories", "Play time"),
    ("Carriers & Cages", "accessories", "Travel and home"),
    ("Cat Litter & Boxes", "hygiene", "Clean and fresh"),
    ("Cleaning & Grooming", "hygiene", "Shampoo, brushes and sprays"),
    ("Flea & Tick", "hygiene", "Protection and care"),
]
# (category, name, pet, price, old price, stock, featured)
PRODUCTS = [
    ("Cat Food", "Adult Cat Dry Food, Chicken & Rice 1kg", "cat", 650, 720, 24, True),
    ("Cat Food", "Kitten Dry Food, Chicken 1kg", "cat", 690, None, 15, False),
    ("Cat Food", "Wet Cat Food Pouch, Tuna in Jelly 85g", "cat", 85, None, 120, True),
    ("Cat Food", "Indoor Cat Dry Food, Salmon 2kg", "cat", 1450, 1600, 9, False),
    ("Dog Food", "Adult Dog Dry Food, Beef 3kg", "dog", 1950, 2100, 12, True),
    ("Dog Food", "Puppy Dry Food, Chicken 1.5kg", "dog", 1100, None, 18, False),
    ("Dog Food", "Wet Dog Food Can, Chicken & Veg 400g", "dog", 240, None, 60, False),
    ("Bird Food", "Budgie Seed Mix 500g", "bird", 220, None, 40, True),
    ("Bird Food", "Cockatiel Premium Mix 1kg", "bird", 480, 520, 22, False),
    ("Bird Food", "Pigeon Grain Mix 2kg", "bird", 360, None, 30, False),
    ("Treats & Snacks", "Chicken Jerky Strips for Dogs 100g", "dog", 280, None, 45, False),
    ("Treats & Snacks", "Crunchy Cat Treats, Salmon 60g", "cat", 190, None, 50, True),
    ("Treats & Snacks", "Millet Spray for Birds", "bird", 90, None, 70, False),
    ("Beds & Houses", "Soft Round Cat Bed, Medium", "cat", 1250, 1450, 8, True),
    ("Beds & Houses", "Orthopedic Dog Bed, Large", "dog", 3200, None, 4, False),
    ("Bowls & Feeders", "Stainless Steel Pet Bowl, Medium", "all", 320, None, 35, False),
    ("Bowls & Feeders", "Automatic Water Fountain 2L", "cat", 1850, 2100, 6, True),
    ("Bowls & Feeders", "Hanging Bird Feeder", "bird", 150, None, 28, False),
    ("Collars & Leashes", "Adjustable Nylon Dog Collar, Medium", "dog", 350, None, 26, False),
    ("Collars & Leashes", "Reflective Dog Leash 1.5m", "dog", 480, None, 20, False),
    ("Collars & Leashes", "Breakaway Cat Collar with Bell", "cat", 180, None, 3, False),
    ("Toys", "Feather Wand Cat Toy", "cat", 160, None, 55, True),
    ("Toys", "Rubber Chew Bone for Dogs", "dog", 260, None, 40, False),
    ("Toys", "Bird Swing with Bell", "bird", 120, None, 0, False),
    ("Carriers & Cages", "Pet Carrier, Small", "cat", 2400, 2700, 5, False),
    ("Carriers & Cages", "Standard Bird Cage, 18 inch", "bird", 2900, None, 7, False),
    ("Cat Litter & Boxes", "Clumping Cat Litter 5kg", "cat", 780, None, 33, True),
    ("Cat Litter & Boxes", "Covered Litter Box, Large", "cat", 1650, None, 10, False),
    ("Cleaning & Grooming", "Gentle Pet Shampoo 250ml", "all", 420, None, 25, False),
    ("Cleaning & Grooming", "Slicker Brush for Long Coats", "all", 380, None, 17, False),
    ("Flea & Tick", "Flea & Tick Spray for Dogs 200ml", "dog", 540, 600, 14, False),
    ("Flea & Tick", "Flea Comb for Cats", "cat", 140, None, 2, False),
]


async def main() -> None:
    db.init_engine()
    assert db.SessionLocal is not None
    async with db.SessionLocal() as session:
        cats: dict[str, Category] = {}
        for order, (name, group, description) in enumerate(CATEGORIES):
            cat = await session.scalar(select(Category).where(Category.name == name))
            if cat is None:
                cat = Category(
                    name=name, slug=slugify(name), group_name=group, description=description, sort_order=order
                )
                session.add(cat)
            cats[name] = cat
        await session.flush()
        for cat_name, name, pet, price, old, stock, featured in PRODUCTS:
            if await session.scalar(select(Product.id).where(Product.slug == slugify(name))):
                continue
            session.add(
                Product(
                    category_id=cats[cat_name].id,
                    name=name,
                    slug=slugify(name),
                    pet_type=pet,
                    price=Decimal(price),
                    compare_at_price=Decimal(old) if old else None,
                    stock=stock,
                    is_featured=featured,
                    description=f"{name}. Carefully selected for pets in Sylhet. Ask us on WhatsApp.",
                )
            )
        for email, name, role, password in (
            ("admin@example.com", "Demo Admin", "ADMIN", "Admin-demo-2026!"),
            ("customer@example.com", "Demo Customer", "CUSTOMER", "Customer-demo-2026"),
        ):
            if await session.scalar(select(User.id).where(User.email == email)) is None:
                session.add(
                    User(
                        email=email,
                        full_name=name,
                        role=role,
                        is_verified=True,
                        password_hash=await hash_password(password),
                        phone="01712345678",
                    )
                )
        await session.commit()
    await db.dispose_engine()
    print("Demo data ready.")


if __name__ == "__main__":
    asyncio.run(main())

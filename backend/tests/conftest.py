import os
import shutil
import subprocess
import tempfile
import time
import uuid
from decimal import Decimal

_tmp = tempfile.mkdtemp(prefix="petshop-test-")
os.environ.update(
    ENVIRONMENT="test",
    SECRET_KEY="test-secret-key-that-is-long-enough-1234567890",
    DATABASE_URL=os.environ.get("TEST_DATABASE_URL") or f"sqlite+aiosqlite:///{_tmp}/test.db",
    REDIS_URL=os.environ.get("TEST_REDIS_URL", ""),
    CORS_ORIGINS="http://localhost:3000",
    FRONTEND_URL="http://localhost:3000",
    WHATSAPP_NUMBER="8801700000000",
    SHOP_NAME="Test Shop",
    CLOUDINARY_CLOUD_NAME="democloud",
    CLOUDINARY_API_KEY="key123",
    CLOUDINARY_API_SECRET="secret456",
)

import httpx  # noqa: E402
import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import db, mailer  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base, Category, Product, User  # noqa: E402
from app.security import hash_password  # noqa: E402

ORIGIN = {"Origin": "http://localhost:3000"}
PASSWORD = "Sunny-Day-2026"
IS_SQLITE = os.environ["DATABASE_URL"].startswith("sqlite")


@pytest_asyncio.fixture(scope="session", autouse=True)
async def lifespan():
    async with app.router.lifespan_context(app):
        async with db.engine.begin() as conn:
            if not IS_SQLITE:
                await conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
            await conn.run_sync(Base.metadata.create_all)
        yield
    shutil.rmtree(_tmp, ignore_errors=True)


@pytest_asyncio.fixture(autouse=True)
async def clean(lifespan):
    async with db.engine.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            await conn.execute(table.delete())
    store = app.state.store
    if store.kind == "memory":
        store._data.clear()
    else:
        await store.r.flushdb()
    mailer.outbox.clear()


def new_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", headers=ORIGIN)


@pytest_asyncio.fixture
async def anon():
    async with new_client() as client:
        yield client


async def make_user(email: str, role: str = "CUSTOMER", verified: bool = True, password: str = PASSWORD) -> User:
    async with db.SessionLocal() as session:
        user = User(
            email=email, full_name="Test User", role=role, is_verified=verified,
            password_hash=await hash_password(password), phone="01712345678",
        )
        session.add(user)
        await session.commit()
        return user


async def sign_in(email: str, role: str = "CUSTOMER") -> httpx.AsyncClient:
    """A client that is already signed in and sends the CSRF header on every request."""
    await make_user(email, role)
    client = new_client()
    response = await client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    client.headers["X-CSRF-Token"] = client.cookies["ps_csrf"]
    return client


@pytest_asyncio.fixture
async def customer():
    client = await sign_in("buyer@example.com")
    yield client
    await client.aclose()


@pytest_asyncio.fixture
async def other_customer():
    client = await sign_in("other@example.com")
    yield client
    await client.aclose()


@pytest_asyncio.fixture
async def admin_client():
    client = await sign_in("owner@example.com", "ADMIN")
    yield client
    await client.aclose()


@pytest_asyncio.fixture
async def shop():
    """Two categories and a handful of products with known prices and stock."""
    async with db.SessionLocal() as session:
        food = Category(name="Cat Food", slug="cat-food", group_name="food", sort_order=1)
        toys = Category(name="Toys", slug="toys", group_name="accessories", sort_order=2)
        session.add_all([food, toys])
        await session.flush()
        rows = {
            "kibble": Product(category_id=food.id, name="Chicken Kibble 1kg", slug="chicken-kibble-1kg", pet_type="cat",
                              price=Decimal("650.00"), stock=10, is_featured=True),
            "seeds": Product(category_id=food.id, name="Budgie Seeds", slug="budgie-seeds", pet_type="bird",
                             price=Decimal("220.00"), stock=5),
            "bowl": Product(category_id=toys.id, name="Steel Bowl", slug="steel-bowl", pet_type="all",
                            price=Decimal("320.50"), stock=3),
            "last": Product(category_id=toys.id, name="Last One Toy", slug="last-one-toy", pet_type="dog",
                            price=Decimal("100.00"), stock=1),
            "hidden": Product(category_id=toys.id, name="Hidden Toy", slug="hidden-toy", pet_type="dog",
                              price=Decimal("50.00"), stock=9, is_active=False),
        }
        session.add_all(rows.values())
        await session.commit()
        return {"food": food, "toys": toys, **rows}


async def stock_of(product_id: uuid.UUID) -> int:
    async with db.SessionLocal() as session:
        return (await session.get(Product, product_id)).stock


def otp_from_outbox() -> str:
    import re

    return re.search(r"code is (\d{6})", mailer.outbox[-1]["body"]).group(1)


def reset_token_from_outbox() -> str:
    import re

    return re.search(r"token=([\w-]+)", mailer.outbox[-1]["body"]).group(1)


@pytest.fixture(scope="session")
def redis_server():
    """A throwaway local Redis, so the Lua scripts are tested against the real thing."""
    binary = shutil.which("redis-server")
    if not binary:
        pytest.skip("redis-server not installed")
    port = 6391
    proc = subprocess.Popen([binary, "--port", str(port), "--save", "", "--appendonly", "no"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.5)
    yield f"redis://localhost:{port}/0"
    proc.terminate()

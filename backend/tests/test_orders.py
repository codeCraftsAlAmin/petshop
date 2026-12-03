import asyncio
from decimal import Decimal

from tests.conftest import sign_in, stock_of


def cart(shop, **qty):
    return [{"product_id": str(shop[k].id), "quantity": q} for k, q in qty.items()]


def details(**extra):
    return {"customer_name": "Rahim Uddin", "phone": "01712345678", "address": "House 4, Road 2", "area": "Zindabazar", **extra}


async def test_checkout_creates_order_with_server_prices_and_whatsapp_link(customer, shop):
    r = await customer.post("/api/orders", json={"items": cart(shop, kibble=2, bowl=1), **details()})
    assert r.status_code == 201
    body = r.json()
    assert Decimal(body["order"]["subtotal"]) == Decimal("650.00") * 2 + Decimal("320.50")
    assert body["order"]["status"] == "PENDING"
    assert body["order"]["order_number"].startswith("PS-")
    assert body["whatsapp_url"].startswith("https://wa.me/8801700000000?text=")
    assert "Cash on Delivery" in body["whatsapp_message"]
    assert await stock_of(shop["kibble"].id) == 8
    assert await stock_of(shop["bowl"].id) == 2


async def test_client_cannot_send_prices(customer, shop):
    items = [{"product_id": str(shop["kibble"].id), "quantity": 1, "unit_price": "1.00"}]
    r = await customer.post("/api/orders", json={"items": items, **details()})
    assert r.status_code == 422


async def test_checkout_requires_login(anon, shop):
    r = await anon.post("/api/orders", json={"items": cart(shop, kibble=1), **details()})
    assert r.status_code == 401


async def test_not_enough_stock_changes_nothing(customer, shop):
    r = await customer.post("/api/orders", json={"items": cart(shop, kibble=1, last=2), **details()})
    assert r.status_code == 409
    assert await stock_of(shop["kibble"].id) == 10  # rolled back as a whole
    assert await stock_of(shop["last"].id) == 1


async def test_inactive_product_cannot_be_ordered(customer, shop):
    r = await customer.post("/api/orders", json={"items": cart(shop, hidden=1), **details()})
    assert r.status_code == 409


async def test_invalid_phone_rejected(customer, shop):
    r = await customer.post("/api/orders", json={"items": cart(shop, kibble=1), **details(phone="12345")})
    assert r.status_code == 422


async def test_idempotency_key_prevents_double_orders(customer, shop):
    payload = {"items": cart(shop, kibble=1), **details()}
    h = {"Idempotency-Key": "abcdef123456"}
    a = await customer.post("/api/orders", json=payload, headers=h)
    b = await customer.post("/api/orders", json=payload, headers=h)
    assert a.status_code == b.status_code == 201
    assert a.json()["order"]["id"] == b.json()["order"]["id"]
    assert await stock_of(shop["kibble"].id) == 9


async def test_last_item_sold_only_once_under_concurrency(shop):
    a = await sign_in("a@example.com")
    b = await sign_in("b@example.com")
    payload = {"items": cart(shop, last=1), **details()}
    results = await asyncio.gather(a.post("/api/orders", json=payload), b.post("/api/orders", json=payload))
    assert sorted(r.status_code for r in results) == [201, 409]
    assert await stock_of(shop["last"].id) == 0
    await a.aclose()
    await b.aclose()


async def test_my_orders_are_private(customer, other_customer, shop):
    order = (await customer.post("/api/orders", json={"items": cart(shop, kibble=1), **details()})).json()["order"]
    assert (await customer.get(f"/api/orders/{order['id']}")).status_code == 200
    assert (await other_customer.get(f"/api/orders/{order['id']}")).status_code == 404  # no IDOR
    assert (await other_customer.get("/api/orders")).json()["total"] == 0
    assert (await customer.get("/api/orders")).json()["total"] == 1
    r = await other_customer.post(f"/api/orders/{order['id']}/cancel")
    assert r.status_code == 404


async def test_customer_can_cancel_pending_order_and_stock_returns_once(customer, shop):
    order = (await customer.post("/api/orders", json={"items": cart(shop, kibble=3), **details()})).json()["order"]
    assert await stock_of(shop["kibble"].id) == 7
    r = await customer.post(f"/api/orders/{order['id']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "CANCELLED"
    assert await stock_of(shop["kibble"].id) == 10
    again = await customer.post(f"/api/orders/{order['id']}/cancel")
    assert again.status_code == 409
    assert await stock_of(shop["kibble"].id) == 10


async def test_customer_cannot_cancel_after_confirmation(customer, admin_client, shop):
    order = (await customer.post("/api/orders", json={"items": cart(shop, kibble=1), **details()})).json()["order"]
    await admin_client.patch(f"/api/admin/orders/{order['id']}/status", json={"status": "CONFIRMED"})
    r = await customer.post(f"/api/orders/{order['id']}/cancel")
    assert r.status_code == 409


async def test_order_keeps_price_when_product_price_changes(customer, admin_client, shop):
    order = (await customer.post("/api/orders", json={"items": cart(shop, kibble=1), **details()})).json()["order"]
    await admin_client.patch(f"/api/admin/products/{shop['kibble'].id}", json={"price": "999.00"})
    again = (await customer.get(f"/api/orders/{order['id']}")).json()
    assert Decimal(again["items"][0]["unit_price"]) == Decimal("650.00")

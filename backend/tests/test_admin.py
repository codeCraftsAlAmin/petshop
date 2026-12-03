import pytest

PRODUCT = {"name": "Dog Biscuits", "description": "Crunchy", "pet_type": "dog", "price": "180.00", "stock": 12}
IMG = "https://res.cloudinary.com/democloud/image/upload/v1/petshop/products/abc.jpg"


@pytest.mark.parametrize(
    "method,path",
    [
        ("get", "/api/admin/dashboard"),
        ("get", "/api/admin/products"),
        ("get", "/api/admin/orders"),
        ("get", "/api/admin/categories"),
        ("get", "/api/admin/audit-logs"),
        ("post", "/api/admin/uploads/sign"),
    ],
)
async def test_admin_routes_need_admin_role(anon, customer, method, path):
    assert (await getattr(anon, method)(path)).status_code == 401
    assert (await getattr(customer, method)(path)).status_code == 403


async def test_customer_cannot_write_admin_resources(customer, shop):
    r = await customer.post("/api/admin/products", json={**PRODUCT, "category_id": str(shop["food"].id)})
    assert r.status_code == 403
    r = await customer.patch(f"/api/admin/products/{shop['kibble'].id}", json={"price": "1.00"})
    assert r.status_code == 403


async def test_category_crud_and_unique_slug(admin_client):
    r = await admin_client.post("/api/admin/categories", json={"name": "Bird Food", "group": "food"})
    assert r.status_code == 201
    cat = r.json()
    assert cat["slug"] == "bird-food"
    dup = await admin_client.post("/api/admin/categories", json={"name": "Bird Food", "group": "food"})
    assert dup.status_code == 409
    r = await admin_client.patch(f"/api/admin/categories/{cat['id']}", json={"description": "Seeds and more"})
    assert r.json()["description"] == "Seeds and more"
    assert (await admin_client.delete(f"/api/admin/categories/{cat['id']}")).status_code == 204


async def test_cannot_delete_category_with_products(admin_client, shop):
    assert (await admin_client.delete(f"/api/admin/categories/{shop['food'].id}")).status_code == 409


async def test_product_create_update_and_public_cache_refresh(admin_client, anon, shop):
    before = (await anon.get("/api/products")).json()["total"]  # fills the cache
    r = await admin_client.post("/api/admin/products", json={**PRODUCT, "category_id": str(shop["food"].id)})
    assert r.status_code == 201
    product = r.json()
    assert (await anon.get("/api/products")).json()["total"] == before + 1  # cache was invalidated
    r = await admin_client.patch(f"/api/admin/products/{product['id']}", json={"price": "200.00", "stock": 3})
    assert r.json()["price"] == "200.00" and r.json()["stock"] == 3
    assert (await anon.get(f"/api/products/{product['slug']}")).json()["price"] == "200.00"
    await admin_client.patch(f"/api/admin/products/{product['id']}", json={"is_active": False})
    assert (await anon.get(f"/api/products/{product['slug']}")).status_code == 404


@pytest.mark.parametrize(
    "bad",
    [
        {"price": "0"},
        {"price": "-5"},
        {"stock": -1},
        {"price": "100", "compare_at_price": "50"},
        {"name": "x"},
        {"unknown_field": 1},
    ],
)
async def test_product_validation(admin_client, shop, bad):
    r = await admin_client.post("/api/admin/products", json={**PRODUCT, "category_id": str(shop["food"].id), **bad})
    assert r.status_code == 422


async def test_images_must_come_from_our_cloudinary_folder(admin_client, shop):
    base = {**PRODUCT, "category_id": str(shop["food"].id)}
    ok = await admin_client.post("/api/admin/products", json={**base, "image_url": IMG, "image_public_id": "petshop/products/abc"})
    assert ok.status_code == 201
    for url, pid in [
        ("https://evil.example/x.jpg", "petshop/products/abc"),
        ("https://res.cloudinary.com/othercloud/image/upload/x.jpg", "petshop/products/abc"),
        (IMG, "other-folder/abc"),
        (IMG, None),
        ("javascript:alert(1)", "petshop/products/abc"),
    ]:
        r = await admin_client.post("/api/admin/products", json={**base, "name": "Another", "image_url": url, "image_public_id": pid})
        assert r.status_code == 422, (url, pid)


async def test_upload_signature_never_contains_the_secret(admin_client):
    r = await admin_client.post("/api/admin/uploads/sign")
    assert r.status_code == 200
    body = r.json()
    assert "secret456" not in r.text
    assert body["folder"] == "petshop/products" and len(body["signature"]) == 40
    assert body["allowed_formats"] == "jpg,jpeg,png,webp"


async def test_order_status_follows_allowed_path(admin_client, customer, shop):
    items = [{"product_id": str(shop["kibble"].id), "quantity": 1}]
    order = (await customer.post("/api/orders", json={
        "items": items, "customer_name": "Rahim", "phone": "01712345678", "address": "Road 1, House 2", "area": "Amberkhana",
    })).json()["order"]
    path = f"/api/admin/orders/{order['id']}/status"
    assert (await admin_client.patch(path, json={"status": "DELIVERED"})).status_code == 409  # can't skip steps
    for step in ("CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED"):
        assert (await admin_client.patch(path, json={"status": step})).status_code == 200
    assert (await admin_client.patch(path, json={"status": "CANCELLED"})).status_code == 409  # final


async def test_admin_order_list_search_and_dashboard(admin_client, customer, shop):
    items = [{"product_id": str(shop["kibble"].id), "quantity": 2}]
    await customer.post("/api/orders", json={
        "items": items, "customer_name": "Karim Ali", "phone": "01812345678", "address": "Road 1, House 2", "area": "Ambarkhana",
    })
    r = await admin_client.get("/api/admin/orders", params={"q": "Karim"})
    assert r.json()["total"] == 1 and r.json()["items"][0]["customer_email"] == "buyer@example.com"
    assert (await admin_client.get("/api/admin/orders", params={"q": "%"})).json()["total"] == 0
    dash = (await admin_client.get("/api/admin/dashboard")).json()
    assert dash["by_status"]["PENDING"] == 1 and len(dash["daily"]) == 14


async def test_admin_actions_are_audited(admin_client, shop):
    await admin_client.patch(f"/api/admin/products/{shop['kibble'].id}", json={"stock": 4})
    logs = (await admin_client.get("/api/admin/audit-logs")).json()
    assert any(entry["action"] == "product.update" for entry in logs)


async def test_admin_session_cannot_be_forged_with_role_in_register(anon):
    r = await anon.post("/api/auth/register", json={
        "email": "evil@example.com", "password": "Sunny-Day-2026", "full_name": "Evil", "role": "ADMIN",
    })
    assert r.status_code == 422

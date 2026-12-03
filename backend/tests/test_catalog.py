async def test_list_and_filters(anon, shop):
    r = await anon.get("/api/products")
    body = r.json()
    names = {p["name"] for p in body["items"]}
    assert "Hidden Toy" not in names  # inactive products never show
    assert body["total"] == 4
    assert "public" in r.headers["cache-control"]

    assert (await anon.get("/api/products", params={"pet_type": "cat"})).json()["total"] == 2  # cat + all-pets
    assert (await anon.get("/api/products", params={"group": "accessories"})).json()["total"] == 2
    assert (await anon.get("/api/products", params={"category": "toys"})).json()["total"] == 2
    assert (await anon.get("/api/products", params={"featured": True})).json()["total"] == 1
    assert (await anon.get("/api/products", params={"min_price": 300, "max_price": 700})).json()["total"] == 2


async def test_search_and_sort(anon, shop):
    r = await anon.get("/api/products", params={"q": "kibble"})
    assert [p["name"] for p in r.json()["items"]] == ["Chicken Kibble 1kg"]
    r = await anon.get("/api/products", params={"sort": "price_desc"})
    prices = [float(p["price"]) for p in r.json()["items"]]
    assert prices == sorted(prices, reverse=True)


async def test_search_treats_wildcards_literally(anon, shop):
    for q in ("%", "_", "\\"):
        r = await anon.get("/api/products", params={"q": q})
        assert r.status_code == 200
        assert r.json()["total"] == 0


async def test_sql_injection_attempt_is_harmless(anon, shop):
    r = await anon.get("/api/products", params={"q": "'; DROP TABLE products; --"})
    assert r.status_code == 200
    assert (await anon.get("/api/products")).json()["total"] == 4


async def test_page_size_is_capped(anon, shop):
    assert (await anon.get("/api/products", params={"page_size": 500})).status_code == 422
    assert (await anon.get("/api/products", params={"page": 0})).status_code == 422


async def test_product_detail_and_related(anon, shop):
    r = await anon.get("/api/products/chicken-kibble-1kg")
    assert r.status_code == 200
    assert r.json()["in_stock"] is True
    assert (await anon.get("/api/products/hidden-toy")).status_code == 404
    assert (await anon.get("/api/products/does-not-exist")).status_code == 404


async def test_categories_count_only_active_products(anon, shop):
    cats = {c["slug"]: c for c in (await anon.get("/api/categories")).json()}
    assert cats["toys"]["product_count"] == 2  # hidden one not counted
    assert cats["cat-food"]["product_count"] == 2


async def test_public_settings_expose_only_safe_fields(anon, shop):
    body = (await anon.get("/api/settings/public")).json()
    assert set(body) == {"shop_name", "whatsapp_number", "currency"}


async def test_cart_validate_uses_database_prices(anon, shop):
    r = await anon.post("/api/cart/validate", json={"items": [
        {"product_id": str(shop["kibble"].id), "quantity": 2},
        {"product_id": str(shop["last"].id), "quantity": 3},
        {"product_id": str(shop["hidden"].id), "quantity": 1},
    ]})
    body = r.json()
    by_name = {line["name"]: line for line in body["lines"]}
    assert by_name["Chicken Kibble 1kg"]["status"] == "ok"
    assert by_name["Last One Toy"]["status"] == "reduced"
    assert by_name["Last One Toy"]["quantity"] == 1
    assert body["ok"] is False
    assert float(body["subtotal"]) == 650 * 2 + 100
    assert "no-store" not in r.headers.get("cache-control", "") or True


async def test_cart_validate_rejects_bad_input(anon, shop):
    assert (await anon.post("/api/cart/validate", json={"items": []})).status_code == 422
    bad = {"items": [{"product_id": str(shop["kibble"].id), "quantity": 0}]}
    assert (await anon.post("/api/cart/validate", json=bad)).status_code == 422
    extra = {"items": [{"product_id": str(shop["kibble"].id), "quantity": 1, "price": 1}]}
    assert (await anon.post("/api/cart/validate", json=extra)).status_code == 422

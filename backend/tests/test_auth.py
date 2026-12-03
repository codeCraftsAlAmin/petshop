import pytest

from app import mailer
from tests.conftest import PASSWORD, make_user, new_client, otp_from_outbox, reset_token_from_outbox, sign_in

NEW = {"email": "new@example.com", "password": "Sunny-Day-2026", "full_name": "New Person", "phone": "01712345678"}


async def test_register_verify_and_login(anon):
    r = await anon.post("/api/auth/register", json=NEW)
    assert r.status_code == 202
    assert len(mailer.outbox) == 1
    # not verified yet: can't sign in
    r = await anon.post("/api/auth/login", json={"email": NEW["email"], "password": NEW["password"]})
    assert r.status_code == 403
    r = await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": otp_from_outbox()})
    assert r.status_code == 200
    assert r.json()["is_verified"] is True
    assert "ps_session" in r.cookies
    me = await anon.get("/api/auth/me")
    assert me.json()["email"] == NEW["email"]


async def test_session_cookie_is_httponly_and_csrf_cookie_is_not(anon):
    await anon.post("/api/auth/register", json=NEW)
    r = await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": otp_from_outbox()})
    cookies = {h.split("=")[0]: h for h in r.headers.get_list("set-cookie")}
    assert "httponly" in cookies["ps_session"].lower()
    assert "httponly" not in cookies["ps_csrf"].lower()
    assert "samesite=lax" in cookies["ps_session"].lower()


async def test_register_does_not_reveal_existing_accounts(anon):
    await make_user("taken@example.com")
    r = await anon.post("/api/auth/register", json={**NEW, "email": "taken@example.com"})
    assert r.status_code == 202
    assert mailer.outbox == []  # nothing is sent to a verified account


async def test_weak_and_common_passwords_rejected(anon):
    for bad in ("short1", "onlyletters", "12345678", "password123"):
        r = await anon.post("/api/auth/register", json={**NEW, "password": bad})
        assert r.status_code == 422, bad


async def test_unknown_fields_are_rejected(anon):
    r = await anon.post("/api/auth/register", json={**NEW, "role": "ADMIN"})
    assert r.status_code == 422


async def test_wrong_otp_is_limited_to_five_attempts(anon):
    await anon.post("/api/auth/register", json=NEW)
    good = otp_from_outbox()
    wrong = "000000" if good != "000000" else "111111"
    for _ in range(5):
        r = await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": wrong})
        assert r.status_code == 400
    # the right code no longer works after too many wrong guesses
    r = await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": good})
    assert r.status_code == 400


async def test_otp_is_single_use(anon):
    await anon.post("/api/auth/register", json=NEW)
    code = otp_from_outbox()
    assert (await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": code})).status_code == 200
    assert (await anon.post("/api/auth/verify-otp", json={"email": NEW["email"], "code": code})).status_code == 400


async def test_login_wrong_password_is_generic(anon):
    await make_user("a@example.com")
    r1 = await anon.post("/api/auth/login", json={"email": "a@example.com", "password": "nope-nope-1"})
    r2 = await anon.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert r1.status_code == r2.status_code == 401
    assert r1.json() == r2.json()


async def test_login_is_rate_limited_per_email(anon):
    await make_user("a@example.com")
    codes = []
    for _ in range(10):
        r = await anon.post("/api/auth/login", json={"email": "a@example.com", "password": "wrong-pass-1"})
        codes.append(r.status_code)
    assert 429 in codes
    assert "retry-after" in r.headers


async def test_logout_revokes_the_session():
    client = await sign_in("out@example.com")
    assert (await client.get("/api/auth/me")).status_code == 200
    token = client.cookies["ps_session"]
    assert (await client.post("/api/auth/logout")).status_code == 200
    client.cookies.set("ps_session", token)  # replay the old cookie
    assert (await client.get("/api/auth/me")).status_code == 401
    await client.aclose()


async def test_csrf_token_required_for_writes():
    client = await sign_in("csrf@example.com")
    del client.headers["X-CSRF-Token"]
    r = await client.patch("/api/auth/me", json={"full_name": "Changed Name"})
    assert r.status_code == 403
    client.headers["X-CSRF-Token"] = "wrong"
    assert (await client.patch("/api/auth/me", json={"full_name": "Changed Name"})).status_code == 403
    await client.aclose()


async def test_cross_origin_write_is_blocked():
    client = await sign_in("origin@example.com")
    r = await client.patch("/api/auth/me", json={"full_name": "Changed Name"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    await client.aclose()


async def test_write_with_cookie_but_no_origin_is_blocked():
    client = await sign_in("noorigin@example.com")
    c2 = new_client()
    c2.headers.pop("Origin")
    c2.cookies.update(client.cookies)
    c2.headers["X-CSRF-Token"] = client.headers["X-CSRF-Token"]
    assert (await c2.patch("/api/auth/me", json={"full_name": "Changed Name"})).status_code == 403
    await c2.aclose()
    await client.aclose()


async def test_forgot_and_reset_password_flow(anon):
    await make_user("reset@example.com")
    r = await anon.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    assert r.status_code == 202
    token = reset_token_from_outbox()
    new = "Another-Pass-77"
    assert (await anon.post("/api/auth/reset-password", json={"token": token, "new_password": new})).status_code == 200
    # token is single use
    assert (await anon.post("/api/auth/reset-password", json={"token": token, "new_password": new})).status_code == 400
    assert (await anon.post("/api/auth/login", json={"email": "reset@example.com", "password": new})).status_code == 200
    assert (await anon.post("/api/auth/login", json={"email": "reset@example.com", "password": PASSWORD})).status_code == 401


async def test_forgot_password_does_not_reveal_accounts(anon):
    r = await anon.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert r.status_code == 202
    assert mailer.outbox == []


async def test_only_newest_reset_link_works(anon):
    await make_user("two@example.com")
    await anon.post("/api/auth/forgot-password", json={"email": "two@example.com"})
    first = reset_token_from_outbox()
    await anon.post("/api/auth/forgot-password", json={"email": "two@example.com"})
    second = reset_token_from_outbox()
    body = {"new_password": "Another-Pass-77"}
    assert (await anon.post("/api/auth/reset-password", json={"token": first, **body})).status_code == 400
    assert (await anon.post("/api/auth/reset-password", json={"token": second, **body})).status_code == 200


async def test_password_reset_signs_out_other_sessions(anon):
    session = await sign_in("both@example.com")
    await anon.post("/api/auth/forgot-password", json={"email": "both@example.com"})
    await anon.post(
        "/api/auth/reset-password", json={"token": reset_token_from_outbox(), "new_password": "Another-Pass-77"}
    )
    assert (await session.get("/api/auth/me")).status_code == 401
    await session.aclose()


@pytest.mark.parametrize("current,expected", [(PASSWORD, 200), ("wrong-current-1", 400)])
async def test_change_password(current, expected):
    client = await sign_in("change@example.com")
    r = await client.post("/api/auth/change-password", json={"current_password": current, "new_password": "Fresh-Pass-88"})
    assert r.status_code == expected
    await client.aclose()


async def test_change_password_signs_out_other_devices_but_not_this_one():
    this = await sign_in("dev@example.com")
    other = new_client()
    await other.post("/api/auth/login", json={"email": "dev@example.com", "password": PASSWORD})
    r = await this.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "Fresh-Pass-88"})
    assert r.status_code == 200
    this.headers["X-CSRF-Token"] = this.cookies["ps_csrf"]
    assert (await this.get("/api/auth/me")).status_code == 200
    assert (await other.get("/api/auth/me")).status_code == 401
    await this.aclose()
    await other.aclose()


async def test_validation_errors_do_not_echo_the_password(anon):
    r = await anon.post("/api/auth/register", json={**NEW, "password": "x"})
    assert r.status_code == 422
    assert '"x"' not in r.text

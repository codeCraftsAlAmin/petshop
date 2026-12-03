"""Registration with email OTP, login, sessions, password reset and change."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.cache import Store
from app.config import get_settings
from app.db import get_db
from app.deps import (
    SESSION_COOKIE,
    authed,
    check_limit,
    clear_auth_cookies,
    get_store,
    ip_limit,
    set_auth_cookies,
)
from app.mailer import send_email
from app.models import User, now
from app.schemas import (
    ChangePasswordIn,
    EmailIn,
    LoginIn,
    Message,
    OtpVerifyIn,
    ProfileIn,
    RegisterIn,
    ResetPasswordIn,
    UserOut,
)
from app.security import (
    client_ip,
    hash_password,
    keyed_hash,
    new_otp,
    new_token,
    password_problem,
    sha256,
    verify_password,
)
from app.services import audit
from app.sessions import SessionData, create_session, revoke_all, revoke_session

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("petshop.auth")
GENERIC_OTP = "If that email can be used, we sent a 6-digit code. It expires in 10 minutes."
GENERIC_RESET = "If an account exists for that email, we sent a reset link."


async def _send_otp(store: Store, email: str, name: str) -> None:
    settings = get_settings()
    code = new_otp()
    await store.otp_set(f"otp:{email}", keyed_hash("otp", email, code), settings.otp_ttl_seconds)
    await send_email(
        email,
        f"Your {settings.shop_name} verification code",
        f"Hi {name},\n\nYour verification code is {code}. It expires in {settings.otp_ttl_seconds // 60} minutes.\n"
        "If you didn't ask for this, you can ignore this email.\n",
    )


async def _login(response: Response, store: Store, user: User) -> None:
    token, csrf = await create_session(store, user.id, user.role)
    set_auth_cookies(response, token, csrf, user.role)


@router.post(
    "/register", response_model=Message, status_code=202, dependencies=[Depends(ip_limit("register", 10, 3600))]
)
async def register(
    data: RegisterIn, request: Request, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)
):
    await check_limit(request, store, "register-email", data.email, 5, 3600)
    problem = password_problem(data.password, data.email)
    if problem:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, problem)

    user = await db.scalar(select(User).where(User.email == data.email))
    if user is not None and user.is_verified:
        # Same answer as a new sign-up, so this endpoint can't be used to find out who has an account.
        return Message(detail=GENERIC_OTP)
    password_hash = await hash_password(data.password)
    if user is None:
        user = User(email=data.email, full_name=data.full_name, phone=data.phone, password_hash=password_hash)
        db.add(user)
    else:  # an earlier sign-up that was never verified: let the person start over
        user.full_name, user.phone, user.password_hash = data.full_name, data.phone, password_hash
    await db.commit()
    await _send_otp(store, user.email, user.full_name)
    return Message(detail=GENERIC_OTP)


@router.post("/verify-otp", response_model=UserOut, dependencies=[Depends(ip_limit("otp", 20, 600))])
async def verify_otp(
    data: OtpVerifyIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    outcome = await store.otp_check(
        f"otp:{data.email}", keyed_hash("otp", data.email, data.code), get_settings().otp_max_attempts
    )
    if outcome != 1:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code is wrong or has expired.")
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code is wrong or has expired.")
    user.is_verified = True
    await db.commit()
    await _login(response, store, user)
    return user


@router.post(
    "/resend-otp", response_model=Message, status_code=202, dependencies=[Depends(ip_limit("resend", 10, 3600))]
)
async def resend_otp(
    data: EmailIn, request: Request, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)
):
    await check_limit(request, store, "resend-email", data.email, 1, 60)
    await check_limit(request, store, "resend-email-hour", data.email, 5, 3600)
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is not None and not user.is_verified and user.is_active:
        await _send_otp(store, user.email, user.full_name)
    return Message(detail=GENERIC_OTP)


@router.post("/login", response_model=UserOut, dependencies=[Depends(ip_limit("login-ip", 30, 600))])
async def login(
    data: LoginIn,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    await check_limit(request, store, "login-email", data.email, 8, 600)
    user = await db.scalar(select(User).where(User.email == data.email))
    correct, rehash = await verify_password(user.password_hash if user else None, data.password)
    if not correct or user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password.")
    if not user.is_verified:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Please verify your email first.", headers={"X-Error-Code": "email_not_verified"}
        )
    if rehash:
        user.password_hash = await hash_password(data.password)
        await db.commit()
    await _login(response, store, user)
    return user


@router.get("/me", response_model=UserOut)
async def me(session: SessionData = Depends(authed), db: AsyncSession = Depends(get_db)):
    user = await db.get(User, session.user_id)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in")
    return user


@router.patch("/me", response_model=UserOut)
async def update_profile(data: ProfileIn, session: SessionData = Depends(authed), db: AsyncSession = Depends(get_db)):
    user = await db.get(User, session.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in")
    user.full_name, user.phone = data.full_name, data.phone
    await db.commit()
    return user


@router.post("/logout", response_model=Message)
async def logout(request: Request, response: Response, store: Store = Depends(get_store)):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        await revoke_session(store, sha256(token))
    clear_auth_cookies(response)
    return Message(detail="Signed out")


@router.post(
    "/forgot-password", response_model=Message, status_code=202, dependencies=[Depends(ip_limit("forgot", 10, 3600))]
)
async def forgot_password(
    data: EmailIn, request: Request, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)
):
    await check_limit(request, store, "forgot-email", data.email, 3, 3600)
    settings = get_settings()
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is not None and user.is_verified and user.is_active:
        old = await store.get(f"reset_user:{user.id}")
        if old:
            await store.delete(f"reset:{old}")  # only the newest link works
        token = new_token()
        await store.set(f"reset:{sha256(token)}", str(user.id), settings.reset_ttl_seconds)
        await store.set(f"reset_user:{user.id}", sha256(token), settings.reset_ttl_seconds)
        await send_email(
            user.email,
            f"Reset your {settings.shop_name} password",
            f"Hi {user.full_name},\n\nUse this link to choose a new password (valid for "
            f"{settings.reset_ttl_seconds // 60} minutes):\n{settings.site_url}/reset-password?token={token}\n\n"
            "If you didn't ask for this, you can ignore this email.\n",
        )
    return Message(detail=GENERIC_RESET)


@router.post("/reset-password", response_model=Message, dependencies=[Depends(ip_limit("reset", 20, 3600))])
async def reset_password(
    data: ResetPasswordIn, response: Response, db: AsyncSession = Depends(get_db), store: Store = Depends(get_store)
):
    user_id = await store.getdel(f"reset:{sha256(data.token)}")  # single use: reading it consumes it
    if user_id is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link is invalid or has expired.")
    user = await db.get(User, uuid.UUID(user_id))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This reset link is invalid or has expired.")
    problem = password_problem(data.new_password, user.email)
    if problem:
        # Put the token back so the person can try another password with the same link.
        await store.set(f"reset:{sha256(data.token)}", user_id, get_settings().reset_ttl_seconds)
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, problem)
    user.password_hash = await hash_password(data.new_password)
    user.password_changed_at = now()
    audit.record(db, user.id, "auth.password_reset", "user", user.id)
    await db.commit()
    await revoke_all(store, user.id)  # signs the account out everywhere
    clear_auth_cookies(response)
    return Message(detail="Password updated. Please sign in.")


@router.post("/change-password", response_model=UserOut)
async def change_password(
    data: ChangePasswordIn,
    request: Request,
    response: Response,
    session: SessionData = Depends(authed),
    db: AsyncSession = Depends(get_db),
    store: Store = Depends(get_store),
):
    await check_limit(request, store, "change-password", str(session.user_id), 5, 900)
    user = await db.get(User, session.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in")
    correct, _ = await verify_password(user.password_hash, data.current_password)
    if not correct:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your current password is wrong.")
    problem = password_problem(data.new_password, user.email)
    if problem:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, problem)
    user.password_hash = await hash_password(data.new_password)
    user.password_changed_at = now()
    audit.record(db, user.id, "auth.password_change", "user", user.id, ip=client_ip(request))
    await db.commit()
    await revoke_all(store, user.id)  # every other device is signed out
    await _login(response, store, user)  # this one gets a fresh session
    return user

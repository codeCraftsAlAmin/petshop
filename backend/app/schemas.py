"""Request and response models. Requests reject unknown fields and trim whitespace."""

import datetime as dt
import re
import uuid
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator

Group = Literal["food", "accessories", "hygiene"]
PetType = Literal["cat", "dog", "bird", "all"]
OrderStatus = Literal["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]
Email = Annotated[EmailStr, AfterValidator(lambda v: v.lower())]
Money = Annotated[Decimal, Field(gt=0, le=Decimal("1000000"), max_digits=10, decimal_places=2)]
PHONE_RE = re.compile(r"^(?:\+?88)?(01[3-9]\d{8})$")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def normalize_phone(value: str) -> str:
    match = PHONE_RE.match(re.sub(r"[\s-]", "", value))
    if not match:
        raise ValueError("Enter a Bangladesh mobile number like 01712345678")
    return match.group(1)


Phone = Annotated[str, AfterValidator(normalize_phone)]


# Auth ----------------------------------------------------------------------------------------


class RegisterIn(Strict):
    email: Email
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=100)
    phone: Phone | None = None


class OtpVerifyIn(Strict):
    email: Email
    code: str = Field(pattern=r"^\d{6}$")


class EmailIn(Strict):
    email: Email


class LoginIn(Strict):
    email: Email
    password: str = Field(min_length=1, max_length=128)


class ResetPasswordIn(Strict):
    token: str = Field(min_length=20, max_length=100)
    new_password: str = Field(min_length=8, max_length=128)


class ChangePasswordIn(Strict):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ProfileIn(Strict):
    full_name: str = Field(min_length=2, max_length=100)
    phone: Phone | None = None


class UserOut(Out):
    id: uuid.UUID
    email: str
    full_name: str
    phone: str | None
    role: str
    is_verified: bool


class Message(BaseModel):
    detail: str


# Catalog -------------------------------------------------------------------------------------


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    group: Group
    description: str | None
    product_count: int = 0


class CategoryRef(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    group: Group


class ProductOut(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str
    pet_type: PetType
    price: Decimal
    compare_at_price: Decimal | None
    stock: int
    in_stock: bool
    image_url: str | None
    is_featured: bool
    category: CategoryRef


class ProductPage(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int
    pages: int


class ProductDetail(ProductOut):
    related: list[ProductOut]


class PublicSettings(BaseModel):
    shop_name: str
    whatsapp_number: str
    currency: str = "BDT"


# Cart and orders -----------------------------------------------------------------------------


class CartItemIn(Strict):
    product_id: uuid.UUID
    quantity: int = Field(ge=1, le=99)


class CartIn(Strict):
    items: list[CartItemIn] = Field(min_length=1, max_length=50)


class CartLineOut(BaseModel):
    product_id: uuid.UUID
    slug: str
    name: str
    image_url: str | None
    pet_type: PetType
    unit_price: Decimal
    stock: int
    requested: int
    quantity: int  # what can actually be ordered right now
    line_total: Decimal
    status: Literal["ok", "reduced", "out_of_stock", "unavailable"]


class CartOut(BaseModel):
    lines: list[CartLineOut]
    subtotal: Decimal
    ok: bool


class CheckoutIn(Strict):
    items: list[CartItemIn] = Field(min_length=1, max_length=50)
    customer_name: str = Field(min_length=2, max_length=100)
    phone: Phone
    address: str = Field(min_length=5, max_length=300)
    area: str = Field(min_length=2, max_length=80)
    note: str | None = Field(default=None, max_length=300)

    @field_validator("note")
    @classmethod
    def blank_note(cls, value: str | None) -> str | None:
        return value or None


class OrderItemOut(Out):
    product_id: uuid.UUID | None
    product_name: str
    unit_price: Decimal
    quantity: int


class OrderOut(Out):
    id: uuid.UUID
    order_number: str
    status: OrderStatus
    subtotal: Decimal
    customer_name: str
    phone: str
    address: str
    area: str
    note: str | None
    created_at: dt.datetime
    items: list[OrderItemOut]


class CheckoutOut(BaseModel):
    order: OrderOut
    whatsapp_url: str | None
    whatsapp_message: str


class OrderPage(BaseModel):
    items: list[OrderOut]
    total: int
    page: int
    pages: int


# Admin ---------------------------------------------------------------------------------------


class CategoryIn(Strict):
    name: str = Field(min_length=2, max_length=80)
    group: Group
    description: str | None = Field(default=None, max_length=300)
    sort_order: int = Field(default=0, ge=0, le=1000)
    is_active: bool = True


class CategoryPatch(Strict):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    group: Group | None = None
    description: str | None = Field(default=None, max_length=300)
    sort_order: int | None = Field(default=None, ge=0, le=1000)
    is_active: bool | None = None


class AdminCategoryOut(CategoryOut):
    sort_order: int
    is_active: bool


class ProductIn(Strict):
    category_id: uuid.UUID
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=4000)
    pet_type: PetType = "all"
    price: Money
    compare_at_price: Money | None = None
    stock: int = Field(default=0, ge=0, le=100000)
    image_url: str | None = Field(default=None, max_length=500)
    image_public_id: str | None = Field(default=None, max_length=200)
    is_active: bool = True
    is_featured: bool = False


class ProductPatch(Strict):
    category_id: uuid.UUID | None = None
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=4000)
    pet_type: PetType | None = None
    price: Money | None = None
    compare_at_price: Money | None = None
    stock: int | None = Field(default=None, ge=0, le=100000)
    image_url: str | None = Field(default=None, max_length=500)
    image_public_id: str | None = Field(default=None, max_length=200)
    is_active: bool | None = None
    is_featured: bool | None = None


class AdminProductOut(ProductOut):
    is_active: bool
    image_public_id: str | None
    created_at: dt.datetime


class AdminProductPage(BaseModel):
    items: list[AdminProductOut]
    total: int
    page: int
    pages: int


class StatusIn(Strict):
    status: OrderStatus


class AdminOrderOut(OrderOut):
    customer_email: str


class AdminOrderPage(BaseModel):
    items: list[AdminOrderOut]
    total: int
    page: int
    pages: int


class UploadSignature(BaseModel):
    cloud_name: str
    api_key: str
    timestamp: int
    signature: str
    folder: str
    allowed_formats: str
    max_bytes: int


class AuditOut(Out):
    id: uuid.UUID
    action: str
    entity_type: str
    entity_id: str
    meta: dict | None
    created_at: dt.datetime

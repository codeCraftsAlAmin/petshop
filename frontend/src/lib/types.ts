export type Group = "food" | "accessories" | "hygiene";
export type PetType = "cat" | "dog" | "bird" | "all";
export type OrderStatus = "PENDING" | "CONFIRMED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";

// Money arrives from the API as a decimal string ("650.00") so no precision is lost.
export type Money = string;

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  is_verified: boolean;
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  group: Group;
}

export interface Category extends CategoryRef {
  description: string | null;
  product_count: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  pet_type: PetType;
  price: Money;
  compare_at_price: Money | null;
  stock: number;
  in_stock: boolean;
  image_url: string | null;
  is_featured: boolean;
  category: CategoryRef;
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface ProductDetail extends Product {
  related: Product[];
}

export interface PublicSettings {
  shop_name: string;
  whatsapp_number: string;
  currency: string;
}

export interface CartLine {
  product_id: string;
  slug: string;
  name: string;
  image_url: string | null;
  pet_type: PetType;
  unit_price: Money;
  stock: number;
  requested: number;
  quantity: number;
  line_total: Money;
  status: "ok" | "reduced" | "out_of_stock" | "unavailable";
}

export interface CartValidation {
  lines: CartLine[];
  subtotal: Money;
  ok: boolean;
}

export interface OrderItem {
  product_id: string | null;
  product_name: string;
  unit_price: Money;
  quantity: number;
}

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  subtotal: Money;
  customer_name: string;
  phone: string;
  address: string;
  area: string;
  note: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface AdminOrder extends Order {
  customer_email: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export interface CheckoutResult {
  order: Order;
  whatsapp_url: string | null;
  whatsapp_message: string;
}

export interface AdminCategory extends Category {
  sort_order: number;
  is_active: boolean;
}

export interface AdminProduct extends Product {
  is_active: boolean;
  image_public_id: string | null;
  created_at: string;
}

export interface Dashboard {
  by_status: Record<OrderStatus, number>;
  revenue_30d: Money;
  product_count: number;
  daily: { date: string; orders: number; revenue: Money }[];
  low_stock: AdminProduct[];
  latest_orders: AdminOrder[];
}

export interface AuditEntry {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export interface UploadSignature {
  cloud_name: string;
  api_key: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowed_formats: string;
  max_bytes: number;
}

from __future__ import annotations

import argparse
import csv
import hashlib
import os
import random
import re
from collections import OrderedDict
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_batch


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RAW_DIR = Path(r"C:\Users\yusuf\OneDrive\Desktop\temiz dataset")
SCHEMA_FILE = PROJECT_ROOT / "backend" / "src" / "main" / "resources" / "db" / "datapulse_schema.sql"

PASSWORD_PLACEHOLDER = "{bcrypt}$2a$10$DatapulseSeedUsersDisabled0000000000000000000000000"
TRY_RATES = {
    "TRY": Decimal("1"),
    "INR": Decimal("0.39"),
    "PKR": Decimal("0.13"),
    "GBP": Decimal("40"),
    "USD": Decimal("32"),
}


def clean_text(value: object, default: str = "") -> str:
    if value is None:
        return default
    text = str(value).strip()
    if text in {"", "\\N", "nan", "NaN", "None", "null"}:
        return default
    return re.sub(r"\s+", " ", text)


def to_decimal(value: object, default: Decimal = Decimal("0")) -> Decimal:
    text = clean_text(value).replace(",", "").replace("₹", "").replace("$", "").replace("£", "")
    if not text:
        return default
    try:
        return Decimal(text)
    except InvalidOperation:
        return default


def to_int(value: object, default: int = 0) -> int:
    try:
        return int(float(clean_text(value)))
    except (TypeError, ValueError):
        return default


def parse_date(value: object) -> datetime:
    parsed = parse_date_optional(value)
    return parsed or datetime(2024, 1, 1)


def parse_date_optional(value: object) -> datetime | None:
    text = clean_text(value)
    for fmt in ("%m/%d/%Y %H:%M", "%m/%d/%Y", "%m-%d-%y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            pass
    return None


def stable_id(prefix: str, value: object, max_len: int = 120) -> str:
    raw = clean_text(value, "unknown")
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", raw).strip("_")
    if not safe:
        safe = hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]
    result = f"{prefix}_{safe}"
    return result[:max_len]


def category_name(value: object) -> str:
    text = clean_text(value, "General")
    first = text.split("|")[0].strip()
    first = first.replace("&", " & ")
    first = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", first)
    return clean_text(first, "General").title()


def status_from_source(value: object) -> str:
    text = clean_text(value).lower()
    if any(word in text for word in ("cancel", "refund", "return")):
        return "CANCELLED"
    if any(word in text for word in ("delivered", "complete", "shipped")):
        return "DELIVERED"
    if any(word in text for word in ("pending", "hold", "processing")):
        return "PROCESSING"
    return "PAID"


def sentiment_from_rating(rating: Decimal) -> str:
    if rating >= Decimal("4"):
        return "POSITIVE"
    if rating >= Decimal("3"):
        return "NEUTRAL"
    return "NEGATIVE"


class LoaderState:
    def __init__(self) -> None:
        self.categories: OrderedDict[str, int | None] = OrderedDict()
        self.stores: OrderedDict[str, int | None] = OrderedDict()
        self.users: OrderedDict[str, int | None] = OrderedDict()
        self.products: OrderedDict[str, dict] = OrderedDict()
        self.orders: OrderedDict[str, dict] = OrderedDict()
        self.order_items: list[dict] = []
        self.shipments: list[dict] = []
        self.reviews: OrderedDict[str, dict] = OrderedDict()
        self.customer_profiles: OrderedDict[str, dict] = OrderedDict()

    def add_category(self, name: str) -> str:
        name = category_name(name)
        self.categories.setdefault(name, None)
        return name

    def add_store(self, name: str) -> str:
        name = clean_text(name, "DataPulse Main Store")[:160]
        self.stores.setdefault(name, None)
        return name

    def add_user(self, external_id: str, first_name: str = "Customer", last_name: str | None = None) -> str:
        external_id = clean_text(external_id, "guest")
        key = stable_id("cust", external_id, 90)
        if key not in self.users:
            self.users[key] = None
        if key not in self.customer_profiles:
            self.customer_profiles[key] = {
                "external_customer_id": external_id,
                "first_name": first_name[:80],
                "last_name": (last_name or external_id[-6:] or "User")[:80],
            }
        return key

    def add_product(
        self,
        product_id: str,
        name: str,
        sku: str,
        category: str,
        store: str,
        price: Decimal,
        cost_price: Decimal | None = None,
        stock_quantity: int = 100,
        importance: str = "medium",
        image_url: str = "",
    ) -> str:
        category = self.add_category(category)
        store = self.add_store(store)
        product_id = product_id[:255]
        if product_id not in self.products:
            self.products[product_id] = {
                "product_id": product_id,
                "product_name": clean_text(name, "Unnamed Product")[:900],
                "sku": clean_text(sku, product_id)[:160],
                "category": category,
                "store": store,
                "discounted_price": price,
                "actual_price": price,
                "cost_price": cost_price or (price * Decimal("0.65")),
                "stock_quantity": stock_quantity,
                "importance": importance,
                "about_product": f"{category} product imported from project datasets.",
                "img_link": image_url,
                "product_link": "",
            }
        return product_id

    def add_order(
        self,
        order_number: str,
        user_key: str,
        store: str,
        status: str,
        order_date: datetime,
        payment_method: str,
        sales_channel: str,
        fulfillment: str,
        original_currency: str,
    ) -> str:
        order_number = order_number[:160]
        store = self.add_store(store)
        if order_number not in self.orders:
            self.orders[order_number] = {
                "order_number": order_number,
                "user_key": user_key,
                "store": store,
                "status": status,
                "grand_total": Decimal("0"),
                "original_total": Decimal("0"),
                "original_currency": original_currency[:12],
                "payment_method": clean_text(payment_method, "card")[:80],
                "sales_channel": clean_text(sales_channel, "online")[:120],
                "fulfillment": clean_text(fulfillment, "standard")[:120],
                "order_date": order_date,
            }
        return order_number

    def add_order_item(self, order_number: str, product_id: str, quantity: int, unit_price: Decimal, discount: Decimal = Decimal("0")) -> None:
        quantity = max(quantity, 1)
        line_total = unit_price * quantity
        self.order_items.append({
            "order_number": order_number,
            "product_id": product_id,
            "quantity": quantity,
            "unit_price": unit_price,
            "discount_offered": discount,
            "line_total": line_total,
        })
        self.orders[order_number]["grand_total"] += line_total
        self.orders[order_number]["original_total"] += line_total


def iter_rows(path: Path, delimiter: str = ",", limit: int | None = None):
    with path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle, delimiter=delimiter)
        for idx, row in enumerate(reader):
            if limit is not None and idx >= limit:
                break
            yield row


def read_customer_behavior(state: LoaderState, raw_dir: Path) -> None:
    path = raw_dir / "E-commerce Customer Behavior - Sheet1.csv"
    for row in iter_rows(path):
        external_id = clean_text(row.get("Customer ID"))
        user_key = state.add_user(external_id, "Customer", external_id)
        state.customer_profiles[user_key].update({
            "external_customer_id": external_id,
            "gender": clean_text(row.get("Gender")),
            "age": to_int(row.get("Age")),
            "city": clean_text(row.get("City")),
            "membership_type": clean_text(row.get("Membership Type")),
            "total_spend": to_decimal(row.get("Total Spend")),
            "items_purchased": to_int(row.get("Items Purchased")),
            "avg_rating": to_decimal(row.get("Average Rating")),
            "discount_applied": clean_text(row.get("Discount Applied")).lower() == "true",
            "satisfaction_level": clean_text(row.get("Satisfaction Level")),
            "days_since_last_purchase": to_int(row.get("Days Since Last Purchase")),
        })


def read_online_retail(state: LoaderState, raw_dir: Path, limit: int) -> None:
    path = raw_dir / "data.csv"
    for row in iter_rows(path, limit=limit):
        customer_id = clean_text(row.get("CustomerID"))
        if not customer_id:
            continue
        user_key = state.add_user(customer_id)
        price = to_decimal(row.get("UnitPrice"))
        quantity = to_int(row.get("Quantity"), 1)
        if price <= 0 or quantity <= 0:
            continue
        product_id = state.add_product(
            stable_id("retail", row.get("StockCode")),
            row.get("Description"),
            row.get("StockCode"),
            "Retail",
            "UCI Retail Store",
            price * TRY_RATES["GBP"],
        )
        order_no = state.add_order(
            stable_id("retail_order", row.get("InvoiceNo")),
            user_key,
            "UCI Retail Store",
            "PAID",
            parse_date(row.get("InvoiceDate")),
            "card",
            clean_text(row.get("Country"), "Online Retail"),
            "warehouse",
            "GBP",
        )
        state.add_order_item(order_no, product_id, quantity, price * TRY_RATES["GBP"])


def read_pakistan_orders(state: LoaderState, raw_dir: Path, limit: int) -> None:
    path = raw_dir / "Pakistan Largest Ecommerce Dataset.csv"
    for row in iter_rows(path, limit=limit):
        customer_id = clean_text(row.get("Customer ID"))
        sku = clean_text(row.get("sku"))
        if not customer_id or not sku:
            continue
        price = to_decimal(row.get("price")) * TRY_RATES["PKR"]
        quantity = to_int(row.get("qty_ordered"), 1)
        if price <= 0 or quantity <= 0:
            continue
        user_key = state.add_user(customer_id)
        category = row.get("category_name_1")
        product_id = state.add_product(
            stable_id("pk", sku),
            sku,
            sku,
            category,
            "Pakistan Ecommerce Store",
            price,
        )
        order_no = state.add_order(
            stable_id("pk_order", row.get("increment_id")),
            user_key,
            "Pakistan Ecommerce Store",
            status_from_source(row.get("status")),
            parse_date(row.get("created_at")),
            row.get("payment_method"),
            "Pakistan Ecommerce",
            "standard",
            "PKR",
        )
        state.add_order_item(order_no, product_id, quantity, price, to_decimal(row.get("discount_amount")))


def read_amazon_sales(state: LoaderState, raw_dir: Path, limit: int) -> None:
    path = raw_dir / "Amazon Sale Report.csv"
    for row in iter_rows(path, limit=limit):
        sku = clean_text(row.get("SKU"))
        if not sku:
            continue
        price = to_decimal(row.get("Amount")) * TRY_RATES.get(clean_text(row.get("currency"), "INR"), TRY_RATES["INR"])
        quantity = to_int(row.get("Qty"), 1)
        if price <= 0:
            price = Decimal("249")
        user_key = state.add_user(clean_text(row.get("ship-postal-code"), row.get("Order ID")))
        product_id = state.add_product(
            stable_id("amazon", sku),
            f"{clean_text(row.get('Category'), 'Amazon')} {clean_text(row.get('Style'), sku)}",
            sku,
            row.get("Category"),
            "Amazon India Store",
            price,
        )
        order_no = state.add_order(
            stable_id("amazon_order", row.get("Order ID")),
            user_key,
            "Amazon India Store",
            status_from_source(row.get("Status")),
            parse_date(row.get("Date")),
            "marketplace",
            row.get("Sales Channel "),
            row.get("Fulfilment"),
            clean_text(row.get("currency"), "INR"),
        )
        state.add_order_item(order_no, product_id, quantity, price)


def read_reviews(state: LoaderState, raw_dir: Path, limit: int) -> None:
    path = raw_dir / "amazon_reviews_us_Electronics_v1_00.tsv"
    for row in iter_rows(path, delimiter="\t", limit=limit):
        review_id = clean_text(row.get("review_id"))
        product_source_id = clean_text(row.get("product_id"))
        review_date = parse_date_optional(row.get("review_date"))
        if not review_id or not product_source_id or not review_date:
            continue
        rating = to_decimal(row.get("star_rating"))
        if rating < Decimal("1") or rating > Decimal("5"):
            continue
        title = clean_text(row.get("review_headline"))
        body = clean_text(row.get("review_body"))
        if not body or len(title) > 500:
            continue
        user_key = state.add_user(row.get("customer_id"))
        product_id = state.add_product(
            stable_id("review", product_source_id),
            row.get("product_title"),
            product_source_id,
            row.get("product_category"),
            "Amazon Reviews Store",
            Decimal("399"),
        )
        state.reviews[review_id[:180]] = {
            "review_id": review_id[:180],
            "user_key": user_key,
            "external_customer_id": clean_text(row.get("customer_id"))[:120],
            "product_id": product_id,
            "product_title": clean_text(row.get("product_title"))[:1200],
            "product_category": category_name(row.get("product_category")),
            "star_rating": rating,
            "review_title": title[:500],
            "review_content": body[:4000],
            "helpful_votes": to_int(row.get("helpful_votes")),
            "total_votes": to_int(row.get("total_votes")),
            "sentiment": sentiment_from_rating(rating),
            "created_at": review_date,
        }


def attach_shipments(state: LoaderState, raw_dir: Path, limit: int) -> None:
    path = raw_dir / "Train.csv"
    order_numbers = list(state.orders.keys())
    if not order_numbers:
        return
    for idx, row in enumerate(iter_rows(path, limit=limit)):
        order_number = order_numbers[idx % len(order_numbers)]
        order_date = state.orders[order_number]["order_date"]
        reached = clean_text(row.get("Reached.on.Time_Y.N")) == "1"
        state.shipments.append({
            "order_number": order_number,
            "warehouse_block": clean_text(row.get("Warehouse_block")),
            "mode_of_shipment": clean_text(row.get("Mode_of_Shipment")),
            "ship_service_level": "Expedited" if clean_text(row.get("Mode_of_Shipment")).lower() == "flight" else "Standard",
            "tracking_number": f"DP{idx + 1:09d}",
            "status": "DELIVERED" if reached else random.choice(["PROCESSING", "IN_TRANSIT", "SHIPPED"]),
            "estimated_delivery": order_date + timedelta(days=random.randint(2, 8)),
            "shipped_at": order_date + timedelta(days=random.randint(1, 3)),
            "product_importance": clean_text(row.get("Product_importance"), "medium"),
            "discount_offered": to_decimal(row.get("Discount_offered")),
            "reached_on_time": reached,
        })


def connect():
    return psycopg2.connect(
        dbname=os.getenv("DB_NAME", "amazon_db"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASS", "12345"),
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=os.getenv("DB_PORT", "5432"),
    )


def execute_schema(conn) -> None:
    with SCHEMA_FILE.open("r", encoding="utf-8") as handle:
        sql = handle.read()
    with conn.cursor() as cur:
        cur.execute(sql)


def reset_tables(conn) -> None:
    with conn.cursor() as cur:
        cur.execute("DELETE FROM reviews")
        cur.execute("DELETE FROM shipments")
        cur.execute("DELETE FROM order_items")
        cur.execute("DELETE FROM orders")
        cur.execute("DELETE FROM customer_profiles")
        cur.execute("UPDATE products SET category_id = NULL, store_id = NULL WHERE category_id IS NOT NULL OR store_id IS NOT NULL")
        cur.execute("DELETE FROM products WHERE product_id LIKE 'retail_%' OR product_id LIKE 'pk_%' OR product_id LIKE 'amazon_%' OR product_id LIKE 'review_%'")
        cur.execute("DELETE FROM categories")
        cur.execute("DELETE FROM stores")
        cur.execute("DELETE FROM users WHERE email LIKE '%@seed.datapulse.local'")


def load_to_db(conn, state: LoaderState) -> None:
    with conn.cursor() as cur:
        execute_batch(cur, """
            INSERT INTO categories(name) VALUES (%s)
            ON CONFLICT (name) DO NOTHING
        """, [(name,) for name in state.categories.keys()], page_size=500)
        cur.execute("SELECT id, name FROM categories")
        state.categories.update({name: cid for cid, name in cur.fetchall() if name in state.categories})

        corporate_owner_id = ensure_seed_user(cur, "corporate@datapulse.com", "Corporate", "Owner", "CORPORATE")
        execute_batch(cur, """
            INSERT INTO stores(owner_id, name, status) VALUES (%s, %s, 'OPEN')
            ON CONFLICT (name) DO UPDATE SET owner_id = EXCLUDED.owner_id
        """, [(corporate_owner_id, name) for name in state.stores.keys()], page_size=200)
        cur.execute("SELECT id, name FROM stores")
        state.stores.update({name: sid for sid, name in cur.fetchall() if name in state.stores})

        for key, profile in state.customer_profiles.items():
            ensure_seed_user(cur, f"{key}@seed.datapulse.local", profile.get("first_name", "Customer"), profile.get("last_name", key[-6:]), "INDIVIDUAL")
        cur.execute("SELECT id, email FROM users WHERE email LIKE %s", ("%@seed.datapulse.local",))
        email_to_id = {email: uid for uid, email in cur.fetchall()}
        for key in state.users.keys():
            state.users[key] = email_to_id.get(f"{key}@seed.datapulse.local")

        cur.execute("DELETE FROM products WHERE product_id LIKE 'retail_%' OR product_id LIKE 'pk_%' OR product_id LIKE 'amazon_%' OR product_id LIKE 'review_%'")

        product_rows = []
        for product in state.products.values():
            product_rows.append((
                product["product_id"],
                product["product_name"],
                product["category"],
                product["discounted_price"],
                product["actual_price"],
                product["about_product"],
                product["img_link"],
                product["product_link"],
                product["sku"],
                state.stores.get(product["store"]),
                state.categories.get(product["category"]),
                product["cost_price"],
                product["stock_quantity"],
                product["importance"],
            ))
        execute_batch(cur, """
            INSERT INTO products(
                product_id, product_name, category, discounted_price, actual_price,
                about_product, img_link, product_link, sku, store_id, category_id,
                cost_price, stock_quantity, importance
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, product_rows, page_size=500)

        profile_rows = []
        for key, profile in state.customer_profiles.items():
            user_id = state.users.get(key)
            if not user_id:
                continue
            profile_rows.append((
                user_id,
                profile.get("external_customer_id"),
                profile.get("gender"),
                profile.get("age"),
                profile.get("city"),
                profile.get("membership_type"),
                profile.get("total_spend"),
                profile.get("items_purchased"),
                profile.get("avg_rating"),
                profile.get("discount_applied"),
                profile.get("satisfaction_level"),
                profile.get("days_since_last_purchase"),
            ))
        execute_batch(cur, """
            INSERT INTO customer_profiles(
                user_id, external_customer_id, gender, age, city, membership_type,
                total_spend, items_purchased, avg_rating, discount_applied,
                satisfaction_level, days_since_last_purchase
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (user_id) DO UPDATE SET
                external_customer_id = EXCLUDED.external_customer_id,
                gender = EXCLUDED.gender,
                age = EXCLUDED.age,
                city = EXCLUDED.city,
                membership_type = EXCLUDED.membership_type,
                total_spend = EXCLUDED.total_spend,
                items_purchased = EXCLUDED.items_purchased,
                avg_rating = EXCLUDED.avg_rating,
                discount_applied = EXCLUDED.discount_applied,
                satisfaction_level = EXCLUDED.satisfaction_level,
                days_since_last_purchase = EXCLUDED.days_since_last_purchase
        """, profile_rows, page_size=500)

        order_rows = []
        for order in state.orders.values():
            user_id = state.users.get(order["user_key"]) or corporate_owner_id
            order_rows.append((
                order["order_number"],
                user_id,
                state.stores.get(order["store"]),
                order["status"],
                order["grand_total"],
                order["original_total"],
                order["original_currency"],
                order["payment_method"],
                order["sales_channel"],
                order["fulfillment"],
                order["order_date"],
            ))
        execute_batch(cur, """
            INSERT INTO orders(
                order_number, user_id, store_id, status, grand_total, original_total,
                original_currency, payment_method, sales_channel, fulfillment, order_date
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (order_number) DO UPDATE SET
                status = EXCLUDED.status,
                grand_total = EXCLUDED.grand_total,
                original_total = EXCLUDED.original_total,
                payment_method = EXCLUDED.payment_method,
                sales_channel = EXCLUDED.sales_channel,
                fulfillment = EXCLUDED.fulfillment,
                order_date = EXCLUDED.order_date
        """, order_rows, page_size=500)

        demo_user_id = find_demo_individual_user(cur)
        if demo_user_id:
            cur.execute("""
                UPDATE orders
                SET user_id = %s,
                    customer_hidden = FALSE
                WHERE id IN (
                    SELECT id
                    FROM orders
                    ORDER BY order_date DESC, id DESC
                    LIMIT 40
                )
            """, (demo_user_id,))

        cur.execute("SELECT id, order_number FROM orders")
        order_ids = {order_number: oid for oid, order_number in cur.fetchall()}

        item_rows = [
            (
                order_ids.get(item["order_number"]),
                item["product_id"],
                item["quantity"],
                item["unit_price"],
                item["discount_offered"],
                item["line_total"],
            )
            for item in state.order_items
            if order_ids.get(item["order_number"])
        ]
        execute_batch(cur, """
            INSERT INTO order_items(order_id, product_id, quantity, unit_price, discount_offered, line_total)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, item_rows, page_size=1000)

        shipment_rows = [
            (
                order_ids.get(shipment["order_number"]),
                shipment["warehouse_block"],
                shipment["mode_of_shipment"],
                shipment["ship_service_level"],
                shipment["tracking_number"],
                shipment["status"],
                shipment["estimated_delivery"],
                shipment["shipped_at"],
                shipment["product_importance"],
                shipment["discount_offered"],
                shipment["reached_on_time"],
            )
            for shipment in state.shipments
            if order_ids.get(shipment["order_number"])
        ]
        execute_batch(cur, """
            INSERT INTO shipments(
                order_id, warehouse_block, mode_of_shipment, ship_service_level,
                tracking_number, status, estimated_delivery, shipped_at,
                product_importance, discount_offered, reached_on_time
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (order_id) DO UPDATE SET
                status = EXCLUDED.status,
                estimated_delivery = EXCLUDED.estimated_delivery,
                shipped_at = EXCLUDED.shipped_at
        """, shipment_rows, page_size=500)

        review_rows = []
        for review in state.reviews.values():
            review_rows.append((
                review["review_id"],
                state.users.get(review["user_key"]),
                review["external_customer_id"],
                review["product_id"],
                review["product_title"],
                review["product_category"],
                review["star_rating"],
                review["review_title"],
                review["review_content"],
                review["helpful_votes"],
                review["total_votes"],
                review["sentiment"],
                review["created_at"],
            ))
        execute_batch(cur, """
            INSERT INTO reviews(
                review_id, user_id, external_customer_id, product_id, product_title,
                product_category, star_rating, review_title, review_content,
                helpful_votes, total_votes, sentiment, created_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (review_id) DO UPDATE SET
                star_rating = EXCLUDED.star_rating,
                review_title = EXCLUDED.review_title,
                review_content = EXCLUDED.review_content,
                helpful_votes = EXCLUDED.helpful_votes,
                total_votes = EXCLUDED.total_votes,
                sentiment = EXCLUDED.sentiment
        """, review_rows, page_size=1000)


def ensure_seed_user(cur, email: str, first_name: str, last_name: str, role: str) -> int:
    cur.execute("SELECT id FROM users WHERE email = %s", (email,))
    row = cur.fetchone()
    if row:
        return row[0]
    cur.execute("""
        INSERT INTO users(email, password, first_name, last_name, role, created_at)
        VALUES (%s, %s, %s, %s, %s, CURRENT_TIMESTAMP)
        RETURNING id
    """, (email, PASSWORD_PLACEHOLDER, first_name, last_name, role))
    return cur.fetchone()[0]


def find_demo_individual_user(cur) -> int | None:
    preferred_email = os.getenv("DEMO_USER_EMAIL", "user@datapulse.com")
    cur.execute("SELECT id, role FROM users WHERE email = %s", (preferred_email,))
    row = cur.fetchone()
    if row:
        user_id, role = row
        if role != "INDIVIDUAL":
            cur.execute("UPDATE users SET role = 'INDIVIDUAL' WHERE id = %s", (user_id,))
        return user_id

    cur.execute("""
        INSERT INTO users(email, password, first_name, last_name, role, created_at)
        VALUES (%s, %s, 'Demo', 'Customer', 'INDIVIDUAL', CURRENT_TIMESTAMP)
        RETURNING id
    """, (preferred_email, PASSWORD_PLACEHOLDER))
    return cur.fetchone()[0]


def build_state(args) -> LoaderState:
    state = LoaderState()
    read_customer_behavior(state, args.raw_dir)
    read_online_retail(state, args.raw_dir, args.online_limit)
    read_pakistan_orders(state, args.raw_dir, args.pakistan_limit)
    read_amazon_sales(state, args.raw_dir, args.amazon_limit)
    read_reviews(state, args.raw_dir, args.review_limit)
    attach_shipments(state, args.raw_dir, args.shipping_limit)
    return state


def print_summary(state: LoaderState) -> None:
    print("ETL summary")
    print(f"  categories: {len(state.categories):,}")
    print(f"  stores: {len(state.stores):,}")
    print(f"  users: {len(state.users):,}")
    print(f"  customer_profiles: {len(state.customer_profiles):,}")
    print(f"  products: {len(state.products):,}")
    print(f"  orders: {len(state.orders):,}")
    print(f"  order_items: {len(state.order_items):,}")
    print(f"  shipments: {len(state.shipments):,}")
    print(f"  reviews: {len(state.reviews):,}")


def parse_args():
    parser = argparse.ArgumentParser(description="Load the CSE 214 e-commerce datasets into DataPulse.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--online-limit", type=int, default=8000)
    parser.add_argument("--pakistan-limit", type=int, default=8000)
    parser.add_argument("--amazon-limit", type=int, default=5000)
    parser.add_argument("--review-limit", type=int, default=12000)
    parser.add_argument("--shipping-limit", type=int, default=8000)
    parser.add_argument("--reset", action="store_true", help="Clear DataPulse ETL rows before loading.")
    parser.add_argument("--apply", action="store_true", help="Write to the database.")
    parser.add_argument("--dry-run", action="store_true", help="Only read files and print summary.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    state = build_state(args)
    print_summary(state)

    if args.dry_run or not args.apply:
        print("Dry run complete. Pass --apply to write to PostgreSQL.")
        return

    conn = connect()
    try:
        execute_schema(conn)
        if args.reset:
            reset_tables(conn)
        load_to_db(conn, state)
        conn.commit()
        print("ETL load complete.")
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()

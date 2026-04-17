CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    first_name VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL,
    created_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(180) NOT NULL UNIQUE,
    parent_id BIGINT REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS stores (
    id BIGSERIAL PRIMARY KEY,
    owner_id BIGINT REFERENCES users(id),
    name VARCHAR(180) NOT NULL UNIQUE,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_profiles (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    external_customer_id VARCHAR(120) UNIQUE,
    gender VARCHAR(30),
    age INTEGER,
    city VARCHAR(120),
    membership_type VARCHAR(80),
    total_spend NUMERIC(14, 2),
    items_purchased INTEGER,
    avg_rating NUMERIC(4, 2),
    discount_applied BOOLEAN,
    satisfaction_level VARCHAR(80),
    days_since_last_purchase INTEGER
);

CREATE TABLE IF NOT EXISTS products (
    id BIGSERIAL PRIMARY KEY,
    product_id VARCHAR(255),
    product_name TEXT,
    category VARCHAR(255),
    discounted_price DOUBLE PRECISION DEFAULT 0,
    actual_price DOUBLE PRECISION DEFAULT 0,
    discount_percentage NUMERIC,
    rating NUMERIC,
    rating_count BIGINT,
    about_product TEXT,
    user_id VARCHAR(255),
    user_name VARCHAR(255),
    review_id VARCHAR(255),
    review_title TEXT,
    review_content TEXT,
    img_link VARCHAR(1200),
    product_link VARCHAR(1200),
    created_at TIMESTAMP
);

ALTER TABLE products ADD COLUMN IF NOT EXISTS sku VARCHAR(160);
ALTER TABLE products ADD COLUMN IF NOT EXISTS store_id BIGINT REFERENCES stores(id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES categories(id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price NUMERIC(14, 2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS importance VARCHAR(30);

CREATE TABLE IF NOT EXISTS orders (
    id BIGSERIAL PRIMARY KEY,
    order_number VARCHAR(160) NOT NULL UNIQUE,
    user_id BIGINT NOT NULL REFERENCES users(id),
    store_id BIGINT REFERENCES stores(id),
    status VARCHAR(60) NOT NULL,
    grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    original_total NUMERIC(14, 2),
    original_currency VARCHAR(12) DEFAULT 'TRY',
    payment_method VARCHAR(80),
    sales_channel VARCHAR(120),
    fulfillment VARCHAR(120),
    order_date TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    customer_hidden BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS order_items (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id VARCHAR(255),
    product_name TEXT,
    product_category VARCHAR(255),
    image_url VARCHAR(1200),
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount_offered NUMERIC(8, 2),
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
);

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_name TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_category VARCHAR(255);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS image_url VARCHAR(1200);

CREATE TABLE IF NOT EXISTS shipments (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
    warehouse_block VARCHAR(20),
    mode_of_shipment VARCHAR(80),
    ship_service_level VARCHAR(80),
    tracking_number VARCHAR(120) UNIQUE,
    status VARCHAR(60) NOT NULL,
    estimated_delivery TIMESTAMP,
    shipped_at TIMESTAMP,
    product_importance VARCHAR(40),
    discount_offered NUMERIC(8, 2),
    reached_on_time BOOLEAN,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reviews (
    review_id VARCHAR(180) PRIMARY KEY,
    user_id BIGINT REFERENCES users(id),
    external_customer_id VARCHAR(120),
    product_id VARCHAR(255),
    product_title TEXT,
    product_category VARCHAR(180),
    star_rating NUMERIC(4, 2) NOT NULL,
    review_title TEXT,
    review_content TEXT,
    helpful_votes INTEGER DEFAULT 0,
    total_votes INTEGER DEFAULT 0,
    sentiment VARCHAR(40),
    created_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_shipments_order ON shipments(order_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments(status);

CREATE TABLE IF NOT EXISTS ai_chat_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(180) NOT NULL DEFAULT 'New chat',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_chat_messages (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    metadata_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_sessions_user ON ai_chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_session ON ai_chat_messages(session_id);

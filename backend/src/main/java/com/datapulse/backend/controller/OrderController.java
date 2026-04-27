package com.datapulse.backend.controller;

import com.datapulse.backend.entity.User;
import jakarta.annotation.PostConstruct;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final JdbcTemplate jdbcTemplate;

    public OrderController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    void ensureSchema() {
        // orders table
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS orders (
                    id                BIGSERIAL PRIMARY KEY,
                    order_number      VARCHAR(64)    NOT NULL UNIQUE,
                    user_id           BIGINT         NOT NULL,
                    status            VARCHAR(32)    NOT NULL DEFAULT 'PAID',
                    grand_total       NUMERIC(12,2)  NOT NULL DEFAULT 0,
                    original_total    NUMERIC(12,2),
                    original_currency VARCHAR(10),
                    payment_method    VARCHAR(64),
                    sales_channel     VARCHAR(64),
                    fulfillment       VARCHAR(64),
                    order_date        TIMESTAMP      NOT NULL DEFAULT NOW(),
                    customer_hidden   BOOLEAN        NOT NULL DEFAULT FALSE
                )
                """);
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS original_total    NUMERIC(12,2)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS original_currency VARCHAR(10)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method    VARCHAR(64)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS sales_channel     VARCHAR(64)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment       VARCHAR(64)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_hidden   BOOLEAN NOT NULL DEFAULT FALSE");
        // Müşteri bilgileri (Checkout formunda zorunlu)
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS first_name VARCHAR(120)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS last_name  VARCHAR(120)");
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS address    TEXT");
        // Tenant izolasyonu (AI chatbot guardrail için zorunlu)
        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS store_id BIGINT");
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_orders_store_id ON orders(store_id)");

        // order_items table
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS order_items (
                    id           BIGSERIAL PRIMARY KEY,
                    order_id     BIGINT        NOT NULL,
                    product_id   VARCHAR(64),
                    product_name TEXT,
                    product_category VARCHAR(255),
                    image_url    VARCHAR(1200),
                    quantity     INT           NOT NULL DEFAULT 1,
                    unit_price   NUMERIC(12,2) NOT NULL DEFAULT 0,
                    line_total   NUMERIC(12,2) NOT NULL DEFAULT 0
                )
                """);
        jdbcTemplate.execute("ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_name     TEXT");
        jdbcTemplate.execute("ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_category VARCHAR(255)");
        jdbcTemplate.execute("ALTER TABLE order_items ADD COLUMN IF NOT EXISTS image_url        VARCHAR(1200)");

        // shipments table
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS shipments (
                    id                BIGSERIAL PRIMARY KEY,
                    order_id          BIGINT       NOT NULL,
                    mode_of_shipment  VARCHAR(64),
                    ship_service_level VARCHAR(64),
                    tracking_number   VARCHAR(128),
                    status            VARCHAR(32)  NOT NULL DEFAULT 'PROCESSING',
                    estimated_delivery TIMESTAMP,
                    reached_on_time   BOOLEAN
                )
                """);
    }

    @GetMapping
    public List<Map<String, Object>> getOrders(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        if (user.getRole().name().equals("ADMIN")) {
            return jdbcTemplate.queryForList("""
                    SELECT
                        o.id,
                        o.order_number AS order_id,
                        CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
                        o.order_date,
                        o.grand_total,
                        o.status,
                        COALESCE(s.status, 'NOT_CREATED') AS shipment_status,
                        COALESCE(s.tracking_number, '') AS tracking_number,
                        COUNT(oi.id) AS item_count,
                        STRING_AGG(COALESCE(p.product_name, oi.product_name, oi.product_id), ', ' ORDER BY oi.id) AS item_preview
                    FROM orders o
                    JOIN users u ON u.id = o.user_id
                    LEFT JOIN shipments s ON s.order_id = o.id
                    LEFT JOIN order_items oi ON oi.order_id = o.id
                    LEFT JOIN (
                        SELECT DISTINCT ON (product_id)
                            product_id, product_name, category, category_id, img_link
                        FROM products
                        WHERE product_id IS NOT NULL
                        ORDER BY product_id, id
                    ) p ON p.product_id = oi.product_id
                    GROUP BY o.id, u.first_name, u.last_name, s.status, s.tracking_number
                    ORDER BY o.order_date DESC, o.id DESC
                    LIMIT 200
                    """);
        }

        return jdbcTemplate.queryForList("""
                SELECT
                    o.id,
                    o.order_number AS order_id,
                    o.order_date,
                    o.grand_total,
                    o.status,
                    COALESCE(s.status, 'NOT_CREATED') AS shipment_status,
                    COALESCE(s.tracking_number, '') AS tracking_number,
                    COUNT(oi.id) AS item_count,
                    STRING_AGG(COALESCE(p.product_name, oi.product_name, oi.product_id), ', ' ORDER BY oi.id) AS item_preview
                FROM orders o
                LEFT JOIN shipments s ON s.order_id = o.id
                LEFT JOIN order_items oi ON oi.order_id = o.id
                LEFT JOIN (
                    SELECT DISTINCT ON (product_id)
                        product_id, product_name, category, category_id, img_link
                    FROM products
                    WHERE product_id IS NOT NULL
                    ORDER BY product_id, id
                ) p ON p.product_id = oi.product_id
                WHERE o.user_id = ?
                  AND o.customer_hidden = FALSE
                GROUP BY o.id, s.status, s.tracking_number
                ORDER BY o.order_date DESC, o.id DESC
                LIMIT 200
                """, user.getId());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getOrderDetail(@PathVariable Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        List<Map<String, Object>> orders = jdbcTemplate.queryForList("""
                SELECT
                    o.id,
                    o.order_number AS order_id,
                    o.order_date,
                    o.grand_total,
                    o.status,
                    o.payment_method,
                    o.sales_channel,
                    o.fulfillment,
                    o.first_name,
                    o.last_name,
                    o.address,
                    COALESCE(s.status, 'NOT_CREATED') AS shipment_status,
                    COALESCE(s.tracking_number, '') AS tracking_number,
                    s.estimated_delivery
                FROM orders o
                LEFT JOIN shipments s ON s.order_id = o.id
                WHERE o.id = ?
                  AND (? = TRUE OR o.user_id = ?)
                  AND (? = TRUE OR o.customer_hidden = FALSE)
                """, id, isAdmin(user), user.getId(), isAdmin(user));

        if (orders.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        List<Map<String, Object>> items = jdbcTemplate.queryForList("""
                SELECT
                    oi.id,
                    oi.product_id,
                    COALESCE(p.product_name, oi.product_name, oi.product_id, 'Product') AS product_name,
                    COALESCE(c.name, p.category, oi.product_category, 'Uncategorized') AS category,
                    COALESCE(p.img_link, oi.image_url, '') AS image_url,
                    oi.quantity,
                    oi.unit_price,
                    oi.line_total
                FROM order_items oi
                LEFT JOIN (
                    SELECT DISTINCT ON (product_id)
                        product_id, product_name, category, category_id, img_link
                    FROM products
                    WHERE product_id IS NOT NULL
                    ORDER BY product_id, id
                ) p ON p.product_id = oi.product_id
                LEFT JOIN categories c ON c.id = p.category_id
                WHERE oi.order_id = ?
                ORDER BY oi.id
                """, id);

        Map<String, Object> result = new java.util.LinkedHashMap<>(orders.get(0));
        result.put("items", items);
        return ResponseEntity.ok(result);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<Map<String, Object>> createOrder(@Valid @RequestBody CreateOrderRequest request, Authentication authentication) {
        try {
        User user = (User) authentication.getPrincipal();
        if (request.items() == null || request.items().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Order must contain at least one item"));
        }

        String firstName = safeTrim(request.firstName());
        String lastName = safeTrim(request.lastName());
        String address = safeTrim(request.address());
        if (firstName.isBlank() || lastName.isBlank() || address.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Ad, soyad ve açık adres alanları zorunludur."
            ));
        }

        BigDecimal subtotal = request.items().stream()
                .map(item -> money(item.price()).multiply(BigDecimal.valueOf(Math.max(item.quantity(), 1))))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal shipping = money(request.shippingCost());
        BigDecimal grandTotal = request.grandTotal() != null
                ? money(request.grandTotal())
                : subtotal.add(shipping);

        String orderNumber = "DP-" + LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        Long orderId = jdbcTemplate.queryForObject("""
                INSERT INTO orders(
                    order_number, user_id, status, grand_total, original_total,
                    original_currency, payment_method, sales_channel, fulfillment, order_date, customer_hidden,
                    first_name, last_name, address, store_id
                )
                VALUES (?, ?, 'PAID', ?, ?, 'TRY', ?, 'Web Checkout', 'DataPulse Fulfillment', ?, FALSE,
                        ?, ?, ?, ?)
                RETURNING id
                """,
                Long.class,
                orderNumber,
                user.getId(),
                grandTotal,
                subtotal,
                valueOrDefault(request.paymentMethod(), "Stripe Test"),
                Timestamp.valueOf(LocalDateTime.now()),
                firstName,
                lastName,
                address,
                user.getStoreId());

        for (CreateOrderItem item : request.items()) {
            int quantity = Math.max(item.quantity(), 1);
            BigDecimal unitPrice = money(item.price());
            jdbcTemplate.update("""
                    INSERT INTO order_items(
                        order_id, product_id, product_name, product_category, image_url,
                        quantity, unit_price, line_total
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    orderId,
                    valueOrNull(item.productId()),
                    valueOrDefault(item.name(), "Product"),
                    valueOrDefault(item.category(), "Uncategorized"),
                    valueOrDefault(item.image(), ""),
                    quantity,
                    unitPrice,
                    unitPrice.multiply(BigDecimal.valueOf(quantity)));
        }

        jdbcTemplate.update("""
                INSERT INTO shipments(
                    order_id, mode_of_shipment, ship_service_level, tracking_number,
                    status, estimated_delivery, reached_on_time
                )
                VALUES (?, 'Standard', 'Standard', ?, 'PROCESSING', ?, NULL)
                """,
                orderId,
                "TRK-" + orderNumber.replace("DP-", ""),
                Timestamp.valueOf(LocalDateTime.now().plusDays(4)));

        return ResponseEntity.ok(Map.of(
                "id", orderId,
                "order_id", orderNumber,
                "grand_total", grandTotal,
                "status", "PAID",
                "shipment_status", "PROCESSING"
        ));
        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> hideOrderFromCustomer(@PathVariable Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        int updated;
        if (isAdmin(user)) {
            updated = jdbcTemplate.update("DELETE FROM orders WHERE id = ?", id);
        } else {
            updated = jdbcTemplate.update("""
                    UPDATE orders
                    SET customer_hidden = TRUE
                    WHERE id = ?
                      AND user_id = ?
                    """, id, user.getId());
        }

        if (updated == 0) {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok(Map.of("message", "Order removed from history"));
    }

    private boolean isAdmin(User user) {
        return user.getRole().name().equals("ADMIN");
    }

    private BigDecimal money(Double value) {
        return value == null ? BigDecimal.ZERO : BigDecimal.valueOf(value).setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private String valueOrDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private String valueOrNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private String safeTrim(String value) {
        return value == null ? "" : value.trim();
    }

    public record CreateOrderRequest(
            List<CreateOrderItem> items,
            Double subtotal,
            Double shippingCost,
            Double grandTotal,
            String paymentMethod,
            String paymentIntentId,
            @NotBlank(message = "İsim zorunludur")
            @Size(max = 120, message = "İsim en fazla 120 karakter olabilir")
            String firstName,
            @NotBlank(message = "Soyisim zorunludur")
            @Size(max = 120, message = "Soyisim en fazla 120 karakter olabilir")
            String lastName,
            @NotBlank(message = "Açık adres zorunludur")
            @Size(min = 10, max = 1000, message = "Açık adres en az 10 karakter olmalıdır")
            String address
    ) {
    }

    public record CreateOrderItem(
            String productId,
            String name,
            Double price,
            String image,
            String category,
            int quantity
    ) {
    }
}

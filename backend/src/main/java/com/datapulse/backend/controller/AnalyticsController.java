package com.datapulse.backend.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class AnalyticsController {

    private final JdbcTemplate jdbcTemplate;

    public AnalyticsController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/api/test")
    public String test() {
        return "API calisiyor";
    }

    @GetMapping("/api/analytics/top-revenue-categories")
    public List<Map<String, Object>> topRevenueCategories() {
        String sql = """
                SELECT
                    COALESCE(c.name, NULLIF(TRIM(SPLIT_PART(p.category, '|', 1)), ''), 'Uncategorized') AS product_category_name_english,
                    ROUND(SUM(oi.line_total)::numeric, 2) AS total_revenue
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                LEFT JOIN products p ON p.product_id = oi.product_id
                LEFT JOIN categories c ON c.id = p.category_id
                WHERE o.status NOT IN ('CANCELLED', 'REFUNDED')
                GROUP BY COALESCE(c.name, NULLIF(TRIM(SPLIT_PART(p.category, '|', 1)), ''), 'Uncategorized')
                ORDER BY total_revenue DESC
                LIMIT 10
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/dashboard/total-orders")
    public Map<String, Object> getTotalOrders() {
        String sql = "SELECT COUNT(*) AS total_orders FROM orders";
        return jdbcTemplate.queryForMap(sql);
    }

    @GetMapping("/api/dashboard/total-revenue")
    public Map<String, Object> getTotalRevenue() {
        String sql = """
                SELECT ROUND(COALESCE(SUM(grand_total), 0)::numeric, 2) AS total_revenue
                FROM orders
                WHERE status NOT IN ('CANCELLED', 'REFUNDED')
                """;
        return jdbcTemplate.queryForMap(sql);
    }

    @GetMapping("/api/dashboard/total-customers")
    public Map<String, Object> getTotalCustomers() {
        String sql = "SELECT COUNT(*) AS total_customers FROM users WHERE role = 'INDIVIDUAL'";
        return jdbcTemplate.queryForMap(sql);
    }

    @GetMapping("/api/dashboard/conversion-rate")
    public Map<String, Object> getConversionRate() {
        String sql = """
                SELECT ROUND(
                    CASE WHEN COUNT(*) = 0 THEN 0
                         ELSE 100.0 * SUM(CASE WHEN status IN ('PAID', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED') THEN 1 ELSE 0 END) / COUNT(*)
                    END,
                    2
                ) AS conversion_rate
                FROM orders
                """;
        return jdbcTemplate.queryForMap(sql);
    }

    @GetMapping("/api/customers")
    public Map<String, Object> getCustomers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        int safeSize = Math.max(1, Math.min(size, 200));
        int offset = Math.max(page, 0) * safeSize;

        Long totalElements = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE role = 'INDIVIDUAL'",
                Long.class
        );
        long total = totalElements == null ? 0 : totalElements;

        // Ağır JOIN'leri tek seferde yapmak yerine önce sayfayı kullanıcıdan daralt,
        // sonra yalnızca seçilen kullanıcılar için istatistik hesapla.  Bu kalıp
        // binlerce satırda da 100ms altında dönüyor.
        String sql = """
                WITH page_users AS (
                    SELECT id, first_name, last_name
                    FROM users
                    WHERE role = 'INDIVIDUAL'
                    ORDER BY id DESC
                    LIMIT ? OFFSET ?
                )
                SELECT
                    COALESCE(cp.external_customer_id, pu.id::text) AS customer_id,
                    CONCAT(pu.first_name, ' ', pu.last_name)        AS customer_name,
                    COALESCE(stats.review_count, 0)                 AS review_count,
                    ROUND(COALESCE(stats.avg_rating, cp.avg_rating, 0)::numeric, 1) AS avg_rating,
                    ROUND(COALESCE(stats.total_spent, cp.total_spend, 0)::numeric, 2) AS total_spent
                FROM page_users pu
                LEFT JOIN customer_profiles cp ON cp.user_id = pu.id
                LEFT JOIN LATERAL (
                    SELECT
                        (SELECT COUNT(*) FROM reviews r WHERE r.user_id = pu.id) AS review_count,
                        (SELECT AVG(r.star_rating) FROM reviews r WHERE r.user_id = pu.id) AS avg_rating,
                        (SELECT COALESCE(SUM(o.grand_total), 0) FROM orders o
                         WHERE o.user_id = pu.id
                           AND o.status NOT IN ('CANCELLED', 'REFUNDED')) AS total_spent
                ) stats ON TRUE
                ORDER BY total_spent DESC NULLS LAST, review_count DESC
                """;
        List<Map<String, Object>> content = jdbcTemplate.queryForList(sql, safeSize, offset);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("content", content);
        result.put("page", page);
        result.put("size", safeSize);
        result.put("totalElements", total);
        result.put("totalPages", (total + safeSize - 1) / safeSize);
        return result;
    }

    @GetMapping("/api/categories")
    public List<Map<String, Object>> getCategories() {
        String sql = """
                SELECT name AS category_name
                FROM categories
                ORDER BY name
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/shipments")
    public List<Map<String, Object>> getShipments() {
        String sql = """
                SELECT
                    s.tracking_number AS shipment_id,
                    COALESCE(p.product_name, 'Order ' || o.order_number) AS product_name,
                    CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
                    ROUND(o.grand_total::numeric, 2) AS amount,
                    COALESCE(c.name, p.category, 'Uncategorized') AS category,
                    s.status AS status
                FROM shipments s
                JOIN orders o ON o.id = s.order_id
                JOIN users u ON u.id = o.user_id
                LEFT JOIN order_items oi ON oi.id = (
                    SELECT MIN(oi2.id) FROM order_items oi2 WHERE oi2.order_id = o.id
                )
                LEFT JOIN products p ON p.product_id = oi.product_id
                LEFT JOIN categories c ON c.id = p.category_id
                ORDER BY s.created_at DESC, s.id DESC
                LIMIT 100
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/reviews")
    public List<Map<String, Object>> getReviews() {
        String sql = """
                SELECT
                    r.review_id AS review_id,
                    COALESCE(p.product_name, r.product_title, 'Unknown Product') AS product_name,
                    COALESCE(CONCAT(u.first_name, ' ', u.last_name), 'Customer ' || r.external_customer_id, 'Anonymous') AS reviewer_name,
                    r.review_title AS review_title,
                    r.review_content AS review_content,
                    r.star_rating AS rating,
                    COALESCE(c.name, r.product_category, p.category, 'Uncategorized') AS category
                FROM reviews r
                LEFT JOIN users u ON u.id = r.user_id
                LEFT JOIN products p ON p.product_id = r.product_id
                LEFT JOIN categories c ON c.id = p.category_id
                WHERE r.review_content IS NOT NULL
                  AND TRIM(r.review_content) <> ''
                ORDER BY r.created_at DESC NULLS LAST, r.review_id
                LIMIT 100
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/dashboard/recent-orders")
    public List<Map<String, Object>> getRecentOrders() {
        String sql = """
                SELECT
                    o.order_number AS order_id,
                    COALESCE(cp.external_customer_id, o.user_id::text) AS customer_id,
                    o.order_date AS order_purchase_timestamp,
                    ROUND(o.grand_total::numeric, 2) AS total_amount,
                    o.status AS order_status
                FROM orders o
                LEFT JOIN customer_profiles cp ON cp.user_id = o.user_id
                ORDER BY o.order_date DESC, o.id DESC
                LIMIT 5
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/analytics/order-status")
    public List<Map<String, Object>> getOrderStatusBreakdown() {
        String sql = """
                SELECT status, COUNT(*) AS total
                FROM orders
                GROUP BY status
                ORDER BY total DESC
                """;
        return jdbcTemplate.queryForList(sql);
    }

    @GetMapping("/api/analytics/revenue-trend")
    public List<Map<String, Object>> getRevenueTrend() {
        String sql = """
                SELECT
                    TO_CHAR(DATE_TRUNC('month', order_date), 'YYYY-MM') AS period,
                    ROUND(SUM(grand_total)::numeric, 2) AS revenue,
                    COUNT(*) AS orders
                FROM orders
                WHERE status NOT IN ('CANCELLED', 'REFUNDED')
                GROUP BY DATE_TRUNC('month', order_date)
                ORDER BY DATE_TRUNC('month', order_date)
                LIMIT 18
                """;
        return jdbcTemplate.queryForList(sql);
    }
}

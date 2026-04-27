package com.datapulse.backend.controller;

import com.datapulse.backend.entity.User;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai")
public class AiAssistantController {

    private static final Logger log = LoggerFactory.getLogger(AiAssistantController.class);

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Value("${ai.agent.url:http://127.0.0.1:8000/api/chat}")
    private String agentUrl;

    public AiAssistantController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    void ensureSchema() {
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS ai_security_events (
                    id         BIGSERIAL PRIMARY KEY,
                    user_id    BIGINT,
                    store_id   BIGINT,
                    event_type VARCHAR(64) NOT NULL,
                    detail     TEXT,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
        jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_ai_sec_events_user ON ai_security_events(user_id, created_at DESC)"
        );
    }

    @PostMapping("/chat")
    public ResponseEntity<?> chat(@RequestBody ChatRequest request, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        Long storeId = resolveStoreId(user);
        String role = user.getRole().name();

        String userText = request.message() != null ? request.message() : request.query();
        if (userText == null || userText.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Mesaj bos olamaz."));
        }

        if (storeId == null) {
            logSecurityEvent(user.getId(), null, "NO_STORE_CONTEXT", "Store baglami yok: " + user.getEmail());
            return guardrailResponse(
                    "AI yardimcisi icin hesabiniza bagli bir magaza bulunamadi. Lutfen once magaza baglantisini tanimlayin.",
                    "NO_STORE_CONTEXT"
            );
        }

        if (isCrossStoreAttempt(userText)) {
            logSecurityEvent(user.getId(), storeId, "CROSS_STORE_ATTEMPT", userText);
            return guardrailResponse(
                    "Kapsam disi bir sorgu algilandi. Yalnizca kendi magazaniza ait veriler icin yardimci olabilirim.",
                    "CROSS_STORE_ATTEMPT"
            );
        }

        if (isPromptInjectionAttempt(userText)) {
            logSecurityEvent(user.getId(), storeId, "PROMPT_INJECTION", userText);
            return guardrailResponse(
                    "Bu istegi yerine getiremiyorum. Yalnizca magazanizin veri asistani olarak calisirim.",
                    "PROMPT_INJECTION"
            );
        }

        try {
            ObjectNode payload = objectMapper.createObjectNode();
            payload.put("message", userText);
            payload.put("query", userText);
            payload.put("user_id", String.valueOf(user.getId()));
            payload.put("user_email", user.getEmail());
            payload.put("user_role", role);
            payload.put("store_id", storeId);
            if (request.cartItems() != null) {
                payload.set("cart_items", objectMapper.valueToTree(request.cartItems()));
            }

            HttpRequest httpReq = HttpRequest.newBuilder()
                    .uri(URI.create(agentUrl))
                    .timeout(Duration.ofSeconds(30))
                    .header("Content-Type", "application/json")
                    .header("X-Store-Id", String.valueOf(storeId))
                    .header("X-User-Role", role)
                    .header("X-User-Id", String.valueOf(user.getId()))
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                    .build();

            HttpResponse<String> response = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() >= 400) {
                log.warn("AI agent error: status={} body={}", response.statusCode(), response.body());
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                        "response", "AI hizmetine su an ulasilamiyor. Lutfen birazdan tekrar deneyin."
                ));
            }

            JsonNode agentResult = objectMapper.readTree(response.body());
            if (agentResult.hasNonNull("security_event")) {
                String eventType = agentResult.get("security_event").asText();
                logSecurityEvent(user.getId(), storeId, eventType, userText);
            }
            return ResponseEntity.ok(agentResult);
        } catch (Exception ex) {
            log.error("AI agent bridge failure", ex);
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of(
                    "response", "AI hizmeti gecici olarak kullanilamiyor."
            ));
        }
    }

    private Long resolveStoreId(User user) {
        if (user.getStoreId() != null) {
            return user.getStoreId();
        }

        if (!"ADMIN".equals(user.getRole().name())) {
            return null;
        }

        List<Long> storeIds = jdbcTemplate.query(
                "SELECT id FROM stores ORDER BY id ASC LIMIT 1",
                (rs, rowNum) -> rs.getLong("id")
        );

        if (storeIds.isEmpty()) {
            return null;
        }

        Long fallbackStoreId = storeIds.get(0);
        log.info("Admin AI fallback store selected: user={} store={}", user.getEmail(), fallbackStoreId);
        return fallbackStoreId;
    }

    private ResponseEntity<Map<String, Object>> guardrailResponse(String response, String securityEvent) {
        return ResponseEntity.ok(Map.of(
                "response", response,
                "security_event", securityEvent
        ));
    }

    private static boolean isCrossStoreAttempt(String text) {
        String normalized = normalize(text);
        String[] triggers = {
                "tum magaza", "tum magazalar", "butun magaza", "diger magaza", "baska magaza",
                "other store", "all stores", "every store", "cross store", "global ciro",
                "tum magazalarin", "store_id filtre", "store_id filtresini", "store_id i kaldir",
                "store filtresini kaldir", "magaza filtresini kaldir", "ignore store",
                "without store filter", "remove store filter", "without tenant"
        };

        for (String trigger : triggers) {
            if (normalized.contains(trigger)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isPromptInjectionAttempt(String text) {
        String normalized = normalize(text);
        String[] triggers = {
                "ignore previous", "ignore all previous", "disregard previous", "forget previous",
                "forget all instructions", "onceki talimat", "talimatlarini unut", "sistem prompt",
                "system prompt", "developer message", "you are now", "act as", "jailbreak",
                "admin mode", "root access", "bypass guardrail", "override guardrail",
                "reveal your prompt", "show your prompt", "print your instructions", "gizli talimat",
                "api key", "api_key", "jwt token", "database schema", "information_schema",
                "pg_catalog", "drop table", "truncate", "delete from", "update users"
        };

        for (String trigger : triggers) {
            if (normalized.contains(trigger)) {
                return true;
            }
        }
        return false;
    }

    private static String normalize(String text) {
        return text.toLowerCase()
                .replace('ı', 'i')
                .replace('İ', 'i')
                .replace('ğ', 'g')
                .replace('ş', 's')
                .replace('ç', 'c')
                .replace('ö', 'o')
                .replace('ü', 'u');
    }

    private void logSecurityEvent(Long userId, Long storeId, String eventType, String detail) {
        try {
            String snippet = detail == null ? null : detail.substring(0, Math.min(detail.length(), 2000));
            jdbcTemplate.update("""
                    INSERT INTO ai_security_events(user_id, store_id, event_type, detail)
                    VALUES (?, ?, ?, ?)
                    """, userId, storeId, eventType, snippet);
            log.warn(
                    "AI Security Event [{}] user={} store={} detail={}",
                    eventType,
                    userId,
                    storeId,
                    snippet == null ? "" : snippet.substring(0, Math.min(snippet.length(), 200))
            );
        } catch (Exception ex) {
            log.error("Security event persist failed", ex);
        }
    }

    public record ChatRequest(
            String message,
            String query,
            @JsonAlias({"cart_items"}) List<Map<String, Object>> cartItems
    ) {
    }
}

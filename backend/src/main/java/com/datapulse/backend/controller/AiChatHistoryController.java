package com.datapulse.backend.controller;

import com.datapulse.backend.entity.User;
import jakarta.annotation.PostConstruct;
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

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ai-chat")
public class AiChatHistoryController {

    private final JdbcTemplate jdbcTemplate;

    public AiChatHistoryController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    void ensureTables() {
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS ai_chat_sessions (
                    id BIGSERIAL PRIMARY KEY,
                    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    title VARCHAR(180) NOT NULL DEFAULT 'New chat',
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS ai_chat_messages (
                    id BIGSERIAL PRIMARY KEY,
                    session_id BIGINT NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
                    role VARCHAR(20) NOT NULL,
                    content TEXT NOT NULL,
                    metadata_json TEXT,
                    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_ai_chat_sessions_user ON ai_chat_sessions(user_id)");
        jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_session ON ai_chat_messages(session_id)");
    }

    @GetMapping("/sessions")
    public List<Map<String, Object>> getSessions(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        return jdbcTemplate.queryForList("""
                SELECT
                    s.id,
                    s.title,
                    s.created_at,
                    s.updated_at,
                    COUNT(m.id) AS message_count,
                    COALESCE((
                        SELECT m2.content
                        FROM ai_chat_messages m2
                        WHERE m2.session_id = s.id
                        ORDER BY m2.created_at DESC, m2.id DESC
                        LIMIT 1
                    ), '') AS last_message
                FROM ai_chat_sessions s
                LEFT JOIN ai_chat_messages m ON m.session_id = s.id
                WHERE s.user_id = ?
                GROUP BY s.id
                ORDER BY s.updated_at DESC, s.id DESC
                LIMIT 50
                """, user.getId());
    }

    @PostMapping("/sessions")
    public ResponseEntity<Map<String, Object>> createSession(
            @RequestBody CreateSessionRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        String title = titleOrDefault(request.title());
        Long id = jdbcTemplate.queryForObject("""
                INSERT INTO ai_chat_sessions(user_id, title)
                VALUES (?, ?)
                RETURNING id
                """, Long.class, user.getId(), title);

        return ResponseEntity.ok(Map.of("id", id, "title", title));
    }

    @GetMapping("/sessions/{id}/messages")
    public ResponseEntity<List<Map<String, Object>>> getMessages(@PathVariable Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        if (!ownsSession(id, user.getId())) {
            return ResponseEntity.notFound().build();
        }

        return ResponseEntity.ok(jdbcTemplate.queryForList("""
                SELECT id, role, content, metadata_json, created_at
                FROM ai_chat_messages
                WHERE session_id = ?
                ORDER BY created_at ASC, id ASC
                """, id));
    }

    @PostMapping("/sessions/{id}/messages")
    public ResponseEntity<Map<String, Object>> saveMessage(
            @PathVariable Long id,
            @RequestBody SaveMessageRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        if (!ownsSession(id, user.getId())) {
            return ResponseEntity.notFound().build();
        }

        String role = normalizeRole(request.role());
        String content = request.content() == null ? "" : request.content().trim();
        if (content.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Message content cannot be empty"));
        }

        Long messageId = jdbcTemplate.queryForObject("""
                INSERT INTO ai_chat_messages(session_id, role, content, metadata_json)
                VALUES (?, ?, ?, ?)
                RETURNING id
                """, Long.class, id, role, content, request.metadataJson());

        if ("USER".equals(role)) {
            jdbcTemplate.update("""
                    UPDATE ai_chat_sessions
                    SET updated_at = CURRENT_TIMESTAMP,
                        title = CASE WHEN title = 'New chat' THEN ? ELSE title END
                    WHERE id = ?
                    """, titleOrDefault(content), id);
        } else {
            jdbcTemplate.update("UPDATE ai_chat_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", id);
        }

        return ResponseEntity.ok(Map.of("id", messageId));
    }

    @DeleteMapping("/sessions/{id}")
    public ResponseEntity<Map<String, String>> deleteSession(@PathVariable Long id, Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        int deleted = jdbcTemplate.update("DELETE FROM ai_chat_sessions WHERE id = ? AND user_id = ?", id, user.getId());
        if (deleted == 0) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(Map.of("message", "Chat deleted"));
    }

    @DeleteMapping("/sessions")
    public ResponseEntity<Map<String, String>> deleteAllSessions(Authentication authentication) {
        User user = (User) authentication.getPrincipal();
        jdbcTemplate.update("DELETE FROM ai_chat_sessions WHERE user_id = ?", user.getId());
        return ResponseEntity.ok(Map.of("message", "Chat history cleared"));
    }

    private boolean ownsSession(Long sessionId, Long userId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM ai_chat_sessions WHERE id = ? AND user_id = ?",
                Integer.class,
                sessionId,
                userId
        );
        return count != null && count > 0;
    }

    private String normalizeRole(String role) {
        String normalized = role == null ? "USER" : role.trim().toUpperCase();
        return normalized.equals("AI") ? "AI" : "USER";
    }

    private String titleOrDefault(String value) {
        String title = value == null || value.isBlank() ? "New chat" : value.trim();
        return title.length() > 80 ? title.substring(0, 80) : title;
    }

    public record CreateSessionRequest(String title) {
    }

    public record SaveMessageRequest(String role, String content, String metadataJson) {
    }
}

# E-Commerce Analytics Platform - Claude Code Instructions

## Project Overview

CSE 214 Final Project: E-Commerce Analytics Platform with Multi-Agent Text2SQL AI Chatbot.  
Tech stack: Spring Boot (backend), Angular (frontend), MySQL/PostgreSQL (DB), LangGraph + Chainlit (AI).

**Current State:** Entity classes and repositories are created for both backend and frontend base structures. Everything below describes what needs to be built or completed on top of the existing foundation.

---

## 1. Project Structure

```
project-root/
├── backend/                    # Spring Boot application
│   ├── src/main/java/com/ecommerce/
│   │   ├── config/             # Security, CORS, Swagger config
│   │   ├── controller/         # REST controllers
│   │   ├── dto/                # Request/Response DTOs
│   │   ├── entity/             # JPA entities (DONE)
│   │   ├── repository/         # Spring Data JPA repos (DONE)
│   │   ├── service/            # Business logic services
│   │   ├── security/           # JWT, filters, auth
│   │   ├── exception/          # Global exception handling
│   │   └── util/               # Helpers, mappers
│   └── src/main/resources/
│       ├── application.yml
│       └── data/               # ETL scripts, seed data
├── frontend/                   # Angular application
│   └── src/app/
│       ├── core/               # Guards, interceptors, services
│       ├── shared/             # Shared components, pipes, directives
│       ├── features/
│       │   ├── auth/           # Login, register
│       │   ├── admin/          # Admin dashboard & pages
│       │   ├── corporate/      # Corporate dashboard & pages
│       │   ├── individual/     # Individual user pages
│       │   └── chatbot/        # AI assistant chat UI
│       └── models/             # TypeScript interfaces
├── ai-chatbot/                 # Python LangGraph service
│   ├── agents/                 # Agent definitions
│   ├── graph/                  # LangGraph state machine
│   ├── prompts/                # System prompts
│   ├── utils/                  # DB connector, helpers
│   └── app.py                  # Chainlit / FastAPI entry
└── docker-compose.yml
```

---

## 2. Database Schema & ETL

### 2.1 Core Tables

The schema must include these tables with proper foreign keys and indexes:

```sql
-- Users: role_type ENUM('ADMIN','CORPORATE','INDIVIDUAL')
USERS (id, email, password_hash, role_type, gender, first_name, last_name, created_at, updated_at)

STORES (id, owner_id FK→users, name, status ENUM('OPEN','CLOSED'), created_at)

CUSTOMER_PROFILES (id, user_id FK→users, age, city, membership_type, total_spend, items_purchased, avg_rating, discount_applied, satisfaction_level)

CATEGORIES (id, name, parent_id FK→categories)  -- self-referencing for hierarchy

PRODUCTS (id, store_id FK→stores, category_id FK→categories, sku, name, description, unit_price, cost_price, stock_quantity, importance, created_at)

ORDERS (id, user_id FK→users, store_id FK→stores, status, grand_total, payment_method, sales_channel, fulfillment, order_date, created_at)

ORDER_ITEMS (id, order_id FK→orders, product_id FK→products, quantity, unit_price, discount_offered)

SHIPMENTS (id, order_id FK→orders, warehouse_block, mode_of_shipment, ship_service_level, tracking_number, status, estimated_delivery, shipped_at)

REVIEWS (id, user_id FK→users, product_id FK→products, star_rating, review_text, helpful_votes, total_votes, sentiment, created_at)
```

### 2.2 ETL Requirements

Six Kaggle datasets need to be merged. Create ETL scripts (Python or SQL) that:

- Map source fields to target schema (see Data Integration Matrix in project PDF)
- Generate surrogate keys (UUIDs or auto-increment)
- Normalize dates to ISO 8601
- Normalize currency to USD
- Handle missing values and duplicates
- Populate seed data for all three user roles (at least 1 admin, 2 corporate, 10 individual users)

### 2.3 Indexes

```sql
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_orders_store ON orders(store_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);
CREATE INDEX idx_products_store ON products(store_id);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_reviews_product ON reviews(product_id);
CREATE INDEX idx_shipments_order ON shipments(order_id);
```

---

## 3. Backend (Spring Boot) — Remaining Work

### 3.1 Authentication & Security

- **JWT auth** with access + refresh tokens
- Spring Security config with role-based access (ADMIN, CORPORATE, INDIVIDUAL)
- Password hashing with BCrypt
- CORS configuration for Angular dev server (localhost:4200)
- Endpoints: `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/refresh`

### 3.2 DTOs

Create Request/Response DTOs for every entity. Never expose entities directly. Use MapStruct or manual mapping.

### 3.3 REST API Endpoints

Every controller must enforce role-based authorization via `@PreAuthorize`.

**Auth Controller:**
```
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/refresh
```

**User Controller (ADMIN only):**
```
GET    /api/users                  — list all users (paginated)
GET    /api/users/{id}             — get user detail
PUT    /api/users/{id}             — update user
DELETE /api/users/{id}             — soft delete / suspend
```

**Store Controller (ADMIN + CORPORATE):**
```
GET    /api/stores                 — list stores (admin: all, corporate: own)
POST   /api/stores                 — create store (corporate)
GET    /api/stores/{id}
PUT    /api/stores/{id}
PATCH  /api/stores/{id}/status     — open/close store (admin)
```

**Product Controller:**
```
GET    /api/products               — browse all (individual), manage own (corporate)
POST   /api/products               — corporate only
GET    /api/products/{id}
PUT    /api/products/{id}          — corporate only (own store)
DELETE /api/products/{id}          — corporate only
GET    /api/products/search?q=     — search with filters
```

**Order Controller:**
```
GET    /api/orders                 — role-scoped (own orders / store orders / all)
POST   /api/orders                 — individual places order
GET    /api/orders/{id}
PATCH  /api/orders/{id}/status     — update status (corporate/admin)
```

**Shipment Controller:**
```
GET    /api/shipments              — role-scoped
GET    /api/shipments/{id}
PATCH  /api/shipments/{id}/status
```

**Review Controller:**
```
GET    /api/reviews/product/{id}   — public
POST   /api/reviews                — individual only
GET    /api/reviews/store/{id}     — corporate sees own store reviews
```

**Analytics Controller:**
```
GET    /api/analytics/dashboard       — role-scoped KPI summary
GET    /api/analytics/sales           — sales data with date range
GET    /api/analytics/revenue         — revenue breakdown
GET    /api/analytics/customers       — customer segmentation (corporate/admin)
GET    /api/analytics/products        — product performance
GET    /api/analytics/spending        — personal spending (individual)
```

**Chat Controller:**
```
POST   /api/chat/ask               — forwards to AI service, returns answer + optional chart
```

### 3.4 Service Layer Rules

- All business logic lives in service classes, not controllers
- Use `@Transactional` for write operations
- Pagination: use `Pageable` and return `Page<DTO>`
- Filtering: accept query params, build dynamic queries with Specification or QueryDSL
- Validation: use `@Valid` + Jakarta validation annotations on DTOs

### 3.5 Exception Handling

Global `@RestControllerAdvice` with consistent error response format:

```json
{
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": ["email must not be blank"],
  "timestamp": "2026-04-13T10:00:00Z"
}
```

### 3.6 Swagger / OpenAPI

Add `springdoc-openapi-starter-webmvc-ui` dependency. Annotate controllers with `@Tag`, `@Operation`.

---

## 4. Frontend (Angular) — Remaining Work

### 4.1 Design System

The project mockups show a **dark theme dashboard** (see PDF pages 13-16 "DataPulse" design). Follow this aesthetic:

- **Dark background:** `#0f0f1a` to `#1a1a2e`
- **Cards/surfaces:** `#1e1e30` with subtle borders `#2a2a40`
- **Primary accent:** Purple `#7c3aed`
- **Success/positive:** Green `#10b981`
- **Warning:** Amber `#f59e0b`
- **Error/negative:** Red `#ef4444`
- **Text:** White `#ffffff` primary, `#94a3b8` secondary
- **Font:** Use a modern sans-serif (e.g., "Plus Jakarta Sans" or "DM Sans" from Google Fonts)

### 4.2 Core Module

- **AuthInterceptor**: Attach JWT to every request, handle 401 → redirect to login
- **AuthGuard**: Role-based route guard
- **AuthService**: Login, register, token management (store in memory or httpOnly cookie)
- **API Service**: Base HTTP service with error handling

### 4.3 Routing Structure

```typescript
const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  {
    path: 'admin', canActivate: [RoleGuard], data: { role: 'ADMIN' },
    loadChildren: () => import('./features/admin/admin.module')
  },
  {
    path: 'corporate', canActivate: [RoleGuard], data: { role: 'CORPORATE' },
    loadChildren: () => import('./features/corporate/corporate.module')
  },
  {
    path: 'shop', canActivate: [RoleGuard], data: { role: 'INDIVIDUAL' },
    loadChildren: () => import('./features/individual/individual.module')
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' }
];
```

### 4.4 Page Breakdown by Role

**Individual User Pages:**
- Product browsing (grid/list view, search, filter by category/price)
- Product detail page with reviews
- Shopping cart
- Checkout with payment method selection
- Order history with status tracking
- Personal spending analytics (charts)
- Profile settings
- AI Chatbot (access to own data only)

**Corporate User Pages:**
- Dashboard with KPIs (revenue, orders, customers, avg rating)
- Revenue overview chart (line chart, weekly/monthly)
- Product catalog management (CRUD table)
- Order management table with status filters
- Customer management with segmentation
- Shipment tracking table
- Review management
- Sales analytics page (bar charts, trends)
- AI Chatbot (access to own store data)

**Admin Pages:**
- Platform-wide dashboard with global KPIs
- User management (CRUD table with role filter)
- Store management (approve/open/close)
- Category management
- Cross-store comparison reports
- Audit logs
- AI Chatbot (full data access)

### 4.5 Data Visualization

Use **ngx-charts** or **Chart.js** via ng2-charts for:
- Line charts: revenue trends, order trends
- Bar charts: sales by category, top products
- Pie/donut charts: category distribution, order status breakdown
- KPI cards: total revenue, total orders, customer count, avg rating (with % change indicators)

### 4.6 Chat Interface Component

Build a chat UI similar to the mockup (PDF page 14):
- Message bubbles (user right-aligned purple, bot left-aligned dark)
- Typing indicator
- Inline chart rendering (bot can return Plotly/chart HTML)
- Suggested queries as clickable chips
- Status indicator ("Online - Ready to analyze")
- Input field with send button

Communication: `POST /api/chat/ask` with `{ message: string, conversationId?: string }`
Response: `{ answer: string, visualization?: string, sql?: string }`

---

## 5. AI Chatbot (LangGraph + Python)

### 5.1 Architecture

Multi-agent state machine with 5 agents:

1. **Guardrails Agent** — Filters input: greeting → welcome, out-of-scope → reject, in-scope → continue
2. **SQL Agent** — Converts natural language to SQL using schema context
3. **Error Agent** — Fixes failed SQL queries (max 3 retries)
4. **Analysis Agent** — Explains query results in natural language
5. **Visualization Agent** — Generates Plotly code when charts would be helpful

### 5.2 State Definition

```python
from typing import TypedDict, Optional

class AgentState(TypedDict):
    question: str
    sql_query: Optional[str]
    query_result: Optional[str]
    error: Optional[str]
    final_answer: Optional[str]
    visualization_code: Optional[str]
    is_in_scope: Optional[bool]
    iteration_count: int
    user_role: str          # ADMIN, CORPORATE, INDIVIDUAL
    user_id: int
    store_id: Optional[int] # for corporate users
```

### 5.3 Agent Flow (LangGraph)

```
User Input → guardrails_agent
  ├── greeting → respond & END
  ├── out_of_scope → reject & END
  └── in_scope → sql_agent → execute_query
                    ├── error → error_agent → re-execute (max 3)
                    └── success → analysis_agent → decide_visualization
                                    ├── needs_chart → viz_agent → END
                                    └── no_chart → END
```

### 5.4 Role-Based Data Scoping

The SQL Agent MUST inject WHERE clauses based on user role:
- **Individual:** `WHERE user_id = {current_user_id}`
- **Corporate:** `WHERE store_id = {current_store_id}`
- **Admin:** No restriction

Include this in the SQL Agent's system prompt along with the full database schema.

### 5.5 Integration with Spring Boot

Option A (recommended): Python FastAPI service on separate port, Spring Boot calls it via RestTemplate/WebClient.
Option B: Embed Python via ProcessBuilder (not recommended).

Spring Boot endpoint:
```java
@PostMapping("/api/chat/ask")
public ResponseEntity<ChatResponse> ask(@RequestBody ChatRequest request, Authentication auth) {
    // Extract user role and ID from auth
    // Forward to Python service: POST http://localhost:8000/chat
    // Return formatted response
}
```

### 5.6 Schema Context for SQL Agent

Provide the full CREATE TABLE DDL as context in the SQL Agent's system prompt so it knows exact column names, types, and relationships.

---

## 6. Docker Compose (Bonus)

```yaml
version: '3.8'
services:
  db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: root
      MYSQL_DATABASE: ecommerce
    ports: ["3306:3306"]

  backend:
    build: ./backend
    ports: ["8080:8080"]
    depends_on: [db]
    environment:
      SPRING_DATASOURCE_URL: jdbc:mysql://db:3306/ecommerce

  frontend:
    build: ./frontend
    ports: ["4200:80"]
    depends_on: [backend]

  ai-chatbot:
    build: ./ai-chatbot
    ports: ["8000:8000"]
    depends_on: [db]
    environment:
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      DB_HOST: db
```

---

## 7. Key Rules for Claude Code

1. **Never break existing code.** Read existing files before modifying.
2. **Respect the existing entity and repository structure.** Build on top of it.
3. **One feature at a time.** Don't try to build everything in a single prompt.
4. **Test after each change.** Run `mvn compile` / `ng build` to verify.
5. **Use DTOs everywhere.** Never expose JPA entities in API responses.
6. **Keep controllers thin.** Business logic goes in services.
7. **Paginate all list endpoints.** Use Spring's `Pageable`.
8. **Use lazy loading modules** in Angular for each role.
9. **Follow the dark theme design** from the mockups for all frontend pages.
10. **Commit frequently** with descriptive messages.

---

## 8. Suggested Build Order

### Phase 1: Database & ETL
- [ ] Finalize SQL schema with all constraints and indexes
- [ ] Write ETL scripts for the 6 Kaggle datasets
- [ ] Load seed data and verify integrity

### Phase 2: Backend Core
- [ ] JWT authentication (login, register, refresh)
- [ ] Spring Security config with role-based access
- [ ] Global exception handler
- [ ] DTOs and mappers for all entities
- [ ] Swagger/OpenAPI setup

### Phase 3: Backend APIs
- [ ] Auth endpoints
- [ ] User management (admin)
- [ ] Store management
- [ ] Product CRUD + search
- [ ] Order management + placement
- [ ] Shipment tracking
- [ ] Review CRUD
- [ ] Analytics endpoints (aggregation queries)

### Phase 4: Frontend Core
- [ ] Auth module (login/register pages)
- [ ] HTTP interceptor + auth guard
- [ ] Shared layout component (sidebar + topbar)
- [ ] Routing with lazy-loaded role modules

### Phase 5: Frontend Pages
- [ ] Individual: product browsing, cart, checkout, order history, spending dashboard
- [ ] Corporate: dashboard, product mgmt, order mgmt, customers, shipments, reviews, analytics
- [ ] Admin: platform dashboard, user mgmt, store mgmt, categories, audit logs

### Phase 6: AI Chatbot
- [ ] Set up Python project with LangGraph
- [ ] Implement all 5 agents
- [ ] Build LangGraph state machine with conditional routing
- [ ] Connect to database with role-based scoping
- [ ] Integrate with Spring Boot via REST
- [ ] Build Angular chat UI component

### Phase 7: Polish & Bonus
- [ ] Docker Compose
- [ ] WebSocket notifications (bonus)
- [ ] CI/CD pipeline (bonus)
- [ ] Technical report (10-15 pages)
- [ ] Presentation prep

---

## 9. Grading Weights (Reminder)

| Area | Weight |
|------|--------|
| Database Design & ETL | 20% |
| Backend (Spring Boot) | 25% |
| Frontend (Angular) | 20% |
| AI Chatbot & Multi-Agent | 20% |
| Documentation & Presentation | 10% |
| Code Quality & Best Practices | 5% |
| **Bonus** (Docker, WebSocket, CI/CD) | up to 10% |

# Reliquary Tower

[![Backend CI](https://github.com/equintanilla20/reliquary-tower/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/equintanilla20/reliquary-tower/actions/workflows/backend-ci.yml)
[![Frontend CI](https://github.com/equintanilla20/reliquary-tower/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/equintanilla20/reliquary-tower/actions/workflows/frontend-ci.yml)
[![Production Release](https://github.com/equintanilla20/reliquary-tower/actions/workflows/release.yml/badge.svg)](https://github.com/equintanilla20/reliquary-tower/actions/workflows/release.yml)

A full-stack **Magic: The Gathering** deck builder and personal collection tracker — live at **[reliquary-tower.com](https://www.reliquary-tower.com)**.

Built as a production-deployed showcase of end-to-end software engineering: contract-first GraphQL API design, relational data modeling and migrations, streaming third-party ETL, automated multi-layer testing, and tag-driven CI/CD across Vercel and a hardened Linux VPS.

---

## Key Features

- **Public Deck Discovery & Unified Omnibar:** Browse public decks newest-first with format filters, or search across decks, builders, and cards (including Secret Lair / Universes Beyond reskins) from one debounced omnibar.
- **Format-Aware Deck Builder:** Build `COMMANDER`, `STANDARD`, and `CASUAL` decks with non-blocking rules validation (singleton/copy-limit exemptions, commander pairing rules, color identity checks), mana curve & color analytics, printing switcher, and public/private visibility.
- **Bulk Deck Import & Export:** Transactional parser supporting MTG Arena, Moxfield, and Archidekt list formats—including set codes, collector numbers, split/DFC cards, and Secret Lair `flavorName` reskins.
- **Collection Tracking & Deck Ownership:** Track foil and non-foil printings in a personal vault and compare owned cards against any deck's playable zones.
- **Auth & Personalized Profiles:** Stateless JWT auth with optional 30-day *Remember me*, password complexity rules, post-login destination preservation, and selectable Planeswalker / Legendary Creature card-art profile avatars.

---

## Architecture

```mermaid
flowchart TD
    User["Browser"] --> Vercel["Vercel (Next.js 16 / React 19)"]
    User -.->|Card Art CDN| Scryfall["Scryfall (API & CDN)"]
    Vercel -->|GraphQL over HTTPS| Caddy["Caddy Reverse Proxy (Auto-TLS)"]

    subgraph VPS["Hetzner Linux VPS (Docker Compose)"]
        direction LR
        Caddy --> API["Spring Boot 4 / Java 21 GraphQL API"]
        API -->|127.0.0.1| PG[("PostgreSQL 15 + Flyway")]
    end

    Scryfall -.->|Bulk Data API| ETL["Python Scryfall ETL"]
    ETL -.->|Bulk Sync| PG
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, `graphql-request`, Vercel Web Analytics |
| **Backend** | Java 21, Spring Boot 4.2, Spring for GraphQL (`@BatchMapping` DataLoaders), Spring Security OAuth2 Resource Server (HS256 JWT + BCrypt), Spring Data JPA & Specifications |
| **Database & ETL** | PostgreSQL 15, Flyway versioned migrations (`V1`–`V7`), JSONB card legalities, Python 3 streaming Scryfall bulk sync (`psycopg` `COPY` upsert) |
| **Testing** | JUnit 5, Mockito, Spring GraphQL Tester, Testcontainers (PostgreSQL), Vitest, React Testing Library, Playwright (Chromium E2E), Python `unittest` |
| **Infra & CI/CD** | Docker multi-stage builds, GHCR (`linux/amd64`), Hetzner VPS + Caddy auto-HTTPS, Vercel CLI prebuilt deploys, GitHub Actions, Discord release changelog webhook |

---

## Engineering Highlights

- **Contract-First GraphQL API:** [`schema.graphqls`](server/src/main/resources/graphql/schema.graphqls) and [`docs/API.md`](docs/API.md) stay locked in sync, enforced by automated schema-mapping tests (zero unmapped fields/arguments), consistent `extensions.classification` error codes, and DataLoader batching to eliminate N+1 queries.
- **Security & Defense in Depth:** Stateless HS256 JWTs, BCrypt password hashing, Bean Validation complexity constraints, method-level `@PreAuthorize` + owner enforcement (private decks return `NOT_FOUND` to non-owners), prod GraphiQL/introspection disabled, and PostgreSQL bound exclusively to `127.0.0.1` behind Caddy TLS.
- **Idempotent Streaming ETL:** [`scripts/sync_scryfall.py`](scripts/sync_scryfall.py) streams Scryfall bulk JSON into a staging table via PostgreSQL `COPY` and upserts on `scryfall_id`, normalizing multi-face cards, legalities, and reskin flavor names.
- **Multi-Layer Verification:** Every PR must pass backend tests (190+ JUnit/GraphQL tests), frontend unit/component tests (40+ Vitest tests), ESLint, Next.js production build, and Playwright Chromium E2E flows.
- **Tag-Driven Production Releases:** Pushing a semantic version tag (`v*.*.*`) runs full verification, builds and pushes a tagged Docker image to GHCR, rolls it out to the VPS with health-check verification, deploys the prebuilt frontend to Vercel, publishes a GitHub Release, and posts a concise changelog embed to Discord.

---

## Repository Layout

```text
├── frontend/                  # Next.js 16 App Router UI, Vitest specs, Playwright E2E
├── server/                    # Java 21 / Spring Boot 4 GraphQL API, Flyway migrations, JUnit/Testcontainers tests
├── scripts/                   # Scryfall bulk-data ETL & Discord release changelog notifier
├── deploy/                    # Production Caddyfile (auto-HTTPS reverse proxy)
├── docs/API.md                # Human-readable GraphQL API specification
├── docker-compose.yml         # Local development stack (PostgreSQL + backend)
├── docker-compose.prod.yml    # Production VPS stack (PostgreSQL + backend + Caddy)
└── .github/workflows/         # Backend CI, Frontend CI, and tag-triggered Production Release
```

---

## Local Development

### Prerequisites
- Docker & Docker Compose, Java 21 + Maven, Node.js 22+, Python 3.11+

### Run Locally
```bash
# 1. Start PostgreSQL + Spring Boot GraphQL API (http://localhost:8080/graphiql)
docker compose up -d

# 2. (Optional) Sync Scryfall card catalog into local Postgres
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python3 scripts/sync_scryfall.py --fetch

# 3. Start Next.js frontend (http://localhost:3000)
cd frontend && npm ci && npm run dev
```

### Verification Commands
```bash
# Backend unit, GraphQL slice & schema tests
mvn -f server/pom.xml test

# Frontend unit tests, lint, production build & Playwright E2E
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend run test:e2e

# Python ETL & release script unit tests
python3 -m unittest scripts/test_sync_scryfall.py scripts/test_notify_discord_release.py
```

---

## Documentation

- [API Specification](docs/API.md) — Endpoints, JWT auth & permissions matrix, error contract, operations reference, and examples.
- [GraphQL Schema](server/src/main/resources/graphql/schema.graphqls) — Machine-readable schema with inline descriptions.
- [Contributor Guidelines](AGENTS.md) — Contract-sync rules and verification workflow.

---

*© 2026 Ezekiel Quintanilla. Card data and images provided by [Scryfall](https://scryfall.com) (not affiliated with Scryfall LLC). Reliquary Tower is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.*

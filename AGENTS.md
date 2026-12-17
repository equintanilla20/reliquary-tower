# Reliquary Tower — Contributor & Agent Guidelines

## API Specification Contract (Required for Backend & Frontend Changes)

The GraphQL API contract is defined by two living documents that **must stay in sync** at all times:

1. [`server/src/main/resources/graphql/schema.graphqls`](server/src/main/resources/graphql/schema.graphqls) — Machine-readable GraphQL schema with `"""..."""` descriptions on all types, inputs, fields, queries, and mutations.
2. [`docs/API.md`](docs/API.md) — Human-readable API specification covering endpoints, JWT auth & permissions matrix, error classifications (`extensions.classification`), validation constraints, behavioral semantics, and frontend examples.

### Rules for Backend Changes (`server/`)
- Any PR that adds, changes, or removes a GraphQL type, field, input, query, mutation, `@PreAuthorize` rule, Bean Validation annotation, error classification, or behavioral edge case **must** update both `schema.graphqls` (including docstrings) and `docs/API.md` in the same PR.
- Keep `GraphQlSchemaMappingTest` (zero unmapped fields/arguments) and the full test suite passing before opening a PR.

### Rules for Frontend Changes (`frontend/`)
- Before creating or modifying GraphQL queries, mutations, TypeScript API types, authentication headers, or error handling, **read `docs/API.md` and `server/src/main/resources/graphql/schema.graphqls`**.
- Match exact operation names, argument types, nullability, and `extensions.classification` codes (`BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `INTERNAL_ERROR`).
- If a frontend task reveals a missing or undocumented API behavior, update the backend and documentation (`schema.graphqls` + `docs/API.md`) rather than relying on undocumented behavior.

## Quick Verification Commands
- Backend tests: `mvn -f server/pom.xml test`
- Scryfall sync script tests: `python3 -m unittest scripts/test_sync_scryfall.py`

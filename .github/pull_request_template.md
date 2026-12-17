## Summary
<!-- Briefly describe what changed and why. Reference the related issue (e.g. Closes #52). -->

## API & Documentation Checklist
- [ ] If backend GraphQL types, operations, auth rules, validation constraints, or error mappings changed: updated `server/src/main/resources/graphql/schema.graphqls` (including `"""..."""` docstrings) and `docs/API.md`.
- [ ] If frontend GraphQL queries, mutations, auth handling, or error handling changed: verified alignment with `docs/API.md` and `server/src/main/resources/graphql/schema.graphqls`.

## Testing
- [ ] Backend unit / `@GraphQlTest` / Testcontainers tests pass (`mvn -f server/pom.xml test`)
- [ ] Frontend build / lint checks pass (if applicable)

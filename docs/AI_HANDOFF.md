# Handoff prompt for the next AI developer
You are continuing **Shahar Hadash**, a Hebrew RTL inventory/equipment and IT workflow application. Start with README.md, ARCHITECTURE.md, RUN_AND_DEPLOY.md, and ENTRA_ID_PLAN.md. The supplied project is from Git commit 47753bf8fa8d9b280757e0e1757583f6067a4c30, published as version 127. All tracked files are included; setup.js contains deliberate non-matching placeholders instead of production setup/recovery hashes. Build output is reproducible. Original site must not be altered or deployed to without explicit authorization.

## First task
Work in an isolated local copy/staging. Run npm run build and node --test tests/*.test.mjs. Establish a separate test DB, initially using non-sensitive fixtures. Confirm actual tenant ID, intended hosting, approved data classification and group-to-app-role mapping through the organization admin; never ask for passwords or access tokens in chat. Implement single-tenant OIDC Authorization Code + PKCE using a suitable maintained library. App assignment and roles enforced by server. Replace the current password and token flows and refactor all digest-based account activity checks. Preserve existing features, Hebrew RTL UI and stable business IDs. Protect scheduler endpoint separately. Add auth/RBAC and migration tests, and report gaps.

## Constraints
- Keep production URL, its repository, DB, automations and existing deployment untouched until approved cutover.
- Do not use original .openai/hosting.json project_id to deploy staging.
- No production data/sessions/password digests/credential dumps in AI context, Git, preview or test DB.
- No tenant ID, credentials, D1 physical ID, or organization-specific approval was provided. Do not fabricate.
- Actual production DB is D1 with two tables and JSON payload; schema provided, row data not exported; arbitrary local Node hosting is not equivalent to D1.
- Do not call /round-notifications in production as a health check (can send notifications and write state).
- The separate legacy mission-mapping site is outside scope. Determine if any dependencies remain before disabling old routes.
- Current automation schedules and secrets do not automatically migrate. Re-enroll push subscriptions on new origin.
- Confirm acceptance against ENTRA_ID_PLAN.md, document any implementation deviations, secure staging, then obtain explicit cutover approval.

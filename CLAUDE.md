# Working on the MGRS Platform

Read `README.md` ("Rules for everyone") and the PRD in `docs/` before changing code.

- Requirement IDs (e.g. `ENG-06`) come from `docs/MGRS_Product_Requirements_v1.html`; reference them in commits.
- No `if (industry === …)`. Add general capabilities to `src/modules/playbook/schema.ts` instead.
- Tenant data only via `withWorkspace()`; add new tenant tables to `TENANT_TABLES` in `src/db/schema.ts`.
- After changing `src/db/schema.ts`: `npm run db:generate` then `npm run db:migrate`.
- Before finishing: `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` must pass.
- This Next.js version differs from older ones: check `node_modules/next/dist/docs/` (see AGENTS.md).

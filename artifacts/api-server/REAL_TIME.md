# Tempo real

## Installation and operations

- Run `node lib/db/migrate-real-time.mjs` for the reviewed additive migration on the configured shared external database. Never run a global schema diff/push against it.
- The idempotent migration creates only `rt_categories`, `rt_events`, `rt_entries`, their indexes, and the initial Contexto/Barra classifications. It does not create example events or mutate existing student data.
- The post-merge setup includes this migration. No startup-time DDL is performed.
- Run `pnpm --filter @workspace/api-server run test:real-time` for isolated-schema integration tests. These clone only empty user/session/enrollment structures and remove the test schema on completion.

## Data and permissions

The `/api/real-time` API requires an authenticated student, tutor or administrator. Students write their own observations, never another student's. Staff read student observations but cannot write them. Tutor access follows the existing enrollment policy (students with any enrollment), while administrators can consult any real student. Fixture accounts are omitted from staff selectors and denied as staff targets.

The shared catalog is independent of PA image tags. Staff manage categories and events; students see active events in active categories only. Deleting a referenced event deactivates it, and deleting a category containing events deactivates the category. No cascading deletion of student history.

Each observation records a server-captured event snapshot, including category name, answer kind, reminder, options, bounds and unit. Updating an observation changes only its answer; validation uses the historical snapshot. Updating the catalog never rewrites existing snapshots.

Events have optimistic versions. A form based on an outdated catalog must reselect the event before saving. Observations have revisions so simultaneous edits/deletes cannot silently overwrite another session's work. Creates use a caller-generated UUID, allowing safe retry without duplicate observations. Repeating an event with a new UUID creates a separate occurrence.

The calendar day is stored as PostgreSQL `date`. Timestamps are UTC instants; the UI presents São Paulo dates/times. Integer/decimal answers are strings at the API boundary, validated and normalized on the server; comma decimals with Brazilian grouping are supported. False, zero and empty are distinct. No market-data integration or automation.

## Browser verification

The fixture utility is not app-imported. Bundle it with esbuild using the same ESM require banner as the test runner, then call `seed /tmp/<private-manifest>.json` or `cleanup` with the same file. It creates only UUID-prefixed disposable accounts and catalog items. Credentials are written only to a private manifest, never stdout. Clean up after the single browser pass; never use a real account or reset a user's password for verification.

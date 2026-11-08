#!/bin/bash
set -e
pnpm install --frozen-lockfile
# Reviewed additive migrations only; never diff/push the shared database.
node lib/db/migrate-price-action.mjs
node lib/db/migrate-temporary-password.mjs
node lib/db/migrate-weekly-comparison.mjs
node lib/db/migrate-real-time.mjs

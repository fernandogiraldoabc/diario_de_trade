#!/bin/bash
set -e
pnpm install --frozen-lockfile
# PA only: no schema diff/push against the shared development/production DB.
node lib/db/migrate-price-action.mjs

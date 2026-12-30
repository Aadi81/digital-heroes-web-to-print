#!/usr/bin/env bash
# Rebuilds the LOCAL development database from the migrations. Never point this at production.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/build-seed.mjs
npx supabase db reset --local

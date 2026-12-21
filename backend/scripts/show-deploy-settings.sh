#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

echo "=== krikbuzz backend deploy command strings ==="
echo ""
echo "Render backend build command (from render.yaml):"
echo '  npm install && npm run build && npx prisma generate'
echo ""
echo "Render backend start command (from render.yaml):"
echo '  npx prisma migrate deploy && npx prisma db seed && npm start'
echo ""
echo "Current Prisma generator output path in schema.prisma:"
grep -n "output" "$SCRIPT_DIR/../prisma/schema.prisma" | head -5
echo ""
echo "Note: build uses npm install (not npm ci) because backend/package-lock.json is not committed."

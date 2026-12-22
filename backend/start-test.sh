#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/backend"

export DATABASE_URL="postgresql://dbuser:dbpass@db.qrxmqlnurmjiziydpgde.supabase.co:5432/dbname"

timeout 18 node dist/index.js 2>&1 &
NODE_PID=$!
sleep 5
curl -sS http://127.0.0.1:3000/api/health
echo
kill $NODE_PID 2>/dev/null || true

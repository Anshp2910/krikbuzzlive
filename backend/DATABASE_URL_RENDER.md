# DATABASE_URL fix (Render + Supabase)

Render is IPv4-only. Supabase direct connection `db.qrxmqlnurmjiziydpgde.supabase.co:5432` is IPv6-only on the free plan. That causes Prisma P1001: Can't reach database server.

Fix: use the Supabase shared pooler, transaction mode.

## Connection string to set on Render

```
postgresql://postgres.qrxmqlnurmjiziydpgde:ANSHPATEL%402910@aws-0-us-west-2.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require
```

## Validate your current string first

- In the string you pasted, username is `postgres`, not `postgres.qrxmqlnurmjiziydpgde`.
- On the shared pooler, the username must include the project ref after a dot: `postgres.qrxmqlnurmjiziydpgde`.
- Port must be `6543` for transaction mode, not `5432`.
- The host in the pasted string is the direct host `db.qrxmqlnurmjiziydpgde.supabase.co`. That host is IPv6-only on the free plan. Render is IPv4-only, so that host cannot be reached.

You must change all three: username, port, and host.

## Region used here

Supabase region: Oregon (US West) → `us-west-2`.
Pooler host used: `aws-0-us-west-2.pooler.supabase.com`.

If your dashboard shows `aws-1-us-west-2.pooler.supabase.com`, use that host instead.

## Notes

- Username must be `postgres.qrxmqlnurmjiziydpgde`, not `postgres`.
- Port must be `6543` for transaction mode.
- Keep `?pgbouncer=true` and `sslmode=require`.
- Start command on Render: `npx prisma migrate deploy && npx prisma db seed && npm start`

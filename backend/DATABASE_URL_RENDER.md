# DATABASE_URL fix (Render + Supabase)

Render is IPv4-only. Supabase direct connection `db.phkkxrfrrcuatknucajl.supabase.co:5432` is IPv6-only on the free plan. That causes Prisma P1001: Can't reach database server.

Fix: use the Supabase shared pooler, transaction mode.

## Connection string to set on Render

```
postgresql://postgres.phkkxrfrrcuatknucajl:ANSHPATEL%402910@aws-0-us-west-2.pooler.supabase.com:6543/postgres?pgbouncer=true&sslmode=require
```

### Also try the direct host on port 5432

If the pooler string above is rejected by Supabase, try this direct string instead:

```
postgresql://postgres:ANSHPATEL%402910@db.phkkxrfrrcuatknucajl.supabase.co:5432/postgres?sslmode=require
```

The direct host uses username `postgres`, not `postgres.phkkxrfrrcuatknucajl`.

If Render still shows `P1001: Can't reach database server at db.phkkxrfrrcuatknucajl.supabase.co:5432`, that usually means the direct host is not reachable from Render. On the free Supabase plan, the direct host is IPv6-only. Render is IPv4-only. In that case, the direct string will fail even if the password is correct. The working option is the shared pooler string above.

## If this string gives `tenant/user ... not found`

Use the Supabase direct connection host with port `5432` and `sslmode=require`. On the free plan, the direct host is IPv6-only, but Render needs IPv4. If you do not have the IPv4 add-on, the direct host will still fail from Render.

If your Supabase project has the IPv4 add-on, the working string is:

```
postgresql://postgres:ANSHPATEL%402910@db.phkkxrfrrcuatknucajl.supabase.co:5432/postgres?sslmode=require
```

## Validate your current string first

- In the string you pasted, username is `postgres`, not `postgres.phkkxrfrrcuatknucajl`.
- On the shared pooler, the username must include the project ref after a dot: `postgres.phkkxrfrrcuatknucajl`.
- Port must be `6543` for transaction mode, not `5432`.
- The host in the pasted string is the direct host `db.phkkxrfrrcuatknucajl.supabase.co`. That host is IPv6-only on the free plan. Render is IPv4-only, so that host cannot be reached.

You must change all three: username, port, and host.

## Region used here

Supabase region: Oregon (US West) → `us-west-2`.
Pooler host used: `aws-0-us-west-2.pooler.supabase.com`.

If your dashboard shows `aws-1-us-west-2.pooler.supabase.com`, use that host instead.

## Notes

- Username must be `postgres.phkkxrfrrcuatknucajl`, not `postgres`.
- Port must be `6543` for transaction mode.
- Keep `?pgbouncer=true` and `sslmode=require`.
- Start command on Render: `npx prisma migrate deploy && npx prisma db seed && npm start`

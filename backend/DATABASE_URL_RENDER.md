# Render environment variable

Set `DATABASE_URL` on the Render service to the MongoDB Atlas connection string.

```
mongodb+srv://anshp5388_db_user:Ansh2910@anshotms.4tb2fji.mongodb.net/?retryWrites=true&w=majority&appName=anshotms
```

Password `Ansh2910` is plain text in the connection string above.

## Render build command

```
npm install --omit=dev && npm run build
```

Do not include `npx prisma generate`.

## Render start command

```
node dist/index.js
```

Do not include `npx prisma migrate deploy && npx prisma db seed`.

## Degraded startup note

If `DATABASE_URL` is accidentally set to a PostgreSQL URL (`postgresql://` or `postgres://`), the backend no longer hard-crashes at startup. It starts in a degraded in-memory mode and logs a warning. Fix `DATABASE_URL` and restart for MongoDB features to work.

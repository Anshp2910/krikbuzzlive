# Render environment variable

Set `DATABASE_URL` on the Render service to the MongoDB Atlas connection string.

```
mongodb+srv://anshp5388_db_user:ANSH%402910@anshotms.4tb2fji.mongodb.net/ANSHOTMS?retryWrites=true&w=majority&appName=anshotms
```

Password `ANSH@2910` is percent-encoded as `ANSH%402910`.

## Render build command

```
npm install && npm run build
```

Do not include `npx prisma generate`.

## Render start command

```
npm start
```

Do not include `npx prisma migrate deploy && npx prisma db seed`.

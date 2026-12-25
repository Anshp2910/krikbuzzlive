export function validateDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;

  if (!url || typeof url !== 'string') {
    throw new Error(
      'Missing or invalid DATABASE_URL. It must be set and start with ' +
        "'mongodb://' or 'mongodb+srv://'.",
    );
  }

  if (!url.startsWith('mongodb://') && !url.startsWith('mongodb+srv://')) {
    const looksLikelyPostgres = url.startsWith('postgresql://') || url.startsWith('postgres://');
    if (looksLikelyPostgres) {
      console.warn(
        '[db] DATABASE_URL looks like a PostgreSQL URL but the app now uses MongoDB. ' +
          'If this is a legacy value, correct DATABASE_URL and restart. The server will ' +
          'still attempt startup; MongoDB will fail to connect until DATABASE_URL is fixed.',
      );
    } else {
      throw new Error(
        'Invalid DATABASE_URL protocol. Expected "mongodb://" or ' +
          `"mongodb+srv://", but got "${url}".`,
      );
    }
  }

  return url;
}

export function validateDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;

  if (!url || typeof url !== 'string') {
    throw new Error(
      'Missing or invalid DATABASE_URL. It must be set and start with ' +
        "'mongodb://' or 'mongodb+srv://'.",
    );
  }

  if (!url.startsWith('mongodb://') && !url.startsWith('mongodb+srv://')) {
    throw new Error(
      'Invalid DATABASE_URL protocol. Expected "mongodb://" or ' +
        `"mongodb+srv://", but got "${url}".`,
    );
  }

  return url;
}

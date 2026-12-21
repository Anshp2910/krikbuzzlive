import { env } from '../config/env';

export function validateDatabaseUrl(): string {
  const url = env.DATABASE_URL;

  if (!url || typeof url !== 'string') {
    throw new Error(
      'Missing or invalid DATABASE_URL. It must be set and start with ' +
        "'postgresql://' or 'postgres://'.",
    );
  }

  if (!url.startsWith('postgresql://') && !url.startsWith('postgres://')) {
    throw new Error(
      'Invalid DATABASE_URL protocol. Expected "postgresql://" or ' +
        `"postgres://", but got "${url}".`,
    );
  }

  return url;
}

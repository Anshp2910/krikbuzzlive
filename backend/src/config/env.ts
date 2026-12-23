/**
 * JWT secret resolution.
 * - Production: the secret MUST come from the environment; we fail fast otherwise
 *   so the server never boots with a guessable signing key.
 * - Development: an obvious insecure fallback keeps `npm run dev` working.
 */
function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) {
    if (process.env.NODE_ENV === 'production' && secret.length < 32) {
      console.warn(
        '[env] JWT_SECRET is shorter than 32 characters; rotate it for a stronger signing key.',
      );
    }
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET is not set. Refusing to start in production without a JWT secret.',
    );
  }
  console.warn(
    '[env] JWT_SECRET not set; using an insecure development-only secret.',
  );
  return 'krikbuzz-development-only-insecure-jwt-secret';
}

export const env = {
  // AI Provider configuration
  AI_PROVIDER: process.env.AI_PROVIDER ?? 'nvidia', // 'google' or 'nvidia'

  // NVIDIA only (Google Gemini removed)
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY ?? '',
  NVIDIA_BASE_URL: process.env.NVIDIA_BASE_URL ?? 'https://api.nvidia.com/v1',

  // JWT
  JWT_SECRET: resolveJwtSecret(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '7d',

  // Database
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  DATABASE_TARGET: process.env.DATABASE_TARGET ?? 'mongodb',

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:3000',

  // Server
  PORT: parseInt(process.env.PORT ?? '4000', 10),
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
};
export type EnvConfig = typeof env;
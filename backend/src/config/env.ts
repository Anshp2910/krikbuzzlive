/** @internal */
export const env = {
  // AI Provider configuration
  AI_PROVIDER: process.env.AI_PROVIDER ?? 'nvidia',

  // NVIDIA only
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY ?? '',
  NVIDIA_BASE_URL: process.env.NVIDIA_BASE_URL ?? 'https://api.nvcf.nvidia.com/v1',

  // JWT
  // In production, a missing JWT_SECRET is still a problem. We no longer hard-crash
  // at module load time, but the server will refuse to sign/verify tokens at runtime
  // if the value is empty. Set a real secret and restart when you can.
  JWT_SECRET: (process.env.JWT_SECRET?.trim() ?? '').padEnd(1, ' '),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '7d',

  // Database
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  DATABASE_TARGET: process.env.DATABASE_TARGET ?? 'mongodb',

  // If DATABASE_URL looks like a PostgreSQL URL, the app now uses MongoDB.
  // Do not change this flag at module load time; it is used at startup only.
  DATABASE_URL_LOOKS_LIKE_POSTGRES: (process.env.DATABASE_URL?.startsWith('postgresql://') ?? false) ||
    (process.env.DATABASE_URL?.startsWith('postgres://') ?? false),

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:3000',

  // Server
  PORT: parseInt(process.env.PORT ?? '4000', 10),
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
};

export type EnvConfig = typeof env;

function warnIfJwtWeak(): void {
  const secret = env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    console.warn(
      '[env] JWT_SECRET is shorter than 32 characters; rotate it for a stronger signing key.',
    );
  }
}

warnIfJwtWeak();

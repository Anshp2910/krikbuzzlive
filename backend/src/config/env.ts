import 'dotenv/config';

function requireEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalEnv(name: string, fallback?: string): string {
  return process.env[name] ?? fallback ?? '';
}

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  // DATABASE_URL is required so the backend fails fast with a clear message in
  // production rather than defaulting to a local, unreachable Postgres endpoint.
  DATABASE_URL: requireEnv('DATABASE_URL'),
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
  JWT_SECRET: requireEnv('JWT_SECRET', 'krikbuzz-dev-secret-change-in-production'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'https://krikbuzzlive.onrender.com',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? 'Qualitative response.',
  DATABASE_TARGET: process.env.DATABASE_TARGET ?? 'prosql',
};

export const env = {
  // AI Provider configuration
  AI_PROVIDER: process.env.AI_PROVIDER ?? 'nvidia', // 'google' or 'nvidia'

  // NVIDIA only (Google Gemini removed)
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY ?? '',
  NVIDIA_BASE_URL: process.env.NVIDIA_BASE_URL ?? 'https://api.nvidia.com/v1',

  // JWT
  JWT_SECRET: process.env.JWT_SECRET ?? 'e9ceecc7bebc26953677ca5582edc6d3aad34f251644e11e61aa2637b460cb9a',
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
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function prismaClientOptions(): ConstructorParameters<typeof PrismaClient>[0] {
  return {
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    datasources: process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'
      ? { db: { url: process.env.DATABASE_URL } }
      : undefined,
  };
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(prismaClientOptions());

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

import { PrismaClient } from '@prisma/client';
import path from 'path';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function prismaClientOptions(): ConstructorParameters<typeof PrismaClient>[0] {
  const options: ConstructorParameters<typeof PrismaClient>[0] = {
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  };

  // When the generator target is a project-local path, point Prisma at that
  // folder so the generated client and its engine binary are used directly.
  const generatedPath = path.resolve(__dirname, 'generated/prisma');
  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    options.datasources = options.datasources ?? {};
    options.datasources['db'] = {
      url: process.env.DATABASE_URL,
    };
  }

  return options;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient(prismaClientOptions());

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

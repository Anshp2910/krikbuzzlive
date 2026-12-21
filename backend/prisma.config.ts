import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: './prisma/schema.prisma',
  migrate: {
    prompt: 'Prompt',
  },
  seed: {
    command: 'tsx prisma/seed.ts',
  },
});

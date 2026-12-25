import { validateDatabaseUrl } from './db';

// validateDatabaseUrl() reads process.env.DATABASE_URL at call time. This test
// file deliberately avoids importing ../config/env so it does not trigger
// dotenv/config and does not require DATABASE_URL at module load time.

let passed = 0;
let failed = 0;

function setUrl(value: string | undefined): void {
  process.env.DATABASE_URL = value ?? '';
}

function restore(): void {
  delete process.env.DATABASE_URL;
}

function assertThrows(label: string, fn: () => void, expected: RegExp) {
  try {
    fn();
    console.error(`FAIL: ${label} — expected throw`);
    failed++;
  } catch (error) {
    if (error instanceof Error && expected.test(error.message)) {
      passed++;
    } else {
      console.error(`FAIL: ${label} — wrong message: ${(error as Error).message}`);
      failed++;
    }
  }
}

function assertEq(label: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    passed++;
  } else {
    console.error(`FAIL: ${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    failed++;
  }
}

setUrl(undefined);
assertThrows('missing DATABASE_URL', () => validateDatabaseUrl(), /Missing or invalid DATABASE_URL/);

setUrl('http://example.invalid/foo');
assertThrows('wrong protocol', () => validateDatabaseUrl(), /Invalid DATABASE_URL protocol/);

// The app is MongoDB-only; Postgres URLs must be rejected (this test file was
// originally written for the retired Prisma/Postgres stack).
setUrl('postgresql://user:pass@host:5432/db');
assertThrows('postgresql:// rejected', () => validateDatabaseUrl(), /Invalid DATABASE_URL protocol/);

setUrl('postgres://user:pass@host:5432/db');
assertThrows('postgres:// rejected', () => validateDatabaseUrl(), /Invalid DATABASE_URL protocol/);

setUrl('mongodb://user:pass@host:27017/db');
assertEq('mongodb:// accepted', validateDatabaseUrl(), 'mongodb://user:pass@host:27017/db');

setUrl('mongodb+srv://user:pass@host.mongodb.net/db');
assertEq('mongodb+srv:// accepted', validateDatabaseUrl(), 'mongodb+srv://user:pass@host.mongodb.net/db');

restore();

if (failed > 0) {
  console.error(`\n${passed} passed, ${failed} failed`);
  process.exit(1);
}

console.log(`\n${passed} passed`);

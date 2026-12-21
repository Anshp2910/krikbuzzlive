const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');

const testScript = resolve(process.cwd(), 'src/lib/db.test.ts');
const baseEnv = {
  PATH: process.env.PATH,
};

function run(description, envAdd) {
  const result = spawnSync(
    'node',
    ['--import', 'tsx', testScript],
    {
      env: { ...baseEnv, DATABASE_URL: envAdd ?? '' },
      timeout: 30_000,
    }
  );

  const stdout = result.stdout.toString().trim();
  const stderr = result.stderr.toString().trim();

  if (result.status === 0 && stdout.includes('passed')) {
    console.log(`PASS: ${description}`);
    if (stdout) console.error(stdout);
  } else {
    console.error(`FAIL: ${description}`);
    if (stdout) console.error(stdout);
    if (stderr) console.error(stderr);
    process.exit(1);
  }
}

run('missing DATABASE_URL throws', undefined);
run('wrong protocol throws', 'http://example.invalid/foo');
run('postgresql:// accepted', 'postgresql://user:pass@host:5432/db');
run('postgres:// accepted', 'postgres://user:pass@host:5432/db');

console.log('\nAll assertions passed');

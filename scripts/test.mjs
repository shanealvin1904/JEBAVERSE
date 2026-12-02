import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const assets = spawnSync(process.execPath, ['scripts/build-cinema.mjs'], { stdio: 'inherit' });
if (assets.status !== 0) process.exit(assets.status || 1);

// Integration tests have explicit commands because they write to a disposable running Worker.
const excluded = new Set(['api-smoke.mjs']);
const files = readdirSync('tests')
  .filter((name) => name.endsWith('.mjs') && !name.endsWith('-http.mjs') && !excluded.has(name))
  .sort();
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['tests/' + file], {
    stdio: 'inherit',
    timeout: 90000,
  });
  if (result.status !== 0) {
    failed++;
    console.error('FAIL: ' + file);
  }
}
console.log(`${files.length - failed}/${files.length} test files passed.`);
process.exitCode = failed ? 1 : 0;

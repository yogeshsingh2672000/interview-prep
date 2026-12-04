#!/usr/bin/env node
// `npm run dev`: builds the content JSON, keeps rebuilding it while content/ changes,
// and runs `next dev` alongside. The open page refreshes itself when the JSON changes.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');
const children = [];

function run(args) {
  // Spawn node directly (no shell), so paths with spaces work on Windows too.
  const child = spawn(process.execPath, args, { stdio: 'inherit' });
  children.push(child);
  child.on('exit', (code) => {
    for (const c of children) if (c !== child && !c.killed) c.kill();
    process.exit(code ?? 0);
  });
  return child;
}

// Build once first so Next starts with fresh JSON, then watch.
const first = spawn(process.execPath, ['scripts/build-content.mjs'], { stdio: 'inherit' });
first.on('exit', (code) => {
  if (code !== 0) process.exit(code ?? 1);
  run(['scripts/build-content.mjs', '--watch-only']);
  run([nextBin, 'dev', ...process.argv.slice(2)]);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const c of children) c.kill();
    process.exit(0);
  });
}

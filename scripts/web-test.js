#!/usr/bin/env node
/* eslint-disable no-console */

// The student site with teacher features switched ON, for testing them (the normal build has them off).
//   npm run build:web:test   builds into dist/
//   npm run deploy:test      builds, then publishes to GitHub Pages (your test copy)

const { spawnSync } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const command = process.argv[2];
const env = { ...process.env, EXPO_PUBLIC_TEACHER_FEATURES: 'on' };

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { cwd: rootDir, env, stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (command !== 'build' && command !== 'deploy') {
  console.error('Usage: node scripts/web-test.js <build|deploy>');
  process.exit(1);
}

// --clear: the build cache must not remember another build's settings.
run('npx', ['expo', 'export', '--platform', 'web', '--clear']);
run('node', ['scripts/fix-web-base-path.js']);
if (command === 'deploy') run('npx', ['gh-pages', '-d', 'dist', '--nojekyll']);

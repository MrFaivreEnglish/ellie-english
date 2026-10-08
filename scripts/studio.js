#!/usr/bin/env node
/* eslint-disable no-console */

// Runs or builds Ellie Studio, the teachers' web app, from the same repo as Ellie.
//   npm run studio        dev server on http://localhost:8083
//   npm run build:studio  static site in dist-studio/ (host it anywhere that serves static files)

const { spawnSync } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const outDir = 'dist-studio';
const command = process.argv[2];
const env = { ...process.env, EXPO_PUBLIC_APP_MODE: 'studio' };

const run = (cmd, args, extraEnv = {}) => {
  const result = spawnSync(cmd, args, {
    cwd: rootDir,
    env: { ...env, ...extraEnv },
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (command === 'start') {
  run('npx', ['expo', 'start', '--web', '--port', '8083', '--clear']);
} else if (command === 'build') {
  run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', outDir, '--clear']);
  run('node', ['scripts/fix-web-base-path.js'], { WEB_DIST_DIR: outDir });
} else {
  console.error('Usage: node scripts/studio.js <start|build>');
  process.exit(1);
}

#!/usr/bin/env node
/* eslint-disable no-console */

// Runs or builds Ellie Studio, the teachers' web app, from the same repo as Ellie.
//   npm run studio        dev server on http://localhost:8083
//   npm run build:studio  static site in dist-studio/ (host it anywhere that serves static files)
//   npm run build:studio:owner  the owner-only Studio in dist-studio-owner/ (no sign-up, no teacher pages)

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
} else if (command === 'build-owner') {
  const ownerOut = 'dist-studio-owner';
  run('npx', ['expo', 'export', '--platform', 'web', '--output-dir', ownerOut, '--clear'], { EXPO_PUBLIC_STUDIO_OWNER_ONLY: 'on' });
  run('node', ['scripts/fix-web-base-path.js'], { WEB_DIST_DIR: ownerOut });
} else if (command === 'start-owner') {
  run('npx', ['expo', 'start', '--web', '--port', '8083', '--clear'], { EXPO_PUBLIC_STUDIO_OWNER_ONLY: 'on' });
} else {
  console.error('Usage: node scripts/studio.js <start|build|start-owner|build-owner>');
  process.exit(1);
}

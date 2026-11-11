#!/usr/bin/env node
// npm run images:refresh   (npm run images:refresh -- --check only reports)
//
// Phones keep every lesson sheet they have downloaded and recognise it by its address only.
// So when a sheet is replaced in Supabase under the SAME name, phones keep showing the old
// one. This script asks Supabase for each sheet's fingerprint (ETag), and for every sheet that
// changed since the last run it adds "?v=<fingerprint>" to its address in the lesson files.
// A new address makes phones download the new sheet. Then ship it with npm run ota.
//
// It also reports sheets the app points at that are no longer in Supabase (renamed/deleted).
// Fingerprints are remembered in content/lessons/lessonImageVersions.json. On the first run
// it only records them, so it never re-sends every sheet to every phone at once.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCAN_DIRS = ['content', 'features'];
const STATE_FILE = path.join(ROOT, 'content', 'lessons', 'lessonImageVersions.json');
const HOST = 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/';
// Address of a sheet, plus the "?v=..." this script may have added before.
const URL_PATTERN = /(https:\/\/wretggbpaejzjdilemit\.supabase\.co\/storage\/v1\/object\/public\/lesson-images\/[^'"`\s?)]+)(\?v=[A-Za-z0-9]+)?/g;
const CONCURRENCY = 8;

const checkOnly = process.argv.includes('--check');

const listFiles = (dir) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else if (/\.(ts|tsx|js|json)$/.test(entry.name) && full !== STATE_FILE) out.push(full);
  }
  return out;
};

const readState = () => {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
};

const shortVersion = (etag) => etag.replace(/[^A-Za-z0-9]/g, '').slice(0, 10);

const fetchEtag = async (url) => {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    if (!response.ok) return { status: response.status, etag: null };
    return { status: response.status, etag: (response.headers.get('etag') || '').replace(/"/g, '') || null };
  } catch (error) {
    return { status: 0, etag: null, error: error.message };
  }
};

const mapLimit = async (items, limit, fn) => {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
};

const main = async () => {
  const files = SCAN_DIRS.flatMap((dir) => listFiles(path.join(ROOT, dir)));
  const usedIn = new Map(); // base address -> { files: Set, current: Set of "?v=" suffixes }

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(URL_PATTERN)) {
      const entry = usedIn.get(match[1]) ?? { files: new Set(), current: new Set() };
      entry.files.add(path.relative(ROOT, file).replace(/\\/g, '/'));
      entry.current.add(match[2] ?? '');
      usedIn.set(match[1], entry);
    }
  }

  const addresses = [...usedIn.keys()].sort();
  console.log(`Checking ${addresses.length} lesson sheets in Supabase...`);
  const answers = await mapLimit(addresses, CONCURRENCY, fetchEtag);

  const previous = readState();
  const firstRun = previous === null;
  const known = previous?.sheets ?? {};
  const nextState = { note: 'Written by npm run images:refresh. Supabase fingerprint (ETag) of each lesson sheet.', sheets: {} };
  const changed = [];
  const missing = [];
  const unreachable = [];

  addresses.forEach((address, index) => {
    const { status, etag } = answers[index];
    const name = decodeURIComponent(address.slice(HOST.length));
    if (!etag) {
      if (status === 400 || status === 404) missing.push({ name, files: [...usedIn.get(address).files] });
      else unreachable.push({ name, status });
      if (known[address]) nextState.sheets[address] = known[address];
      return;
    }
    nextState.sheets[address] = etag;
    if (!firstRun && known[address] && known[address] !== etag) changed.push({ address, name, etag });
  });

  if (unreachable.length > 0) {
    console.log(`\nCould not reach Supabase for ${unreachable.length} sheet(s); nothing was changed. Try again.`);
    unreachable.slice(0, 5).forEach((item) => console.log(`  ${item.name} (status ${item.status})`));
    process.exitCode = 1;
    return;
  }

  if (missing.length > 0) {
    console.log(`\nMISSING in Supabase (the app shows an old saved copy, or nothing on a new phone):`);
    missing.forEach((item) => console.log(`  ${item.name}   used in ${item.files.join(', ')}`));
    console.log('  Upload the sheet under exactly that name, or change the address in the lesson file.');
    process.exitCode = 1;
  }

  if (firstRun) {
    if (!checkOnly) fs.writeFileSync(STATE_FILE, `${JSON.stringify(nextState, null, 2)}\n`);
    console.log(`\nFirst run: remembered the fingerprints of ${Object.keys(nextState.sheets).length} sheets. From now on, a sheet replaced in Supabase is picked up here.`);
    return;
  }

  if (changed.length === 0) {
    console.log('\nNo sheet was replaced since the last run.');
    if (!checkOnly) fs.writeFileSync(STATE_FILE, `${JSON.stringify(nextState, null, 2)}\n`);
    return;
  }

  console.log(`\nReplaced in Supabase since the last run:`);
  changed.forEach((item) => console.log(`  ${item.name}`));

  if (checkOnly) {
    console.log('\n(--check: nothing written. Run npm run images:refresh to update the addresses.)');
    return;
  }

  const versionFor = new Map(changed.map((item) => [item.address, `?v=${shortVersion(item.etag)}`]));
  const touched = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const next = text.replace(URL_PATTERN, (whole, base) => (versionFor.has(base) ? base + versionFor.get(base) : whole));
    if (next !== text) {
      fs.writeFileSync(file, next);
      touched.add(path.relative(ROOT, file).replace(/\\/g, '/'));
    }
  }
  fs.writeFileSync(STATE_FILE, `${JSON.stringify(nextState, null, 2)}\n`);

  console.log(`\nUpdated the address in: ${[...touched].join(', ')}`);
  console.log('Next: npm run ota -- --message "New lesson sheets"  (phones download the new sheets after the update)');
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

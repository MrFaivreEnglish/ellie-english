#!/usr/bin/env node
// npm run images:thumbs   (npm run images:thumbs -- --check only reports)
//
// Lists show lesson sheets as small pictures. Loading the whole sheet there costs a full
// download for a 70-pixel square, so every sheet also gets a small preview under
// lesson-images/15274719ab/thumbs/. The sheets themselves are never changed.
//
// For each sheet the app points at, the script compares the sheet's Supabase fingerprint (ETag)
// with the one its preview was made from. New or changed sheets get a new preview, uploaded
// with the project's service key (read from the logged-in Supabase CLI, never printed or saved).
// content/lessons/lessonThumbnails.json tells the app which previews exist; a sheet without
// one keeps showing the full sheet. Then ship it with npm run ota.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SCAN_DIRS = ['content', 'features'];
const MANIFEST = path.join(ROOT, 'content', 'lessons', 'lessonThumbnails.json');
const PROJECT_REF = 'wretggbpaejzjdilemit';
const SUPABASE_URL = `https://${PROJECT_REF}.supabase.co`;
const BUCKET = 'lesson-images';
const PREFIX = '15274719ab/';
const HOST = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${PREFIX}`;
const URL_PATTERN = /https:\/\/wretggbpaejzjdilemit\.supabase\.co\/storage\/v1\/object\/public\/lesson-images\/15274719ab\/([^'"`\s?)\/]+)/g;
const THUMB_WIDTH = 240;
const CONCURRENCY = 4;

const checkOnly = process.argv.includes('--check');

const listFiles = (dir) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else if (/\.(ts|tsx|js)$/.test(entry.name)) out.push(full);
  }
  return out;
};

const readManifest = () => {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).thumbs ?? {};
  } catch {
    return {};
  }
};

const shortVersion = (etag) => etag.replace(/[^A-Za-z0-9]/g, '').slice(0, 10);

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

const getServiceKey = () => {
  const raw = execSync(`npx supabase projects api-keys --project-ref ${PROJECT_REF} -o json`, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).toString();
  const keys = JSON.parse(raw);
  const key = (Array.isArray(keys) ? keys : []).find((item) => item.name === 'service_role')?.api_key;
  if (!key || !key.startsWith('eyJ')) throw new Error('No service key from the Supabase CLI. Run npx supabase login.');
  return key;
};

const main = async () => {
  const names = new Set();
  for (const file of SCAN_DIRS.flatMap((dir) => listFiles(path.join(ROOT, dir)))) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(URL_PATTERN)) names.add(match[1]);
  }
  const sheets = [...names].sort();
  const known = readManifest();
  console.log(`Checking ${sheets.length} lesson sheets...`);

  const heads = await mapLimit(sheets, 8, async (name) => {
    try {
      const response = await fetch(HOST + name, { method: 'HEAD' });
      return { status: response.status, etag: (response.headers.get('etag') || '').replace(/"/g, '') };
    } catch {
      return { status: 0, etag: '' };
    }
  });

  const next = {};
  const todo = [];
  const missing = [];
  sheets.forEach((name, index) => {
    const { status, etag } = heads[index];
    if (!etag) {
      if (status === 400 || status === 404) missing.push(name);
      else if (known[name]) next[name] = known[name];
      return;
    }
    const version = shortVersion(etag);
    if (known[name] === version) next[name] = version;
    else todo.push({ name, version });
  });

  if (missing.length) console.log(`Not in Supabase, no preview: ${missing.map(decodeURIComponent).join(', ')}`);
  console.log(`${todo.length} preview(s) to make, ${Object.keys(next).length} already up to date.`);
  if (checkOnly || todo.length === 0) {
    if (!checkOnly) writeManifest(next);
    return;
  }

  const sharp = require('sharp');
  const { createClient } = require('@supabase/supabase-js');
  const storage = createClient(SUPABASE_URL, getServiceKey(), { auth: { persistSession: false } }).storage.from(BUCKET);

  let saved = 0;
  const failures = [];
  await mapLimit(todo, CONCURRENCY, async ({ name, version }) => {
    try {
      const response = await fetch(HOST + name);
      if (!response.ok) throw new Error(`download ${response.status}`);
      const sheet = Buffer.from(await response.arrayBuffer());
      const thumb = await sharp(sheet).resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const target = `${PREFIX}thumbs/${decodeURIComponent(name).replace(/\.[^.]+$/, '')}.webp`;
      const { error } = await storage.upload(target, thumb, { contentType: 'image/webp', cacheControl: '31536000', upsert: true });
      if (error) throw new Error(error.message);
      next[name] = version;
      saved += sheet.length - thumb.length;
      console.log(`  ${decodeURIComponent(name)}  ${Math.round(sheet.length / 1024)} KB -> ${Math.round(thumb.length / 1024)} KB`);
    } catch (error) {
      failures.push(`${decodeURIComponent(name)}: ${error.message}`);
      if (known[name]) next[name] = known[name];
    }
  });

  writeManifest(next);
  console.log(`\nDone. A list showing every preview once now downloads ${(saved / 1e6).toFixed(1)} MB less.`);
  if (failures.length) {
    console.log(`Failed (they keep the full sheet):\n  ${failures.join('\n  ')}`);
    process.exitCode = 1;
  }
  console.log('Ship it with: npm run ota -- --message "..."');
};

function writeManifest(thumbs) {
  const sorted = Object.fromEntries(Object.entries(thumbs).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(
    MANIFEST,
    `${JSON.stringify({ note: 'Written by npm run images:thumbs. Sheet file name -> version of its small preview.', thumbs: sorted }, null, 2)}\n`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

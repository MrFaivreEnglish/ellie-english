#!/usr/bin/env node
// Lists every package the app ships (dependencies, followed through node_modules) with its
// licence and licence text, for the "Open-source licences" page in Settings.
// Run: npm run legal:licenses

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outFile = path.join(root, 'content', 'legal', 'openSourceLicenses.json');
const LICENSE_FILE = /^(licen[cs]e|copying|ofl)(\.(md|txt|markdown))?$/i;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const findPackageDir = (name, fromDir) => {
  let dir = fromDir;
  while (true) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
};

const licenseName = (pkg) => {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && pkg.license.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l.type || l).join(' OR ');
  return 'See package';
};

const licenseText = (dir) => {
  const file = fs.readdirSync(dir).find((entry) => LICENSE_FILE.test(entry));
  return file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : '';
};

const rootPkg = readJson(path.join(root, 'package.json'));
const seen = new Map();
const queue = Object.keys(rootPkg.dependencies || {}).map((name) => ({ name, from: root }));

while (queue.length) {
  const { name, from } = queue.shift();
  const dir = findPackageDir(name, from);
  if (!dir) continue;
  const pkg = readJson(path.join(dir, 'package.json'));
  const key = `${pkg.name}@${pkg.version}`;
  if (seen.has(key)) continue;
  seen.set(key, { name: pkg.name, version: pkg.version, license: licenseName(pkg), text: licenseText(dir) });
  Object.keys(pkg.dependencies || {}).forEach((dep) => queue.push({ name: dep, from: dir }));
}

// The same licence text is shared by many packages: store each text once.
const texts = [];
const textIndex = new Map();
const packages = [...seen.values()]
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
  .map(({ text, ...entry }) => {
    if (!text) return { ...entry, text: -1 };
    if (!textIndex.has(text)) {
      textIndex.set(text, texts.length);
      texts.push(text);
    }
    return { ...entry, text: textIndex.get(text) };
  });

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify({ packages, texts })}\n`);
console.log(`${packages.length} packages, ${texts.length} licence texts -> ${path.relative(root, outFile)}`);

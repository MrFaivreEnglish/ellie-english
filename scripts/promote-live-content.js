// Copies what you published from Ellie Studio (Original Ellie mode) into the app itself, so it becomes
// permanent like the rest of Ellie: it works offline from the first launch, gets a New/Updated badge, and no
// longer depends on Supabase for its words.
//
//   - vocabulary lessons: one file each in content/vocabulary (HelloVocab.ts), card picture saved in the app
//   - grammar lessons:    one file each in content/grammar (CanGrammar.ts)
//   - chapters:           one list, content/lessons/promotedChapters.json
//
//   npm run promote                    write the files
//   npm run promote:check              show what would change, write nothing
//   npm run promote:remove -- Hello    delete a promoted lesson from the app (by title, file name such as
//                                      HelloVocab, or id); add --check to only see what it would do
//
// Then: npm run check, then npm run ota -- --message "..." (which also sets the badges and reaches students).
//
// Only YOUR content is ever read: the single "live" row, which only the owner account can write. Teachers'
// classes are stored elsewhere and are never touched. The script only reads from Supabase (the public
// anon key already shipped in the app), so it changes nothing there.
//
// Edits to built-in content (hidden, renamed, a word fixed...) are not copied: they stay in the live row and
// are applied on top of the app, so do not empty that row.

const fs = require('fs');
const path = require('path');
const {
  MARKER,
  THUMBNAIL_DIR,
  planChapterPromotion,
  planGrammarPromotion,
  planPromotion,
  planRemoval,
  renderGrammarIndex,
  renderIndex,
  thumbnailFileName,
} = require('./promoteLogic');

const REPO = path.resolve(__dirname, '..');
const check = process.argv.includes('--check');
const removeIndex = process.argv.indexOf('--remove');
const removeQuery = removeIndex >= 0 ? process.argv.slice(removeIndex + 1).filter((arg) => !arg.startsWith('--')).join(' ') : null;

const extra = (JSON.parse(fs.readFileSync(path.join(REPO, 'app.json'), 'utf8')).expo || {}).extra || {};
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '').trim();

const KINDS = {
  vocabulary: {
    label: 'vocabulary',
    dir: path.join(REPO, 'content', 'vocabulary'),
    folder: 'content/vocabulary',
    index: path.join(REPO, 'content', 'lessons', 'promotedVocabulary.ts'),
    indexName: 'content/lessons/promotedVocabulary.ts',
    importDir: 'vocabulary',
    liveKey: 'customVocabularyLessons',
    renderIndex,
  },
  grammar: {
    label: 'grammar',
    dir: path.join(REPO, 'content', 'grammar'),
    folder: 'content/grammar',
    index: path.join(REPO, 'content', 'lessons', 'promotedGrammar.ts'),
    indexName: 'content/lessons/promotedGrammar.ts',
    importDir: 'grammar',
    liveKey: 'customGrammarLessons',
    renderIndex: renderGrammarIndex,
  },
};
const CHAPTERS_FILE = path.join(REPO, 'content', 'lessons', 'promotedChapters.json');

const THUMBNAIL_PATH = path.join(REPO, ...THUMBNAIL_DIR.split('/'));
const MAX_THUMBNAIL_BYTES = 1.5 * 1024 * 1024;

const fileOf = (kind, module) => path.join(kind.dir, `${module}.ts`);

// The picture file a promoted lesson file already points to (inside assets/thumbnails/promoted), if any.
const localThumbnailOf = (source) =>
  (source.match(/thumbnail: require\('\.\.\/\.\.\/assets\/thumbnails\/promoted\/([^']+)'\)/) || [])[1];
const thumbnailUrlOf = (source) => {
  const literal = (source.match(/^\s*thumbnailUrl:\s*("(?:\\.|[^"\\])*")/m) || [])[1];
  return literal ? JSON.parse(literal) : '';
};

// Saves the card picture inside the app, so it no longer depends on the internet. Returns the file name.
const downloadThumbnail = async (url, moduleName) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const name = thumbnailFileName(moduleName, url, response.headers.get('content-type') || '');
  if (!name) throw new Error('not a webp, png or jpg picture');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_THUMBNAIL_BYTES) throw new Error('the picture is over 1.5 MB');
  fs.mkdirSync(THUMBNAIL_PATH, { recursive: true });
  fs.writeFileSync(path.join(THUMBNAIL_PATH, name), bytes);
  return name;
};

// The lessons already promoted, in the order the index lists them. A lesson whose file was deleted by hand
// is not in the list (and `missing` names it), so the index can be repaired.
const readExisting = (kind) => {
  const indexSource = fs.existsSync(kind.index) ? fs.readFileSync(kind.index, 'utf8') : '';
  const importLine = new RegExp(`^import (\\w+) from '\\.\\./${kind.importDir}/\\w+';`, 'gm');
  const modules = [...indexSource.matchAll(importLine)].map((match) => match[1]);
  const existing = [];
  const missing = [];

  modules.forEach((module) => {
    if (!fs.existsSync(fileOf(kind, module))) {
      missing.push(module);
      return;
    }
    const source = fs.readFileSync(fileOf(kind, module), 'utf8').replace(/\r\n/g, '\n');
    if (!source.startsWith(MARKER)) throw new Error(`${module}.ts is listed as promoted but was not made by npm run promote.`);
    const titleLiteral = (source.match(/^\s*title:\s*("(?:\\.|[^"\\])*")/m) || [])[1];
    existing.push({
      kind: kind.label,
      module,
      id: (source.match(/^\s*id:\s*"([^"]+)"/m) || [])[1],
      title: titleLiteral ? JSON.parse(titleLiteral) : '',
      thumbnail: localThumbnailOf(source),
      thumbnailUrl: thumbnailUrlOf(source),
      source,
    });
  });

  return { existing, missing };
};

// A lesson file deleted by hand leaves a dead line in the index. Drop it, so the app still builds.
const repairIndex = (kind, existing, missing) => {
  if (!missing.length) return;
  console.log(`Deleted by hand and dropped from the ${kind.label} index: ${missing.join(', ')}.`);
  if (!check) fs.writeFileSync(kind.index, kind.renderIndex(existing.map((entry) => entry.module)));
};

const fetchLive = async () => {
  if (!supabaseUrl || !anonKey) throw new Error('No Supabase address or key found in app.json.');
  const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=version,payload`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!response.ok) throw new Error(`Could not read the live content (${response.status}).`);
  const rows = await response.json();
  return { version: rows[0] ? rows[0].version : '-', payload: (rows[0] && rows[0].payload) || {} };
};

const listOf = (payload, key) => (Array.isArray(payload[key]) ? payload[key] : []);

// ---- remove ----

const remove = async () => {
  const all = [];
  for (const kind of Object.values(KINDS)) {
    const { existing, missing } = readExisting(kind);
    repairIndex(kind, existing, missing);
    all.push(...existing);
  }

  const plan = planRemoval(all, removeQuery);
  if (plan.error) throw new Error(plan.error);

  const { match } = plan;
  const kind = KINDS[match.kind];
  console.log(
    `Remove "${match.title}" (${match.id}): delete ${kind.folder}/${match.module}.ts${match.thumbnail ? `, its picture ${match.thumbnail}` : ''} and its line in ${kind.indexName}.`
  );

  let live = null;
  try {
    const { payload } = await fetchLive();
    live = listOf(payload, kind.liveKey).some((lesson) => lesson && lesson.id === match.id);
  } catch {
    live = null;
  }
  if (live === true) console.log('It is still published live in Studio. Remove it there too and publish, or the next promote will bring it back.');
  if (live === null) console.log('(Could not check whether it is still published live in Studio. Remove it there too, or the next promote will bring it back.)');

  if (check) {
    console.log('(--check: nothing deleted)');
    return;
  }
  fs.unlinkSync(fileOf(kind, match.module));
  if (match.thumbnail && fs.existsSync(path.join(THUMBNAIL_PATH, match.thumbnail))) fs.unlinkSync(path.join(THUMBNAIL_PATH, match.thumbnail));
  fs.writeFileSync(kind.index, kind.renderIndex(all.filter((entry) => entry.kind === match.kind && entry !== match).map((entry) => entry.module)));
  console.log('Removed. Next: npm run check, then npm run ota -- --message "..." so students lose it too.');
};

// ---- promote ----

const describe = (title, items, line) => (items.length ? `${title}:\n${items.map((item) => `  ${line(item)}`).join('\n')}` : null);

const promoteVocabulary = async (payload, summary, writes) => {
  const kind = KINDS.vocabulary;
  const live = listOf(payload, kind.liveKey);
  const { existing, missing } = readExisting(kind);
  repairIndex(kind, existing, missing);

  // Pass 1 gives every lesson its file name; then each card picture is saved in the app (or reused when it
  // has not changed), and pass 2 writes the files with the local picture.
  const occupied = fs.readdirSync(kind.dir).filter((name) => name.endsWith('.ts')).map((name) => name.slice(0, -3));
  const firstPass = planPromotion(live, existing, {}, occupied);
  const localThumbnails = {};
  for (const lesson of firstPass.lessons) {
    if (!lesson.thumbnailUrl) continue;
    const module = firstPass.moduleById[lesson.id];
    const before = existing.find((entry) => entry.id === lesson.id);
    if (before && before.thumbnail && before.thumbnailUrl === lesson.thumbnailUrl && fs.existsSync(path.join(THUMBNAIL_PATH, before.thumbnail))) {
      localThumbnails[lesson.id] = before.thumbnail;
    } else if (check) {
      localThumbnails[lesson.id] = thumbnailFileName(module, lesson.thumbnailUrl) || '';
    } else {
      try {
        localThumbnails[lesson.id] = await downloadThumbnail(lesson.thumbnailUrl, module);
      } catch (error) {
        console.log(`Could not save the picture of "${lesson.title}" in the app (${error.message}); it stays hosted.`);
      }
    }
  }
  const plan = planPromotion(live, existing, localThumbnails, occupied);

  summary.push(
    `Vocabulary: ${live.length} lesson(s) published from Studio.`,
    describe('  New in the app', plan.added, (l) => `${l.id}  ${l.title} (${l.flashcards.length} words)`),
    describe('  Changed since the last promote', plan.updated, (l) => `${l.id}  ${l.title} (${l.flashcards.length} words)`),
    plan.unchanged.length ? `  ${plan.unchanged.length} already in the app, unchanged.` : null,
    Object.values(localThumbnails).some(Boolean) ? '  Card pictures are saved in assets/thumbnails/promoted.' : null,
    plan.skipped ? `  ${plan.skipped} skipped (no title or no complete word pair).` : null
  );
  if (plan.files.length) {
    writes.push(() => {
      plan.files.forEach((file) => fs.writeFileSync(fileOf(kind, file.module), file.source));
      fs.writeFileSync(kind.index, plan.indexSource);
    });
  }
  return plan.files.length;
};

const promoteGrammar = (payload, summary, writes) => {
  const kind = KINDS.grammar;
  const live = listOf(payload, kind.liveKey);
  const { existing, missing } = readExisting(kind);
  repairIndex(kind, existing, missing);
  const occupied = fs.readdirSync(kind.dir).filter((name) => name.endsWith('.ts')).map((name) => name.slice(0, -3));
  const plan = planGrammarPromotion(live, existing, occupied);

  summary.push(
    `Grammar: ${live.length} lesson(s) written in Studio.`,
    describe('  New in the app', plan.added, (l) => `${l.id}  ${l.title}`),
    describe('  Changed since the last promote', plan.updated, (l) => `${l.id}  ${l.title}`),
    plan.unchanged.length ? `  ${plan.unchanged.length} already in the app, unchanged.` : null,
    plan.skipped ? `  ${plan.skipped} skipped (no title, or nothing to read or practise).` : null
  );
  if (plan.files.length) {
    writes.push(() => {
      plan.files.forEach((file) => fs.writeFileSync(fileOf(kind, file.module), file.source));
      fs.writeFileSync(kind.index, plan.indexSource);
    });
  }
  return plan.files.length;
};

const promoteChapters = (payload, summary, writes) => {
  const live = listOf(payload, 'customChapters');
  const existing = fs.existsSync(CHAPTERS_FILE) ? JSON.parse(fs.readFileSync(CHAPTERS_FILE, 'utf8')) : [];
  const plan = planChapterPromotion(live, existing);

  summary.push(
    `Chapters: ${live.length} chapter(s) added in Studio.`,
    describe('  New in the app', plan.added, (c) => `${c.categoryTitle}  ${c.title}`),
    describe('  Changed since the last promote', plan.updated, (c) => `${c.categoryTitle}  ${c.title}`),
    plan.unchanged.length ? `  ${plan.unchanged.length} already in the app, unchanged.` : null,
    plan.skipped ? `  ${plan.skipped} skipped (no level, title, or link).` : null
  );
  const changed = plan.added.length + plan.updated.length;
  if (changed) writes.push(() => fs.writeFileSync(CHAPTERS_FILE, plan.source));
  return changed;
};

const promote = async () => {
  const { version, payload } = await fetchLive();
  const summary = [`Live version ${version}.`];
  const writes = [];

  const changes =
    (await promoteVocabulary(payload, summary, writes)) + promoteGrammar(payload, summary, writes) + promoteChapters(payload, summary, writes);

  console.log(summary.filter(Boolean).join('\n'));
  if (!changes) {
    console.log('Nothing to promote.');
    return;
  }
  if (check) {
    console.log('(--check: nothing written)');
    return;
  }

  writes.forEach((write) => write());
  console.log('Written. Next: npm run check, then npm run ota -- --message "..."');
};

(removeQuery !== null ? remove() : promote()).catch((error) => {
  console.error(error.message);
  process.exit(1);
});

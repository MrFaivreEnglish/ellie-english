// Copies the lessons you published from Ellie Studio (Original Ellie mode) into the app itself, one file
// per lesson in content/vocabulary (for example HelloVocab.ts), so they become permanent like the other
// lessons: they work offline from the first launch, get a New/Updated badge, and no longer depend on
// Supabase for their words.
//
//   npm run promote                    write the lesson files and the index
//   npm run promote:check              show what would change, write nothing
//   npm run promote:remove -- Hello    delete a promoted lesson from the app (by title, file name such as
//                                      HelloVocab, or id); add --check to only see what it would do
//
// Then: npm run check, then npm run ota -- --message "..." (which also sets the badges and reaches students).
//
// Only YOUR lessons are ever read: the single "live" row, which only the owner account can write. Teachers'
// classes are stored elsewhere and are never touched. The script only reads from Supabase (the public
// anon key already shipped in the app), so it changes nothing there.

const fs = require('fs');
const path = require('path');
const { MARKER, THUMBNAIL_DIR, planPromotion, planRemoval, renderIndex, thumbnailFileName } = require('./promoteLogic');

const REPO = path.resolve(__dirname, '..');
const VOCAB_DIR = path.join(REPO, 'content', 'vocabulary');
const INDEX = path.join(REPO, 'content', 'lessons', 'promotedVocabulary.ts');
const check = process.argv.includes('--check');
const removeIndex = process.argv.indexOf('--remove');
const removeQuery = removeIndex >= 0 ? process.argv.slice(removeIndex + 1).filter((arg) => !arg.startsWith('--')).join(' ') : null;

const extra = (JSON.parse(fs.readFileSync(path.join(REPO, 'app.json'), 'utf8')).expo || {}).extra || {};
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '').trim();

const lessonFile = (module) => path.join(VOCAB_DIR, `${module}.ts`);
const THUMBNAIL_PATH = path.join(REPO, ...THUMBNAIL_DIR.split('/'));
const MAX_THUMBNAIL_BYTES = 1.5 * 1024 * 1024;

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
const readExisting = () => {
  const indexSource = fs.existsSync(INDEX) ? fs.readFileSync(INDEX, 'utf8') : '';
  const modules = [...indexSource.matchAll(/^import (\w+) from '\.\.\/vocabulary\/\w+';/gm)].map((match) => match[1]);
  const existing = [];
  const missing = [];

  modules.forEach((module) => {
    if (!fs.existsSync(lessonFile(module))) {
      missing.push(module);
      return;
    }
    const source = fs.readFileSync(lessonFile(module), 'utf8').replace(/\r\n/g, '\n');
    if (!source.startsWith(MARKER)) throw new Error(`${module}.ts is listed as promoted but was not made by npm run promote.`);
    const titleLiteral = (source.match(/^\s*title:\s*("(?:\\.|[^"\\])*")/m) || [])[1];
    existing.push({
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
const repairIndex = (existing, missing) => {
  if (!missing.length) return;
  console.log(`Deleted by hand and dropped from the index: ${missing.join(', ')}.`);
  if (!check) fs.writeFileSync(INDEX, renderIndex(existing.map((entry) => entry.module)));
};

// Is this lesson still published from Studio? Then the next promote would bring it back.
const isStillLive = async (id) => {
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=payload`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    const rows = await response.json();
    const lessons = rows[0] && rows[0].payload && rows[0].payload.customVocabularyLessons;
    return Array.isArray(lessons) ? lessons.some((lesson) => lesson && lesson.id === id) : null;
  } catch {
    return null; // could not check
  }
};

const remove = async () => {
  const { existing, missing } = readExisting();
  repairIndex(existing, missing);

  const plan = planRemoval(existing, removeQuery);
  if (plan.error) throw new Error(plan.error);

  const { match } = plan;
  console.log(`Remove "${match.title}" (${match.id}): delete content/vocabulary/${match.module}.ts${match.thumbnail ? `, its picture ${match.thumbnail}` : ''} and its line in content/lessons/promotedVocabulary.ts.`);

  const live = await isStillLive(match.id);
  if (live === true) console.log('It is still published live in Studio. Remove it there too and publish, or the next promote will bring it back.');
  if (live === null) console.log('(Could not check whether it is still published live in Studio. Remove it there too, or the next promote will bring it back.)');

  if (check) {
    console.log('(--check: nothing deleted)');
    return;
  }
  fs.unlinkSync(lessonFile(match.module));
  if (match.thumbnail && fs.existsSync(path.join(THUMBNAIL_PATH, match.thumbnail))) fs.unlinkSync(path.join(THUMBNAIL_PATH, match.thumbnail));
  fs.writeFileSync(INDEX, plan.indexSource);
  console.log('Removed. Next: npm run check, then npm run ota -- --message "..." so students lose it too.');
};

const promote = async () => {
  if (!supabaseUrl || !anonKey) throw new Error('No Supabase address or key found in app.json.');

  const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=version,payload`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!response.ok) throw new Error(`Could not read the live content (${response.status}).`);

  const rows = await response.json();
  const live = rows[0] && rows[0].payload && Array.isArray(rows[0].payload.customVocabularyLessons)
    ? rows[0].payload.customVocabularyLessons
    : [];

  const { existing, missing } = readExisting();
  repairIndex(existing, missing);
  // Pass 1 gives every lesson its file name; then each card picture is saved in the app (or reused when it
  // has not changed), and pass 2 writes the files with the local picture.
  const occupied = fs.readdirSync(VOCAB_DIR).filter((name) => name.endsWith('.ts')).map((name) => name.slice(0, -3));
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

  const list = (title, lessons) =>
    lessons.length ? `${title}:\n${lessons.map((lesson) => `  ${lesson.id}  ${lesson.title} (${lesson.flashcards.length} words)`).join('\n')}` : null;
  console.log(
    [
      `Live version ${rows[0] ? rows[0].version : '-'}: ${live.length} vocabulary lesson(s) published from Studio.`,
      list('New in the app', plan.added),
      list('Changed since the last promote', plan.updated),
      plan.unchanged.length ? `${plan.unchanged.length} already in the app, unchanged.` : null,
      Object.values(localThumbnails).some(Boolean) ? 'Card pictures are saved in assets/thumbnails/promoted.' : null,
      plan.skipped ? `${plan.skipped} skipped (no title or no complete word pair).` : null,
    ]
      .filter(Boolean)
      .join('\n')
  );

  if (!plan.files.length) {
    console.log('Nothing to promote.');
    return;
  }
  if (check) {
    console.log(`(--check: would write ${plan.files.map((file) => `content/vocabulary/${file.module}.ts`).join(', ')})`);
    return;
  }

  plan.files.forEach((file) => fs.writeFileSync(lessonFile(file.module), file.source));
  fs.writeFileSync(INDEX, plan.indexSource);
  console.log(`Wrote ${plan.files.length} lesson file(s) in content/vocabulary and updated content/lessons/promotedVocabulary.ts.`);
  console.log('Next: npm run check, then npm run ota -- --message "..."');
};

(removeQuery !== null ? remove() : promote()).catch((error) => {
  console.error(error.message);
  process.exit(1);
});

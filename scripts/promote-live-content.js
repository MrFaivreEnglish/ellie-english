// Copies the lessons you published from Ellie Studio (Original Ellie mode) into the app itself, one file
// per lesson in content/vocabulary (for example HelloVocab.ts), so they become permanent like the other
// lessons: they work offline from the first launch, get a New/Updated badge, and no longer depend on
// Supabase for their words.
//
//   node scripts/promote-live-content.js --check     show what would change, write nothing
//   node scripts/promote-live-content.js             write the lesson files and the index
//
// Then: npm run check, then npm run ota -- --message "..." (which also sets the badges).
//
// Only YOUR lessons are ever read: the single "live" row, which only the owner account can write. Teachers'
// classes are stored elsewhere and are never touched. The script only reads from Supabase (the public
// anon key already shipped in the app), so it changes nothing there.

const fs = require('fs');
const path = require('path');
const { MARKER, planPromotion } = require('./promoteLogic');

const REPO = path.resolve(__dirname, '..');
const VOCAB_DIR = path.join(REPO, 'content', 'vocabulary');
const INDEX = path.join(REPO, 'content', 'lessons', 'promotedVocabulary.ts');
const check = process.argv.includes('--check');

const extra = (JSON.parse(fs.readFileSync(path.join(REPO, 'app.json'), 'utf8')).expo || {}).extra || {};
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '').trim();

// The lessons already promoted, in the order the index lists them.
const readExisting = () => {
  const indexSource = fs.existsSync(INDEX) ? fs.readFileSync(INDEX, 'utf8') : '';
  return [...indexSource.matchAll(/^import (\w+) from '\.\.\/vocabulary\/\w+';/gm)].map((match) => {
    const source = fs.readFileSync(path.join(VOCAB_DIR, `${match[1]}.ts`), 'utf8').replace(/\r\n/g, '\n');
    if (!source.startsWith(MARKER)) throw new Error(`${match[1]}.ts is listed as promoted but was not made by npm run promote.`);
    return { module: match[1], id: (source.match(/^\s*id:\s*"([^"]+)"/m) || [])[1], source };
  });
};

const main = async () => {
  if (!supabaseUrl || !anonKey) throw new Error('No Supabase address or key found in app.json.');

  const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=version,payload`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!response.ok) throw new Error(`Could not read the live content (${response.status}).`);

  const rows = await response.json();
  const live = rows[0] && rows[0].payload && Array.isArray(rows[0].payload.customVocabularyLessons)
    ? rows[0].payload.customVocabularyLessons
    : [];

  const plan = planPromotion(live, readExisting());

  const list = (title, lessons) =>
    lessons.length ? `${title}:\n${lessons.map((lesson) => `  ${lesson.id}  ${lesson.title} (${lesson.flashcards.length} words)`).join('\n')}` : null;
  console.log(
    [
      `Live version ${rows[0] ? rows[0].version : '-'}: ${live.length} vocabulary lesson(s) published from Studio.`,
      list('New in the app', plan.added),
      list('Changed since the last promote', plan.updated),
      plan.unchanged.length ? `${plan.unchanged.length} already in the app, unchanged.` : null,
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

  plan.files.forEach((file) => fs.writeFileSync(path.join(VOCAB_DIR, `${file.module}.ts`), file.source));
  fs.writeFileSync(INDEX, plan.indexSource);
  console.log(`Wrote ${plan.files.length} lesson file(s) in content/vocabulary and updated content/lessons/promotedVocabulary.ts.`);
  console.log('Next: npm run check, then npm run ota -- --message "..."');
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

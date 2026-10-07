// Copies the lessons you published from Ellie Studio (Original Ellie mode) into the app itself, so they
// become permanent like the other lessons: they work offline from the first launch, get a New/Updated
// badge, and no longer depend on Supabase for their words.
//
//   node scripts/promote-live-content.js --check     show what would change, write nothing
//   node scripts/promote-live-content.js             write content/lessons/customVocabularyLessons.json
//
// Then: npm run check, then npm run ota -- --message "..." (which also sets the badges).
//
// Only YOUR lessons are ever read: the single "live" row, which only the owner account can write. Teachers'
// classes are stored elsewhere and are never touched. The script only reads from Supabase (the public
// anon key already shipped in the app), so it changes nothing there.

const fs = require('fs');
const path = require('path');
const { mergeBundledVocabulary } = require('./promoteLogic');

const REPO = path.resolve(__dirname, '..');
const TARGET = path.join(REPO, 'content', 'lessons', 'customVocabularyLessons.json');
const check = process.argv.includes('--check');

const extra = (JSON.parse(fs.readFileSync(path.join(REPO, 'app.json'), 'utf8')).expo || {}).extra || {};
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '').trim();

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

  const existing = JSON.parse(fs.readFileSync(TARGET, 'utf8'));
  const { next, added, updated, unchanged, skipped } = mergeBundledVocabulary(existing, live);

  const list = (title, lessons) =>
    lessons.length ? `${title}:\n${lessons.map((lesson) => `  ${lesson.id}  ${lesson.title} (${lesson.flashcards.length} words)`).join('\n')}` : null;
  console.log(
    [
      `Live version ${rows[0] ? rows[0].version : '-'}: ${live.length} vocabulary lesson(s) published from Studio.`,
      list('New in the app', added),
      list('Changed since the last promote', updated),
      unchanged.length ? `${unchanged.length} already in the app, unchanged.` : null,
      skipped ? `${skipped} skipped (no title or no complete word pair).` : null,
    ]
      .filter(Boolean)
      .join('\n')
  );

  if (!added.length && !updated.length) {
    console.log('Nothing to promote.');
    return;
  }
  if (check) {
    console.log('(--check: nothing written)');
    return;
  }

  fs.writeFileSync(TARGET, JSON.stringify(next, null, 2) + '\n');
  console.log(`Written to ${path.relative(REPO, TARGET)}. Next: npm run check, then npm run ota -- --message "..."`);
};

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

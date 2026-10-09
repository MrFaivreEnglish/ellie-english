// Saves a copy of everything you published from Ellie Studio (the "live" row) into the folder backups/live.
// That includes what promote does NOT copy into the app: your edits to existing lessons and chapters.
//
//   npm run backup:live
//
// It only reads from Supabase (the public key already shipped in the app) and writes two files:
//   backups/live/live-v<version>-<date>.json   the content, as it is in Supabase
//   backups/live/live-v<version>-<date>.sql    the same, ready to paste into the Supabase SQL editor to put it back
// Nothing is written when the content has not changed since the last backup. Commit the folder with git.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const OUT = path.join(REPO, 'backups', 'live');

const extra = (JSON.parse(fs.readFileSync(path.join(REPO, 'app.json'), 'utf8')).expo || {}).extra || {};
const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '').trim();
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey || '').trim();

const hashOf = (value) => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

const countOf = (payload, key) => (Array.isArray(payload[key]) ? payload[key].length : 0);

const main = async () => {
  if (!supabaseUrl || !anonKey) throw new Error('No Supabase address or key found in app.json.');
  const response = await fetch(`${supabaseUrl}/rest/v1/published_admin_content?id=eq.live&select=version,payload,published_at`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!response.ok) throw new Error(`Could not read the live content (${response.status}). Is the Supabase project paused?`);
  const rows = await response.json();
  if (!rows[0]) throw new Error('There is no live row in Supabase. Nothing to back up.');

  const { version, payload } = rows[0];
  fs.mkdirSync(OUT, { recursive: true });

  // Same content as the newest backup? Then there is nothing new to keep.
  const files = fs.readdirSync(OUT).filter((name) => name.endsWith('.json')).sort();
  const latest = files[files.length - 1];
  if (latest) {
    const previous = JSON.parse(fs.readFileSync(path.join(OUT, latest), 'utf8'));
    if (hashOf(previous.payload) === hashOf(payload)) {
      console.log(`Nothing new since ${latest}. No file written.`);
      return;
    }
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const base = `live-v${version}-${stamp}`;
  const backup = { savedAt: new Date().toISOString(), version, publishedAt: rows[0].published_at || null, payload };
  fs.writeFileSync(path.join(OUT, `${base}.json`), JSON.stringify(backup, null, 2) + '\n');

  // $ellie$ cannot appear in the content, so the text between the dollar signs is taken literally.
  const json = JSON.stringify(payload);
  if (json.includes('$ellie$')) throw new Error('Unexpected text in the content; the .sql file was not written.');
  fs.writeFileSync(
    path.join(OUT, `${base}.sql`),
    [
      `-- Puts the content of Original Ellie back as it was in version ${version} (${stamp}).`,
      '-- Paste into the Supabase SQL editor and run. It becomes a new version, and the one it replaces is kept in the history.',
      'update public.published_admin_content',
      `set payload = $ellie$${json}$ellie$::jsonb,`,
      '    version = version + 1,',
      '    published_at = now()',
      "where id = 'live';",
      '',
    ].join('\n')
  );

  console.log(`Saved backups/live/${base}.json (and .sql).`);
  console.log(
    `It holds ${countOf(payload, 'customVocabularyLessons')} vocabulary lessons, ${countOf(payload, 'customGrammarLessons')} grammar lessons, ` +
      `${countOf(payload, 'customChapters')} chapters, and your edits to ${Object.keys((payload.lessonEdits || {}).vocabulary || {}).length} vocabulary ` +
      `and ${Object.keys((payload.lessonEdits || {}).grammar || {}).length} grammar lessons.`
  );
  if (!countOf(payload, 'customVocabularyLessons') && !countOf(payload, 'customGrammarLessons') && !countOf(payload, 'customChapters') && !payload.lessonEdits) {
    console.log('Note: the live content is empty. If that is a surprise, do not publish anything and restore an older backup.');
  }
};

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});

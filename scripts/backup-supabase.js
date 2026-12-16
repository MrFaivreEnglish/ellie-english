// Saves a full copy of Ellie's Supabase data: every table of the app, the student logins and all the pictures.
//
//   npm run backup:all
//
// Needs the Supabase CLI to be linked to the project (npx supabase link). It only reads.
// Writes to C:\Ellie-backups\<date> (or the folder given after --out). Keep that folder private: it holds
// student accounts. Backups older than 60 days are deleted, as the legal notice promises.
// Each table is a .sql file that puts the rows back (see RESTORE.txt in the backup).

const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const outArg = process.argv.indexOf('--out');
const ROOT = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : path.resolve(REPO, '..', 'Ellie-backups');
const OUT = path.join(ROOT, new Date().toISOString().slice(0, 10));
const PAGE = 4000;
const TAG = '$ellie_backup$';
const AUTH_TABLES = ['auth.users', 'auth.identities'];
const KEEP_DAYS = 60;

const supabaseUrl = (() => {
  const env = fs.existsSync(path.join(REPO, '.env')) ? fs.readFileSync(path.join(REPO, '.env'), 'utf8') : '';
  const match = env.match(/EXPO_PUBLIC_SUPABASE_URL=(.+)/);
  return (process.env.EXPO_PUBLIC_SUPABASE_URL || (match && match[1]) || '').trim();
})();

const query = (sql) => {
  const file = path.join(os.tmpdir(), `ellie-backup-${process.pid}.sql`);
  fs.writeFileSync(file, sql);
  try {
    const out = execSync(`npx supabase db query --linked --output-format json -f "${file}"`, {
      cwd: REPO,
      maxBuffer: 512 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).toString();
    return JSON.parse(out.slice(out.indexOf('{'))).rows || [];
  } finally {
    fs.rmSync(file, { force: true });
  }
};

const listTables = () =>
  query(`select table_schema || '.' || table_name as t from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`).map((row) => row.t);

const columnsOf = (table) => {
  const [schema, name] = table.split('.');
  return query(`select column_name as c from information_schema.columns
    where table_schema = '${schema}' and table_name = '${name}' and is_generated = 'NEVER'
    order by ordinal_position`).map((row) => `"${row.c}"`);
};

const rowsOf = (table) => {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const [result] = query(`select coalesce(json_agg(t), '[]'::json) as rows
      from (select * from ${table} order by ctid limit ${PAGE} offset ${offset}) t`);
    const page = result.rows;
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
};

const restoreSql = (table, columns, rows) => {
  const json = JSON.stringify(rows);
  if (json.includes(TAG)) throw new Error(`${table} contains the text ${TAG}, the backup cannot quote it.`);
  const list = columns.join(', ');
  return [
    `-- ${table}: ${rows.length} rows, saved ${new Date().toISOString()}`,
    'set session_replication_role = replica;',
    `insert into ${table} (${list}) overriding system value`,
    `select ${list} from json_populate_recordset(null::${table}, ${TAG}${json}${TAG})`,
    'on conflict do nothing;',
    'set session_replication_role = origin;',
    '',
  ].join('\n');
};

const downloadFiles = async () => {
  const objects = query(`select bucket_id as b, name as n from storage.objects
    where bucket_id in (select id from storage.buckets where public) order by 1, 2`);
  let saved = 0;
  for (const { b, n } of objects) {
    const target = path.join(OUT, 'files', b, ...n.split('/'));
    const url = `${supabaseUrl}/storage/v1/object/public/${b}/${n.split('/').map(encodeURIComponent).join('/')}`;
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`  could not download ${b}/${n} (${response.status})`);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
    saved += 1;
  }
  return { saved, total: objects.length };
};

const removeOldBackups = () => {
  const oldest = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  for (const name of fs.readdirSync(ROOT)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(name) || Date.parse(name) >= oldest) continue;
    fs.rmSync(path.join(ROOT, name), { recursive: true, force: true });
    console.log(`  deleted the old backup ${name}`);
  }
};

const RESTORE = `How to put this backup back

Tables: each file in "tables" puts back the rows of one table. Rows that are still there are skipped.
Run them with the Supabase CLI from C:\\Ellie, auth files first:
  npx supabase db query --linked -f "<this folder>\\tables\\auth.users.sql"
  npx supabase db query --linked -f "<this folder>\\tables\\auth.identities.sql"
  then the public.*.sql files.
The tables must exist first: on a new project, run the files of supabase/migrations before.

Pictures: the "files" folder holds the two picture buckets. Upload them again into the buckets of the same name
(Supabase dashboard, Storage), keeping the same folders.
`;

const main = async () => {
  if (!supabaseUrl) throw new Error('No Supabase address found in .env.');
  fs.mkdirSync(path.join(OUT, 'tables'), { recursive: true });
  const tables = [...AUTH_TABLES, ...listTables()];
  let total = 0;
  for (const table of tables) {
    const rows = rowsOf(table);
    fs.writeFileSync(path.join(OUT, 'tables', `${table}.sql`), restoreSql(table, columnsOf(table), rows));
    total += rows.length;
    console.log(`  ${table}: ${rows.length}`);
  }
  const files = await downloadFiles();
  fs.writeFileSync(path.join(OUT, 'RESTORE.txt'), RESTORE);
  removeOldBackups();
  console.log(`\nSaved ${tables.length} tables (${total} rows) and ${files.saved} of ${files.total} pictures in ${OUT}`);
};

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});

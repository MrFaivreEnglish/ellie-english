# Ellie owner cheat sheet

What to run, and when. Run everything from `C:\Ellie`.

## 1. "I changed X, what do I do?"

| I did this | Then do this |
| --- | --- |
| Added or fixed a **vocabulary lesson, grammar lesson or chapter in Studio** (Original Ellie mode) | Click **Publish**. Students get it right away, no command. |
| **Fixed, renamed or hid something already in Ellie** (Studio: the Vocabulary, Grammar or Chapters page, tab "Already in Ellie") | Click **Publish**. Same, no command. It lives in the live content and is applied on top of the app. |
| Want what I wrote in Studio to be **permanent** in the app | Section 3 (promote). |
| Want to **delete a promoted lesson** | Section 3, "Delete". |
| Changed **app code or content by hand** (`features/`, `content/`, `assets/`) | Section 4 (ship to students). |
| Changed **Studio code** (`features/packs/`, `studio/`) | `npm run build:studio`, upload `dist-studio` to Netlify. |
| Changed a **Supabase function or migration** (`supabase/`) | Supabase dashboard, section 5. I cannot do it for you. |
| Added a **native library**, upgraded Expo, or changed native settings in `app.json` | Rare. Section 6 (new APK). Everything else never needs one. |

## 2. Commands

| Command | What it does | When |
| --- | --- | --- |
| `npm run check` | Typecheck, content checks, all tests | Before every `ota`, and after `promote`. If it fails, do not ship. |
| `npm run promote:check` | Shows what Studio content would be copied into the app, writes nothing | Before `promote`. |
| `npm run promote` | Copies what you wrote in Studio into the app: vocabulary lessons (one file each in `content/vocabulary/`, card picture saved in `assets/thumbnails/promoted/`), grammar lessons (one file each in `content/grammar/`), chapters (`content/lessons/promotedChapters.json`) | After you publish things you want permanent. Only reads Supabase. |
| `npm run backup:live` | Saves a copy of everything published in Studio (including your edits to existing lessons, which promote does not copy) into `backups/live/`, with a `.sql` file that puts it back. Writes nothing if unchanged | After each working session in Studio, then `git add backups` and commit. Only reads Supabase. |
| `npm run promote:remove -- Hello` | Deletes a promoted vocabulary or grammar lesson (title, file name such as `HelloVocab`, or id), with its picture. Add `--check` to preview | To delete a promoted lesson. |
| `npm run ota:check` | Previews which lessons get a New/Updated badge | Optional, before `ota`. |
| `npm run ota -- --message "what changed"` | Sets the badges, then sends the update to the Android app (channel `preview`) | After `check` passes. **Always use this, never a bare `eas update`**, which skips the badges. |
| `npm run build:web` | Builds the student website into `dist/` | After shipping app changes, so web users get them too. |
| `npm run build:studio` | Builds Ellie Studio (one site for teachers and for you: signed in as the owner you land in Original Ellie) into `dist-studio/` | After any Studio change. |
| `npm run studio` | Runs Studio on your computer (port 8083) | To try Studio changes before uploading. |
| `npm run deploy:test` | Publishes the GitHub test site with teacher features on | Only to test teacher features. |

## 3. Making Studio content permanent (promote)

1. Studio, Original Ellie: write the lessons and chapters, **Publish**. Students already have them.
2. `npm run promote:check` (see what will be copied), then `npm run promote`.
3. `npm run check`. If it says a title is a duplicate, the Studio lesson has the same title as one already in Ellie: rename it in Studio, publish, promote again.
4. `npm run ota -- --message "New lessons: Hello, Test"`
5. `npm run build:web`, then upload `dist/` to the student site on Netlify.
6. `npm run build:studio`, then upload `dist-studio`, so the status shows **In the app**.
7. Back in Studio, vocabulary: press **Clear the N lessons already in the app**, then **Publish**. Do this only after step 4, so students who have not updated yet keep the lesson. (Grammar lessons and chapters can simply stay in Studio: the copy in the app wins nothing and loses nothing.)

**Delete a promoted lesson:** in Studio remove it and Publish, then `npm run promote:remove -- Hello`, then `npm run check` and `npm run ota -- --message "Removed Hello"`. Skipping the Studio step means the next `promote` brings it back. A promoted **chapter** is deleted by removing its entry from `content/lessons/promotedChapters.json`.

**Fix a promoted lesson:** change it in Studio, Publish (shows at once), then repeat steps 2 to 4.

**Not copied by promote:** your edits to what was already in Ellie (hidden, renamed, a word fixed, a chapter re-linked). They stay in the live content and are applied on top of the app, so never empty that content. To undo one, press **Restore the original** in Studio and Publish.

## 4. Shipping app changes to students

1. `npm run check`
2. `npm run ota -- --message "short description"`
3. `npm run build:web` and upload `dist/` to the student Netlify site.

Students on the Android app get it on their **second** launch after you send it (the first launch downloads it). `eas update` sends your **working folder**, not the last commit, so do not send in the middle of a half-finished edit.

## 5. Supabase (dashboard, by hand)

- **Migrations:** Dashboard, SQL editor, paste the file from `supabase/migrations/`, Run. Run each file once, oldest first. The latest are `20261007120000_original_daily_opens.sql` (opening counts of the original Ellie) and `20261008100000_safety_net.sql` (history of every publish, and a cap of 400 pictures per teacher).
- **Functions:** Dashboard, Edge Functions, paste the file, Deploy. `class-packs` (`supabase/functions/class-packs/index.ts`) is needed whenever that file changes: it now also stores word groups, ratings, grammar lessons and your edits to built-in content. `publish-admin-content` only changed to keep fields it does not edit.
- **Order for a release that touches both:** Supabase first, then Studio, then the app.

## 6. New APK (rare)

Only when native code changes. Bump the `runtimeVersion` string in `app.json`, then `eas build --platform android --profile preview`, download the `.apk` from the EAS dashboard and share it. After any build, check the build's runtime version equals the one your updates use, or updates will silently not arrive.

## 7. Undo a publish (needs the safety-net migration)

Every time you Publish the original Ellie, the version it replaces is kept (the last 100). Nobody can see or change this from the app or Studio, only you, in the Supabase SQL editor.

```sql
-- the last 20 versions, newest first
select id, version, published_at from public.published_admin_content_history order by id desc limit 20;

-- put one back (replace 12 with the id you chose). It becomes a new version, so this can be undone too.
update public.published_admin_content
set payload = (select payload from public.published_admin_content_history where id = 12),
    version = version + 1,
    published_at = now()
where id = 'live';
```

Students get it the next time they open Ellie. Then reload Studio so it shows the restored content. This covers the original Ellie only, not a teacher's class. Also check the Supabase dashboard, Database, Backups: whether you get daily backups depends on your plan.

### Put back a saved backup

Open the newest (or the right) file in `backups/live/`, the one ending in `.sql`, paste all of it into the Supabase SQL editor and run it. Then reload Studio. This also works if the live row was emptied or the project was recreated (run the migrations first).

## 8. If Ellie grows (storage and cost)

Where to look: Supabase dashboard, Settings, Usage (file storage, egress = data sent out per month, database size). Prices and limits change, so check supabase.com/pricing. At the time of writing:

| | Free | Pro (about 25 dollars a month) |
| --- | --- | --- |
| File storage | 1 GB | 100 GB |
| Egress per month | 5 GB | 250 GB |
| Database | 500 MB | 8 GB |

The free plan also pauses a project after a week with no activity. Over a school holiday that could stop Ellie from loading its live content and accounts until you wake it in the dashboard.

What this app uses: a card picture is about 20 KB and a lesson picture about 75 KB, so a teacher with 40 lessons uses roughly 4 MB. 100 teachers is about 400 MB. A teacher can upload at most 400 pictures (about 30 MB), you have no limit. The database stays small: it holds text.

What to do as it grows:
1. Check Usage now and then. Move to Pro before you pass about 70 percent of any limit, or before a long holiday if you are on Free.
2. If sign-up is open and you do not want new teachers, set the function secret `CLASS_PACKS_OPEN_SIGNUP` to `false` (Edge Functions, class-packs, Secrets).
3. Pictures of lessons a teacher removed are not deleted from storage. To see who uses the most:

```sql
select (storage.foldername(name))[1] as teacher_id,
       count(*) as pictures,
       pg_size_pretty(sum((metadata->>'size')::bigint)) as size
from storage.objects
where bucket_id = 'teacher-images'
group by 1
order by sum((metadata->>'size')::bigint) desc;
```

   To free space, delete files in the dashboard, Storage, teacher-images.
4. Netlify (the two websites) has its own bandwidth limits, separate from Supabase.

## 9. Things to remember

- What you publish in Studio is **live for every student at once**. Use an obvious test name and delete it after.
- Pictures stay hosted (Supabase storage). Promote saves only a vocabulary lesson's **card picture** inside the app. Never delete the old imgbb images: old installs still use them.
- Promote never deletes. A lesson you delete in Studio stays in the app until you run `promote:remove`.
- A Studio lesson cannot reuse the title of one already in Ellie (`npm run check` refuses it). A promoted lesson never takes the file name of a built-in one.
- You cannot edit the **text inside** a built-in grammar lesson in Studio, only its title, picture and whether it shows. Write a new one on the Grammar page, tab "Written in Studio" if you need different text.
- Your Studio account is the owner account `skadouille`. Only it sees **Original Ellie** and the Teachers page.
- Counts of openings only include students on the version with the counter, so they start low and grow as students update.
- Teacher features are off on the real student site. Teachers' own pages still work in Studio.

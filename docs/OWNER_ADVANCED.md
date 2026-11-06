# Ellie owner guide (the long version)

The short version is `OWNER_CHEATSHEET.md`. Read this one when something unusual happens: Supabase steps, undoing a publish, costs, the owner account.

Run every command from `C:\Ellie`.

## How Ellie fits together (read this once)

There are three places where content lives. Knowing which one you changed tells you what to do.

| Place | What it is | Who sees a change |
| --- | --- | --- |
| **Studio** (the website) | Where you write and adjust lessons. Pressing **Publish** saves to the **live content**. | Every student, **right away**. No command. |
| **The live content** (Supabase) | The list of what you published, applied on top of the app. | Same students, instantly. |
| **The app** (the code in `C:\Ellie`) | The lessons built into the Android app and the student website. | Students, **after you ship an update** (section 5). |

So: **Publish in Studio is instant but lives online.** To make something part of the app itself, you **promote** it (section 3), then ship an update.

---

## 1. I want to… (quick answers)

| I want to… | Do this |
| --- | --- |
| **Add or fix a lesson or chapter** | Studio, then **Publish to my students**. Nothing else. |
| **Change, rename or hide something that is already in Ellie** | Studio, the page (Vocabulary, Grammar or Chapters), list **Ellie's lessons** or **Ellie's chapters**: **Adjust**, or the eye icon to hide. Then **Publish**. |
| **Make what I wrote in Studio permanent in the app** | Section 3 (promote). |
| **Delete a promoted lesson** | Section 3, "Delete a promoted lesson". |
| **Keep a lesson from other teachers** | Section 4. |
| **Ship a change I made in the code** (`features/`, `content/`, `assets/`) | Section 5. |
| **Change Studio itself** (`features/packs/`, `studio/`) | `npm run build:studio`, then upload the `dist-studio` folder to Netlify. |
| **Change a Supabase function or migration** (`supabase/`) | Do it in the Supabase dashboard, section 7. I cannot do this for you. |
| **Undo a publish that went wrong** | Section 8. |
| **Build a new APK** (new native library, Expo upgrade, native settings) | Section 8. Rare. Everything else never needs one. |

---

## 2. Studio, page by page

Studio is the one website for you and for teachers. When you sign in as the owner you land on the **Overview**, which is the original Ellie (the one every student without a teacher code uses).

### The menu

| Page | What it is for |
| --- | --- |
| **Overview** | How many times Ellie was opened this week (with and without an account), shortcuts to add things, and how it works. |
| **Vocabulary** | Word lists. |
| **Grammar** | Grammar lessons: cards (the explanation) and exercises. |
| **Chapters** | A chapter gathers the lessons and the Digipad one class needs for a unit. |
| **Teachers** | Other teachers: pause, delete, usage. Owner only. |
| **Open Ellie as a student** | Opens the student site in a new tab. |

The search field at the top finds a word, a lesson or a chapter anywhere. Press `/` to jump to it.

### Your lessons and Ellie's lessons

Vocabulary, Grammar and Chapters each have two sections:

- **Your lessons** (or **Your chapters**): what **you** wrote in Studio. Press **New lesson** (or **New chapter**), top right of the page.
- **Ellie's lessons** (or **Ellie's chapters**): what is already **in the app**. You can change them without touching code:
  - **Adjust** opens a page to change the title, words, picture and so on.
  - The **eye** icon hides a lesson from students (press it again to show it).
  - The **lock** icon keeps a lesson for your own students (section 4).
  - **Restore the original** appears once you changed something. It puts the lesson back as it is in the app. Nothing is ever deleted.
  - **Select** lets you tick several lessons and hide, show or lock them together.
  - The filter box, **By category | A-Z**, and the **Edited** and **Hidden** buttons help you find things. Lesson names are shown in French, the way students see them.

### Writing a lesson

1. Press **New lesson**. A page opens with a back link at the top.
2. **Vocabulary:** type the lesson name, paste the words, one per line as `English, French`. A line starting with `#` starts a group. The panel on the right shows what students will see and warns about each line that will not show (for example a word with no French yet).
3. **Chapter (optional)** puts the lesson in a chapter. **Category** is the heading it appears under in the student app.
4. The bar at the bottom shows **Draft not saved** with three buttons: **Discard**, **Save draft** (keeps it, does not publish) and **Save and publish**.

### The bar at the bottom

| It says | It means | What to do |
| --- | --- | --- |
| **Published**, "Up to date" | Students have the latest version. | Nothing. |
| **Not published yet** | You saved changes students cannot see yet. | Press **Publish to my students**. |
| **Draft not saved** | A lesson or chapter is open with changes not saved. | **Save draft**, **Save and publish**, or **Discard**. |

Before publishing, Studio may point out small problems (a lesson with no picture). You can still press **Publish anyway**. Your work is also kept in your browser while you edit, so a closed tab does not lose it.

---

## 3. Making Studio content permanent (promote)

**Promote** copies what you wrote in Studio into the app's own files, so it works offline from the first launch and no longer depends on the live content.

### Steps

1. In Studio, write the lessons and chapters and **Publish**. Students already have them.
2. `npm run promote:check`. This shows what would be copied and writes nothing. Read it.
3. `npm run promote`.
4. `npm run check`. If it says a title is a duplicate, the Studio lesson has the same title as one already in Ellie: rename it in Studio, publish, promote again.
5. `git diff` (or look at the changed files) to check what was written.
6. `npm run ota -- --message "New lessons: Hello, Test"` (phone app).
7. `npm run build:web`, then upload `dist/` to the student site on Netlify.
8. `npm run build:studio`, then upload `dist-studio` to Netlify, so Studio knows what is now in the app.

### What promote copies

- Your **vocabulary lessons**: one file each in `content/vocabulary/`. The card picture is saved in `assets/thumbnails/promoted/`.
- Your **grammar lessons**: one file each in `content/grammar/`.
- Your **chapters**: `content/lessons/promotedChapters.json`.
- The new **title and link** of a chapter that was already in Ellie and that you renamed or re-linked.
- The **adjustments** you made to a lesson that was itself promoted before: new title, fixed words, description, rating, pictures (vocabulary), or title, description, picture (grammar). `promote:check` lists them as "Adjusted in Studio, written into their files".

### What promote does not copy

These stay in the live content and are applied on top of the app, so **never empty the live content**:

- Hiding a lesson.
- The lock **Not for teachers**.
- Your adjustments to lessons that were already in Ellie before Studio existed.
- The lessons a chapter links to.

To undo one, press **Restore the original** on that lesson or chapter, then publish.

### What changes in Studio after a promote

- A lesson the app now holds word for word **leaves Your lessons** and appears under **Ellie's lessons**. There you can **Adjust**, hide or lock it like any other.
- Its copy in the live content stays only for students who have not updated yet. It goes by itself the moment you adjust or hide the lesson, or when you press **Clear the N lessons already in the app** (under Your lessons). **Only press that button after step 6**, so students who have not updated keep the lesson.
- A lesson you changed **after** promoting it stays under Your lessons, because it is newer than the app. Promote again to update the app.
- Chapters stay under **Your chapters**. A promoted chapter cannot be adjusted or hidden from Ellie's chapters.

### Fix a promoted lesson

Change it in Studio (**Adjust** if it is under Ellie's lessons, **Edit** if it is under Your lessons), **Publish** (students see it at once), then repeat steps 2 to 8 to make it permanent.

### Delete a promoted lesson

1. In Studio remove it and **Publish**. Skip this and the next promote brings it back.
2. `npm run promote:remove -- Hello` (title, file name such as `HelloVocab`, or id). Add `--check` first to preview.
3. `npm run check`, then `npm run ota -- --message "Removed Hello"`.

A promoted **chapter** is deleted by removing its entry from `content/lessons/promotedChapters.json`.

---

## 4. Keeping lessons for you only

Other teachers pick lessons from the library for their classes. You can keep some lessons out of it.

- **Lessons you promoted from Studio** are never offered to other teachers and never shown to their classes. Nothing to do.
- **Lessons that were already in Ellie**: on the Vocabulary or Grammar page, under **Ellie's lessons**, press the **lock** icon (**Keep for my students only**) on a lesson. To do several, press **Select**, tick them, press **Keep n for me**, then **Publish**. **Share n** undoes it.
- A locked lesson shows **Not for teachers**. Teachers can no longer pick it, a class that had picked it stops seeing it, and the teacher's next publish drops it. **Your own students are not affected.**
- Chapters cannot be locked: each teacher builds their own.

**Needs a Supabase step:** the lock is stored with a field that the `class-packs` function must accept. Redeploy `class-packs` (section 7) **before** you use the lock, or the lock is lost when you publish.

---

## 5. Shipping app changes to students

1. `npm run check`. If it fails, do not ship.
2. `npm run ota -- --message "short description"` (Android app).
3. `npm run build:web`, then upload `dist/` to the student Netlify site (student website).

Students on the Android app get it on their **second** launch after you send it (the first launch downloads it). `eas update` sends your **working folder**, not the last commit, so do not send in the middle of a half-finished edit.

---

## 6. Commands

| Command | What it does | When |
| --- | --- | --- |
| `npm run check` | Typecheck, content checks, all tests. | Before every `ota`, and after `promote`. |
| `npm run promote:check` | Shows what promote would copy. Writes nothing. | Before `promote`. |
| `npm run promote` | Copies Studio content into the app (section 3). Only reads Supabase. | After you publish things you want permanent. |
| `npm run promote:remove -- Hello` | Deletes a promoted lesson and its picture. `--check` previews. | To delete a promoted lesson. |
| `npm run backup:live` | Saves everything published in Studio (including your edits to existing lessons) into `backups/live/`, with a `.sql` file that restores it. Writes nothing if unchanged. Only reads Supabase. | After each working session in Studio, then `git add backups` and commit. |
| `npm run ota:check` | Previews which lessons get a New/Updated badge. | Optional, before `ota`. |
| `npm run ota -- --message "what changed"` | Sets the badges, then sends the update to the Android app (channel `preview`). | After `check` passes. **Always use this, never a bare `eas update`**, which skips the badges. |
| `npm run build:web` | Builds the student website into `dist/`. | After shipping app changes. |
| `npm run build:studio` | Builds Studio into `dist-studio/`. | After any Studio change. |
| `npm run studio` | Runs Studio on your computer (port 8083). | To try Studio changes before uploading. |
| `npm run deploy:test` | Publishes the GitHub test site with teacher features on. | Only to test teacher features. |

---

## 7. Supabase (dashboard, by hand)

- **Functions:** Dashboard, Edge Functions, open the function, paste the whole file, **Deploy**.
  - `class-packs` is `supabase/functions/class-packs/index.ts`. **Redeploy it whenever that file changes.** It stores word groups, ratings, grammar lessons, your edits to built-in content, and the **lock** on lessons kept for you.
  - `publish-admin-content` only changed to keep fields it does not edit.
- **Migrations:** Dashboard, SQL editor, paste the file from `supabase/migrations/`, **Run**. Run each file once, oldest first. The latest:
  - `20261007120000_original_daily_opens.sql`: opening counts of the original Ellie.
  - `20261008100000_safety_net.sql`: history of every publish, and a cap of 400 pictures per teacher.
  - `20261012100000_original_daily_accounts.sql`: splits openings into with and without an account (redeploy `class-packs` too).
  - `20261030110000_fix_teacher_image_policy.sql`: fixes "permission denied for table admin_content_publishers" when you add a picture in Studio. Run it if you ran `20261008100000_safety_net.sql`.
- **Reorder exercises in grammar lessons** (the new grammar editor): redeploy `class-packs` first. Until then, publishing drops the reorder sentences, and a lesson that has nothing else is refused.
- **Order for a release that touches several places:** Supabase first, then Studio, then the app.

---

## 8. When something goes wrong

### Undo a publish (needs the safety-net migration)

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

### New APK (rare)

Only when native code changes. Bump the `runtimeVersion` string in `app.json`, then `eas build --platform android --profile preview`, download the `.apk` from the EAS dashboard and share it. After any build, check the build's runtime version equals the one your updates use, or updates will silently not arrive.

---

## 9. Things to remember

- What you publish in Studio is **live for every student at once**. Use an obvious test name and delete it after.
- Pictures stay hosted (Supabase storage). Promote saves only a vocabulary lesson's **card picture** inside the app. Never delete the old imgbb images: old installs still use them.
- Promote **never deletes**. A lesson you delete in Studio stays in the app until you run `promote:remove`.
- A Studio lesson cannot reuse the title of one already in Ellie (`npm run check` refuses it). A promoted lesson never takes the file name of a built-in one.
- You can edit one of Ellie's own grammar lessons in Studio (**Adjust** under Ellie's lessons): title, picture, the text version, and every exercise. What you save is kept as a Studio lesson with the **same id**, which students get in place of the original, at once. **Restore the original** deletes it. It stays only in Studio (the live content, so keep `npm run backup:live` up to date): `npm run promote` leaves it alone, because a file with the same id would be a second lesson.
- A lesson **made in Studio** shows a **New** dot for 30 days, or until the student opens it. It needs no OTA: the lesson carries its own date. A lesson you **promote** gets its dot from `npm run ota`, like any lesson in the code. An edited lesson of Ellie's is not new.
- Your Studio account is the **owner account**. Only it sees the **Overview** and the Teachers page. It is a separate account that signs in with a real email address (section 11), not a student username.
- Counts of openings only include students on the version with the counter, so they start low and grow as students update.
- Teacher features are off on the real student site. Teachers' own pages still work in Studio.

---

## 10. If Ellie grows (storage and cost)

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

---

## 11. Owner account (separate from the students)

The owner is a Supabase Auth user with a **real email address**. It has no student profile, so nobody can find it, sign up as it, or reset its password by username (the in-Studio reset and the old teacher-reset page both look students up by username). In Studio you type the email in the first box; the app itself cannot sign in with an email.

Set it up once, in this order (add the new owner before removing the old one):

1. Supabase dashboard, Authentication, Users, **Add user, Create new user**: your email, a long unique password (16+ characters, from a password manager), tick **Auto Confirm User**.
2. SQL editor. Give it owner rights and check it worked:

```sql
insert into public.admin_content_publishers (user_id)
select id from auth.users where lower(email) = lower('YOUR-EMAIL-HERE')
on conflict (user_id) do nothing;

select u.email from public.admin_content_publishers p join auth.users u on u.id = p.user_id;
```

3. Open Studio, sign in with the **email** and check that the **Overview** loads and **Teachers** shows in the menu.
4. Only then take the owner rights away from the old student account:

```sql
delete from public.admin_content_publishers
where user_id = (select id from public.student_profiles where lower(username) = 'skadouille');
```

Things that stay with the old account: its classes (packs) and its student progress. The new owner starts with none; the old account keeps working as a normal student and teacher.

---

## Words used here

| Word | Meaning |
| --- | --- |
| **Publish** | Save what you did in Studio to the live content. Students see it at once. |
| **Live content** | What is published online, applied on top of the app. |
| **Promote** | Copy Studio content into the app's own files. |
| **OTA** (`npm run ota`) | An over-the-air update: new app code sent to students' phones without a new APK. |
| **Adjust** | Change a lesson that is already in Ellie, without touching code. |
| **Restore the original** | Put a lesson or chapter back as it is in the app. |
| **Draft** | A lesson or chapter you have open and have not saved yet. |

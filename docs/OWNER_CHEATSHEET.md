# Ellie cheat sheet

Type commands in `C:\Ellie`.

## The one rule

**Studio, then Publish. Students see it right away.** Nothing else to do.

---

## Add or fix a lesson

1. Studio. Press **New lesson** (or **New chapter**).
2. Fill it in. Press **Save and publish**.

## Change something that is already in Ellie

1. Studio. Open **Vocabulary**, **Grammar** or **Chapters**.
2. Find it under **Ellie's lessons**. Press **Adjust**, or the eye to hide it.
3. Press **Publish**.

To go back: press **Restore the original**, then **Publish**.

To rename a level (6e, 5e...): **Chapters**, open the level under **Ellie's chapters**, change **Name students see**, press **Save**, then **Publish**. Only your Ellie shows the new name, and no chapter is lost. It stays in Studio: `npm run promote` leaves it alone.

---

## Make it part of the app for good ("promote")

Do this only when you want it inside the app itself.

1. Publish in Studio.
2. `npm run promote:check` and read it.
3. `npm run promote`
4. `npm run check` (if it fails, stop)
5. `npm run ota -- --message "what changed"`
6. `npm run build:web` and upload the `dist` folder to Netlify.
7. `npm run build:studio` and upload the `dist-studio` folder to Netlify.

After this, the lesson moves to **Ellie's lessons** in Studio.

**Delete a promoted lesson:** remove it in Studio and Publish. Then `npm run promote:remove -- Name`. Then step 4 and 5.

---

## Keep a lesson from other teachers

Studio, **Ellie's lessons**, press the **lock**, then Publish.

Lessons you promote are always kept for you.

*First time only:* redeploy the `class-packs` function in Supabase (see the long guide).

---

## Changed the app code

1. `npm run check`
2. `npm run ota -- --message "what changed"`
3. `npm run build:web` and upload `dist` to Netlify.

---

## How to send an update to the phones ("OTA")

An OTA sends your new app code to the students' Android phones. No new APK, nothing to install.

1. Finish your changes. Do not send half-finished work: it sends your whole folder, not the last commit.
2. `npm run check` (if it fails, stop)
3. `npm run ota -- --message "what changed"`
4. Wait until it says it is done.

When do students get it? On their **second** time opening Ellie: the first time it downloads, the second time it runs.

Always use `npm run ota`. Never `eas update` alone: it skips the New/Updated badges on lessons.

Want to see the badges first? `npm run ota:check` (changes nothing).

The student **website** is separate: run `npm run build:web` and upload `dist` to Netlify.

---

## Changed Studio itself

`npm run build:studio` and upload `dist-studio` to Netlify.

---

## Replaced a lesson sheet in Supabase

Phones keep the sheets they have already downloaded, so a new file under the same name does not show up by itself.

1. Upload the new sheet under **exactly the same name** (same capitals, dashes, `.webp`) in `lesson-images/15274719ab/`. Tip: in Supabase, delete the old one first, then upload, keeping the name.
2. `npm run images:refresh` (finds the sheets you replaced and gives them a new address; also lists sheets the app can't find in Supabase)
3. `npm run ota -- --message "New lesson sheets"`

`npm run images:check` only tells you what it would change.

---

## Something went wrong?

Open `OWNER_ADVANCED.md`. It has: undo a publish, restore a backup, Supabase steps, new APK, costs, owner account.

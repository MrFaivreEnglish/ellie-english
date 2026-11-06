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

## Something went wrong?

Open `OWNER_ADVANCED.md`. It has: undo a publish, restore a backup, Supabase steps, new APK, costs, owner account.

# Live admin content

The owner publishes live content from Ellie Studio. The app reads one public, versioned snapshot from Supabase (`published_admin_content`, row `id = 'live'`) and keeps the last good one offline.

## Grant an account admin access

Find the account UUID in Supabase Dashboard under **Authentication > Users**, then run this in the SQL Editor:

```sql
insert into public.admin_content_publishers (user_id)
values ('YOUR-AUTH-USER-UUID')
on conflict (user_id) do nothing;
```

To revoke access:

```sql
delete from public.admin_content_publishers
where user_id = 'YOUR-AUTH-USER-UUID';
```

The app cannot read this list. Only the server checks it (the `class-packs` function and the picture upload rules).

## Data model

- `published_admin_content`: public read-only row `id = 'live'` with the whole payload and its version.
- `admin_content_publishers`: private list of the accounts allowed to publish.
- `chapter_link_overrides` and `custom_vocabulary_lessons`: older public-read tables kept for older apps.

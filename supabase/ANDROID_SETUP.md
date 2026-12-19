# Perepyk account and admin setup

Supabase project: `otefbqxfeeoepasxmqzg`

## Owner account: email and password

Google OAuth is no longer required for the first owner enrollment. The Android game now supports Supabase email/password registration and sign-in.

1. Install the latest test APK.
2. Open Settings → Account and security.
3. Enter an email address you control and create a strong password (at least 8 characters).
4. Tap **Create account**.
5. If Supabase asks for email confirmation, open the confirmation message and confirm the address. Then return to the game and sign in with the same email and password.
6. After successful sign-in, the game calls the server-side `admin-check` function. Until the owner UUID is added to the private allowlist, it must report that admin rights have not yet been granted.

Keep the password private. Do not send it to anyone, including the developer.

## Register the owner as administrator

After the owner account has been created and its email is confirmed, retrieve the corresponding Auth user UUID from Supabase Authentication → Users. Then add that exact UUID using a trusted SQL session:

```sql
insert into private.admin_allowlist (user_id, note)
values ('OWNER_AUTH_USER_UUID', 'Perepyk owner')
on conflict (user_id) do nothing;
```

Only the server-side Edge Function uses the private allowlist. Do not grant `anon` or `authenticated` access to this table. Never authorize by email address or user-editable metadata.

## Email confirmation and delivery

Email/password Auth is enabled by Supabase by default. Hosted projects normally require email confirmation. If the confirmation message does not arrive, check spam and the project's Auth email/SMTP configuration in Supabase Dashboard. Supabase's default SMTP service has delivery limitations; a custom SMTP provider may be required for reliable delivery. Do not disable email confirmation just to bypass mail delivery.

## Google sign-in

Google OAuth can be added later. It requires a Google OAuth Web client and its credentials configured directly in Supabase Dashboard. No Google Client Secret belongs in the Android app, GitHub, or chat.

## Security and offline behavior

- The Android client contains only the public Supabase publishable key.
- Admin authorization is checked server-side against the private UUID allowlist; the UI stays hidden if verification fails.
- Guest play and local game progress/save/import/export remain independent of Supabase.
- No privileged admin operations are exposed yet; the current panel only displays verified admin status.

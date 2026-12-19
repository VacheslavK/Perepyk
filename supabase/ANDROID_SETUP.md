# Google sign-in and Android deep-link setup

Supabase project: `otefbqxfeeoepasxmqzg`

## Android callback allowlist

In Supabase Dashboard open Authentication → URL Configuration → Redirect URLs and add exactly:

`com.perekupe.app://auth-callback`

Do not replace the Google provider callback with this URL. This is the final redirect back into the Android app.

## Enable Google provider

1. Open Authentication → Sign In / Providers → Google.
2. Enable Google.
3. Create an OAuth client in Google Cloud Console as a **Web application**.
4. In Google Cloud's Authorized redirect URIs add exactly:
   `https://otefbqxfeeoepasxmqzg.supabase.co/auth/v1/callback`
5. Copy the Google OAuth Client ID and Client Secret into the Google provider settings in Supabase Dashboard and save.

Never put the Google Client Secret or Supabase secret/service-role key in the Android app, GitHub, or chat.

## Admin enrollment

After Google sign-in works in the app, obtain the signed-in user's Supabase Auth UUID from Authentication → Users. Add only that UUID to the private allowlist using a trusted SQL session:

```sql
insert into private.admin_allowlist (user_id, note)
values ('YOUR_AUTH_USER_UUID', 'Perepyk owner')
on conflict (user_id) do nothing;
```

Do not use an email address as the authorization key. The admin panel remains hidden unless the server verifies the authenticated user's UUID against the private allowlist.

## Notes

- Guest mode and local game saves remain independent of Supabase.
- The Android client contains only the public publishable key.
- Google OAuth is not enabled until the owner supplies and saves the provider credentials in Supabase Dashboard.
- The admin panel currently exposes only verified status; no destructive admin actions are exposed yet.

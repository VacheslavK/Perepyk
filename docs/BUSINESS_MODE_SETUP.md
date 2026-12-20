# Perepyk business mode — backend setup

The Android client uses the existing Supabase project for account authentication and cloud saves. The app contains only the project's publishable key; never place a service-role key in the Android assets.

## Supabase Auth

1. In **Authentication → URL Configuration**, add this exact additional redirect URL:
   `perepyk://auth/callback`
2. In **Authentication → Sign In / Providers**, enable Email (password) sign-in.
3. To enable Google sign-in, enable Google and enter the OAuth Client ID and Client Secret from Google Cloud. In Google Cloud, add this Supabase callback URL as an authorized redirect URI:
   `https://otefbqxfeeoepasxmqzg.supabase.co/auth/v1/callback`
4. Enable leaked-password protection in **Authentication → Password Security**. The current Supabase security advisor reports this setting as disabled, so treat enabling it as a release prerequisite.
5. Keep email confirmation enabled if desired. Confirmation links are routed back through the Perepyk deep link.

## Cloud save storage

Migration `20261219220330_create_business_cloud_saves.sql` creates `public.business_saves`. Row Level Security is enabled. The verified policies allow authenticated users to read, insert, update, and delete only rows where `user_id = auth.uid()`; the UPDATE policy includes both `USING` and `WITH CHECK`. Do not weaken these ownership checks. Guest progress remains local until the player signs in and chooses to upload it.

## Notes

- The Supabase project has finite plan-based database, storage, and bandwidth limits; it is not unlimited.
- Never ship a service-role key in the app.
- Local saves and file export/import remain available if the network or Supabase is unavailable.

# Perepyk Supabase backend

Project ref: `otefbqxfeeoepasxmqzg`
Project URL: `https://otefbqxfeeoepasxmqzg.supabase.co`
Region: `us-east-1`

## Current server foundation

- Private schema `private`; not exposed to the Data API.
- `private.admin_allowlist` stores authorized Supabase Auth user UUIDs.
- RLS is enabled and all client-role access is revoked.
- Edge Function `admin-check` is deployed with JWT verification enabled.
- The function validates the Supabase Auth session and checks the user's UUID against the private allowlist. Errors fail closed.
- The allowlist is empty. No account is currently authorized as an admin.

## Android integration in this branch

- The app includes a Google sign-in entry in Settings.
- OAuth is opened in the external browser and returns through `com.perekupe.app://auth-callback`.
- The app uses only the public Supabase publishable key.
- The server-verified admin status panel appears only after the Edge Function confirms the user's UUID.
- Guest mode and local game save/import/export remain independent of Supabase.

## Owner setup still required

Follow [ANDROID_SETUP.md](./ANDROID_SETUP.md) to:
1. Add `com.perekupe.app://auth-callback` to Supabase Auth Redirect URLs.
2. Enable Google provider and add Google OAuth Client ID and Client Secret in Supabase Dashboard.
3. Sign in once and add the resulting Auth UUID to `private.admin_allowlist`.

Never commit OAuth client secrets, Supabase secret keys, service-role keys, or user tokens.

## Important limitation

The admin panel in this first integration only displays the server-verified admin status. No privileged admin actions are exposed yet. Do not merge or publish an APK until the Google OAuth flow and guest/offline/save/import/export regression tests pass.

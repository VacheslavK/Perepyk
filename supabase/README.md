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
- The allowlist is empty until the owner account is enrolled. No account currently has admin rights.

## Android integration in this branch

- Settings includes email/password account creation and sign-in using Supabase Auth.
- The app uses only the public Supabase publishable key.
- The server-verified admin status panel appears only after the Edge Function confirms the user's UUID.
- Guest mode and local game save/import/export remain independent of Supabase.
- Google OAuth scaffolding remains available for a later setup, but Google credentials are not required for initial owner enrollment.

## Owner enrollment

Follow [ANDROID_SETUP.md](./ANDROID_SETUP.md):
1. Create an account in the game using an email address controlled by the owner.
2. Confirm the email if Supabase requests it, then sign in.
3. Retrieve that user's Supabase Auth UUID and insert it into `private.admin_allowlist` using a trusted SQL session.

Never commit OAuth client secrets, Supabase secret keys, service-role keys, passwords, or user tokens.

## APK build checks

Pull requests targeting `main` run the Android debug APK build workflow. A successful run uploads the `Perepyk-debug-apk` artifact for 14 days. A successful build confirms compilation only; it does not replace device testing of authentication or game/save behavior.

## Important limitation

The admin panel in this foundation only displays the server-verified admin status. No privileged admin actions are exposed yet. Do not merge or publish an APK until email registration/sign-in and guest/offline/save/import/export regression tests pass.

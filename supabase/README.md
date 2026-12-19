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
- No admin UUID has been added yet. Therefore no user is currently authorized as an admin.

## Client configuration

The Android app may use the project URL above and the Supabase **publishable** key from Supabase Dashboard > Project Settings > API Keys. A publishable key is public by design; never put a secret key or service-role key in the APK.

## Remaining setup

1. Enable Google as a Supabase Auth provider using OAuth credentials created in the owner's Google Cloud Console.
2. Sign in once from the app and obtain the Supabase Auth user UUID.
3. Add only that verified UUID to `private.admin_allowlist` from a trusted admin-only path.
4. Integrate Google sign-in and the admin-check call into Android on a feature branch; leave local save/export/import behavior unchanged.
5. Test guest mode, offline play, sign-in, non-admin denial, and admin authorization before merging.

Do not commit OAuth client secrets, Supabase secret keys, service-role keys, or user tokens.

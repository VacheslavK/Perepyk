# Perepyk business mode — backend setup

The Android client uses the existing Supabase project for account authentication and cloud saves. The app contains only the project's publishable key; never place a service-role key in the Android assets.

## Supabase Auth

1. In **Authentication → URL Configuration**, add this exact additional redirect URL:
   `perepyk://auth/callback`
2. In **Authentication → Sign In / Providers**, enable Email (password) sign-in.
3. To enable Google sign-in, enable Google and enter the OAuth Client ID and Client Secret from Google Cloud. In Google Cloud, add this Supabase callback URL as an authorized redirect URI:
   `https://otefbqxfeeoepasxmqzg.supabase.co/auth/v1/callback`
4. **Prevent use of leaked passwords** is a plan-limited Supabase Auth feature (Pro and above). If the project is on the Free plan, the Dashboard may show it as unavailable. Do not upgrade solely for this toggle; document the remaining Auth security warning instead. The Perepyk client enforces a minimum of 8 characters, but that is not a substitute for checking compromised passwords.
5. Keep **Secure email change**, **Secure password change**, and **Require current password when updating** enabled. Email confirmation can remain enabled; confirmation links must return to the configured Perepyk redirect URL.
6. For native Android email confirmation with PKCE, open **Authentication → Emails → Confirm signup** and set the confirmation link to this template URL (keep the HTML-escaped `&amp;` separators):
   ```html
   <h2>Подтверждение адреса Perepyk</h2>
   <p>Нажми ссылку, чтобы подтвердить email и завершить регистрацию.</p>
   <p><a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">Подтвердить email</a></p>
   ```
   The app sends `perepyk://auth/callback` as `redirect_to`; this template passes the one-time token hash directly to the Android deep link, where the app verifies it with Supabase. Do not use the default `{{ .ConfirmationURL }}` for this native PKCE flow.

## Cloud save storage

Migration `20261219220330_create_business_cloud_saves.sql` creates `public.business_saves`. Row Level Security is enabled. The verified policies allow authenticated users to read, insert, update, and delete only rows where `user_id = auth.uid()`; the UPDATE policy includes both `USING` and `WITH CHECK`. Do not weaken these ownership checks. Guest progress remains local until the player signs in and chooses to upload it.

## Notes

- The Supabase project has finite plan-based database, storage, and bandwidth limits; it is not unlimited.
- Never ship a service-role key in the app.
- Local saves and file export/import remain available if the network or Supabase is unavailable.

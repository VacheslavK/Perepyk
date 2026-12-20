# Perepyk 3.3 release signing

The Release workflow is manual: **Actions → Build Perepyk Release APK → Run workflow**.

## Required GitHub Actions secrets

Add these under **Settings → Secrets and variables → Actions → New repository secret**:

- `ANDROID_KEYSTORE_BASE64`: the complete one-line Base64 content of the supplied `PEREPYK_KEYSTORE_BASE64.txt`.
- `ANDROID_KEYSTORE_PASSWORD`: the password supplied separately with the keystore.
  
The key alias is fixed in the workflow as `perepyk-release`. The keystore is PKCS#12.

## Important key custody

Keep at least two secure offline backups of the original `perepyk-release.jks` and password. Never commit either file or password to the repository. Every future Android update must use this exact same keystore and alias. Losing it can prevent updates from installing over this app.

The workflow refuses to build unless the required secrets exist, runs the same JavaScript and business/save tests as the debug workflow, builds Release, verifies the APK signature with apksigner, and uploads the APK as a 30-day artifact.

## Release prerequisites outside the build

Supabase currently reports leaked-password protection as disabled. Enable it in Authentication → Password Security before enabling email/password sign-in for production. Google OAuth provider credentials and redirect settings must also be configured and tested before advertising Google sign-in as available. These dashboard settings are not changed by the APK workflow.

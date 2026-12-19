# Perepyk secure admin backend (foundation)

This change adds the server-side authorization foundation only. It deliberately
does **not** expose a local admin panel or any privileged mutation yet.

## Security model

- Normal gameplay remains local/offline.
- Admin access is checked by a callable Cloud Function, not by a flag in the APK.
- The function requires a Firebase-authenticated user whose UID and verified
  email both match the two server-side parameters.
- Missing parameters deny every request.
- Firestore rules deny all direct client access by default.
- Do not put service-account keys, private keys, or admin secrets in the app.

## One-time Firebase project setup

A Firebase project and Android app registration are required before deployment.
The Android package name is `com.perekupe.app`.

1. Create/select a Firebase project and enable **Authentication → Google**.
2. Register the Android app and add its `google-services.json` to
   `app/google-services.json` (do not commit private service-account keys).
3. Sign in once with the intended administrator Google account. Obtain that
   Firebase Authentication user's UID from the Firebase console.
4. Configure function parameters `PEREPYK_ADMIN_UID` (that UID) and
   `PEREPYK_ADMIN_EMAIL` (the same verified Google email) in the deployment
   environment. Keep them server-side.
5. Deploy Cloud Functions and Firestore rules.

The project still needs the Android Firebase Auth / Google sign-in integration
and a callable-function client in the app before an admin screen can be enabled.
Those steps require the Firebase project's generated Android configuration and
the administrator UID. Until then, the game must not claim that admin access is
secured or show privileged controls.

## Deploy

From a trusted development environment with Firebase CLI authenticated:

```sh
cd functions && npm install
cd ..
firebase deploy --only functions,firestore:rules
```

Review billing and project plan limits before enabling paid resources.

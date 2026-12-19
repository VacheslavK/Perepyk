const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineString } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");

initializeApp();

// These values are configured on the Firebase project, never shipped in the APK.
// An empty or missing value intentionally denies every caller.
const ADMIN_UID = defineString("PEREPYK_ADMIN_UID", { default: "" });
const ADMIN_EMAIL = defineString("PEREPYK_ADMIN_EMAIL", { default: "" });

function requireAdmin(request) {
  const user = request.auth;
  const expectedUid = ADMIN_UID.value().trim();
  const expectedEmail = ADMIN_EMAIL.value().trim().toLowerCase();

  if (!user || !expectedUid || !expectedEmail) {
    throw new HttpsError("permission-denied", "Administrator access is not configured.");
  }

  const email = String(user.token.email || "").trim().toLowerCase();
  const verified = user.token.email_verified === true;
  if (user.uid !== expectedUid || email !== expectedEmail || !verified) {
    throw new HttpsError("permission-denied", "Administrator access denied.");
  }
  return { uid: user.uid, email };
}

// Safe connectivity/authorization probe for the future in-game admin panel.
// No administrative mutation is exposed until its specific server-side
// validation and audit logging have been implemented.
exports.adminCheck = onCall({ region: "us-central1" }, async (request) => {
  const admin = requireAdmin(request);
  return { authorized: true, email: admin.email };
});

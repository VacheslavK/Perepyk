"use strict";
const fs = require("fs");
const assert = require("assert");

const read = (path) => fs.readFileSync(path, "utf8");
const manifest = read("app/src/main/AndroidManifest.xml");
const activity = read("app/src/main/java/com/perekupe/app/MainActivity.java");
const cloud = read("app/src/main/assets/business-cloud.js");
const business = read("app/src/main/assets/business-mode.js");

const checks = [];
function check(name, condition) {
  assert.ok(condition, name);
  checks.push(name);
}

// Android must receive only the explicit Perepyk OAuth callback deep link.
check("OAuth deep link scheme/host/path",
  /android:scheme="perepyk"\s+android:host="auth"\s+android:path="\/callback"/.test(manifest));
check("singleTop activity receives callbacks while already open",
  /android:launchMode="singleTop"/.test(manifest) && /void onNewIntent\(Intent intent\)/.test(activity));
check("OAuth browser launch is restricted to the Supabase authorize endpoint",
  /"https"\.equals\(uri\.getScheme\(\)\)/.test(activity) &&
  /"otefbqxfeeoepasxmqzg\.supabase\.co"\.equals\(uri\.getHost\(\)\)/.test(activity) &&
  /"\/auth\/v1\/authorize"\.equals\(uri\.getPath\(\)\)/.test(activity));
check("native callback is safely quoted before JavaScript delivery",
  /JSONObject\.quote\(authUrl\)/.test(activity) &&
  /PerepykAuth\.handleCallback/.test(activity));
check("cold-start and warm-start deep links are both routed",
  /getIntent\(\)\.getData\(\)/.test(activity) &&
  /pendingAuthUrl = intent\.getDataString\(\)/.test(activity) &&
  /deliverPendingAuthUrl\(\)/.test(activity));

// PKCE must bind the callback to the verifier and the locally generated state.
check("PKCE challenge uses SHA-256 and S256",
  /digest\(verifier\)/.test(cloud) && /code_challenge_method=s256/.test(cloud));
check("OAuth callback verifies state before exchanging the code",
  /got!==expected/.test(cloud) &&
  /grant_type=pkce/.test(cloud) &&
  /code_verifier:verifier/.test(cloud));
check("PKCE verifier and state are cleared after an auth response",
  /localStorage\.removeItem\(VERIFIER_KEY\)/.test(cloud) &&
  /localStorage\.removeItem\(STATE_KEY\)/.test(cloud));

// Cloud replacement must preserve a local rollback path and validate payloads.
check("cloud payloads are validated before use",
  /function validPayload\(p\)/.test(cloud) &&
  /function replaceCloudState\(next\)/.test(business) &&
  /validBusinessState\(next\)/.test(business));
check("local progress is backed up before cloud replacement",
  /backupLocalBeforeCloudReplace\(\)/.test(cloud) &&
  /localStorage\.setItem\(LOCAL_BACKUP_KEY/.test(cloud));
check("failed local cloud replacement rolls back the prior save",
  /previousRaw===null/.test(business) &&
  /localStorage\.setItem\(KEY,previousRaw\)/.test(business));

// Native save-file exchange must preserve the existing progress on invalid imports.
const index = read("app/src/main/assets/index.html");
check("legacy export includes a versioned save package",
  /format:"perepyk-save",formatVersion:1/.test(index) &&
  /AndroidBridge\.exportSave\(payload\)/.test(index));
check("legacy import validates save structure before writing",
  /Array\.isArray\(saved\.shop\)/.test(index) &&
  /Array\.isArray\(saved\.stock\)/.test(index) &&
  index.indexOf("Storage.set(\"perekup_save\",saveRaw)") >
    index.indexOf('throw new Error("Файл сохранения повреждён или несовместим")'));
check("legacy import creates a backup before replacing progress",
  index.indexOf('Storage.set("perekup_import_backup"') <
    index.indexOf('Storage.set("perekup_save",saveRaw)'));
check("business import validates version and preserves prior save",
  /format:"perepyk-business-save",formatVersion:1/.test(business) &&
  /KEY\+"_before_import"/.test(business) &&
  /validBusinessState\(pkg\.data\)/.test(business));
check("native file picker enforces size limit and safely quotes imported JSON",
  /buffer\.size\(\) \+ count > 15000000/.test(activity) &&
  /JSONObject\.quote\(json\)/.test(activity) &&
  /ACTION_OPEN_DOCUMENT/.test(activity));
check("native export writes UTF-8 data and clears pending payload",
  /out\.write\(pendingExport\.getBytes\(StandardCharsets\.UTF_8\)\)/.test(activity) &&
  /finally\s*\{\s*pendingExport = null;/.test(activity));
// Password login must be explicitly covered and Android requests carry a stable client marker.
check("Android Supabase requests carry a stable client identifier",
  /X-Client-Info":"perepyk-android\/3\.5"/.test(cloud));
check("email/password login sends the entered credentials to the password grant endpoint",
  /request\("\/auth\/v1\/token\?grant_type=password",\{method:"POST",headers:headers\(\),body:JSON\.stringify\(\{email,password\}\)\}\)/.test(cloud));
check("password login stores the returned session only after a successful response",
  /else d=await request\("\/auth\/v1\/token\?grant_type=password"[\s\S]*?store\(\{\.\.\.d,expires_at:Date\.now\(\)\/1000\+\(d\.expires_in\|\|3600\)\}\)/.test(cloud));

// Password recovery must use PKCE and require an authenticated password update.
check("password recovery requests a PKCE recovery link",
  /request\("\/auth\/v1\/recover\?redirect_to="[\s\S]*?code_challenge:challenge,code_challenge_method:"s256"/.test(cloud));
check("password recovery callback is accepted and opens the new-password form",
  /flow!=="email_signup"&&flow!=="email_recovery"/.test(cloud) &&
  /if\(flow==="email_recovery"\)\{renderPasswordRecovery\(\);return true\}/.test(cloud) &&
  /if\(type==="recovery"\)\{renderPasswordRecovery\(\);return true\}/.test(cloud));
check("new password is updated only with a recovery session",
  /await request\("\/auth\/v1\/user",\{method:"PUT",headers:headers\(s\.access_token\),body:JSON\.stringify\(\{password:p\}\)\}\)/.test(cloud));

// Email signup must use PKCE so confirmation returns an exchangeable code.
check("email signup creates and sends an S256 PKCE challenge",
  /code_challenge:challenge/.test(cloud) &&
  /code_challenge_method:"s256"/.test(cloud) &&
  /localStorage.setItem\(FLOW_KEY,"email_signup"\)/.test(cloud));
check("callback accepts email-signup PKCE without weakening Google state checks",
  /flow==="google"/.test(cloud) &&
  /got!==expected/.test(cloud) &&
  /flow!=="email_signup"/.test(cloud) &&
  /grant_type=pkce/.test(cloud));
check("auth flow marker is cleared after callback processing",
  /localStorage.removeItem\(FLOW_KEY\)/.test(cloud));
check("email confirmation token hash creates a session and starts cloud reconciliation",
  /token_hash:tokenHash/.test(cloud) &&
  /await initialCloudCheck\(\)/.test(cloud) &&
  /if\(!d\.access_token\)throw new Error/.test(cloud));
check("setup documents the native PKCE confirmation deep link template",
  /\{\{ \.RedirectTo \}\}\?token_hash=\{\{ \.TokenHash \}\}&amp;type=email/.test(read("docs/BUSINESS_MODE_SETUP.md")));
console.log("Android auth and cloud-save wiring checks: " + checks.length + " passed.");
checks.forEach((name, i) => console.log((i + 1) + ". " + name));

check("Android lifecycle checkpoints rental timers before pausing WebView",
  activity.includes("window.PerepykLifecycle.onBackground") &&
  activity.includes("protected void onPause()") &&
  activity.includes("webView.pauseTimers()"));
check("Android resumes WebView timers and settles offline rent before online play",
  activity.includes("protected void onResume()") &&
  activity.includes("webView.resumeTimers()") &&
  activity.includes("window.PerepykLifecycle.onForeground"));
check("rapid pause/resume cannot pause a foreground WebView from a stale callback",
  activity.includes("lifecycleGeneration") && activity.includes("!activityResumed"));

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

console.log("Android auth and cloud-save wiring checks: " + checks.length + " passed.");
checks.forEach((name, i) => console.log((i + 1) + ". " + name));

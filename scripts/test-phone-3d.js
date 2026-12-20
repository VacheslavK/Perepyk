const assert = require("assert");
const fs = require("fs");
const source = fs.readFileSync("app/src/main/assets/business-3d.js", "utf8");
function pass(label, condition) { assert.ok(condition, label); console.log("PASS " + label); }
const checks = [
  ["dedicated keypad geometry", "function buildKeypadPhone("],
  ["dedicated foldable geometry", "function buildFoldablePhone("],
  ["Nokia 3310 keypad variant", "3310|nokia.?3310"],
  ["rugged phone geometry", "tank=/bq.?2432|tank/.test(n)"],
  ["Fold and Flip name normalization", "z[\\s_-]*fold|z[\\s_-]*flip"],
  ["foldable models routed to split geometry", "if(isFoldable)return buildFoldablePhone"],
  ["iPhone Duo has Apple dimensional profile", "width:164.6,height:117.8,thickness:5.2,cameraScale:1.0,cameraLayout:\"iphone-duo\""],
  ["iPhone Duo has its own rear camera and cover display geometry", "if(duo){"],
  ["button phones routed to keypad geometry", "return buildKeypadPhone(nonPhone,wear,defects,profile)"]
];
let failed = 0;
for (const [label, snippet] of checks) {
  const ok = source.includes(snippet);
  process.stdout.write((ok ? "PASS " : "FAIL ") + label + "\\n");
  if (!ok) failed++;
}
if (failed) process.exit(1);

const html = fs.readFileSync("app/src/main/assets/index.html", "utf8");
const catalogStart = html.indexOf("const MODELS=[");
const catalogEnd = html.indexOf("\n];", catalogStart);
assert.ok(catalogStart >= 0 && catalogEnd > catalogStart, "phone catalogue block not found");
const catalog = [...html.slice(catalogStart, catalogEnd).matchAll(/name:"([^"]+)"/g)].map(m => m[1]);
const profileStart = source.indexOf("const MODEL_PROFILES=[");
const profileEnd = source.indexOf("\n];", profileStart);
assert.ok(profileStart >= 0 && profileEnd > profileStart, "3D model profile table not found");
const profilePatterns = [...source.slice(profileStart, profileEnd).matchAll(/match:\/(.*?)\/,/g)].map(m => new RegExp(m[1]));
const normalized = name => name.toLowerCase().replace(/[_-]+/g, " ");
const missingProfiles = catalog.filter(name => !profilePatterns.some(pattern => pattern.test(name.toLowerCase()) || pattern.test(normalized(name))));
assert.equal(catalog.length, 171, "catalogue should contain 171 phone models");
assert.deepEqual(missingProfiles, [], "every catalogue phone must have its own physical profile");
pass("all 171 phone models have individual dimension profiles", missingProfiles.length === 0);
const profileRows = [...source.slice(profileStart, profileEnd).matchAll(/\{match:\/\^(.*?)\$\/,([^}]+)\}/g)].map(m => ({ pattern: new RegExp("^" + m[1] + "$"), fields: m[2] }));
const missingCameraCounts = catalog.filter(name => !profileRows.some(row => row.pattern.test(name.toLowerCase()) && /cameraCount:\d+/.test(row.fields)));
assert.deepEqual(missingCameraCounts, [], "every catalogue phone must have an individual rear-camera count");
pass("all 171 phone models have individual rear-camera counts", missingCameraCounts.length === 0);
pass("rear camera count drives model geometry", source.includes("cameraCount=Math.max(1,Math.min(5,profile?.cameraCount"));
pass("keypad phones use their own dimensions", source.includes("function buildKeypadPhone(name,wear,defects,profile)"));
pass("brand-specific rear camera layouts exist", ["isHonor","isHuawei","isOppo","isVivo","isAsus","isRealme","isTecno"].every(x => source.includes(x)));
pass("iPhone Duo has an Apple-specific dimensional profile", source.includes('width:164.6,height:117.8,thickness:5.2'));

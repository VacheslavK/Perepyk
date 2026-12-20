const fs = require("fs");
const source = fs.readFileSync("app/src/main/assets/business-3d.js", "utf8");
const checks = [
  ["dedicated keypad geometry", "function buildKeypadPhone("],
  ["dedicated foldable geometry", "function buildFoldablePhone("],
  ["Nokia 3310 keypad variant", "3310|nokia.?3310"],
  ["rugged and feature phone variants", "tank|d514|e181|xenium"],
  ["Fold and Flip name normalization", "z[\\s_-]*fold|z[\\s_-]*flip"],
  ["foldable models routed to split geometry", "if(isFoldable)return buildFoldablePhone"],
  ["iPhone Duo has Apple dimensional profile", "width:164.6,height:117.8,thickness:5.2,cameraScale:1.0,cameraLayout:\"iphone-duo\""],
  ["iPhone Duo has its own rear camera and cover display geometry", "if(duo){\\n   roundedBox(v,-w*.29,h*.34,-t*.65,.48,.28"],
  ["button phones routed to keypad geometry", "return buildKeypadPhone(nonPhone,wear,defects)"]
];
let failed = 0;
for (const [label, snippet] of checks) {
  const ok = source.includes(snippet);
  process.stdout.write((ok ? "PASS " : "FAIL ") + label + "\\n");
  if (!ok) failed++;
}
if (failed) process.exit(1);

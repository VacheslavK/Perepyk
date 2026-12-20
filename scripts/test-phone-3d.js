const fs = require("fs");
const source = fs.readFileSync("app/src/main/assets/business-3d.js", "utf8");
const checks = [
  ["dedicated keypad geometry", /function buildKeypadPhone\(/],
  ["dedicated foldable geometry", /function buildFoldablePhone\(/],
  ["Nokia 3310 keypad variant", /3310\|nokia\.\?3310/],
  ["rugged and feature phone variants", /tank\|d514\|e181\|xenium/],
  ["Fold and Flip name normalization", /z\[\\s_\-\]\*fold\|z\[\\s_\-\]\*flip/],
  ["foldable models routed to split geometry", /if\(isFoldable\)return buildFoldablePhone/],
  ["button phones routed to keypad geometry", /return buildKeypadPhone\(nonPhone,wear,defects\)/]
];
let failed = 0;
for (const [label, pattern] of checks) {
  const ok = pattern.test(source);
  process.stdout.write((ok ? "PASS " : "FAIL ") + label + "\n");
  if (!ok) failed++;
}
if (failed) process.exit(1);

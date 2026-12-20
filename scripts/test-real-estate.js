const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("app/src/main/assets/index.html", "utf8");
const catalogStart = html.indexOf("const PROPERTY_CATALOG=[");
const catalogEnd = html.indexOf("\\n];", catalogStart);
assert.ok(catalogStart >= 0 && catalogEnd > catalogStart, "Property catalog not found");
const catalog = html.slice(catalogStart, catalogEnd);
const keys = [...catalog.matchAll(/key:"([^"]+)"/g)].map(m => m[1]);
assert.equal(keys.length, 36, "Expected 36 properties total (6 existing + 30 new)");
assert.equal(new Set(keys).size, keys.length, "Property keys must be unique");
console.log("PASS 36 unique property listings");

assert.ok(html.includes("PROPERTY_ONLINE_RENT_PERIOD=10*60*1000"), "Online rent period must be 10 minutes");
assert.ok(html.includes("PROPERTY_OFFLINE_RENT_PERIOD=60*60*1000"), "Offline rent period must be 1 hour");
assert.ok(html.includes("propertyRentScheduleVersion:PROPERTY_RENT_SCHEDULE_VERSION"), "Rent schedule version must be saved");
assert.ok(html.includes("s.propertyRentScheduleVersion!==PROPERTY_RENT_SCHEDULE_VERSION"), "Old saves must be migrated safely");
assert.ok(html.includes("processPropertyRent(Date.now(),false,true)"), "Offline rent must be settled on load");
assert.ok(html.includes('document.addEventListener("visibilitychange"'), "Background/foreground transitions must be handled");
assert.ok(html.includes('window.addEventListener("pagehide"'), "Closing the app must checkpoint rental time");
console.log("PASS rental intervals, migration and lifecycle handling");

const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter(m => !/\\bsrc\\s*=/.test(m[1]) && m[2].trim());
for (let i = 0; i < scripts.length; i++) {
  try { new Function(scripts[i][2]); }
  catch (error) { throw new Error("Inline script " + (i + 1) + " syntax error: " + error.message); }
}
console.log("PASS inline JavaScript syntax");

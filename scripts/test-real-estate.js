const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("app/src/main/assets/index.html", "utf8");
const catalogStart = html.indexOf("const PROPERTY_CATALOG=[");
const catalogEnd = html.indexOf("\n];", catalogStart);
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
assert.ok(html.includes("processPropertyRent(rentLoadAt,false,true)"), "Offline rent must be settled on load");
assert.ok(html.includes('document.addEventListener("visibilitychange"'), "Background/foreground transitions must be handled");
assert.ok(html.includes('window.addEventListener("pagehide"'), "Closing the app must checkpoint rental time");
console.log("PASS rental intervals, migration and lifecycle handling");

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(m => !/\bsrc\s*=/.test(m[1]) && m[2].trim());
for (let i = 0; i < scripts.length; i++) {
  try { new Function(scripts[i][2]); }
  catch (error) { throw new Error("Inline script " + (i + 1) + " syntax error: " + error.message); }
}
console.log("PASS inline JavaScript syntax");


function extractFunction(name) {
  const marker = "function " + name + "(";
  const start = html.indexOf(marker);
  assert.ok(start >= 0, "Missing function " + name);
  const brace = html.indexOf("{", start);
  let depth = 0, quote = null, escaped = false;
  for (let i = brace; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "\`") { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error("Unclosed function " + name);
}
const rentFunction = extractFunction("processPropertyRent");
const createRentHarness = new Function("properties", "money", "propertyTotalRent",
  "PROPERTY_ONLINE_RENT_PERIOD", "PROPERTY_OFFLINE_RENT_PERIOD", "saveGame",
  rentFunction + ";return {processPropertyRent,get money(){return money},get total(){return propertyTotalRent}};");
const minute = 60 * 1000, startAt = 1_000_000_000;
const property = {id:1,rent:1000,onlineRentMs:0,offlineRentMs:0,lastOnlineRentAt:startAt,lastOfflineRentAt:0};
const rent = createRentHarness([property],0,0,10*minute,60*minute,()=>true);

// 9 minutes online, 59 minutes offline, then 9 minutes online.
rent.processPropertyRent(startAt+9*minute,false,false);
property.lastOnlineRentAt=0;property.lastOfflineRentAt=startAt+9*minute;
rent.processPropertyRent(startAt+68*minute,false,true);
property.lastOfflineRentAt=0;property.lastOnlineRentAt=startAt+68*minute;
rent.processPropertyRent(startAt+77*minute,false,false);
assert.equal(rent.money,1000,"18 online minutes must produce exactly one online rent payment");
assert.equal(property.onlineRentMs,8*minute,"Online remainder must survive backgrounding");
assert.equal(property.offlineRentMs,59*minute,"Offline remainder must be tracked separately");

// One more offline minute completes the independent 60-minute offline interval.
property.lastOnlineRentAt=0;property.lastOfflineRentAt=startAt+77*minute;
rent.processPropertyRent(startAt+78*minute,false,true);
assert.equal(rent.money,2000,"The 60-minute offline interval must pay once");
assert.equal(property.offlineRentMs,0);
console.log("PASS separate online/offline rent remainders across app lifecycle");

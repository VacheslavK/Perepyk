"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const html = fs.readFileSync("app/src/main/assets/index.html", "utf8");

const catalogMatch = html.match(/const PROPERTY_CATALOG=(\[[\s\S]*?\n\]);/);
assert.ok(catalogMatch, "property catalog must exist");
const catalog = vm.runInNewContext("(" + catalogMatch[1] + ")");
assert.equal(catalog.length, 36, "catalog must contain the original six plus 30 new properties");
assert.equal(new Set(catalog.map(p => p.key)).size, 36, "property keys must be unique");
for (const item of catalog) {
  assert.ok(item.name && item.city && item.type && item.area && item.description, "every property needs complete listing details");
  assert.ok(Number.isFinite(item.price) && item.price > 0, "every property needs a positive purchase price");
  assert.ok(Number.isFinite(item.rent) && item.rent > 0, "every property needs a positive rent payment");
}

const fnStart = html.indexOf("function processPropertyRent(now,shouldSave,mode){");
assert.notEqual(fnStart, -1, "rent processing function must exist");
let depth = 0, fnEnd = -1, opened = false;
for (let i = html.indexOf("{", fnStart); i < html.length; i++) {
  if (html[i] === "{") { depth++; opened = true; }
  else if (html[i] === "}") {
    depth--;
    if (opened && depth === 0) { fnEnd = i + 1; break; }
  }
}
assert.notEqual(fnEnd, -1, "rent processing function must be balanced");
const rentFn = html.slice(fnStart, fnEnd);
const harness = `
const PROPERTY_ACTIVE_PERIOD=10*60*1000+1;
const PROPERTY_OFFLINE_PERIOD=60*60*1000;
let money=0, propertyTotalRent=0, saves=0;
let properties=[{id:1,rent:1000,lastRentAt:1,activeRentProgressMs:0,offlineRentProgressMs:0,rentMode:"active"}];
function saveGame(){saves++;}
${rentFn}
globalThis.state={get money(){return money},get total(){return propertyTotalRent},get property(){return properties[0]},get saves(){return saves},run:(t,mode)=>processPropertyRent(t,true,mode)};
`;
const context = vm.runInNewContext(harness);
context.state.run(9*60*1000+1, "active");
assert.equal(context.state.money, 0, "active rent must not pay before ten minutes");
context.state.run(10*60*1000+1, "active");
assert.equal(context.state.money, 1000, "active rent must pay at ten minutes");
context.state.run(10*60*1000+1, "offline");
context.state.run(69*60*1000+1+1, "offline");
assert.equal(context.state.money, 1000, "offline rent must not pay before one hour");
context.state.run(70*60*1000+1, "offline");
assert.equal(context.state.money, 2000, "offline rent must pay at one hour");
context.state.run(80*60*1000+1, "active");
context.state.run(89*60*1000+1+1, "active");
assert.equal(context.state.money, 2000, "active schedule must resume after returning");
context.state.run(90*60*1000+1, "active");
assert.equal(context.state.money, 3000, "active schedule must pay after ten active minutes");
assert.ok(context.state.saves > 0, "rent progress and mode changes must be persisted");
context.state.run(95*60*1000+1, "active");
context.state.run(95*60*1000+1, "offline");
context.state.run(155*60*1000+1, "offline");
assert.equal(context.state.money, 4000, "offline progress must be independent of active progress");
context.state.run(160*60*1000+1, "active");
context.state.run(165*60*1000+1, "active");
assert.equal(context.state.money, 5000, "partial active progress must survive an offline interval");
assert.match(html, /каждые 10 минут, пока игра открыта, и каждый час вне игры/);
console.log("Real estate tests passed: 36 listings, unique keys, 10-minute active rent, 1-hour offline rent, and mode switching.");

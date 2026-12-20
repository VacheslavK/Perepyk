const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const businessPath = path.join(process.cwd(), "app/src/main/assets/business-mode.js");
const source = fs.readFileSync(businessPath, "utf8");

function extractFunction(name, endMarker) {
  const start = source.indexOf("function " + name + "(");
  assert.notEqual(start, -1, "Missing function: " + name);
  const end = endMarker
    ? source.indexOf(endMarker, start + 10)
    : source.indexOf("\nfunction ", start + 10);
  assert.notEqual(end, -1, "Missing end marker for: " + name);
  return source.slice(start, end).trim();
}

function runFunction(name, params, values, invocation, endMarker) {
  const body = extractFunction(name, endMarker);
  return new Function(...params, body + "\n" + invocation)(...values);
}

function pass(name, condition) {
  assert.ok(condition, name + " failed");
  console.log("PASS " + name);
}

const now = Date.now();
const day = 86400000;

// Catalog IDs must be unique and all competitor seed products must exist.
const catalogStart = source.indexOf("const marketCatalog=");
const catalogEnd = source.indexOf("\nfunction marketOffersFor", catalogStart);
assert.ok(catalogStart >= 0 && catalogEnd > catalogStart, "Market catalog block not found");
const catalogBlock = source.slice(catalogStart, catalogEnd);
const catalogIds = [...catalogBlock.matchAll(/id:"([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(catalogIds).size, catalogIds.length, "Duplicate catalog product IDs");
const seedSource = extractFunction("seedCompetitors");
const competitorGroups = [...seedSource.matchAll(/ids:\[([^\]]+)\]/g)];
const competitorIds = competitorGroups.flatMap(m => [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]));
assert.ok(competitorIds.length > 0, "Competitor seed catalog is empty");
assert.deepEqual(competitorIds.filter(id => !catalogIds.includes(id)), [], "Competitor references missing catalog products");
pass("catalog and competitor references", true);

// Market prices catch up missed days, respond to category events, and stay bounded.
{
  const state = {
    marketPriceFactors: {},
    nextMarketPriceUpdateAt: now - 2 * day,
    marketEvents: [{ startedAt: now - 2 * day, endsAt: now + day, category: "Смартфон", multiplier: 1.2 }],
    competitors: [{ offers: [{ productId: "phone", stock: 2 }] }]
  };
  let saves = 0;
  runFunction("processMarketPrices",
    ["state", "marketCatalog", "save", "screen", "render", "now"],
    [state, { us: [{ id: "phone", category: "Смартфон", price: 100 }] }, () => saves++, "overview", () => {}, now],
    "processMarketPrices(now)");
  pass("market price catch-up", state.nextMarketPriceUpdateAt > now &&
    state.marketPriceFactors.phone > 1 && state.marketPriceFactors.phone <= 1.3 && saves === 1);
}

// Rival businesses update prices, stocks, sales and daily operating state.
{
  const state = {
    marketPriceFactors: { phone: 1.1 },
    competitors: [{
      id: "rival", strategy: "Balanced", priceIndex: 1, reputation: 60, capital: 1000000,
      stores: 2, warehouses: 1, workshops: 0, employees: 10, promotionDiscount: 0,
      promotionUntil: 0, sales: 0, nextUpdateAt: now - day,
      offers: [{ productId: "phone", price: 100, stock: 10 }]
    }]
  };
  runFunction("processCompetitors",
    ["state", "marketCatalog", "save", "seedCompetitors", "now"],
    [state, { us: [{ id: "phone", price: 100 }] }, () => {}, () => [], now],
    "processCompetitors(now)");
  const rival = state.competitors[0];
  pass("competitor daily simulation", rival.nextUpdateAt > now &&
    Number.isFinite(rival.capital) && Number.isFinite(rival.offers[0].price) &&
    rival.offers[0].stock >= 0 && rival.stores >= 1 && rival.warehouses >= 1);
}

// A completed in-house component batch becomes real central-warehouse inventory.
{
  const state = {
    componentBatches: [{ status: "processing", completeAt: now - day, partId: "production_display",
      partName: "Display", quantity: 2, unitCost: 1800 }],
    inventory: []
  };
  runFunction("processComponentManufacturing",
    ["state", "productionParts", "nextInventoryId", "save", "screen", "render", "now"],
    [state, () => [{ id: "production_display", name: "Display", cost: 2500 }],
      () => 123, () => {}, "overview", () => {}, now],
    "processComponentManufacturing(now)");
  pass("component batch completion", state.componentBatches[0].status === "completed" &&
    state.inventory[0]?.quantity === 2 && state.inventory[0]?.component === true);
}

// Technology research unlocks its permanent production effect at completion.
{
  const state = { technologies: {}, technologyResearch: [
    { technologyId: "battery_tech", status: "research", completeAt: now - day }
  ] };
  runFunction("processTechnologyResearch",
    ["state", "save", "screen", "render", "now"],
    [state, () => {}, "overview", () => {}, now],
    "processTechnologyResearch(now)");
  pass("technology research completion", state.technologies.battery_tech === true &&
    state.technologyResearch[0].status === "completed");
}

// Factory construction opens the property and starts upkeep from its completion date.
{
  const state = { properties: [{ type: "factory", status: "building", constructionCompleteAt: now - day }] };
  runFunction("processPropertyConstruction",
    ["state", "save", "screen", "render", "now"],
    [state, () => {}, "overview", () => {}, now],
    "processPropertyConstruction(now)");
  pass("factory construction completion", state.properties[0].status === "open" &&
    state.properties[0].nextUpkeepAt === state.properties[0].constructionFinishedAt + 30 * day);
}

// Warehouse free-space accounting includes transit, production and component reservations.
{
  const state = {
    warehouseTransfers: [{ status: "in_transit", to: "central", quantity: 2 }],
    componentBatches: [{ status: "processing", quantity: 4 }],
    production: { batches: [{ status: "processing", quantity: 3 }] }
  };
  const free = runFunction("storageFree",
    ["state", "storageCapacity", "inventoryUnitsAt"],
    [state, () => 20, () => 5],
    "return storageFree('central');");
  pass("warehouse reservations", free === 6);
}

// Localized market prices use the dynamic factor and exchange rate.
{
  const state = { marketPriceFactors: { phone: 1.2 }, exchangeRates: { rates: { USD: 1, JPY: 150 } } };
  const countries = [{ id: "us", name: "USA", currency: "USD" }, { id: "jp", name: "Japan", currency: "JPY" }];
  const catalog = { us: [{ id: "phone", name: "Phone", price: 100, category: "Смартфон" }] };
  const us = runFunction("marketItemsFor", ["countries", "state", "marketCatalog", "countryId"],
    [countries, state, catalog, "us"], "return marketItemsFor(countryId);");
  const jp = runFunction("marketItemsFor", ["countries", "state", "marketCatalog", "countryId"],
    [countries, state, catalog, "jp"], "return marketItemsFor(countryId);");
  pass("localized market prices", us[0].price === 120 && jp[0].price === 18000 && jp[0].currency === "JPY");
}

// Default detailed smartphone design has a deterministic research quote.
{
  const elements = {
    "biz-design-mode": { value: "detailed" }, "biz-design-template": { value: "balanced" },
    "biz-design-screen": { value: "6.7" }, "biz-design-battery": { value: "long" },
    "biz-design-camera": { value: "triple" }, "biz-design-body": { value: "aluminum" },
    "biz-design-color": { value: "black" }
  };
  const quote = runFunction("productionDesignQuote", ["$"], [id => elements[id] || null],
    "return productionDesignQuote();");
  pass("custom design quote", quote.cost === 27700 && quote.days === 8);
}

// In-house component manufacturing charges the discounted cost and reserves a batch.
{
  const state = {
    properties: [{ type: "factory", status: "open" }], companyAccounts: { RUB: 10000 },
    componentBatches: [], ledger: []
  };
  const elements = { "biz-component-part": { value: "production_display" }, "biz-component-qty": { value: "3" } };
  runFunction("startComponentManufacturing",
    ["state", "productionParts", "$", "storageFree", "toast", "save", "render", "nextRecordId"],
    [state, () => [{ id: "production_display", name: "Display", cost: 2500 }],
      id => elements[id] || null, () => 10, () => {}, () => {}, () => {}, () => 1],
    "startComponentManufacturing();");
  pass("component manufacturing order", state.companyAccounts.RUB === 4600 &&
    state.componentBatches[0]?.quantity === 3 && state.componentBatches[0]?.cost === 5400);
}

// Production consumes real component unit costs and applies automation labor savings.
{
  const parts = [
    { id: "production_display", name: "Display", cost: 2500 },
    { id: "production_chipset", name: "Chipset", cost: 2200 },
    { id: "production_battery", name: "Battery", cost: 1100 },
    { id: "production_camera", name: "Camera", cost: 1300 },
    { id: "production_housing", name: "Housing", cost: 900 }
  ];
  const unitCosts = [1800, 2200, 792, 1300, 765];
  const inventory = parts.map((part, i) => ({
    id: i + 1, productId: part.id, productName: part.name, component: true,
    locationId: "central", quantity: 2, unitCost: unitCosts[i]
  }));
  const state = {
    production: { project: { name: "Perepyk One", status: "ready", design: { body: "aluminum" } }, batches: [] },
    properties: [{ type: "factory", status: "open" }],
    companyAccounts: { RUB: 10000 }, technologies: { automation_tech: true },
    inventory, ledger: []
  };
  runFunction("startProductionBatch",
    ["state", "productionParts", "productionComponentStock", "$", "storageFree", "toast", "nextRecordId", "save", "render"],
    [state, () => parts, id => {
      const item = state.inventory.find(x => x.productId === id && x.component);
      return item ? item.quantity : 0;
    }, id => id === "biz-production-quantity" ? { value: "2" } : null,
      () => 10, () => {}, () => 50, () => {}, () => {}],
    "startProductionBatch();");
  const batch = state.production.batches[0];
  pass("production material accounting", batch?.materialCost === 13714 &&
    batch.laborCost === 7000 && batch.cost === 20714 && state.companyAccounts.RUB === 3000 &&
    state.inventory.length === 0);
}

// Event advertising deducts the company budget and boosts matching-category sales.
{
  const state = {
    marketEvents: [{ id: 7, status: "active", category: "Смартфон", multiplier: 1.2,
      endsAt: now + 5 * day, choice: null, boostUntil: 0 }],
    companyAccounts: { RUB: 10000 }, ledger: []
  };
  runFunction("chooseMarketEvent",
    ["state", "toast", "save", "render", "nextRecordId"],
    [state, () => {}, () => {}, () => {}, () => 99],
    "chooseMarketEvent(7, 'advertise');", "\n\nconst $=");
  const multiplier = runFunction("marketEventMultiplier",
    ["state", "marketCatalog", "listing", "now"],
    [state, { us: [{ id: "phone", category: "Смартфон" }] },
      { productId: "phone", item: { category: "Смартфон" } }, now],
    "return marketEventMultiplier(listing, now);");
  pass("market event advertising", state.companyAccounts.RUB === 5000 &&
    state.marketEvents[0].choice === "advertise" && multiplier > 1.3);
}

console.log("Business simulation smoke tests: 12 passed.");

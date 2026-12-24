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

// 3D inspection controls must not claim every product has phone cameras.
const marketRender = extractFunction("renderMarketProduct", "function buyMarketProduct");
pass("category-specific 3D inspection labels", marketRender.includes("Чашки и оголовье") && marketRender.includes("Дисплей и порты") && marketRender.includes("Корпус и камеры") && !marketRender.includes("индивидуальной компоновкой камер"));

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
  const us = runFunction("marketItemsFor", ["countries", "state", "marketCatalog", "countryId", "marketPriceLimit", "marketMinimumPrice"],
    [countries, state, catalog, "us", () => Infinity, () => 0], "return marketItemsFor(countryId);");
  const jp = runFunction("marketItemsFor", ["countries", "state", "marketCatalog", "countryId", "marketPriceLimit", "marketMinimumPrice"],
    [countries, state, catalog, "jp", () => Infinity, () => 0], "return marketItemsFor(countryId);");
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

// Property upkeep charges the correct currency and flags arrears without seizing assets.
{
  const state = {
    properties: [{ id: "shop", name: "Shop", type: "store", status: "open", currency: "RUB",
      monthlyUpkeep: 1200, arrears: 0, nextUpkeepAt: now - day }],
    companyAccounts: { RUB: 5000 }, ledger: []
  };
  runFunction("processPropertyCosts",
    ["state", "employeeDepartmentFactor", "save", "screen", "render", "nextRecordId", "now"],
    [state, () => 0, () => {}, "properties", () => {}, () => 1, now],
    "processPropertyCosts(now);");
  pass("property upkeep payment", state.companyAccounts.RUB === 3800 &&
    state.properties[0].status === "open" && state.ledger[0].amount === -1200);
}
{
  const state = {
    properties: [{ id: "warehouse", type: "warehouse", status: "open", currency: "EUR",
      monthlyUpkeep: 900, arrears: 0, nextUpkeepAt: now - day }],
    companyAccounts: { EUR: 100 }, ledger: []
  };
  runFunction("processPropertyCosts",
    ["state", "employeeDepartmentFactor", "save", "screen", "render", "nextRecordId", "now"],
    [state, () => 0, () => {}, "properties", () => {}, () => 1, now],
    "processPropertyCosts(now);");
  pass("property insufficient funds protection", state.companyAccounts.EUR === 100 &&
    state.properties[0].status === "payment_due" && state.properties[0].dueAmount === 900);
}
{
  const state = {
    properties: [{ id: "shop", type: "store", status: "payment_due", dueAmount: 900,
      arrears: 200, nextUpkeepAt: now - day }]
  };
  runFunction("closePropertyForCosts",
    ["state", "save", "render", "toast", "Date"],
    [state, () => {}, () => {}, () => {}, Date],
    "closePropertyForCosts('shop');");
  pass("property closure preserves arrears", state.properties[0].status === "closed" &&
    state.properties[0].arrears === 1100 && state.properties[0].dueAmount === 0);
}

// Payroll records salary debt without allowing a negative company balance.
{
  const state = {
    employees: [{ id: 1, name: "Test", status: "active", salary: 2000, arrears: 0,
      nextSalaryAt: now - day, motivation: 70, fatigue: 20, experience: 0, skill: 35 }],
    companyAccounts: { RUB: 500 }, ledger: []
  };
  runFunction("processEmployeePayroll",
    ["state", "save", "screen", "render", "nextRecordId", "now"],
    [state, () => {}, "company", () => {}, () => 101, now],
    "processEmployeePayroll(now);");
  pass("payroll debt protection", state.companyAccounts.RUB === 500 &&
    state.employees[0].status === "salary_due" && state.employees[0].arrears === 2000 &&
    state.employees[0].motivation === 62);
}
{
  const state = {
    employees: [{ id: 2, name: "Test", status: "active", salary: 1000, arrears: 0,
      nextSalaryAt: now - day, motivation: 70, fatigue: 20, experience: 2, skill: 35 }],
    companyAccounts: { RUB: 5000 }, ledger: []
  };
  runFunction("processEmployeePayroll",
    ["state", "save", "screen", "render", "nextRecordId", "now"],
    [state, () => {}, "company", () => {}, () => 102, now],
    "processEmployeePayroll(now);");
  pass("payroll payment and employee progression", state.companyAccounts.RUB === 4000 &&
    state.employees[0].status === "active" && state.employees[0].experience === 3 &&
    state.employees[0].skill === 36 && state.ledger[0].amount === -1000);
}
{
  const state = {
    employees: [{ id: 3, status: "active", schedule: "part", fatigue: 50, motivation: 70,
      nextWorkdayAt: now - day + 1 }]
  };
  runFunction("processEmployeeWorkday",
    ["state", "save", "screen", "render", "now"],
    [state, () => {}, "company", () => {}, now],
    "processEmployeeWorkday(now);");
  pass("part-time employee recovery", state.employees[0].fatigue === 42 &&
    state.employees[0].nextWorkdayAt > now);
}

// A successful warehouse transfer moves the existing item without duplicating stock.
{
  const state = {
    inventory: [{ id: 11, productId: "phone", quantity: 2, unitCost: 5000,
      currency: "RUB", locationId: "central", inTransit: true }],
    properties: [{ id: "wh-1", type: "warehouse", status: "open" }],
    warehouseTransfers: [{ id: 21, itemId: 11, to: "wh-1", status: "in_transit",
      fee: 100, currency: "RUB", deliverAt: now - day }],
    companyAccounts: { RUB: 0 }, ledger: []
  };
  runFunction("processWarehouseTransfers",
    ["state", "nextRecordId", "save", "screen", "render", "now"],
    [state, () => 301, () => {}, "overview", () => {}, now],
    "processWarehouseTransfers(now);");
  pass("warehouse transfer delivery", state.warehouseTransfers[0].status === "delivered" &&
    state.inventory.length === 1 && state.inventory[0].locationId === "wh-1" &&
    !state.inventory[0].inTransit);
}

// A confirmed carrier loss removes the goods and credits compensation plus shipping.
{
  const state = {
    inventory: [{ id: 12, productId: "phone", productName: "Phone", quantity: 2,
      unitCost: 1000, currency: "RUB", locationId: "central", inTransit: true }],
    properties: [],
    warehouseTransfers: [{ id: 22, itemId: 12, to: "central", status: "in_transit",
      fee: 100, currency: "RUB", deliverAt: now - day, riskOutcome: "loss" }],
    companyAccounts: { RUB: 0 }, ledger: []
  };
  let id = 400;
  runFunction("processWarehouseTransfers",
    ["state", "nextRecordId", "save", "screen", "render", "now"],
    [state, () => ++id, () => {}, "overview", () => {}, now],
    "processWarehouseTransfers(now);");
  pass("carrier loss compensation", state.warehouseTransfers[0].status === "lost" &&
    state.inventory.length === 0 && state.companyAccounts.RUB === 1300 &&
    state.warehouseTransfers[0].compensation === 1200 &&
    state.warehouseTransfers[0].shippingRefund === 100);
}

// Completed production batches calculate defects and add only good devices to inventory.
{
  const state = {
    production: {
      project: { name: "Perepyk One", status: "research", completeAt: now - day },
      batches: [{ id: 501, modelName: "Perepyk One", quantity: 10, materialCost: 50000,
        laborCost: 40000, status: "processing", completeAt: now - day,
        design: { body: "aluminum", color: "black", camera: "triple", battery: "long", screen: "6.7" } }]
    },
    employees: [{ status: "active", assignment: "quality", skill: 100 }],
    technologies: { quality_tech: true, camera_tech: true },
    company: { reputation: 80 },
    inventory: []
  };
  const originalRandom = Math.random;
  let saves = 0;
  try {
    Math.random = () => 0.99;
    runFunction("processProduction",
      ["state", "nextInventoryId", "productionDesignSummary", "save", "screen", "render", "now"],
      [state, () => 777, d => "Test design", () => saves++, "production", () => {}, now],
      "processProduction(now);");
  } finally {
    Math.random = originalRandom;
  }
  const batch = state.production.batches[0];
  const item = state.inventory[0];
  pass("production completion and quality accounting", state.production.project.status === "ready" &&
    batch.status === "completed" && batch.good === 10 - batch.defective &&
    batch.defective >= 0 && batch.defective <= 10 && item?.quantity === batch.good &&
    item?.qualityChecked === true && item?.qualityDefects === batch.defective &&
    item?.locationId === "central" && saves === 1);
}
// Each supported country has a distinct regional assortment, not just a currency conversion.
{
  const state = { marketPriceFactors: {}, exchangeRates: { rates: { RUB: 1, USD: 1, CNY: 7, JPY: 150, EUR: 0.9, GBP: 0.8, INR: 83, TRY: 32, AED: 3.67, KRW: 1300 } } };
  const countries = [
    { id: "us", name: "USA", currency: "USD" },
    { id: "ru", name: "Russia", currency: "RUB" },
    { id: "cn", name: "China", currency: "CNY" },
    { id: "jp", name: "Japan", currency: "JPY" },
    { id: "kr", name: "South Korea", currency: "KRW" },
    { id: "de", name: "Germany", currency: "EUR" },
    { id: "gb", name: "United Kingdom", currency: "GBP" },
    { id: "in", name: "India", currency: "INR" },
    { id: "tr", name: "Turkey", currency: "TRY" },
    { id: "ae", name: "UAE", currency: "AED" }
  ];
  const ids = ["iphone17_256", "iphone17pro_256", "galaxy_s26_256", "galaxy_zfold7_256",
    "pixel10_128", "pixel10proxl_256", "sony_wh1000xm6", "sony_a7iv", "switch2",
    "kindle_paperwhite", "macbook_air_m4", "anker_powerbank", "smart_plug",
    "replacement_display", "replacement_battery", "ipad_air_m3", "galaxy_tab_s11"];
  const catalog = { us: ids.map((id, i) => ({ id, name: id, price: 100 + i, category: "Техника" })) };
  const assortments = countries.map(c => runFunction("marketItemsFor",
    ["countries", "state", "marketCatalog", "countryId", "marketPriceLimit", "marketMinimumPrice"], [countries, state, catalog, c.id, () => Infinity, () => 0],
    "return marketItemsFor(countryId);"));
  pass("regional market assortments", assortments.slice(1).every((items, i) =>
    items.length > 0 && items.map(p => p.id).join("|") !== assortments[0].map(p => p.id).join("|") &&
    items.every(p => p.currency === countries[i + 1].currency)));
}

// The mobile 3D viewer explicitly sizes the canvas and supports touch input.
{
  const viewer = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/business-3d.js"), "utf8");
  pass("mobile 3D canvas sizing and touch controls", viewer.includes('canvas.style.height="280px"') &&
    viewer.includes('canvas.style.touchAction="none"') && viewer.includes("function bindPointerGestures") && viewer.includes('canvas.addEventListener("pointerdown"') && viewer.includes('canvas.addEventListener("pointermove"') && viewer.includes('"pointerup","pointercancel","lostpointercapture"'));
  pass("WebGL compatibility inspection fallback", viewer.includes("function mountFallback") &&
    viewer.includes('if(!gl){mountFallback(canvas,id,key,initialWear);return}') && viewer.includes('canvas.getContext("2d")'));
  pass("lit 3D materials and rounded phone chassis", viewer.includes("function litGeometry") &&
    viewer.includes("attribute vec3 aNormal") && viewer.includes("function roundedBox") &&
    viewer.includes("roundedBox(v,0,0,0,w,h,t,corner,body)"));
  pass("3D renderer avoids permanent animation loop", !viewer.includes("gl.drawArrays(gl.TRIANGLES,0,data.length/9);schedule()") &&
    viewer.includes("resizeObserver.observe(canvas)"));
  const market = fs.readFileSync(businessPath, "utf8");
  pass("offline international market fallback rates", market.includes('provider:"Встроенные ориентировочные курсы"') &&
    market.includes('if(fallbackUsed)render()'));
  pass("WebGL context limit and category-specific fallback models", viewer.includes("MAX_WEBGL_CONTEXTS=3") &&
    viewer.includes("activeWebglContexts>=MAX_WEBGL_CONTEXTS") && viewer.includes("if(/powerbank/.test(name))") &&
    viewer.includes("if(/airpods|wh1000|headphone/.test(name))"));
  pass("AirPods case and power-bank ports and indicators", viewer.includes('roundedBox(v,0,-.50,-.02,.82,.38,.30') &&
    viewer.includes('roundedBox(v,0,-.63,.02,.34,.075,.10') && viewer.includes('for(let k=0;k<4;k++)disc(v,-.12+k*.08,-.10,.125'));
  pass("business screens reset scroll when switching", market.includes("lastRenderedScreen!==screen") && market.includes("root.scrollTop=0"));
  pass("domestic RUB market does not depend on exchange-rate downloads", market.includes('if(country.id!=="us"&&country.id!=="ru"&&!(usdRate>0&&localRate>0))return [];') && market.includes('(country.id==="us"||country.id==="ru")?1:localRate/usdRate'));
  pass("international marketplace is retained but deferred", market.includes("function openPurchaseMarket") &&
    market.includes("function bindPurchaseMarket") && market.includes("closePurchaseMarket") && market.includes("Международный рынок временно отложен"));
  const appIndex = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
  pass("phone catalogue contains 171 real-world entries", (appIndex.slice(appIndex.indexOf("const MODELS=["),appIndex.indexOf("\n];",appIndex.indexOf("const MODELS=["))).match(/\{name:/g)||[]).length===171);
pass("Samsung Galaxy S23 Ultra is listed as a real model, not a replica", appIndex.includes('name:"Samsung Galaxy S23 Ultra",') && !appIndex.includes('name:"Samsung Galaxy S23 Ultra (реплика)"'));
  pass("Purchase, Stock and Sale have no bottom tab bar", appIndex.includes("#app-perekupapp .tabbar{display:none!important}") &&
    appIndex.includes('id="tab-market"'));
  pass("international market entry is hidden while its code is retained", !appIndex.includes("Международный рынок</button>") && appIndex.includes('id="tab-market" hidden'));
}

// Starting funds are 10,000,000 RUB; opening business consumes 1,000,000 RUB without funding the company.
{
  const app = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
  const biz = fs.readFileSync(businessPath, "utf8");
  pass("player starts with 10,000,000 RUB and old saves migrate once", app.includes("const START_MONEY=10000000") &&
    app.includes("s.startMoneyMigrated===true") && app.includes("startMoneyMigrated:true"));
  pass("NPC purchase inspection mounts a 3D model", app.includes('id="npc-inspect-3d"') &&
    app.includes('window.Perepyk3D.mount(viewer,p.name,p.condIdx>=2,"npc-inspect-"+p.id)'));
  pass("business opening costs one million only after explicit button press and requires a ledger receipt", biz.includes("const BUSINESS_OPENING_COST=1000000") && biz.includes("x.businessOpeningPaid=!!(x.businessOpeningPaid&&openingReceipt)") &&
    biz.includes("accounts:{RUB:0,CNY:0") && biz.includes('personalFunds<BUSINESS_OPENING_COST') && biz.includes('localStorage.setItem(probeKey,"ok")') &&
    biz.includes("wallet?.charge?.(BUSINESS_OPENING_COST)") &&
    biz.includes("Оплатить 1 000 000 ₽ и открыть бизнес") &&
    biz.includes('type:"Оплата открытия бизнеса",amount:-BUSINESS_OPENING_COST') &&
    !biz.includes("state.accounts.RUB=(Number(state.accounts.RUB)||0)+BUSINESS_OPENING_COST"));
}
// All 3D viewers use pointer events for one-finger rotation and two-finger pinch, including fallback.
{
  const viewer = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/business-3d.js"), "utf8");
  pass("unified touch and mouse gesture controls", viewer.includes("function bindPointerGestures") &&
    viewer.includes("active.size===1") && viewer.includes("onZoom(previousDistance-nextDistance)") === false &&
    viewer.includes("bindPointerGestures(canvas"));
}

// Every launcher theme applies its own visual treatment to app icons.
{
  const app = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
  const themes = ["vintage", "3d", "underground", "street", "kingdom", "minimal", "kawaii", "mall", "arcade", "space"];
  pass("launcher app icons have a distinct treatment for every theme", themes.every(theme =>
    app.includes('body[data-theme="' + theme + '"] .app-icon .icon')));
}
console.log("Business simulation tests passed.");

// Bank and international markets must be usable before opening a business.
pass("bank stays accessible while business markets are locked until paid", source.includes('const publicScreen=targetScreen==="bank"') && source.includes('if(!state&&publicScreen){state=blank();syncPersonalWalletBalance();save()}') && source.includes('const tabs=businessOpen?["overview","markets","competitors","events","bank","company","properties","workshop","production"]:["bank"]'));
pass("opening fee is spent and never transferred into company account", source.includes('type:"Оплата открытия бизнеса",amount:-BUSINESS_OPENING_COST') && !source.includes('state.accounts.RUB=(Number(state.accounts.RUB)||0)+BUSINESS_OPENING_COST'));
pass("personal bank RUB mirrors player wallet", source.includes('function syncPersonalWalletBalance()') && source.includes('state.accounts.RUB=balance'));
pass("market purchases use player wallet before business is opened", source.includes('useCompanyAccount=state.businessOpeningPaid===true') && source.includes('window.PerepykPlayerWallet?.charge?.(price)'));

const walletUi = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
pass("player balance is not duplicated in purchase, workshop, or casino headers", walletUi.includes('<div class="app-header">Перекуп</div>') && walletUi.includes('<div class="app-header">Мастерская</div>') && walletUi.includes('<div class="app-header">Казино</div>'));
pass("wallet supports bank credits", walletUi.includes('credit(amount){const value=Number(amount)') && walletUi.includes('money=Math.round((money+value)*100)/100'));

// 4.4: market assortment is budget-aware, the new business app inherits themes,
// and 3D phones have manufacturer-specific geometry instead of one generic shell.
pass("international market filters offers at 150 percent of available balance", source.includes("function marketAvailableBalance(currency)") && source.includes("function marketPriceLimit(currency){return marketAvailableBalance(currency)*1.5}") && source.includes("p.price>=marketMinimumPrice(p.currency)&&p.price<=marketPriceLimit(p.currency)"));
pass("market hides and rejects offers above the 150 percent limit", source.includes("marketOffersFor(p).filter(o=>o.price>=marketMinimumPrice(p.currency)&&o.price<=maxPrice)") && source.includes("price<marketMinimumPrice(p.currency)||price>marketPriceLimit(p.currency)"));
const phoneUi = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
pass("purchase listings range extends to 150 percent of player balance", phoneUi.includes("const maxPrice=Math.floor(money*1.5)") && phoneUi.includes("от минимальной цены моделей до 150%"));
const themeCss = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/business-mode.css"), "utf8");
pass("business and marketplace use selected system theme variables", themeCss.includes("--biz-bg:var(--th-bg") && themeCss.includes("#purchase-market-content{background:var(--th-bg"));
const model3d = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/business-3d.js"), "utf8");
pass("3D models include reference dimensions and model-specific camera layouts", model3d.includes('cameraLayout:"iphone17pro"') && model3d.includes('cameraLayout:"xiaomi-ultra"') && model3d.includes('cameraLayout:"nothing-3"') && model3d.includes('width:78.1,height:163.6,thickness:7.9'));
pass("model-specific 3D profiles take precedence over generic family profiles", model3d.includes("MODEL_PROFILES.slice().reverse().find") && model3d.includes('cameraLayout:"samsung-ultra"'));
pass("3D phone models use distinct Apple, Pixel, Samsung and foldable geometry", model3d.includes("function buildKeypadPhone(") && model3d.includes("function buildFoldablePhone(") && model3d.includes("const isFoldable=/z[\\s_-]*fold|z[\\s_-]*flip|razr|pixel[\\s_-]*fold|iphone[\\s_-]*duo/.test(nonPhone)") && model3d.includes("if(isAppleBrand)") && model3d.includes("else if(isPixelBrand)") && model3d.includes("else if(isSamsung)") && model3d.includes("else if(isXiaomi)") && model3d.includes("else if(isSony)") && model3d.includes("else if(isNothing)"));

// Existing personal and business balances migrate into one live account without duplication.
{
  let walletBalance = 5000;
  const wallet = { getBalance: () => walletBalance,
    credit: n => { walletBalance = Math.round((walletBalance + n) * 100) / 100; return true; },
    charge: n => { if (walletBalance < n) return false; walletBalance = Math.round((walletBalance - n) * 100) / 100; return true; } };
  const state = { accounts: { RUB: 5000, USD: 100, EUR: 0 },
    companyAccounts: { RUB: 1000, USD: 50, EUR: 25 } };
  runFunction("bindUnifiedAccounts", ["window", "s"], [{ PerepykPlayerWallet: wallet }, state],
    "return bindUnifiedAccounts(s);");
  state.companyAccounts.RUB = 5500;
  pass("legacy balances merge into one live account", walletBalance === 5500 &&
    state.accounts.RUB === 5500 && state.accounts.USD === 150 && state.companyAccounts.USD === 150 &&
    state.accounts.EUR === 25 && !Object.keys(state).includes("companyAccounts"));
}

// 4.5: purchase and marketplace share the same 3%-150% price window and one account.
pass("market and Purchase use real minimum prices, not a balance percentage", source.includes("function marketMinimumPrice(currency){return 1}") && source.includes("p.price>=marketMinimumPrice(p.currency)&&p.price<=marketPriceLimit(p.currency)") && phoneUi.includes("const minPrice=1"));
pass("bank shows one common balance and no separate company account controls", source.includes("Общий баланс") && !source.includes("Счёт компании</h3>") && !source.includes("biz-transfer-from") && !source.includes("biz-account-type"));
pass("legacy company funds are merged into the common wallet and account", source.includes("function bindUnifiedAccounts(s)") && source.includes("wallet?.credit?.(extra)") && source.includes("enumerable:false,get(){return unified}"));

 
// 5.6: the personal bank works before business registration, and opening requires
// the exact matching payment receipt created by the opening transaction.
pass("personal bank loans are available independently of business opening", source.includes('borrower="personal"') && source.includes('Личные кредиты и займы') && !source.includes('style="${state.businessOpeningPaid?"":"display:none"}"'));
pass("business opening requires its matching paid receipt", source.includes('Number(e.id)===Number(x.businessOpeningReceiptId)') && source.includes('Number(e.at)===Number(x.businessOpenedAt)'));
{
  let walletBalance = 250000;
  const wallet = {
    getBalance: () => walletBalance,
    credit: amount => { walletBalance = Math.round((walletBalance + amount) * 100) / 100; return true; },
    charge: amount => { if (walletBalance < amount) return false; walletBalance = Math.round((walletBalance - amount) * 100) / 100; return true; }
  };
  const state = { accounts: { RUB: walletBalance }, loans: [], ledger: [], creditScore: 650 };
  const elements = {
    "biz-loan-bank": { value: "city" },
    "biz-loan-amount": { value: "10000" },
    "biz-loan-term": { value: "12" }
  };
  runFunction("applyForLoan",
    ["$", "state", "toast", "loanRate", "loanPayment", "nextRecordId", "save", "render", "syncPersonalWalletBalance", "window", "money"],
    [id => elements[id] || null, state, () => {}, () => 0.12, () => 900, () => 1, () => {},
      () => {}, () => { state.accounts.RUB = walletBalance; }, { PerepykPlayerWallet: wallet }, amount => String(amount)],
    "applyForLoan();");
  pass("bank loan credits personal wallet before business opening", walletBalance === 260000 &&
    state.accounts.RUB === 260000 && state.loans[0]?.borrower === "personal" &&
    state.loans[0]?.status === "active" && state.businessOpeningPaid !== true);
}


// 5.8: entering the Business app without a tab must open payment setup,
// while the dedicated Bank shortcut continues to open the bank.
{
  const business = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/business-mode.js"), "utf8");
  const appHtml = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
  pass("opening Business without a tab routes to payment setup, not bank or stale production",
    appHtml.includes('api.openScreen(tab||"setup")') && business.includes('String(targetScreen||"setup")'));
  pass("business opening button explicitly charges the opening fee",
    business.includes('id="biz-start"') &&
    business.includes('Оплатить 1 000 000 ₽ и открыть бизнес') &&
    business.includes('wallet?.charge?.(BUSINESS_OPENING_COST)'));
  pass("unpaid business state cannot enter production or other company screens",
    business.includes('if(state&&!state.businessOpeningPaid&&!publicScreen){screen="setup";render();return}') &&
    business.includes('if(!state?.businessOpeningPaid&&requested!=="bank"){screen="setup";render();return}'));
  pass("bank tab is retained as bank and only accepted from an explicit screen allowlist",
    business.includes('const requested=String(b.dataset.screen||"")') &&
    business.includes('const allowed=["bank","overview","markets","competitors","events","company","properties","workshop","production"]') &&
    business.includes('screen=requested;render()') &&
    business.includes('if(!state?.businessOpeningPaid&&requested!=="bank"){screen="setup";render();return}'));
}


// 5.8.1: domestic automatic procurement must use RUB, stock reservations and staff gating.
{
  const catalogFunction = extractFunction("autoProcurementCatalog");
  const procurementFunction = extractFunction("processAutoReplenishment");
  const state = {
    autoProcurement:{enabled:true,productId:"iphone17_256",minimum:0,target:2,maxSpend:5000,lastRunAt:0},
    marketPriceFactors:{},companyAccounts:{RUB:5000},inventory:[],orders:[],ledger:[],
    employees:[{id:1,status:"active",assignment:"procurement"}]
  };
  const marketCatalog = {us:[{id:"iphone17_256",brand:"Apple",name:"iPhone 17",variant:"256 GB",price:1000}]};
  const status = {textContent:""};
  let selectedMarket="";
  const context = new Function("INTERNATIONAL_MARKET_ENABLED","state","marketCatalog","marketItemsFor",
    "employeeDepartmentSummary","employeeDepartmentFactor","$","storageFree","nextRecordId","save","now",
    catalogFunction+"\n"+procurementFunction+"\nprocessAutoReplenishment(now);");
  let id=0;
  context(false,state,marketCatalog,country=>{selectedMarket=country;return [{id:"iphone17_256",brand:"Apple",name:"iPhone 17",variant:"256 GB",currency:"RUB",price:1000}]},
    ()=>({count:1,effect:.5}),()=>.5,key=>key==="biz-auto-procurement-status"?status:null,()=>1,()=>++id,()=>true,now);
  assert.equal(state.orders.length,1);
  assert.equal(state.orders[0].currency,"RUB");
  assert.equal(state.orders[0].quantity,1,"Warehouse capacity must cap order quantity");
  assert.equal(state.companyAccounts.RUB,4100);
  assert.equal(selectedMarket,"ru","Domestic procurement must query the Russian market");
  assert.equal(state.ledger[0].currency,"RUB");
  context(false,state,marketCatalog,()=>[{id:"iphone17_256",brand:"Apple",name:"iPhone 17",variant:"256 GB",price:1000,currency:"RUB"}],()=>({count:1,effect:.5}),()=>.5,
    key=>key==="biz-auto-procurement-status"?status:null,()=>1,()=>++id,()=>true,now+86400000);
  assert.equal(state.orders.length,1,"Pending delivery must prevent duplicate reorder");
  console.log("PASS domestic RUB auto-procurement, capacity and pending-order deduplication");
}
{
  const catalogFunction = extractFunction("autoProcurementCatalog");
  const procurementFunction = extractFunction("processAutoReplenishment");
  const state = {
    autoProcurement:{enabled:true,productId:"iphone17_256",minimum:0,target:2,maxSpend:5000,lastRunAt:0},
    marketPriceFactors:{},companyAccounts:{RUB:5000},inventory:[],orders:[],ledger:[],employees:[]
  };
  const context = new Function("INTERNATIONAL_MARKET_ENABLED","state","marketCatalog","marketItemsFor",
    "employeeDepartmentSummary","employeeDepartmentFactor","$","storageFree","nextRecordId","save","now",
    catalogFunction+"\n"+procurementFunction+"\nprocessAutoReplenishment(now);");
  context(false,state,{us:[{id:"iphone17_256",brand:"Apple",name:"iPhone 17",variant:"256 GB",price:1000}]},
    ()=>[{id:"iphone17_256",brand:"Apple",name:"iPhone 17",variant:"256 GB",currency:"RUB",price:1000}],
    ()=>({count:0,effect:0}),()=>0,key=>key==="biz-auto-procurement-status"?null:null,()=>10,()=>1,()=>true,now);
  assert.equal(state.orders.length,0,"No order may be created without procurement staff");
  console.log("PASS procurement employee requirement");
}

// Strict business-save validation rejects wrong object types, non-finite numbers and duplicate IDs.
{
  const businessSource=fs.readFileSync(path.join(process.cwd(),"app/src/main/assets/business-mode.js"),"utf8");
  const validatorStart=businessSource.indexOf("function record(");
  const validatorEnd=businessSource.indexOf("\nfunction load(",validatorStart);
  assert.ok(validatorStart>=0&&validatorEnd>validatorStart,"Business validator block not found");
  const validatorCode=businessSource.slice(validatorStart,validatorEnd);
  const validate=new Function(validatorCode+"\nreturn validBusinessState;");
  const valid=validate();
  const base={schema:1,accounts:{RUB:0},company:{name:"Test"},autoProcurement:{enabled:false,productId:"iphone17_256",minimum:1,target:2,maxSpend:1500,lastRunAt:0}};
  assert.equal(valid(base),true);
  assert.equal(valid({...base,autoProcurement:true}),false);
  assert.equal(valid({...base,accounts:{RUB:Infinity}}),false);
  assert.equal(valid({...base,orders:[{id:1},{id:1}]}),false);
  console.log("PASS malformed business-save and procurement validation");
}


// Business opening must commit only after a verified save and must never charge twice.
function runOpeningCase({failProbe=false,saveOk=true}={}) {
  const opening=extractFunction("bindSetup");
  let walletBalance=1500000,clickHandler=null;
  const toasts=[],metrics={render:0,clock:0},store=new Map();
  const start={disabled:false,addEventListener:(name,fn)=>{if(name==="click")clickHandler=fn}};
  const wallet={getBalance:()=>walletBalance,charge:n=>{if(walletBalance<n)return false;walletBalance=Math.round((walletBalance-n)*100)/100;return true;},credit:n=>{walletBalance=Math.round((walletBalance+n)*100)/100;return true;}};
  const localStorage={
    setItem:(key,value)=>{if(failProbe&&key==="KEY_write_probe")throw new Error("quota");store.set(key,String(value))},
    getItem:key=>store.has(key)?store.get(key):null,
    removeItem:key=>store.delete(key)
  };
  const runnerSource=[
    "let openingInProgress=false;",
    opening,
    "bindSetup();",
    "return {click:getClick(),get state(){return state},get screen(){return screen},get balance(){return window.PerepykPlayerWallet.getBalance()},toasts,metrics};"
  ].join("\n");
  const make=new Function("state","screen","$","document","window","localStorage","KEY","BUSINESS_OPENING_COST",
    "money","toast","render","blank","syncPersonalWalletBalance","save","roundLoanMoney","bindUnifiedAccounts","startClock","showTutorial","restoreImportBackup","exportInvalidSaveBackup","toasts","metrics","getClick",runnerSource);
  return make(null,"setup",id=>id==="biz-start"?start:null,{querySelector:()=>null},{PerepykPlayerWallet:wallet},localStorage,"KEY",1000000,
    n=>String(n),m=>toasts.push(m),()=>{metrics.render++},()=>({schema:1,accounts:{RUB:0},company:{},ledger:[],loans:[],properties:[]}),
    ()=>{},()=>saveOk,n=>Math.round((Number(n)+Number.EPSILON)*100)/100,()=>{},()=>{metrics.clock++},()=>{},()=>{},()=>{},toasts,metrics,()=>clickHandler);
}
{
  const failed=runOpeningCase({failProbe:true});
  failed.click();
  assert.equal(failed.balance,1500000,"Storage preflight failure must not charge the wallet");
  assert.equal(failed.state,null);
  assert.equal(failed.screen,"setup");
  console.log("PASS business opening preflight fails closed without charging");
}
{
  const failed=runOpeningCase({saveOk:false});
  failed.click();
  assert.equal(failed.balance,1500000,"Failed save must refund the opening fee");
  assert.equal(failed.state,null);
  assert.equal(failed.screen,"setup");
  assert.ok(failed.toasts.some(x=>x.includes("Списание возвращено")));
  console.log("PASS business opening rolls back on unconfirmed save");
}
{
  const success=runOpeningCase({saveOk:true});
  success.click();
  assert.equal(success.balance,500000);
  assert.equal(success.state.businessOpeningPaid,true);
  assert.equal(success.screen,"overview");
  success.click();
  assert.equal(success.balance,500000,"Second click must not charge the fee again");
  console.log("PASS business opening commits once and rejects repeat charges");
}

{
  const app = fs.readFileSync(path.join(process.cwd(), "app/src/main/assets/index.html"), "utf8");
  const miniGames = ["startFlappyGame","startRacingGame","startDiagnosticGame","beginDiagnosticShift","updateDiagnosticStats","renderDiagnosticCase","answerDiagnostic","finishDiagnosticShift","startDealerGame","beginDealerShift","renderDealerLot","chooseDealerLot"];
  pass("obsolete duplicate mini-game implementations removed", miniGames.every(name => app.split("function "+name+"(").length === 2));
}


// 5.8.1: mini-game handlers are unique and payouts are single-shot/durable.
{
  const html=fs.readFileSync(path.join(process.cwd(),"app/src/main/assets/index.html"),"utf8");
  const names=["startFlappyGame","startRacingGame","startDiagnosticGame","beginDiagnosticShift","updateDiagnosticStats","renderDiagnosticCase","answerDiagnostic","finishDiagnosticShift","startDealerGame","beginDealerShift","renderDealerLot","chooseDealerLot"];
  for(const name of names)assert.equal(html.split("function "+name+"(").length-1,1,"Mini-game handler "+name+" must have one implementation");
  assert.ok(html.includes("function endFlappyGame(){if(!gamesState.flappy.running)return;"));
  assert.ok(html.includes("function endRacingGame(){if(!gamesState.racing.running)return;"));
  assert.ok(html.includes("if(!diagState||diagState.paid)return"));
  assert.ok(html.includes("if(!dealerState||dealerState.paid)return"));
  assert.ok(html.includes('if(!saveGame()){money=oldMoney;reward=0;toast("Награда не зачислена'));
  console.log("PASS unique mini-game handlers and idempotent durable payouts");
}

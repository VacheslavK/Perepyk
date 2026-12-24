const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync("app/src/main/assets/business-3d.js", "utf8");
const html = fs.readFileSync("app/src/main/assets/index.html", "utf8");
function pass(label, condition) {
  assert.ok(condition, label);
  console.log("PASS " + label);
}
const checks = [
  ["dedicated keypad geometry", "function buildKeypadPhone("],
  ["dedicated foldable geometry", "function buildFoldablePhone("],
  ["Nokia 3310 keypad variant", "3310|nokia.?3310"],
  ["rugged phone geometry", 'profile?.cameraLayout==="keypad-bq-tank"'],
  ["iPhone Duo uses Apple's foldable profile", 'screenLayout==="fold"'],
  ["Flip phones use the outer cover display", 'screenLayout==="fold-cover"'],
  ["foldables use individual inner-screen layouts", 'screenLayout==="fold-inner"'],
  ["model-specific camera bump scaling", "cameraBumpScale=profile?.cameraBumpScale||1"],
  ["model-specific corner radii", "corner=profile?.cornerRadius"],
  ["model-specific frame materials", 'profile?.frameMaterial==="titanium"'],
  ["Apple camera assemblies", 'layout==="iphone-17-pro-plateau"'],
  ["Samsung camera assemblies", 'layout==="samsung-ultra-floating"'],
  ["Pixel camera bars", 'layout==="pixel-9-10-pill"'],
  ["Xiaomi and POCO camera islands", 'layout==="poco-wide-island"'],
  ["Nothing glyph rear details", 'profile?.cameraLayout==="nothing-glyph-rings"'],
  ["Sony vertical camera array", 'profile?.cameraLayout==="sony-vertical-triple"'],
  ["iPhone Duo dual-camera geometry", "if(duo){"]
];
for (const [label, snippet] of checks) pass(label, source.includes(snippet));

const catalogStart = html.indexOf("const MODELS=[");
const catalogEnd = html.indexOf("\n];", catalogStart);
assert.ok(catalogStart >= 0 && catalogEnd > catalogStart, "phone catalogue block not found");
const catalog = [...html.slice(catalogStart, catalogEnd).matchAll(/name:"([^"]+)"/g)].map(m => m[1]);
assert.equal(catalog.length, 171, "catalogue should contain 171 phone models");
assert.equal(new Set(catalog).size, 171, "catalogue model names must be unique");
const storageStart=html.indexOf("const PHONE_STORAGE_OPTIONS={");
const storageEnd=html.indexOf("\n};",storageStart);
assert.ok(storageStart>=0&&storageEnd>storageStart,"model-specific phone storage table must exist");
const storageTable=vm.runInNewContext("("+html.slice(storageStart+"const PHONE_STORAGE_OPTIONS=".length,storageEnd+2)+")",{});
for(const name of catalog){
  if(/^iphone/i.test(name))assert.ok(Array.isArray(storageTable[name])&&storageTable[name].length>0,"Apple model must have verified storage variants: "+name);
}
assert.deepEqual(storageTable["iPhone 17 Pro"],["256 ГБ","512 ГБ","1 ТБ"],"iPhone 17 Pro must not offer an impossible 64 GB variant");
assert.deepEqual(storageTable["iPhone Duo"],["256 ГБ","512 ГБ","1 ТБ","2 ТБ"],"iPhone Duo storage options must match Apple's specifications");
assert.deepEqual(storageTable["Google Pixel 10"],["128 ГБ","256 ГБ"],"Pixel 10 storage must match Google's published specifications");
assert.deepEqual(storageTable["Google Pixel 10 Pro XL"],["256 ГБ","512 ГБ","1 ТБ"],"Pixel 10 Pro XL storage must match Google's published specifications");
assert.deepEqual(storageTable["Google Pixel 7a"],["128 ГБ"],"Pixel 7a has only the officially listed 128 GB capacity");
assert.deepEqual(storageTable["Google Pixel 9 Pro"],["128 ГБ","256 ГБ","512 ГБ","1 ТБ"],"Pixel 9 Pro storage must include Google's listed 1 TB variant");
assert.deepEqual(storageTable["Google Pixel 10 Pro"],["128 ГБ","256 ГБ","512 ГБ","1 ТБ"],"Pixel 10 Pro storage must include Google's listed 1 TB variant");
assert.deepEqual(storageTable["Samsung Galaxy Z Fold 4"],["256 ГБ","512 ГБ","1 ТБ"],"Galaxy Z Fold 4 storage must match Samsung's specification sheet");
pass("Apple catalogue storage variants are model-specific and iPhone 17 Pro excludes 64 GB",true);
pass("every non-verified Android capacity falls back to unknown instead of fabricated random storage",html.includes('storageOptions.length?rnd(storageOptions):"Неизвестно"'));
pass("legacy saved listings with unverified capacities are sanitized",html.includes('if(p.kind!=="button"){const allowedStorage=phoneStorageOptions(p.name);if(!allowedStorage.includes(p.memory)){p.memory="Неизвестно";storageMigrated=true}}'));


const profileStart = source.indexOf("const MODEL_PROFILES=[");
const profileEnd = source.indexOf("\n];", profileStart);
assert.ok(profileStart >= 0 && profileEnd > profileStart, "3D model profile table not found");
const profileRows = [...source.slice(profileStart, profileEnd).matchAll(/\{match:\/\^(.*?)\$\/,([^}]+)\}/g)].map(m => ({
  pattern: new RegExp("^" + m[1] + "$"),
  fields: m[2]
}));
assert.equal(profileRows.length, 171, "profile table must contain exactly 171 exact model entries");
assert.equal(new Set(profileRows.map(row => row.pattern.source)).size, 171, "profile table must not contain duplicate exact model entries");
const activeProfiles = catalog.map(name => profileRows.filter(row => row.pattern.test(name.toLowerCase())).at(-1));
const missingProfiles = catalog.filter((name, i) => !activeProfiles[i]);
assert.deepEqual(missingProfiles, [], "every catalogue phone must have an exact individual profile");
const requiredFields = ["height", "width", "thickness", "cameraCount", "cameraLayout", "screenLayout", "cornerRadius", "cameraBumpScale", "frameMaterial"];
const incompleteProfiles = catalog.filter((name, i) => !requiredFields.every(field => new RegExp(field + ":").test(activeProfiles[i].fields)));
assert.deepEqual(incompleteProfiles, [], "every model profile must define physical and visual details");
const profileFor = name => activeProfiles[catalog.indexOf(name)]?.fields || "";
const duoProfile = profileFor("iPhone Duo");
assert.ok(/height:117\.8/.test(duoProfile) && /width:164\.6/.test(duoProfile) && /thickness:5\.2/.test(duoProfile), "iPhone Duo open dimensions must match Apple's specifications");
assert.ok(/closedWidth:84\.1/.test(duoProfile) && /closedHeight:117\.8/.test(duoProfile) && /closedThickness:11\.3/.test(duoProfile), "iPhone Duo folded dimensions must match Apple's specifications");
assert.ok(/innerDisplay:7\.6/.test(duoProfile) && /outerDisplay:5\.4/.test(duoProfile) && /cameraCount:2/.test(duoProfile), "iPhone Duo displays and dual camera profile must be present");
assert.ok(/innerCamera:"under-display"/.test(duoProfile) && /outerCamera:"center-stage"/.test(duoProfile), "iPhone Duo must use under-display inner camera and outer Center Stage camera");
assert.ok(/cameraLayout:"iphone-16-vertical-dual"/.test(profileFor("iPhone 16")), "iPhone 16 must use its official vertical camera layout");
assert.ok(/cameraLayout:"iphone-17-vertical-dual"/.test(profileFor("iPhone 17")), "iPhone 17 must use its official vertical camera layout");
assert.ok(/cameraLayout:"iphone-16e-single"/.test(profileFor("iPhone 16e")) && /screenLayout:"notch"/.test(profileFor("iPhone 16e")), "iPhone 16e must use its single rear camera and notch");
const invalidDimensions = catalog.filter((name, i) => {
  const fields = activeProfiles[i].fields;
  const get = key => Number((fields.match(new RegExp(key + ":(\\d+(?:\\.\\d+)?)")) || [])[1]);
  return !(get("height") > 0 && get("width") > 0 && get("thickness") > 0 && get("cornerRadius") > 0 && get("cameraBumpScale") > 0);
});
assert.deepEqual(invalidDimensions, [], "all model dimensions and geometry scales must be positive");
const invalidCameraCounts = catalog.filter((name, i) => {
  const value = Number((activeProfiles[i].fields.match(/cameraCount:(\d+)/) || [])[1]);
  return !Number.isInteger(value) || value < 0 || value > 5;
});
assert.deepEqual(invalidCameraCounts, [], "each model must have a valid individual rear camera count");
const layouts = new Set(activeProfiles.map(row => (row.fields.match(/cameraLayout:"([^"]+)"/) || [])[1]));
assert.ok(layouts.size >= 40, "model-specific camera layout coverage is too low");
const screens = new Set(activeProfiles.map(row => (row.fields.match(/screenLayout:"([^"]+)"/) || [])[1]));
assert.ok(screens.size >= 8, "model-specific front display layout coverage is too low");
const renderer = source.slice(source.indexOf("function buildKeypadPhone"));
const unhandledLayouts = [...layouts].filter(layout => !renderer.includes(layout));
const unhandledScreens = [...screens].filter(layout => !renderer.includes(layout));
assert.deepEqual(unhandledLayouts, [], "every assigned camera layout must be handled by the renderer");
assert.deepEqual(unhandledScreens, [], "every assigned front display layout must be handled by the renderer");
pass("171 unique catalogue models", catalog.length === 171);
pass("171 exact individual 3D profiles", missingProfiles.length === 0 && profileRows.length === 171);
pass("all 171 profiles define dimensions, camera count, layout, frame and corner details", incompleteProfiles.length === 0);
pass("iPhone Duo dimensions, displays and cameras match Apple specs", /closedWidth:84\.1/.test(duoProfile) && /innerDisplay:7\.6/.test(duoProfile) && /innerCamera:"under-display"/.test(duoProfile));
pass("iPhone 16 and iPhone 17 use their official vertical dual-camera layout", /iphone-16-vertical-dual/.test(profileFor("iPhone 16")) && /iphone-17-vertical-dual/.test(profileFor("iPhone 17")));
pass("iPhone 16e uses a single camera and notch", /iphone-16e-single/.test(profileFor("iPhone 16e")) && /screenLayout:"notch"/.test(profileFor("iPhone 16e")));
pass("all 171 models have valid physical dimensions and geometry scales", invalidDimensions.length === 0);
pass("all 171 models have a valid rear camera count", invalidCameraCounts.length === 0);
pass("camera layout variants cover 40+ distinct design families", layouts.size >= 40);
pass("front display layouts cover 8+ screen designs", screens.size >= 8);
pass("every assigned camera layout has renderer geometry", unhandledLayouts.length === 0);
pass("every assigned front display layout has renderer geometry", unhandledScreens.length === 0);

const sandbox = { window: { __PEREPYK_TEST__: true }, Float32Array, Math, Set, Map, console };
vm.runInNewContext(source, sandbox, { timeout: 10000 });
const buildGeometry = sandbox.window.__PEREPYK_TEST_BUILD__;
assert.equal(typeof buildGeometry, "function", "test geometry hook must be available");
const geometryFailures = [];
const cameraBoundsFailures = [];
let cameraBoundsChecked = 0;
const cameraBoundsNames = new Set();
const geometryHashes = new Set();
for (const name of catalog) {
  try {
    const geometry = buildGeometry(name, false, []);
    if (!geometry || !Number.isInteger(geometry.length) || geometry.length < 18 || geometry.length % 18 !== 0 ||
        !Array.from(geometry).every(Number.isFinite)) {
      geometryFailures.push(name + " produced invalid vertex data");
      continue;
    }
    let hash = 2166136261;
    for (let i = 0; i < geometry.length; i++) {
      hash ^= Math.round(geometry[i] * 10000);
      hash = Math.imul(hash, 16777619);
    }

    const cameraCheck=sandbox.window.__PEREPYK_TEST_CAMERA_BOUNDS__;
    if(cameraCheck&&cameraCheck.bounds){
      cameraBoundsChecked++;
      cameraBoundsNames.add(name);
      const b=cameraCheck.bounds,eps=.025,halfW=cameraCheck.bodyWidth/2,halfH=cameraCheck.bodyHeight/2;
      if(b.minX < -halfW-eps || b.maxX > halfW+eps || b.minY < -halfH-eps || b.maxY > halfH+eps){
        cameraBoundsFailures.push(name+" camera footprint exceeds body: "+JSON.stringify({bounds:b,halfW,halfH}));
      }
    }
    geometryHashes.add(hash >>> 0);
  } catch (error) {
    geometryFailures.push(name + ": " + error.message);
  }
}
assert.deepEqual(geometryFailures, [], "every catalogue phone must generate valid 3D geometry");
assert.deepEqual(cameraBoundsFailures, [], "camera assemblies must remain within the physical phone body footprint");
assert.ok(cameraBoundsChecked>=150,"camera footprint validation must cover at least 150 standard phone models");
const expectedCameraNames=catalog.filter((name,i)=>Number((activeProfiles[i].fields.match(/cameraCount:(\d+)/)||[])[1])>0);
const missingCameraBounds=expectedCameraNames.filter(name=>!cameraBoundsNames.has(name));
assert.deepEqual(missingCameraBounds,[],"every model with rear cameras must have its camera footprint measured");
assert.ok(geometryHashes.size >= 100, "too many catalogue models generate identical 3D geometry");
pass("all 171 phone models generate finite 3D vertex geometry", geometryFailures.length === 0);
pass("camera assemblies stay within every standard phone body footprint", cameraBoundsFailures.length === 0);
pass("camera footprint test covers at least 150 standard models", cameraBoundsChecked>=150);
pass("at least 100 distinct per-model 3D geometry signatures", geometryHashes.size >= 100);

assert.ok(source.includes('webglcontextlost'), "WebGL context loss must be handled");
assert.ok(source.includes('mountFallback(fallback,id,key,wear)'), "Lost WebGL viewers must switch to the 2D compatibility renderer");
assert.ok(source.includes('gl.deleteShader(vertexShader)') && source.includes('gl.deleteShader(fragmentShader)'), "Compiled shader objects must be released");
assert.ok(source.includes('function cleanup()') && source.includes('activeWebglContexts=Math.max(0,activeWebglContexts-1)'), "WebGL cleanup must release context accounting");
assert.ok(!source.includes('ctx.roundRect('), "2D fallback must not depend on Canvas roundRect support");
pass("WebGL context loss falls back to 2D and releases GPU resources", true);

assert.ok(source.includes("return ()=>{active.clear()"), "Pointer gesture handlers must expose a cleanup callback");
assert.ok(source.includes("if(gestureCleanup)gestureCleanup()"), "Disposed viewers must remove pointer and wheel listeners");
assert.ok(source.includes("mountFallback(canvas,id,key,initialWear)"), "2D fallback must preserve initial wear state");
pass("3D viewers dispose gesture listeners and preserve fallback appearance", true);

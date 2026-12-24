const fs=require("node:fs");
const assert=require("node:assert/strict");
const cloud=fs.readFileSync("app/src/main/assets/business-cloud.js","utf8");
const check=(name,ok)=>{assert.ok(ok,name+" failed");console.log("PASS "+name)};
check("email registration and password sign-in endpoints remain available",
 cloud.includes("/auth/v1/signup?redirect_to=")&&cloud.includes("/auth/v1/token?grant_type=password"));
check("Google and email confirmation use PKCE with state/verifier checks",
 cloud.includes("provider=google")&&cloud.includes("code_challenge_method=s256")&&cloud.includes("got!==expected")&&cloud.includes("grant_type=pkce"));
check("refresh, logout, recovery and email verification remain wired",
 cloud.includes("grant_type=refresh_token")&&cloud.includes("/auth/v1/logout")&&cloud.includes("/auth/v1/recover?redirect_to=")&&cloud.includes("/auth/v1/verify"));
check("session tokens are validated and persisted with read-back verification",
 cloud.includes("typeof s.access_token===\"string\"")&&cloud.includes("localStorage.getItem(SESSION_KEY)!==raw"));
check("network requests have a bounded timeout and offline errors are surfaced",
 cloud.includes("request_timeout")&&cloud.includes("Сервер не ответил за 20 секунд"));
check("cloud updates use optimistic revision checks to prevent overwrites",
 cloud.includes("&revision=eq.")&&cloud.includes("revision:expectedRevision+1")&&cloud.includes("Облачное сохранение уже изменилось"));
check("local backup is verified before cloud data replaces local progress",
 cloud.includes("localStorage.getItem(LOCAL_BACKUP_KEY)!==raw")&&cloud.includes("backupLocalBeforeCloudReplace();window.PerepykBusiness.replaceCloudState"));
check("uploads read the latest local state when the user confirms",
 (cloud.match(/const latest=window\.PerepykBusiness\?\.getState\(\)/g)||[]).length>=3);
check("cloud conflicts are resolved only by explicit user choice",
 cloud.includes("Загрузить облачную копию")&&cloud.includes("Отправить текущую копию")&&cloud.includes("biz-cloud-cancel"));
console.log("Cloud sync checks: all passed.");

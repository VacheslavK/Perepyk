/* Perepyk cloud accounts and save sync. Publishable key only; RLS protects each user's rows. */
(function(){
"use strict";
const SUPABASE_URL="https://otefbqxfeeoepasxmqzg.supabase.co";
const KEY="sb_publishable_XROnCvLPy2yRGv-E-ta6hw_O3QuDWIP";
const SESSION_KEY="perepyk_cloud_session_v1";
const VERIFIER_KEY="perepyk_oauth_verifier_v1";
const STATE_KEY="perepyk_oauth_state_v1";
const FLOW_KEY="perepyk_auth_flow_v1";
const LOCAL_BACKUP_KEY="perepyk_business_pre_cloud_backup_v1";
const REDIRECT="perepyk://auth/callback";
const $=id=>document.getElementById(id);
let mode="signin";
function session(){try{const s=JSON.parse(localStorage.getItem(SESSION_KEY)||"null");return s&&typeof s==="object"&&!Array.isArray(s)&&typeof s.access_token==="string"&&typeof s.refresh_token==="string"&&s.user&&typeof s.user.id==="string"?s:null}catch(e){return null}}
function store(s){
 if(s){
  if(typeof s.access_token!=="string"||typeof s.refresh_token!=="string"||!s.user?.id)throw new Error("Сервер вернул неполную сессию. Войди ещё раз.");
  const raw=JSON.stringify(s);localStorage.setItem(SESSION_KEY,raw);
  if(localStorage.getItem(SESSION_KEY)!==raw)throw new Error("Не удалось сохранить сессию на устройстве.");
 }else{localStorage.removeItem(SESSION_KEY);if(localStorage.getItem(SESSION_KEY)!==null)throw new Error("Не удалось завершить локальную сессию.")}
}
function headers(token){const h={"apikey":KEY,"Content-Type":"application/json","X-Client-Info":"perepyk-android/3.5"};if(token)h.Authorization="Bearer "+token;return h}
async function request(path,options){
 const controller=typeof AbortController!=="undefined"?new AbortController():null;
 let timer=null;
 const init={...options};if(controller)init.signal=controller.signal;
 let r;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();const e=new Error("request_timeout");e.name="TimeoutError";reject(e)},20000)});
  r=await Promise.race([fetch(SUPABASE_URL+path,init),timeout]);
 }catch(e){
  if(e.name==="AbortError"||e.name==="TimeoutError")throw new Error("Сервер не ответил за 20 секунд. Проверь интернет и повтори действие.");
  throw new Error("Не удалось связаться с сервером: "+(e.message||"ошибка сети"));
 }finally{if(timer!==null)clearTimeout(timer)}
 let data={};try{data=await r.json()}catch(e){}
 if(!r.ok){const detail=data.msg||data.message||data.error_description||data.error||("HTTP "+r.status);const limited=r.status===429;const err=new Error(limited?"Слишком много попыток. Подожди немного и попробуй снова.":detail);err.status=r.status;throw err}
 return data;
}
async function refresh(){
 let s=session();if(!s?.refresh_token)return null;
 if(Number.isFinite(Number(s.expires_at))&&Number(s.expires_at)>Date.now()/1000+90)return s;
 try{
  const d=await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:headers(),body:JSON.stringify({refresh_token:s.refresh_token})});
  if(!d.access_token||!d.refresh_token)throw new Error("Сервер не вернул обновлённые токены.");
  store({...d,expires_at:Date.now()/1000+(d.expires_in||3600)});return session();
 }catch(e){if(e.status===400||e.status===401){try{store(null)}catch(clearError){}throw new Error("Сессия истекла. Войди в аккаунт повторно.")}throw e}
}
async function activeSession(){
 let s=session();if(!s)return null;
 if(!Number.isFinite(Number(s.expires_at))||Number(s.expires_at)<Date.now()/1000+90)s=await refresh();
 return s;
}
function status(){const s=session();return s?.user?.email||null}
function escapeHTML(x){return String(x).replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]))}
function modal(html){const m=$("biz-modal"),c=$("biz-modal-content");if(!m||!c){alert("Открой приложение «Бизнес» сначала.");return}c.innerHTML=html;m.classList.add("open")}
function close(){const m=$("biz-modal");if(m)m.classList.remove("open")}
function showMessage(id,msg){const e=$(id);if(e)e.textContent=msg}
function authHTML(){const email=status(),backup=readLocalBackup();return `
 <h2>Аккаунт и облачное сохранение</h2>
 <p class="biz-muted">${email?"Вход выполнен: "+escapeHTML(email):"Играй гостем или привяжи прогресс к аккаунту."}</p>
 ${backup?'<div class="biz-note"><b>Резервная копия найдена</b><br>Дата: '+(backup.savedAt?new Date(backup.savedAt).toLocaleString("ru-RU"):"неизвестна")+'<button class="biz-btn secondary" id="biz-cloud-restore-backup" style="width:100%;margin-top:10px">Восстановить локальную копию</button></div>':""}
 ${email?'<div class="biz-note">Облачное сохранение защищено политиками доступа: аккаунт может читать и изменять только собственные сохранения.</div><div class="biz-actions"><button class="biz-btn" id="biz-cloud-sync">Синхронизировать</button><button class="biz-btn secondary" id="biz-cloud-logout">Выйти</button></div>':
 '<div class="biz-choice"><span><b>Электронная почта</b><br><small class="biz-muted">Регистрация и вход по email и паролю.</small></span></div><label class="biz-muted" for="biz-auth-email">Email</label><input id="biz-auth-email" type="email" autocomplete="email" placeholder="you@example.com" style="width:100%;padding:12px;border-radius:10px;border:1px solid #405571;background:#0e1725;color:#fff;margin:5px 0 12px"><label class="biz-muted" for="biz-auth-password">Пароль</label><input id="biz-auth-password" type="password" autocomplete="current-password" placeholder="Не менее 8 символов" style="width:100%;padding:12px;border-radius:10px;border:1px solid #405571;background:#0e1725;color:#fff;margin:5px 0 12px"><div class="biz-actions"><button class="biz-btn" id="biz-auth-submit">'+(mode==="signin"?"Войти":"Создать аккаунт")+'</button><button class="biz-btn secondary" id="biz-auth-mode">'+(mode==="signin"?"Регистрация":"Уже есть аккаунт? Войти")+'</button></div><div class="biz-divider"></div><button class="biz-btn ghost" id="biz-google" style="width:100%">Продолжить с Google</button>'+(mode==="signin"?'<button class="biz-btn ghost" id="biz-auth-recover" style="width:100%;margin-top:8px">Забыли пароль?</button>':"")}
 <p id="biz-auth-message" class="biz-muted" style="margin-top:12px"></p>
 <div class="biz-divider"></div><p class="biz-muted">Гостевой прогресс остаётся на устройстве. После входа его можно загрузить в облако. Не передавай пароль никому.</p>
 <div class="biz-actions"><button class="biz-btn ghost" id="biz-cloud-close">Закрыть</button></div>`}
function renderAuth(){modal(authHTML());$("biz-cloud-close").onclick=close;if($("biz-cloud-restore-backup"))$("biz-cloud-restore-backup").onclick=restoreLocalBackup;if(status()){$("biz-cloud-sync").onclick=()=>sync(true);$("biz-cloud-logout").onclick=logout}else{$("biz-auth-mode").onclick=()=>{mode=mode==="signin"?"signup":"signin";renderAuth()};$("biz-auth-submit").onclick=submitAuth;$("biz-google").onclick=googleSignIn;if($("biz-auth-recover"))$("biz-auth-recover").onclick=requestPasswordReset}}
function open(){mode="signin";renderAuth()}
async function requestPasswordReset(){const email=$("biz-auth-email")?.value.trim();if(!email){showMessage("biz-auth-message","Сначала укажи адрес электронной почты.");return}const b=$("biz-auth-recover");if(b)b.disabled=true;showMessage("biz-auth-message","Отправляем ссылку для смены пароля…");try{if(!window.crypto?.subtle)throw new Error("На устройстве недоступна безопасная криптография. Обнови Android System WebView.");const rand=new Uint8Array(32);crypto.getRandomValues(rand);const verifier=bytesToB64(rand);const challenge=await digest(verifier);localStorage.setItem(VERIFIER_KEY,verifier);localStorage.setItem(FLOW_KEY,"email_recovery");await request("/auth/v1/recover?redirect_to="+encodeURIComponent(REDIRECT),{method:"POST",headers:headers(),body:JSON.stringify({email,code_challenge:challenge,code_challenge_method:"s256"})});showMessage("biz-auth-message","Если для этого адреса есть аккаунт, письмо со ссылкой для смены пароля отправлено. Проверь также папку «Спам».");}catch(e){localStorage.removeItem(VERIFIER_KEY);localStorage.removeItem(FLOW_KEY);showMessage("biz-auth-message",e.message)}finally{if(b)b.disabled=false}}
 function renderPasswordRecovery(){modal('<h2>Новый пароль</h2><p class="biz-muted">Придумай новый пароль для своего аккаунта.</p><label class="biz-muted" for="biz-auth-new-password">Новый пароль</label><input id="biz-auth-new-password" type="password" autocomplete="new-password" placeholder="Не менее 8 символов" style="width:100%;padding:12px;border-radius:10px;border:1px solid #405571;background:#0e1725;color:#fff;margin:5px 0 12px"><label class="biz-muted" for="biz-auth-new-password-confirm">Повтори пароль</label><input id="biz-auth-new-password-confirm" type="password" autocomplete="new-password" placeholder="Повтори новый пароль" style="width:100%;padding:12px;border-radius:10px;border:1px solid #405571;background:#0e1725;color:#fff;margin:5px 0 12px"><p id="biz-auth-recovery-message" class="biz-muted"></p><button class="biz-btn" id="biz-auth-save-password" style="width:100%">Сохранить новый пароль</button><button class="biz-btn ghost" id="biz-cloud-close" style="width:100%;margin-top:8px">Закрыть</button>');$("biz-cloud-close").onclick=close;$("biz-auth-save-password").onclick=async()=>{const p=$("biz-auth-new-password").value,confirmPassword=$("biz-auth-new-password-confirm").value,b=$("biz-auth-save-password");if(p.length<8){showMessage("biz-auth-recovery-message","Пароль должен содержать минимум 8 символов.");return}if(p!==confirmPassword){showMessage("biz-auth-recovery-message","Пароли не совпадают.");return}b.disabled=true;showMessage("biz-auth-recovery-message","Сохраняем новый пароль…");try{const s=await activeSession();if(!s?.access_token)throw new Error("Сессия восстановления истекла. Запроси новую ссылку.");await request("/auth/v1/user",{method:"PUT",headers:headers(s.access_token),body:JSON.stringify({password:p})});localStorage.removeItem(FLOW_KEY);localStorage.removeItem(VERIFIER_KEY);close();alert("Пароль успешно изменён. Теперь можно входить с новым паролем.");await initialCloudCheck()}catch(e){showMessage("biz-auth-recovery-message",e.message)}finally{b.disabled=false}}}
 async function submitAuth(){const email=$("biz-auth-email").value.trim(),password=$("biz-auth-password").value;if(!email||!password){showMessage("biz-auth-message","Укажи email и пароль.");return}if(password.length<8){showMessage("biz-auth-message","Пароль должен содержать минимум 8 символов.");return}const b=$("biz-auth-submit");b.disabled=true;showMessage("biz-auth-message","Подключаемся к серверу…");try{let d;if(mode==="signup"){if(!window.crypto?.subtle)throw new Error("На этом устройстве недоступна безопасная криптография для подтверждения регистрации.");const rand=new Uint8Array(32);crypto.getRandomValues(rand);const verifier=bytesToB64(rand);const challenge=await digest(verifier);localStorage.setItem(VERIFIER_KEY,verifier);localStorage.setItem(FLOW_KEY,"email_signup");d=await request("/auth/v1/signup?redirect_to="+encodeURIComponent(REDIRECT),{method:"POST",headers:headers(),body:JSON.stringify({email,password,code_challenge:challenge,code_challenge_method:"s256"})});if(!d.access_token){showMessage("biz-auth-message","Аккаунт создан. Проверь почту и подтверди адрес, затем вернись в приложение.");return}localStorage.removeItem(VERIFIER_KEY);localStorage.removeItem(FLOW_KEY)}else d=await request("/auth/v1/token?grant_type=password",{method:"POST",headers:headers(),body:JSON.stringify({email,password})});store({...d,expires_at:Date.now()/1000+(d.expires_in||3600)});close();await initialCloudCheck()}catch(e){if($("biz-auth-message"))showMessage("biz-auth-message",e.message);else{open();showMessage("biz-auth-message",e.message)}}finally{if(b)b.disabled=false}}
async function logout(){try{const s=await activeSession();if(s)await request("/auth/v1/logout",{method:"POST",headers:headers(s.access_token)})}catch(e){}store(null);open()}
function bytesToB64(b){let x="";b.forEach(v=>x+=String.fromCharCode(v));return btoa(x).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
async function digest(v){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return bytesToB64(new Uint8Array(h))}
async function googleSignIn(){try{if(!window.crypto?.subtle)throw new Error("На этом устройстве недоступна безопасная криптография для Google-входа. Используй email или обнови Android System WebView.");const rand=new Uint8Array(32);crypto.getRandomValues(rand);const verifier=bytesToB64(rand);const stateBytes=new Uint8Array(18);crypto.getRandomValues(stateBytes);const st=bytesToB64(stateBytes);localStorage.setItem(VERIFIER_KEY,verifier);localStorage.setItem(STATE_KEY,st);localStorage.setItem(FLOW_KEY,"google");const challenge=await digest(verifier);const u=SUPABASE_URL+"/auth/v1/authorize?provider=google&redirect_to="+encodeURIComponent(REDIRECT)+"&code_challenge="+encodeURIComponent(challenge)+"&code_challenge_method=s256&state="+encodeURIComponent(st);if(window.AndroidBridge&&typeof AndroidBridge.openAuthUrl==="function")AndroidBridge.openAuthUrl(u);else location.href=u}catch(e){showMessage("biz-auth-message",e.message)}}
async function handleCallback(raw){let authResponse=false;try{const u=new URL(raw);const p=u.searchParams;authResponse=p.has("code")||p.has("error")||p.has("error_description")||p.has("token_hash");const err=p.get("error_description")||p.get("error");if(err)throw new Error(err);const code=p.get("code");if(code){const flow=localStorage.getItem(FLOW_KEY)||"google";if(flow==="google"){const expected=localStorage.getItem(STATE_KEY),got=p.get("state");if(!expected||!got||got!==expected)throw new Error("Проверка авторизации не пройдена или устарела. Начни вход Google заново.")}else if(flow!=="email_signup"&&flow!=="email_recovery")throw new Error("Неизвестный сценарий подтверждения авторизации. Начни вход заново.");const verifier=localStorage.getItem(VERIFIER_KEY);if(!verifier)throw new Error("Не найден ключ проверки авторизации. Повтори вход.");const d=await request("/auth/v1/token?grant_type=pkce",{method:"POST",headers:headers(),body:JSON.stringify({auth_code:code,code_verifier:verifier})});store({...d,expires_at:Date.now()/1000+(d.expires_in||3600)});if($("biz-modal"))close();if(flow==="email_recovery"){renderPasswordRecovery();return true}try{await initialCloudCheck()}catch(syncError){alert("Вход выполнен, но облачное сохранение пока не проверено: "+syncError.message)}return true}const tokenHash=p.get("token_hash"),type=p.get("type");if(tokenHash&&type){const d=await request("/auth/v1/verify",{method:"POST",headers:headers(),body:JSON.stringify({token_hash:tokenHash,type})});if(!d.access_token)throw new Error("Не удалось подтвердить email. Открой письмо ещё раз или запроси новое подтверждение.");store({...d,expires_at:Date.now()/1000+(d.expires_in||3600)});if(type==="recovery"){renderPasswordRecovery();return true}try{await initialCloudCheck()}catch(syncError){alert("Email подтверждён, но облачное сохранение пока не проверено: "+syncError.message)}return true}return false}catch(e){if($("biz-auth-message"))showMessage("biz-auth-message",e.message);else alert("Ошибка входа: "+e.message);return false}finally{if(authResponse){localStorage.removeItem(VERIFIER_KEY);localStorage.removeItem(STATE_KEY);localStorage.removeItem(FLOW_KEY)}}}
async function getRemote(s){const q="?select=payload,revision,updated_at&slot_id=eq.main&user_id=eq."+encodeURIComponent(s.user.id);const a=await request("/rest/v1/business_saves"+q,{method:"GET",headers:headers(s.access_token)});return Array.isArray(a)?a[0]||null:null}
async function putRemote(s,payload,expectedRevision){if(expectedRevision===null){try{const inserted=await request("/rest/v1/business_saves",{method:"POST",headers:{...headers(s.access_token),"Prefer":"return=representation"},body:JSON.stringify({user_id:s.user.id,slot_id:"main",payload,revision:1})});if(!Array.isArray(inserted)||!inserted.length)throw new Error("Сервер не подтвердил создание облачного сохранения.");return inserted[0]}catch(e){if(e.status===409)throw new Error("Облачное сохранение уже создано на другом устройстве. Обнови список и выбери актуальную копию.");throw e}}const q="?user_id=eq."+encodeURIComponent(s.user.id)+"&slot_id=eq.main&revision=eq."+encodeURIComponent(expectedRevision);const updated=await request("/rest/v1/business_saves"+q,{method:"PATCH",headers:{...headers(s.access_token),"Prefer":"return=representation"},body:JSON.stringify({payload,revision:expectedRevision+1})});if(!Array.isArray(updated)||!updated.length)throw new Error("Облачное сохранение уже изменилось на другом устройстве. Загрузите свежую копию перед отправкой своей.");return updated[0]}
function validPayload(p){return !!window.PerepykBusiness?.isValidState?.(p)}
function backupLocalBeforeCloudReplace(){
 const local=window.PerepykBusiness?.getState();
 if(!validPayload(local))throw new Error("Не удалось проверить локальное сохранение. Облачную копию не загружаем.");
 try{
  const raw=JSON.stringify({savedAt:Date.now(),payload:local});
  localStorage.setItem(LOCAL_BACKUP_KEY,raw);
  if(localStorage.getItem(LOCAL_BACKUP_KEY)!==raw)throw new Error("Проверка резервной копии не пройдена");
 }catch(e){throw new Error("Не удалось создать и проверить резервную копию локального прогресса. Освободи место в памяти устройства; облачная копия не загружена.")}
}
function readLocalBackup(){try{const b=JSON.parse(localStorage.getItem(LOCAL_BACKUP_KEY)||"null");return b&&validPayload(b.payload)?b:null}catch(e){return null}}
function restoreLocalBackup(){
 const b=readLocalBackup();if(!b){alert("Проверенная резервная копия не найдена.");return}
 const current=window.PerepykBusiness?.getState();if(!validPayload(current)){alert("Текущее сохранение не прошло проверку. Восстановление остановлено.");return}
 const when=b.savedAt?new Date(b.savedAt).toLocaleString("ru-RU"):"дата неизвестна";
 if(!confirm("Восстановить локальную копию от "+when+"? Текущий прогресс сначала будет сохранён в отдельную резервную копию."))return;
 try{
  const raw=JSON.stringify({savedAt:Date.now(),payload:current});
  localStorage.setItem(LOCAL_BACKUP_KEY+"_before_recovery",raw);
  if(localStorage.getItem(LOCAL_BACKUP_KEY+"_before_recovery")!==raw)throw new Error("Не удалось проверить резервную копию текущего прогресса.");
  window.PerepykBusiness.replaceCloudState(b.payload);close();alert("Резервная копия восстановлена. Текущий прогресс сохранён отдельно.");
 }catch(e){alert("Не удалось восстановить копию: "+e.message)}
}
async function initialCloudCheck(){
 const s=await activeSession();if(!s)return;
 const local=window.PerepykBusiness?.getState();
 if(!validPayload(local))throw new Error("Локальное сохранение не прошло проверку. Синхронизация остановлена.");
 const remote=await getRemote(s);
 if(!remote){
  modal('<h2>Сохранить прогресс в облаке?</h2><p class="biz-muted">В аккаунте пока нет сохранения. На этом устройстве найден локальный прогресс. Его можно загрузить в облако или продолжить играть без переноса.</p><div class="biz-actions"><button class="biz-btn" id="biz-cloud-upload">Загрузить мой прогресс</button><button class="biz-btn secondary" id="biz-cloud-keep-local">Оставить только на устройстве</button></div>');
  $("biz-cloud-upload").onclick=async()=>{
   const b=$("biz-cloud-upload");b.disabled=true;
   try{const latest=window.PerepykBusiness?.getState();if(!validPayload(latest))throw new Error("Локальное сохранение изменилось и не прошло проверку.");await putRemote(s,latest,null);close();alert("Прогресс сохранён в облаке.")}
   catch(e){b.disabled=false;alert("Не удалось сохранить прогресс: "+e.message)}
  };
  $("biz-cloud-keep-local").onclick=close;return;
 }
 if(!validPayload(remote.payload))throw new Error("Облачное сохранение повреждено или имеет неизвестную версию.");
 modal('<h2>Найдено облачное сохранение</h2><p class="biz-muted">На сервере уже есть сохранение от '+new Date(remote.updated_at).toLocaleString("ru-RU")+'. Выбери, какой прогресс оставить.</p><div class="biz-actions"><button class="biz-btn" id="biz-cloud-download">Загрузить облако на устройство</button><button class="biz-btn secondary" id="biz-cloud-upload">Заменить облако прогрессом этого устройства</button></div><p class="biz-muted" style="margin-top:10px">Перед заменой будет создана отдельная резервная копия локального прогресса на устройстве.</p><button class="biz-btn ghost" id="biz-cloud-cancel">Пока не решать</button>');
 $("biz-cloud-download").onclick=()=>{
  try{backupLocalBeforeCloudReplace();window.PerepykBusiness.replaceCloudState(remote.payload);close();alert("Облачный прогресс загружен.")}
  catch(e){alert("Не удалось загрузить облачное сохранение: "+e.message)}
 };
 $("biz-cloud-upload").onclick=async()=>{
  const b=$("biz-cloud-upload");b.disabled=true;
  try{const latest=window.PerepykBusiness?.getState();if(!validPayload(latest))throw new Error("Локальное сохранение изменилось и не прошло проверку.");await putRemote(s,latest,remote.revision||1);close();alert("Облачное сохранение обновлено.")}
  catch(e){b.disabled=false;alert("Не удалось отправить сохранение: "+e.message)}
 };
 $("biz-cloud-cancel").onclick=close;
}
async function sync(manual){
 try{
  const s=await activeSession();if(!s)throw new Error("Сначала войди в аккаунт.");
  const local=window.PerepykBusiness?.getState();if(!validPayload(local))throw new Error("Нет активного локального сохранения.");
  const remote=await getRemote(s);
  if(!remote){
   const latest=window.PerepykBusiness?.getState();if(!validPayload(latest))throw new Error("Локальное сохранение изменилось и не прошло проверку.");
   await putRemote(s,latest,null);if(manual)alert("Прогресс сохранён в облаке.");return;
  }
  if(!validPayload(remote.payload))throw new Error("Облачное сохранение повреждено или имеет неизвестную версию.");
  modal('<h2>Синхронизация сохранения</h2><p class="biz-muted">Облачная копия обновлена: '+new Date(remote.updated_at).toLocaleString("ru-RU")+'. Выбери действие.</p><div class="biz-actions"><button class="biz-btn" id="biz-cloud-download">Загрузить облачную копию</button><button class="biz-btn secondary" id="biz-cloud-upload">Отправить текущую копию</button></div><button class="biz-btn ghost" id="biz-cloud-cancel">Отмена</button>');
  $("biz-cloud-download").onclick=()=>{
   try{backupLocalBeforeCloudReplace();window.PerepykBusiness.replaceCloudState(remote.payload);close();if(manual)alert("Облачный прогресс загружен.")}
   catch(e){alert("Не удалось загрузить облачную копию: "+e.message)}
  };
  $("biz-cloud-upload").onclick=async()=>{
   const b=$("biz-cloud-upload");b.disabled=true;
   try{const latest=window.PerepykBusiness?.getState();if(!validPayload(latest))throw new Error("Локальное сохранение изменилось и не прошло проверку.");await putRemote(s,latest,remote.revision||1);close();if(manual)alert("Облачное сохранение обновлено.")}
   catch(e){b.disabled=false;alert("Не удалось синхронизировать: "+e.message)}
  };
  $("biz-cloud-cancel").onclick=close;
 }catch(e){if(manual)alert("Ошибка облачной синхронизации: "+e.message);else throw e}
}
window.PerepykCloud={open,sync,handleCallback,status};
window.PerepykAuth={handleCallback};
})();

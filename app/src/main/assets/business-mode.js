/* Perepyk Business mode foundation. Separate save key; legacy game data is untouched. */
(function(){
"use strict";
const KEY="perepyk_business_save_v1";
const countries=[
 {id:"ru",flag:"🇷🇺",name:"Россия",currency:"RUB"},
 {id:"cn",flag:"🇨🇳",name:"Китай",currency:"CNY"},
 {id:"us",flag:"🇺🇸",name:"США",currency:"USD"},
 {id:"jp",flag:"🇯🇵",name:"Япония",currency:"JPY"},
 {id:"kr",flag:"🇰🇷",name:"Южная Корея",currency:"KRW"},
 {id:"de",flag:"🇩🇪",name:"Германия",currency:"EUR"},
 {id:"gb",flag:"🇬🇧",name:"Великобритания",currency:"GBP"},
 {id:"in",flag:"🇮🇳",name:"Индия",currency:"INR"},
 {id:"tr",flag:"🇹🇷",name:"Турция",currency:"TRY"},
 {id:"ae",flag:"🇦🇪",name:"ОАЭ",currency:"AED"}
];
let state=null,screen="overview",tick=null,lastTick=0,tutorialStep=0,lastSavedBucket=0;
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(n)+" ₽";
function blank(){return {schema:1,createdAt:Date.now(),lastActiveAt:Date.now(),activeMs:0,offlineMs:0,difficulty:"realistic",tutorialDone:false, tutorialSkipped:false,accounts:{RUB:50000,CNY:0,USD:0,JPY:0,KRW:0,EUR:0,GBP:0,INR:0,TRY:0,AED:0},company:{name:"Новая компания",reputation:0},selectedCountry:"ru",ledger:[{id:1,type:"Стартовый капитал",amount:50000,currency:"RUB",at:Date.now()}]};}
function load(){try{const raw=localStorage.getItem(KEY);if(!raw)return null;const x=JSON.parse(raw);if(!x||x.schema!==1||!x.accounts||!Number.isFinite(x.accounts.RUB))return null;return x}catch(e){return null}}
function save(){if(!state)return;state.lastActiveAt=Date.now();try{localStorage.setItem(KEY,JSON.stringify(state));const el=$("biz-save-state");if(el)el.textContent="Сохранено"}catch(e){const el=$("biz-save-state");if(el)el.textContent="Ошибка сохранения"}}
function startClock(){stopClock();lastTick=Date.now();lastSavedBucket=Math.floor(state.activeMs/10000);tick=setInterval(()=>{if(!$("app-businessapp")?.classList.contains("open"))return;const now=Date.now();const delta=lastTick?Math.max(0,now-lastTick):0;state.activeMs+=delta;lastTick=now;const e=$("biz-playtime");if(e)e.textContent=duration(state.activeMs);const bucket=Math.floor(state.activeMs/10000);if(bucket!==lastSavedBucket){lastSavedBucket=bucket;save()}},1000)}
function stopClock(){if(tick)clearInterval(tick);tick=null;if(state)save()}
function duration(ms){const m=Math.floor(ms/60000),h=Math.floor(m/60);return h? h+" ч "+(m%60)+" мин":m+" мин"}
function open(){state=load();if(state){const now=Date.now();const elapsed=Math.max(0,now-(state.lastActiveAt||now));state.lastOfflineMs=elapsed;state.offlineMs=(state.offlineMs||0)+elapsed;state.lastActiveAt=now;save()}screen=state?"overview":"setup";render();if(state)startClock()}
function render(){const root=$("biz-main");if(!root)return;if(screen==="setup")root.innerHTML=setupHTML();else root.innerHTML=dashboardHTML();renderTabs();if(screen==="setup")bindSetup();else bindDashboard()}
function setupHTML(){return `
 <div class="biz-eyebrow">Perepyk · новая экономическая система</div>
 <div class="biz-title">Начать свой бизнес</div>
 <p class="biz-muted">Построй международную компанию с нуля. Твой стартовый капитал — 50 000 российских рублей.</p>
 <div class="biz-card" style="margin-top:16px"><h3>Выбери сложность</h3>
  <label class="biz-choice"><input type="radio" name="biz-diff" value="easy"> <span><b>Лёгкая</b><br><small class="biz-muted">Мягкие последствия ошибок и более простой рост.</small></span></label>
  <label class="biz-choice active"><input type="radio" name="biz-diff" value="realistic" checked> <span><b>Реалистичная</b><br><small class="biz-muted">Расходы, конкуренция и риски приближены к реальности.</small></span></label>
  <label class="biz-choice"><input type="radio" name="biz-diff" value="hardcore"> <span><b>Хардкор</b><br><small class="biz-muted">Высокие риски и серьёзные последствия ошибок.</small></span></label>
 </div>
 <div class="biz-card"><h3>Обучение</h3><p class="biz-muted">Интерактивное обучение объяснит покупки, диагностику, торговлю, доставку, ремонт и управление компанией. Его можно пройти позже или пропустить.</p><label class="biz-choice"><input type="checkbox" id="biz-tutorial" checked> <span><b>Показать обучение после начала</b><br><small class="biz-muted">Можно пропустить и вернуться к нему из помощи.</small></span></label></div>
 <div class="biz-note">Старые сохранения Perepyk не затрагиваются. Бизнес-режим хранит отдельный прогресс.</div>
 <button class="biz-btn" id="biz-start" style="width:100%">Начать с 50 000 ₽</button>`;}
function dashboardHTML(){const a=state.accounts;
if(screen==="markets"){return `
 <div class="biz-eyebrow">10 национальных рынков</div><div class="biz-title">Международная торговля</div><p class="biz-muted">Выбирай страну для работы с местным рынком. Каждый рынок использует собственную валюту.</p>
 <div class="biz-list" style="margin-top:14px">${countries.map(c=>`<button class="biz-country" data-country="${c.id}" style="width:100%;text-align:left;color:#eef3fb"><span class="biz-flag">${c.flag}</span><span><strong>${c.name}</strong><small>${c.currency}</small></span><span class="biz-tag">${c.id===state.selectedCountry?"Выбрано":"Открыть"}</span></button>`).join("")}</div>
 <div class="biz-note">Каталог реальных устройств и продавцов появится на этапе подключения международных рынков. Вымышленные товары вместо реальных не используются.</div>`;}
if(screen==="bank"){return `
 <div class="biz-eyebrow">Финансы компании</div><div class="biz-title">Банковские счета</div><div class="biz-card"><h3>Основной счёт</h3><div class="biz-money">${money(a.RUB)}</div><p class="biz-muted">Российский рубль · RUB</p></div>
 <div class="biz-card"><h3>Мультивалютные счета</h3><div class="biz-list">${countries.map(c=>`<div class="biz-country"><span class="biz-flag">${c.flag}</span><span><strong>${c.currency}</strong><small>${c.name}</small></span><b style="margin-left:auto;font-size:13px">${new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(a[c.currency]||0)}</b></div>`).join("")}</div></div>
 <div class="biz-note">Обмен валют будет подключён вместе с проверяемым источником актуальных ориентировочных курсов. Пока обмен не активен — случайные или устаревшие курсы не используются.</div>`;}
if(screen==="company"){return `
 <div class="biz-eyebrow">Управление компанией</div><div class="biz-title">${escapeHTML(state.company.name)}</div>
 <div class="biz-grid"><div class="biz-stat"><small>Владелец</small><b>Игрок</b></div><div class="biz-stat"><small>Репутация</small><b>${state.company.reputation}</b></div><div class="biz-stat"><small>Сложность</small><b>${({easy:"Лёгкая",realistic:"Реалистичная",hardcore:"Хардкор"})[state.difficulty]}</b></div><div class="biz-stat"><small>Время в игре</small><b id="biz-playtime">${duration(state.activeMs)}</b></div></div>
 <div class="biz-card" style="margin-top:12px"><h3>Владелец и управление</h3><p class="biz-muted">Компания полностью принадлежит игроку. Совладельцев, инвесторов-партнёров, франшиз и сторонних управляющих компаний нет.</p></div>
 <div class="biz-actions"><button class="biz-btn secondary" id="biz-settings">Настройки компании</button><button class="biz-btn ghost" id="biz-cloud">Аккаунт и облако</button><button class="biz-btn ghost" id="biz-save">Сохранить</button></div>`;}
return `
 <div class="biz-eyebrow">Международный бизнес · ${new Date().toLocaleDateString("ru-RU")}</div>
 <div class="biz-title">${escapeHTML(state.company.name)}</div>
 <p class="biz-muted">Владелец · ${({easy:"Лёгкая",realistic:"Реалистичная",hardcore:"Хардкор"})[state.difficulty]} сложность</p>
 <div class="biz-card" style="margin-top:14px"><div class="biz-eyebrow">Доступно на банковском счёте · RUB</div><div class="biz-money">${money(a.RUB)}</div><div class="biz-muted">Стартовый капитал: 50 000 ₽ · корпоративный счёт</div><div class="biz-divider"></div><div class="biz-grid"><div class="biz-stat"><small>Репутация компании</small><b>${state.company.reputation}</b></div><div class="biz-stat"><small>Время в бизнесе</small><b id="biz-playtime">${duration(state.activeMs)}</b></div><div class="biz-stat"><small>Другие валюты</small><b>9 счетов</b></div><div class="biz-stat"><small>Последний перерыв</small><b>${duration(state.lastOfflineMs||0)}</b></div><div class="biz-stat"><small>Состояние сохранения</small><b id="biz-save-state">Сохранено</b></div></div></div>
 <div class="biz-card"><h3>Международные рынки</h3><p class="biz-muted">Десять стран и единый международный маркетплейс. Выбери рынок на вкладке «Рынки».</p><div class="biz-grid" style="margin-top:12px">${countries.map(c=>`<div class="biz-stat"><small>${c.flag} ${c.name}</small><b style="font-size:13px">${c.currency}</b></div>`).join("")}</div></div>
 <div class="biz-card"><h3>Направления развития</h3><div class="biz-grid">${[["🏦","Банк и обмен валют"],["🛒","Маркетплейсы и магазины"],["🔍","3D-диагностика товаров"],["🧰","Ремонтная мастерская"],["🏢","Сеть магазинов и склады"],["👥","Персонал и директора"],["🏭","Собственные бренды и заводы"],["🚚","Транспорт и логистика"],["🏗️","Недвижимость и строительство"],["📊","Налоги и аналитика"]].map(x=>`<div class="biz-stat"><small>${x[0]}</small><b style="font-size:13px">${x[1]}</b></div>`).join("")}</div></div>
 <div class="biz-actions"><button class="biz-btn secondary" id="biz-tutorial-open">Обучение</button><button class="biz-btn ghost" id="biz-cloud">Аккаунт и облако</button><button class="biz-btn ghost" id="biz-settings">Настройки</button><button class="biz-btn ghost" id="biz-save">Сохранить</button></div>`;}
function renderTabs(){const bar=$("biz-tabs");if(bar)bar.innerHTML=screen==="setup"?"":["overview","markets","bank","company"].map(k=>'<button class="'+(screen===k?"active":"")+'" data-screen="'+k+'">'+({overview:"Главная",markets:"Рынки",bank:"Банк",company:"Компания"}[k])+'</button>').join("")}
function bindDashboard(){$("biz-cloud")?.addEventListener("click",()=>window.PerepykCloud?.open());$("biz-save")?.addEventListener("click",()=>{save();toast("Бизнес сохранён")});$("biz-settings")?.addEventListener("click",showSettings);$("biz-tutorial-open")?.addEventListener("click",showTutorial);document.querySelectorAll("#biz-tabs button").forEach(b=>b.addEventListener("click",()=>{screen=b.dataset.screen;render()}));document.querySelectorAll("[data-country]").forEach(b=>b.addEventListener("click",()=>{state.selectedCountry=b.dataset.country;screen="markets";save();render()}))}
function toast(msg){if(typeof window.toast==="function")window.toast(msg);else alert(msg)}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function showTutorial(){tutorialStep=0;const m=$("biz-modal");if(!m)return;m.classList.add("open");tutorialRender()}
function tutorialRender(){const data=[["Добро пожаловать","Ты начинаешь с 50 000 российских рублей на корпоративном банковском счёте. Деньги и имущество бизнеса будут учитываться отдельно."],["Международная торговля","В игре будут десять национальных рынков и единый международный маркетплейс. Покупки на каждом рынке оплачиваются в его валюте."],["Проверка товаров","Перед покупкой можно будет осматривать устройства в 3D и проверять их функции. Непроверенный дефект может привести к убыткам."],["Развитие компании","Постепенно откроются магазины, склады, ремонт, персонал, логистика, производство и недвижимость."]];const d=data[tutorialStep];$("biz-modal-content").innerHTML='<h2>'+d[0]+'</h2><p class="biz-muted">'+d[1]+'</p><div class="biz-actions"><button class="biz-btn secondary" id="biz-tut-skip">Пропустить</button><button class="biz-btn" id="biz-tut-next">'+(tutorialStep===data.length-1?"Завершить":"Далее")+'</button></div><p class="biz-muted" style="margin-top:12px">'+(tutorialStep+1)+' из '+data.length+'</p>';$("biz-tut-skip").onclick=()=>finishTutorial(true);$("biz-tut-next").onclick=()=>{if(tutorialStep<data.length-1){tutorialStep++;tutorialRender()}else finishTutorial(false)}}
function finishTutorial(skipped){state.tutorialDone=!skipped;state.tutorialSkipped=!!skipped;save();$("biz-modal").classList.remove("open")}
function showSettings(){const m=$("biz-modal");m.classList.add("open");$("biz-modal-content").innerHTML='<h2>Настройки бизнеса</h2><p class="biz-muted">Сложность можно менять в любой момент. Деньги, сохранения и имущество при этом не сбрасываются.</p><div class="biz-divider"></div>'+[['easy','Лёгкая'],['realistic','Реалистичная'],['hardcore','Хардкор']].map(x=>'<label class="biz-choice"><input type="radio" name="biz-setting-diff" value="'+x[0]+'" '+(state.difficulty===x[0]?'checked':'')+'> <b>'+x[1]+'</b></label>').join('')+'<div class="biz-actions"><button class="biz-btn secondary" id="biz-modal-close">Закрыть</button><button class="biz-btn" id="biz-diff-save">Сохранить</button></div>';$("biz-modal-close").onclick=()=>m.classList.remove("open");$("biz-diff-save").onclick=()=>{state.difficulty=document.querySelector('input[name="biz-setting-diff"]:checked')?.value||state.difficulty;save();m.classList.remove("open");render()}}
function pause(){stopClock()}
function init(){const app=$("app-businessapp");if(!app)return;const old=window.openApp; if(typeof old==="function"&&!old.__bizWrapped){const wrapped=function(id,tab){old(id,tab);if(id==="businessapp")open()};wrapped.__bizWrapped=true;window.openApp=wrapped}const oldHome=window.goHome;if(typeof oldHome==="function"&&!oldHome.__bizWrapped){const wrapped=function(){if(state)pause();oldHome()};wrapped.__bizWrapped=true;window.goHome=wrapped}window.addEventListener("pagehide",pause);window.addEventListener("visibilitychange",()=>{if(document.hidden)pause();else if(app.classList.contains("open")&&state)startClock()});}
function replaceCloudState(next){if(!next||next.schema!==1||!next.accounts||!Number.isFinite(next.accounts.RUB)||!next.company)throw new Error("Облачное сохранение имеет неподдерживаемый формат");state=next;screen="overview";save();render();startClock();return true}
window.PerepykBusiness={open,init,pause,getState:()=>state?JSON.parse(JSON.stringify(state)):null,replaceCloudState};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
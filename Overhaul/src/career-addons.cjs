'use strict';
function installCareerAddons(electron,win,engine,find,welcome) {
/* Play as a Pro & UI Scale
MIT License

Copyright (c) 2026 r1nnit

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
 */
  const handlers=electron.ipcMain?._invokeHandlers, channel='set-day-note';
  const native=handlers?.get(channel);
  if(!native || !engine?.generateLeague || !engine.setDayNote || win.__careerAddons49) return;
  win.__careerAddons49=true;
  const log=(...args)=>console.log('[Overhaul addons]',...args);
  let pending=null,active=null;
function fold(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Turn a new player career into one where you are `proName`, a pro of your club.
function becomePro(engine, st, proName, welcomeBody) {
  if (!st || st.mode !== "player") return { ok: false, why: "not a player career" };
  const team = engine.teamById(st, st.userTeamId);
  const made = engine.playerById(st, st.userPlayerId);
  const key = fold(proName);
  const roster=(st.players||[]).filter(p=>p && p!==made && p.teamId===st.userTeamId && !p.retired);
  const variants=key ? roster.filter(p=>fold(p.name)===key) : [];
  const pro=roster.find(p=>p.name===proName) || (variants.length===1 ? variants[0] : null);
  if (!team || !made || !pro) return { ok: false, why: "pro not found on your club" };

  // The pro becomes you: his name, rating, age, nation, contract, followers and stats stay his.
  pro.isUser = true;
  if (made.econ && !pro.econ) pro.econ = made.econ;

  // The player the game made up for you leaves the world, with the news about his first deal.
  st.players = st.players.filter((p) => p !== made);
  team.playerIds = team.playerIds.filter((id) => id !== made.id);
  team.lineup = (team.lineup || []).filter((id) => id !== made.id);
  for (const id of team.playerIds) {
    if (team.lineup.length >= 3) break;
    if (team.lineup.indexOf(id) < 0) team.lineup.push(id);
  }
  if (Array.isArray(st.headlines)) st.headlines = st.headlines.filter((h) => !h || h.playerId !== made.id);
  st.userPlayerId = pro.id;

  // The coach's welcome: in his three or on the bench, as the game decides it.
  try {
    const w = (st.inbox || []).find((m) => m && m.type === "welcome");
    if (w && typeof welcomeBody === "function") w.body = welcomeBody(st, engine.managerPick(st).includes(pro.id));
  } catch (e) { /* keep the game's text */ }
  return { ok: true, pro, madeId: made.id };
}


const MIN = 0.2, MAX = 1.6, DEF = 1;
const MENU_MIN = 0.5, MENU_MAX = 1.5;

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEF;
  return Math.round(Math.min(hi == null ? MAX : hi, Math.max(lo == null ? MIN : lo, n)) * 100) / 100;
}
const clampMenu = (v) => clamp(v, MENU_MIN, MENU_MAX);


  const hub={log,state:()=>active,data:s=>s,isOn:Boolean};
  function factor() {
    try {
      const state = hub.state();
      if (!state || !hub.isOn(state)) return DEF;
      const d = hub.data(state);
      return clamp(d && d.scale != null ? d.scale : DEF);
    } catch (e) {
      return DEF;
    }
  }


  function menuZoomFor(state) {
    if (!state || !hub.isOn(state)) return DEF;
    const d = hub.data(state);
    return clampMenu(d && d.menu != null ? d.menu : DEF);
  }

  function applyMenu() {
    if(win.isDestroyed())return;
    const z=menuZoomFor(active);
    if(Math.abs(win.webContents.getZoomFactor()-z)>0.001)win.webContents.setZoomFactor(z);
  }
  function hudModule(){return find('setup/drill-hud.js')}
  function wrapHud(hud) {
    if (!hud || typeof hud.start !== "function" || hud.start.__trainingScale) return hud;
    const start = hud.start;
    const mine = function (opts) {
      const f = factor();
      if (f !== DEF && opts && typeof opts === "object") {
        const base = Number(opts.displayScale) > 0 ? Number(opts.displayScale) : 1;
        opts = Object.assign({}, opts, { displayScale: base * f });
        hub.log("drill HUD at " + Math.round(base * f * 100) + "% (Windows " + Math.round(base * 100) + "% x your " + Math.round(f * 100) + "%)");
      }
      const args = Array.prototype.slice.call(arguments);
      args[0] = opts;
      return start.apply(this, args);
    };
    mine.__trainingScale = true;
    hud.start = mine;
    return hud;
  }

  function hook() {
    const mod = hudModule();
    if (typeof mod?.create!=='function') return false;
    if (mod.create.__trainingScale) return true;
    const create = mod.create;
    const mine = function () { return wrapHud(create.apply(this, arguments)); };
    mine.__trainingScale = true;
    mod.create = mine;
    hub.log("ready");
    return true;
  }

  // The drills module loads with the game, normally before addons; if not yet, keep looking for a while.
  if (!hook()) {
    let tries = 0;
    const t = setInterval(() => {
      if (hook() || ++tries > 120) {
        clearInterval(t);
        if (tries > 120) hub.log("the training HUD was not found in this game version: the scale can't be changed");
      }
    }, 1000);
    if (t.unref) t.unref();
  }

  // The welcome message is private in beta 38. Resolve it only on a pro start.
  function greeting(state,starter){
    if(!welcome){
      const Module=process.getBuiltinModule('module');
      const entry=Object.values(Module._cache).find(m=>m.exports===engine);
      if(!entry)throw Error('League unavailable');
      const copy=new Module.Module(entry.filename,entry.parent);
      copy.filename=entry.filename;copy.paths=entry.paths;
      copy._compile(process.getBuiltinModule('fs').readFileSync(entry.filename,'utf8')+'\nmodule.exports=welcomeBody;',entry.filename);
      welcome=copy.exports;
    }
    return welcome(state,starter);
  }
  const original=engine.generateLeague;
  engine.generateLeague=Object.assign(function(opts,...args){
    const pick=pending;pending=null;
    const state=original.call(this,opts,...args);
    if(!pick || state?.mode!=='player' || Date.now()>pick.until)return state;
    const team=engine.teamById(state,state.userTeamId);
    if(!team || ![team.name,opts?.teamName].some(n=>n && (n===pick.club || (fold(n) && fold(n)===fold(pick.club)))))return state;
    const result=becomePro(engine,state,pick.name,greeting);
    if(result.ok) {
      state.rlcPro={name:result.pro.name,since:state.currentDate,avatar:false};
      engine.setDayNote.cleanCareerRequests?.(state);
      log('Playing as',result.pro.name);
    } else log(result.why);
    return state;
  },original);
  handlers.set(channel,Object.assign(function(event,payload,...args){
    if(event.sender===win.webContents){
      if(payload?.day==='rlc-pro-choice/v1'){
        const data=JSON.parse(payload.text);
        pending=data?.name && data.club ? {...data,until:Date.now()+30000}:null;
        return {ok:true};
      }
      if(payload?.day==='rlc-scale-view/v1'){
        active=JSON.parse(payload.text);
        applyMenu();
        return {ok:true};
      }
    }
    return native.call(this,event,payload,...args);
  },native));
  const note=engine.setDayNote;
  engine.setDayNote=Object.assign(function(state,key,text){
    if(key==='rlc-scale/v1'){
      const d=JSON.parse(text);
      active=state.rlcScale={menu:clampMenu(d.menu),scale:clamp(d.scale)};
      applyMenu();return {ok:true};
    }
    if(key==='rlc-pro-face/v1' && state.rlcPro){
      state.rlcPro.avatar=true;return {ok:true};
    }
    return note.apply(this,arguments);
  },note);
}
function installCareerAddonsUi(){
  if(window.__careerAddons49||typeof render!=='function')return;
  window.__careerAddons49=true;
  const fr=()=>/^fr/i.test(document.documentElement.lang);
  const t=(en,f)=>fr()?f:en;
  const send=(day,data)=>window.hub.setDayNote({day,text:JSON.stringify(data)});
  let pick=null,pickClub=null;
  function club(){return typeof preClubNow==='function'?preClubNow():null}
  function current(){return preMode==='player'&&pickClub===club()?.name?pick:null}
  var saved = null;
  function fillFromPro(c) {
    var now = current();
    var p = now && c ? (c.players || []).filter(function (x) { return x && x.name === now; })[0] : null;
    if (!p) { restore(); return; }
    try {
      if (!saved) saved = { name: typeof preName!=='undefined' ? preName : null, nation: typeof preNation!=='undefined' ? preNation : null,
        nationSet: typeof preNationSet!=='undefined' ? preNationSet : null, age: typeof preAge!=='undefined' ? preAge : null };
      if (typeof preName!=='undefined') preName = String(p.name);
      if (typeof preNationSet!=='undefined' && typeof preNation!=='undefined') {
        var list = typeof preNationsList === "function" ? preNationsList() : [];
        preNation = p.nation && list.indexOf(p.nation) >= 0 ? p.nation : "";
        preNationSet = true;
      }
      if (typeof preAge!=='undefined' && p.age != null) preAge = typeof preAgeFrom === "function" ? preAgeFrom(p.age) : Number(p.age);
    } catch (e) { console.error("[play-as-pro] fill", e); }
  }
  function restore() {
    if (!saved) return;
    try {
      if (saved.name != null && typeof preName!=='undefined') preName = saved.name;
      if (saved.nation != null && typeof preNation!=='undefined') preNation = saved.nation;
      if (saved.nationSet != null && typeof preNationSet!=='undefined') preNationSet = saved.nationSet;
      if (typeof preAge!=='undefined') preAge = saved.age;
    } catch (e) { console.error("[play-as-pro] restore", e); }
    saved = null;
  }


  var busy = false;
  function proPhotoUrl() {
    var id = S && S.career ? S.career.userPlayerId : null;
    var ph = id == null ? null : (S.photoById || {})[id];
    if (!ph) return null;
    return { src: ph.src || "players/" + encodeURI(ph.file), x: ph.x == null ? 50 : ph.x, y: ph.y == null ? 50 : ph.y };
  }
  function squareFace(ph) {
    return new Promise(function (done) {
      var img = new Image();
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var side = Math.min(img.width, img.height);
          var sx = Math.max(0, Math.min(img.width - side, img.width * ph.x / 100 - side / 2));
          var sy = Math.max(0, Math.min(img.height - side, img.height * ph.y / 100 - side / 2));
          var cv = document.createElement("canvas");
          cv.width = 256; cv.height = 256;
          cv.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
          var url = cv.toDataURL("image/webp", 0.85);
          if (url.indexOf("data:image/webp") !== 0) url = cv.toDataURL("image/jpeg", 0.85);
          done(url);
        } catch (e) { done(null); }
      };
      img.src = ph.src;
    });
  }

  const css=document.createElement('style');
  css.textContent=`
    .pick-lineup .pre-man{align-content:start}
    .pick-lineup button[data-pro-index]{margin-top:5px;width:100%;min-height:32px;padding:6px 9px;border-radius:4px;
      border:1px solid var(--rule);background:var(--panel-2);color:var(--text);font:inherit;font-weight:750;font-size:.9rem;cursor:pointer}
    .pick-lineup button[data-pro-index]:is(:hover,:focus-visible,[aria-pressed=true]){background:var(--accent);color:var(--rlc-ink,#102133)}
    .pap-on .pre-field:has(:is(#pre-player,#pre-age,#pre-nation,#pre-rating)){display:none!important}
    .rlc-size-row{display:grid;grid-template-columns:minmax(140px,1fr) minmax(100px,2fr) 55px auto;align-items:center;gap:14px;padding:12px 0}
    .rlc-size-row+.rlc-size-row{border-top:1px solid var(--rule)}
    .rlc-size-row input{width:100%;accent-color:var(--accent)}
    .rlc-size-row output{text-align:right;font-variant-numeric:tabular-nums;color:var(--accent)}
    @media(max-width:750px){.rlc-size-row{grid-template-columns:1fr 1fr}}
  `;
  document.head.append(css);
  function clear(){pick=pickClub=null;restore()}
  if(typeof preClubHtml==='function' && typeof preStartHtml==='function'){
    const picker=preClubHtml,start=preStartHtml;
    preClubHtml=function(...args){
      const c=club();
      if(preMode!=='player'||!c||pickClub!==c.name||!c.players?.some(p=>p.name===pick))clear();
      const html=picker.apply(this,args);
      if(preMode!=='player'||!c)return html;
      const view=document.createElement('template');view.innerHTML=html;
      for(const row of view.content.querySelectorAll('.pick-lineup .pre-man-name')){
        const i=c.players.findIndex(p=>p.name===row.textContent.trim());
        if(i<0)continue;
        const chosen=pick===c.players[i].name;
        const b=document.createElement('button');b.type='button';b.dataset.proIndex=i;
        b.setAttribute('aria-pressed',String(chosen));
        b.textContent=chosen?t('Selected ✓','Sélectionné ✓'):t('Play as','Incarner');
        b.setAttribute('aria-label',(chosen?t('Deselect','Désélectionner'):b.textContent)+' '+c.players[i].name);
        (row.closest('.pre-man')||row.parentElement).append(b);
      }
      if(current()){
        const before=tl('Join {club} as a sub',{club:c.name});
        const walker=document.createTreeWalker(view.content,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const text=walker.currentNode;
          if(text.data.includes(before))text.data=text.data.replace(before,()=>t('Join '+c.name+' as '+pick,'Rejoindre '+c.name+' avec '+pick));
        }
      }
      return view.innerHTML;
    };
    preStartHtml=function(...args){
      if(current())fillFromPro(club());else clear();
      const html=start.apply(this,args);
      if(!current())return html;
      const view=document.createElement('template');view.innerHTML=html;
      view.content.querySelector('.rlc-start-rank')?.remove();
      view.content.querySelector('.pre-start-screen')?.classList.add('pap-on');
      return view.innerHTML;
    };
    document.addEventListener('click',e=>{
      const b=e.target.closest?.('[data-pro-index]');
      if(b && preMode==='player'){
        e.preventDefault();e.stopImmediatePropagation();
        const c=club(),p=c?.players?.[Number(b.dataset.proIndex)];
        if(!p||current()===p.name)clear();
        else {pick=p.name;pickClub=c.name;fillFromPro(c)}
        render();return;
      }
      if(e.target.closest?.('[data-action="pre-start"]')){
        send('rlc-pro-choice/v1',current()?{club:pickClub,name:pick}:null).catch(console.error);
      }
    },true);
  }
  async function giveProFace(){
    if(busy||!S?.career?.rlcPro||S.career.rlcPro.avatar)return;
    const save=S.saveId;
    busy=true;
    try{
      if(!S.social?.profile?.avatar){
        const ph=proPhotoUrl(),url=ph?await squareFace(ph):null;
        if(save!==S.saveId)return;
        if(url&&!S.social?.profile?.avatar)await window.hub.setProfileImage('avatar',url);
      }
      if(save!==S.saveId)return;
      const res=await send('rlc-pro-face/v1',{});
      if(save===S.saveId&&res?.ok){S={...S,...res};render()}
    }catch(error){console.warn('Pro avatar',error)}finally{busy=false}
  }
  let last,writing=false;
  const settings=()=>S?.career?.rlcScale||{menu:1,scale:1};
  window.rlcScalePanel=()=>{
    if(!S?.career)return '';
    const row=(key,name,min,max)=>{
      const value=Math.round(settings()[key]*100);
      return '<div class="rlc-size-row"><label for="rlc-size-'+key+'">'+name+'</label><input id="rlc-size-'+key+'" data-size-key="'+key+'" type="range" min="'+min+'" max="'+max+'" step="5" value="'+value+'"><output>'+value+'%</output><button type="button" class="btn sm ghost" data-size-reset="'+key+'">'+t('Reset','Rétablir')+'</button></div>';
    };
    return '<section class="doc-card"><div class="card-h">'+t('Interface size','Taille de l’interface')+'</div><div class="card-b">'+row('menu',t('Hub menus','Menus du Hub'),50,150)+row('scale',t('Training HUD','HUD d’entraînement'),20,160)+'</div></section>';
  };
  document.addEventListener('input',e=>{
    if(e.target.dataset?.sizeKey)e.target.nextElementSibling.textContent=e.target.value+'%';
  });
  async function saveSize(key,value){
    if(writing||!S?.career)return;
    writing=true;const save=S.saveId;
    const inputs=[...document.querySelectorAll('[data-size-key],[data-size-reset]')];
    inputs.forEach(n=>n.disabled=true);
    try{
      const res=await send('rlc-scale/v1',{...settings(),[key]:value});
      if(save!==S.saveId)return;
      if(!res?.ok)throw Error(res?.error);
      S={...S,...res};sync();
    }catch{alert(t('Could not save interface size.','Impossible d’enregistrer la taille de l’interface.'))}
    finally{
      writing=false;
      for(const el of inputs){
        el.disabled=false;
        if(el.dataset.sizeKey){
          el.value=Math.round(settings()[el.dataset.sizeKey]*100);
          el.nextElementSibling.textContent=el.value+'%';
        }
      }
    }
  }
  document.addEventListener('change',e=>{if(e.target.dataset?.sizeKey)saveSize(e.target.dataset.sizeKey,+e.target.value/100)});
  document.addEventListener('click',e=>{const key=e.target.closest?.('[data-size-reset]')?.dataset.sizeReset;if(key)saveSize(key,1)});
  function sync(){
    const value=S?.career?settings():null;
    const stamp=JSON.stringify(value);
    if(last!==stamp){last=stamp;send('rlc-scale-view/v1',value).catch(()=>{last=undefined})}
    if(S?.career?.rlcPro&&!S.career.rlcPro.avatar&&!busy)setTimeout(giveProFace,0);
    if(pick && typeof preStep!=='undefined' && !['club','start'].includes(preStep) && !document.querySelector('.pick-lineup,.pre-start-screen'))clear();
  }
  const draw=render;
  render=Object.assign(function(...args){const result=draw.apply(this,args);sync();return result},draw);
  sync();
}
module.exports={installCareerAddons,installCareerAddonsUi};

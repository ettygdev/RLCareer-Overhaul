'use strict';

function installCareerExtras(engine, launch, curtain, scorebug, steamShortcut, openSteam, launchProxy, composurePressure) {
  if (!engine?.sideLineup || !engine.talkBoostFor || !engine.applyUserResult) return 'waiting-engine';
  if (engine.talkBoostFor.rlcForm) return 'already-installed';
  const contexts = new WeakMap();
  const originalLineup = engine.sideLineup;
  const originalResult = engine.applyUserResult;
  const originalBoost = engine.talkBoostFor;
  const day = state => Math.floor(Date.parse(state.currentDate) / 86400000);
  engine.rlcNotifyPlayerCareer = (state, club, type, title, body) => {
    if (!engine.isPlayerCareer?.(state) || club.id !== state.userTeamId ||
        !Array.isArray(state.inbox) || !Number.isSafeInteger(state.nextId)) return;
    const language = /^fr(?:\b|_)/i.test(state.lang || state.language || '') ? 1 : 0;
    state.inbox.push({ id: state.nextId++, date: state.currentDate, type: 'rlc_club_' + type,
      unread: true, resolved: false, title: title[language], body: body[language] });
    if (state.inbox.length > 120) state.inbox.splice(0, state.inbox.length - 120);
  };
  const workload = (state, id) => {
    const entry = state.rlcMatchFatigue?.[id];
    if (!Number.isFinite(entry?.load) || !Number.isFinite(day(state))) return 0;
    return Math.max(0, entry.load - Math.max(0, day(state) - entry.day) * 3);
  };

  engine.rlcSimulationFatigue = (state,id) => -Math.round(workload(state,id)*.7);
  engine.sideLineup = function formLineup(state, fixture, ...args) {
    const result = originalLineup.call(this, state, fixture, ...args);
    if (fixture && Array.isArray(result)) contexts.set(fixture, { state, own: result });
    return result;
  };

  Object.assign(engine.sideLineup, originalLineup);

  function formBoost(fixture, id, ...args) {
    const baseline = originalBoost.call(this, fixture, id, ...args);
    const state = contexts.get(fixture)?.state;
    const player = state && engine.playerById(state, id);
    if (!player || player.isUser || state.userPlayerId === id) return baseline;
    return (Number(baseline) || 0) + engine.rlcSimulationFatigue(state,id) - (composurePressure?.(state,fixture,player) || 0);
  }
  formBoost.rlcForm = true;
  engine.talkBoostFor = formBoost;

  engine.applyUserResult = function recordWorkload(state, fixture, report, ...args) {
    // beta.38 initializes games and wins, but measuredGame reads scorerIds.length
    // after updating season stats. Repair incomplete fixtures before that first write.
    if (fixture && !fixture.played && (!Array.isArray(fixture.scorerIds) || !Array.isArray(fixture.assistIds))) {
      if (!Array.isArray(fixture.scorerIds)) {
        const scorers = [];
        for (const game of Array.isArray(fixture.games) ? fixture.games : []) {
          const awayFirst = game?.measured && engine.userSideId(state, fixture) === fixture.awayId;
          const sides = awayFirst ? [game?.awayScorers, game?.homeScorers] : [game?.homeScorers, game?.awayScorers];
          for (const side of sides) if (Array.isArray(side)) scorers.push(...side);
        }
        fixture.scorerIds = scorers;
      }
      // The native engine uses -1 when no assist is recorded for a goal.
      if (!Array.isArray(fixture.assistIds)) fixture.assistIds = [];
      while (fixture.assistIds.length < fixture.scorerIds.length) fixture.assistIds.push(-1);
    }
    const previous = fixture?.games?.length ?? 0;
    const result = originalResult.call(this, state, fixture, report, ...args);
    if (!result?.error && fixture?.games?.length === previous + 1 && !report?.abandoned &&
        Number.isFinite(day(state))) {
      const own = contexts.get(fixture)?.own ?? [];
      const club = engine.userSideId(state, fixture);
      const opponent = engine.teamById(state, fixture.homeId === club ? fixture.awayId : fixture.homeId);
      const away = opponent && engine.lineupFor(state, opponent, fixture);
      const lines = fixture.games.at(-1).reported?.players;
      if (Array.isArray(lines)) {
        const names = new Set(lines.map(line => String(line?.name || '').toLowerCase().trim()));
        const fatigue = state.rlcMatchFatigue ||= {};
        for (const id of new Set([...own, ...(away || [])])) {
          if (id === state.userPlayerId) continue;
          const player = engine.playerById(state, id);
          if (!player || !names.has(String(player.name).toLowerCase().trim())) continue;
          fatigue[id] = { load: Math.min(18, workload(state, id) + (report.overtime ? 3 : 2)), day: day(state) };
        }
      }
    }
    return result;
  };

  Object.assign(engine.applyUserResult, originalResult);

  if (typeof launch?.launchEpicToMenu === 'function') {
    const start = launch.launchEpicToMenu;
    launch.launchEpicToMenu = async function launchEpicWithInput(options) {
      const id = await steamShortcut().catch(() => '');
      if (!/^\d{17,20}$/.test(id)) return start.call(this, options);
      return start.call(this, {
        ...options,
        spawnGame: (exe, args) => launchProxy(id, exe, args, openSteam, options.current)
      });
    };
  }

  if (typeof curtain?.render === 'function' && typeof scorebug?.capture === 'function') {
    const capture = scorebug.capture;
    scorebug.capture = function renderStyledLoading(window, html, width, height, file) {
      if (typeof html === 'string' && /[\\/]curtain[\\/].*[\\/]_render\.html$/i.test(file)) {
        const style = `<style>
          html body{font-family:Bahnschrift,"Arial Narrow",Arial,sans-serif}
          body .bg{background:radial-gradient(ellipse at 50% 43%,#263444 0,transparent 66%),repeating-linear-gradient(118deg,#101317 0 9%,#1a222c 9.2% 15%,#090b10 15.2% 27%)}
          body .headwrap,body .tile,body .box{background-color:#101722;box-shadow:0 12px 40px #0007}
          body .tile,body .box{border-color:#546372}
          body .title,body .club,body .label{font-family:Bahnschrift,"Arial Narrow",Arial,sans-serif;font-style:italic;font-weight:800}
          body .track{background:#293340;box-shadow:0 0 0 1px #5c6b78}
        </style>`;
        html = html.replace('</head>', style + '</head>');
      }
      return capture.call(this, window, html, width, height, file);
    };
  }
  return 'installed';
}

function installDesktopShortcut(electron, window, path, launcherPath, streams=[], decoder) {
  const handlers = electron.ipcMain?._invokeHandlers;
  const native = handlers?.get('set-day-note');
  if (typeof native !== 'function' || native.rlcDesktopShortcut) return;
  let active;
  function setDayNote(event, ...args) {
    if(event.sender===window.webContents && args[0]?.day==='rlc-ost/v1'){
      const id=Number(args[0].text);
      if(!Number.isInteger(id)||!streams[id])return null;
      active?.kill();
      return new Promise(resolve=>{
        active=process.getBuiltinModule('child_process').execFile(path.join(decoder,'vgmstream-cli.exe'),['-i','-p',streams[id]],
          {cwd:decoder,windowsHide:true,encoding:'buffer',timeout:20000,maxBuffer:120*1024*1024},
          (err,bytes)=>resolve(err?null:bytes));
      });
    }
    if(event.sender===window.webContents && args[0]?.day==='rlc-music-playlist/v1')
      return electron.shell.openExternal('https://open.spotify.com/playlist/5A7t00DC3dP7htDmFsjF2I').then(()=>({ok:true}),error=>({ok:false,error:error.message}));
    if (event.sender !== window.webContents || args[0]?.day !== 'rlc-desktop-shortcut/v1')
      return native.call(this,event,...args);
    try {
      const target = launcherPath;
      const shortcut = path.join(electron.app.getPath('desktop'),'RLCareer Overhaul.lnk');
      const created = electron.shell.writeShortcutLink(shortcut,'create',{
        target,cwd:path.dirname(target),icon:target,iconIndex:0,description:'RLCareer Overhaul'
      });
      return {ok:created};
    } catch (error) {
      return {ok:false,error:error.message};
    }
  }
  setDayNote.rlcDesktopShortcut = true;
  handlers.set('set-day-note',setDayNote);
}

function installCareerSetup(launcherPath, modVersion, visualsAvailable = true, installAudio, tracks) {
  if (typeof doctorHtml !== 'function' || doctorHtml.rlcSteamInput) return;
  if (typeof setStatus === 'function' && !setStatus.rlcMatchStatus) {
    const nativeStatus = setStatus;
    // The click handler sets its fallback after IPC, which can arrive after
    // a synchronous preflight error. Keep the error visible until retry.
    setStatus = Object.assign(function (phase, message, ...args) {
      if (phase === 'launching' && statusPhase === 'error' &&
          message === tl('Getting your match ready...')) return;
      return nativeStatus.call(this, phase, message, ...args);
    }, nativeStatus, { rlcMatchStatus: true });
  }
  const original = doctorHtml;
  const key = 'rlc-epic-steam-shortcut';
  const visualKey = 'rlc-visual-style';
  const fr = () => document.documentElement.lang.toLowerCase().startsWith('fr') ||
    (typeof S !== 'undefined' && String(S?.language || S?.lang || '').toLowerCase().startsWith('fr'));
  const tr = (en, french) => fr() ? french : en;
  const audioSettings = installAudio?.(tracks);
  const parse = value => /^(?:steam:\/\/rungameid\/)?(\d{17,20})\/?$/i.exec(value.trim())?.[1] || '';
  const style = document.createElement('style');
  style.textContent = `
    .doc-page .rlc-settings-tabs{display:flex;flex-wrap:wrap;gap:4px}
    .doc-page [data-rlc-settings-panel].rlc-options:not([hidden]){display:flex!important;flex-direction:column;gap:14px;min-width:0}
    .doc-page .rlc-options > :is(.doc-platform,.doc-card,.doc-section){width:100%;margin:0!important;box-sizing:border-box;min-width:0;flex:none}
    .doc-page .rlc-options > .doc-section{background:var(--panel);border:1px solid var(--rule);padding:16px;border-radius:8px}
    .rlc-music-controls,.rlc-music-controls label{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .rlc-music-controls{margin-top:12px;justify-content:space-between}
    .rlc-music-controls select{max-width:100%;flex:1;min-width:12rem}
    [data-rlc-settings-panel][hidden],.rlc-cheat-grid [hidden],.rlc-cheat-grid label:has([hidden]){display:none!important}
    .doc-page .rlc-cheat-card{display:block;padding:clamp(14px,2vw,24px);background:var(--panel);border:1px solid var(--rule);border-radius:8px}
    .rlc-cheat-toggle{display:flex;align-items:center;gap:14px;cursor:pointer}
    .rlc-cheat-toggle input{accent-color:var(--accent);width:20px;height:20px;flex:none}
    .rlc-cheat-toggle small{display:block;margin-top:5px;opacity:.8}
    .rlc-cheat-layout{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:24px;align-items:start}
    .rlc-cheat-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;min-width:0}
    .rlc-cheat-actions h3{grid-column:1/-1;margin:10px 0 2px;font-size:12px;letter-spacing:.09em;text-transform:uppercase}
    .rlc-cheat-actions button{background:var(--navy-2,#242f40);border:1px solid var(--rule);border-radius:6px;min-height:54px;padding:9px;color:inherit;text-align:left;cursor:pointer;font:inherit;font-weight:600;overflow-wrap:anywhere}
    .rlc-cheat-actions button:hover,.rlc-cheat-actions button:focus-visible{border-color:var(--accent)}
    .rlc-cheat-actions button[aria-pressed=true]{background:var(--accent);color:var(--accent-ink,#fff)}
    .rlc-cheat-grid{display:grid;gap:14px;min-width:0;background:var(--navy-2,#242f40);border-radius:8px;padding:18px}
    .rlc-cheat-grid h3{font-size:20px;margin:0}
    .rlc-cheat-grid select[data-cheat-choice]{height:auto;padding:5px}
    .rlc-cheat-grid option{padding:6px}
    .rlc-cheat-grid output{font-variant-numeric:tabular-nums;font-weight:600}
    @media(max-width:850px){.rlc-cheat-layout{grid-template-columns:minmax(0,1fr);gap:14px}.rlc-cheat-actions button{font-size:13px;padding:6px;min-height:42px}}
    .rlc-cheat-grid label{display:grid;gap:7px;min-width:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}
    .rlc-cheat-grid :is(input,select,button){box-sizing:border-box;width:100%;min-width:0;max-width:100%;height:42px}
    .rlc-cheat-grid :is(input,select){padding-inline:10px;font-size:15px}
    .rlc-cheat-card [role=status]:not(:empty){display:block;margin-top:14px;padding:10px 12px;border-left:3px solid var(--accent);background:var(--navy-2);overflow-wrap:anywhere}
    #rlc-steam-setup .rlc-steam-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem}
    #rlc-steam-setup .rlc-steam-steps{padding-inline-start:1.35rem;display:grid;gap:.6rem}
    #rlc-steam-setup .rlc-steam-fields{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem}
    #rlc-steam-setup .rlc-steam-field{flex:1 1 19rem;min-width:0}
    #rlc-steam-setup .rlc-steam-field label{display:block;margin-bottom:.35rem;font-weight:700;color:var(--text-dim);font-size:var(--f-small)}
    #rlc-steam-setup .rlc-steam-url{display:block;box-sizing:border-box;width:100%;min-height:36px;
      padding:.48rem .7rem;border:1px solid var(--line,rgba(128,142,160,.45));border-radius:var(--r-sm);
      background:var(--navy-3,var(--navy-2));color:var(--text);font:inherit;font-size:var(--f-small)}
    #rlc-steam-setup .rlc-steam-url::placeholder{color:var(--text-dim);opacity:.8}
    #rlc-steam-setup .rlc-steam-url:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
    #rlc-steam-setup .rlc-steam-fields{align-items:flex-end}
    #rlc-steam-setup .rlc-steam-status{min-height:1.3em;margin-top:.45rem}
    .rlc-mode-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:12px 0}
    .rlc-mode-grid label{display:grid;gap:6px;min-width:0;font-weight:700}
    .rlc-mode-grid select{width:100%;min-width:0;background:var(--panel-2);color:var(--text);border:1px solid var(--rule);border-radius:6px;padding:8px;font:inherit}
    #rlc-steam-setup code{overflow-wrap:anywhere}
    #rlc-steam-setup details{margin:.65rem 0}
    #rlc-steam-setup summary{cursor:pointer}
    .rlc-setup-signature{margin:1.15rem 0 .2rem;text-align:end;color:var(--text-dim);
      font-size:var(--f-small,.8rem);letter-spacing:.035em}
    .rlc-setup-signature span{margin-inline-start:.45em;font-variant-numeric:tabular-nums}
    .rlc-visual-setting{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.65rem}
    .rlc-visual-setting select{min-width:min(100%,13rem);font:inherit;color:var(--text);background:var(--navy-2);
      border:1px solid var(--line);border-radius:var(--r-sm);padding:.45rem .6rem}
    .rlc-visual-setting select:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
  `;
  document.head.append(style);

  document.addEventListener('change', event => {
    if (event.target.id === 'rlc-match-overlay')
      localStorage.setItem('rlc-match-overlay', event.target.value === 'hub' ? 'hub' : 'overhaul');
  }, true);

  const cheatCatalog=new WeakMap();
  function showCheatValue(panel){
    const c=S.career, me=c.players?.find(p=>p.id===c.userPlayerId);
    const kind=panel.querySelector('[data-cheat-kind]').value;
    const choice=panel.querySelector('[data-cheat-choice]');
    const selected=!choice.hidden&&choice.value?JSON.parse(choice.value):{};
    const value=({credits:c.rlcInventory?.shopCredits??0,money:c.wallet?.balance,
      budget:c.teams?.find(t=>t.id===c.userTeamId)?.budget,rating:me?.rating,morale:me?.morale,
      trust:c.trust,followers:me?.followers??0,mmr:c.rlcRanked?.players?.[me?.id]?.[selected.mode],
      skill:(Array.isArray(me?.rlcAttributes)?me.rlcAttributes:me?.rlcAttributes?.values)?.[selected.index]})[kind];
    const out=panel.querySelector('[data-cheat-current]');
    out.hidden=!Number.isFinite(value);
    out.textContent=out.hidden?'':tr('Current value','Valeur actuelle')+' · '+value.toLocaleString();
  }
  document.addEventListener('click',event=>{
    const action=event.target.closest?.('[data-cheat-action]');
    if(!action||action.disabled)return;
    const panel=action.closest('[data-cheat-panel]'),kind=panel.querySelector('[data-cheat-kind]');
    if(kind.disabled)return;
    kind.value=action.dataset.cheatAction;
    kind.dispatchEvent(new Event('change',{bubbles:true}));
  });
  function filterCheats(panel){
    const choices=panel.querySelector('[data-cheat-choice]');
    const search=panel.querySelector('[data-cheat-search]').value.trim().toLowerCase();
    const list=cheatCatalog.get(panel)||[];
    choices.replaceChildren(...list.filter(([label])=>label.toLowerCase().includes(search)).slice(0,200)
      .map(([label,fields])=>new Option(label,JSON.stringify(fields))));
    choices.size=Math.max(2,Math.min(6,choices.options.length));
    if(choices.options.length)choices.selectedIndex=0;
    showCheatValue(panel);
    panel.querySelector('[data-cheat-apply]').disabled=!choices.options.length;
    panel.querySelector('[role=status]').textContent=choices.options.length?'':tr('No result. Open Rocket League for native titles.','Aucun résultat. Lance Rocket League pour les titres natifs.');
  }
  document.addEventListener('input',event=>{
    if(event.target.matches?.('[data-cheat-search]'))filterCheats(event.target.closest('[data-cheat-panel]'));
  });
  document.addEventListener('change',async event=>{
    if(event.target.matches?.('[data-cheat-toggle]')){
      const toggle=event.target,save=S.saveId,enabled=toggle.checked;
      toggle.disabled=true;
      try{
        const result=await window.hub.setDayNote({day:'rlc-inventory/v1',text:JSON.stringify({type:'cheat-toggle',enabled})});
        if(save!==S.saveId)return;
        if(!result?.ok||result.career?.rlcCheats!==enabled)throw Error();
        S={...S,...result};
        render();
      }catch{
        toggle.checked=!enabled;
        toggle.disabled=false;
        toggle.closest('section').querySelector('[role=status]').textContent=tr('Unavailable for this career','Indisponible dans cette carrière');
      }
      return;
    }
    if(event.target.matches?.('[data-cheat-choice]'))return showCheatValue(event.target.closest('[data-cheat-panel]'));
    if(!event.target.matches?.('[data-cheat-kind]'))return;
    const panel=event.target.closest('[data-cheat-panel]'),kind=event.target.value;
    const input=panel.querySelector('[data-cheat-value]'),button=panel.querySelector('[data-cheat-apply]');
    const select=panel.querySelector('[data-cheat-choice]'),search=panel.querySelector('[data-cheat-search]');
    const heading=panel.querySelector('[data-cheat-heading]');
    for(const action of panel.querySelectorAll('[data-cheat-action]')){
      const active=action.dataset.cheatAction===kind;
      action.setAttribute('aria-pressed',String(active));
      if(active)heading.textContent=action.textContent;
    }
    const range=({rating:[40,99,90],skill:[0,100,95],mmr:[0,4000,1500],morale:[0,100,100],trust:[0,100,100],item:[1,99,1],drop:[1,99,1]})[kind];
    [input.min,input.max,input.value]=range||[1,100000000,1000];
    input.hidden=kind==='title';
    const setting=['rating','skill','mmr','morale','trust'].includes(kind);
    panel.querySelector('[data-cheat-amount]').textContent=setting?tr('New value','Nouvelle valeur')+' ('+input.min+' – '+input.max+')':
      range?tr('Quantity (1 – 99)','Quantité (1 – 99)'):tr('Amount to add','Montant à ajouter');
    panel.querySelector('[data-cheat-target]').textContent=kind==='mmr'?tr('Playlist','Mode'):kind==='skill'?tr('Attribute','Attribut'):heading.textContent;
    button.textContent=kind==='title'?tr('Grant and equip','Obtenir et équiper'):setting?tr('Set','Définir'):tr('Add','Ajouter');
    panel.querySelector('[role=status]').textContent='';
    search.hidden=select.hidden=true;search.value='';button.disabled=false;
    showCheatValue(panel);
    if(!['mmr','skill','item','drop','title'].includes(kind))return;
    button.disabled=true;
    try{
      const data=kind==='mmr'||kind==='skill'?{}:await window.hub.setDayNote({day:'rlc-inventory/v1',text:'{"type":"cheat-list"}'});
      if(!panel.isConnected||kind!==event.target.value)return;
      const list=kind==='mmr'?[1,2,3].map(mode=>[mode+'v'+mode,{mode}]):
        kind==='skill'?[tr('Attack','Attaque'),tr('Defense','Défense'),tr('Mechanics','Mécaniques'),tr('Passing','Passes'),'Bumps',tr('Game sense','Lecture du jeu'),tr('Ball control','Contrôle de balle'),'Communication'].map((name,index)=>[name,{index}]):
        kind==='item'?data.cheatItems.map(([slot,id,name])=>[name+' · '+slot+' #'+id,{slot,id}]):
        kind==='title'?data.cheatTitles.map(t=>[t.display+' · '+t.id,{title:t.id}]):data.cheatDrops.map(d=>[d.label,{id:d.id}]);
      cheatCatalog.set(panel,list);
      search.hidden=kind!=='item'&&kind!=='title';select.hidden=false;
      filterCheats(panel);
    }catch{if(kind===event.target.value)panel.querySelector('[role=status]').textContent=tr('Unavailable','Indisponible')}
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-cheat-apply]');
    if(!button||button.disabled)return;
    const panel=button.closest('[data-cheat-panel]'),save=S.saveId;
    const kind=panel.querySelector('[data-cheat-kind]'),choice=panel.querySelector('[data-cheat-choice]');
    const input=panel.querySelector('[data-cheat-value]'),status=panel.querySelector('[role=status]');
    if(!input.hidden&&(!input.value||!input.reportValidity()))return;
    const payload={type:'cheat',kind:kind.value,amount:Number(input.value),...(!choice.hidden?JSON.parse(choice.value):{})};
    const search=panel.querySelector('[data-cheat-search]');
    kind.disabled=button.disabled=choice.disabled=search.disabled=input.disabled=true;
    try{
      const result=await window.hub.setDayNote({day:'rlc-inventory/v1',text:JSON.stringify(payload)});
      if(save!==S.saveId)return;
      if(!result?.ok||!result.career)throw Error();
      S={...S,...result};
      showCheatValue(panel);
      status.textContent=tr('Saved','Enregistré')+' · '+(choice.hidden?panel.querySelector('[data-cheat-heading]').textContent:choice.selectedOptions[0].text)+(input.hidden?'':' · '+payload.amount);
    }catch{status.textContent=tr('Unavailable for this career','Indisponible dans cette carrière')}
    finally{kind.disabled=button.disabled=choice.disabled=search.disabled=input.disabled=false}
  });
  let setupSection = "general";
  function renderSetup(...args) {
    const id = parse(localStorage.getItem(key) || '');
    const preference = localStorage.getItem(visualKey);
    const selected = !visualsAvailable ? 'hub' : ['light','colorful','hub'].includes(preference) ? preference : 'overhaul';
    const appearance = `<section class="doc-platform" id="rlc-visual-setup">
      <div class="rlc-visual-setting">
        <label class="doc-platform-k" for="rlc-visual-style">${tr('Interface appearance','Apparence de l’interface')}</label>
        <select id="rlc-visual-style" data-rlc-visual-style ${visualsAvailable ? '' : 'disabled'}>
          <option value="overhaul" ${selected === 'overhaul' ? 'selected' : ''}>${tr('Dark (default)','Sombre (par défaut)')}</option>
          <option value="light" ${selected === 'light' ? 'selected' : ''}>${tr('Light','Clair')}</option>
          <option value="colorful" ${selected === 'colorful' ? 'selected' : ''}>Colorful</option>
          <option value="hub" ${selected === 'hub' ? 'selected' : ''}>${tr('Original Hub','Hub d’origine')}</option>
        </select>
      </div>
      <p class="doc-intro">${visualsAvailable
        ? tr('Applies to the Hub. Agency keeps its original layout in Player Career.', 'S’applique au Hub. L’Agence conserve sa disposition d’origine en Carrière joueur.')
        : tr('The launcher is using the original visuals for this session.', 'Le lanceur force les visuels d’origine pour cette session.')}</p>
    </section>`;
    const originalOverlay = localStorage.getItem('rlc-match-overlay') === 'hub';
    const matchOverlay = `<section class="doc-platform"><div class="rlc-visual-setting">
      <label class="doc-platform-k" for="rlc-match-overlay">${tr('In-match overlay','Overlay en match')}</label>
      <select id="rlc-match-overlay">
        <option value="overhaul"${originalOverlay ? '' : ' selected'}>Overhaul</option>
        <option value="hub"${originalOverlay ? ' selected' : ''}>${tr('Original Hub','Hub d’origine')}</option>
      </select></div><p class="doc-intro">${tr('Applies from the next career match.','S’applique à partir du prochain match de carrière.')}</p></section>`;
    const career = typeof S!=='undefined' ? S?.career : null;
    const locked=career?.pendingMatch!=null || !!career?.liveGame;
    const cheats=career?.rlcCheats===true?`<section class="doc-card rlc-cheat-card" data-cheat-panel>
      <div class="rlc-cheat-layout">
      <div class="rlc-cheat-actions">${[
          ['credits',tr('Credits','Crédits')],['money',tr('Personal funds','Argent personnel')],['budget',tr('Club budget','Budget du club')],
          ['rating',tr('Overall rating','Note générale')],['skill',tr('Individual attributes','Attributs individuels')],['mmr','MMR'],['morale',tr('Morale','Moral')],['trust',tr('Coach trust','Confiance du coach')],
          ['followers',tr('Y followers','Abonnés Y')],['item',tr('Item','Objet')],['drop','Drop'],['title',tr('Tournament title','Titre de tournoi')]
        ].map(([id,label],i)=>(i===0?'<h3>Finances</h3>':i===3?'<h3>'+tr('Career','Carrière')+'</h3>':i===9?'<h3>Garage</h3>':'')+
          '<button type="button" data-cheat-action="'+id+'" aria-pressed="'+(i===0)+'" '+(locked?'disabled':'')+'>'+label+'</button>').join('')}</div>
      <div class="rlc-cheat-grid">
        <h3 data-cheat-heading>${tr('Credits','Crédits')}</h3>
        <input type="hidden" data-cheat-kind value="credits" ${locked?'disabled':''}>
        <output data-cheat-current>${tr('Current balance','Solde actuel')} · ${Number(career.rlcInventory?.shopCredits||0).toLocaleString()}</output>
        <label>${tr('Search','Recherche')}<input type="search" data-cheat-search hidden placeholder="${tr('Name or ID','Nom ou identifiant')}"></label>
        <label><span data-cheat-target></span><select data-cheat-choice hidden></select></label>
        <label><span data-cheat-amount>${tr('Amount to add','Montant à ajouter')}</span><input type="number" data-cheat-value min="1" max="100000000" value="1000"></label>
        <button type="button" class="btn primary" data-cheat-apply ${locked?'disabled':''}>${tr('Add','Ajouter')}</button>
        <small role="status">${locked?tr('Finish the match first','Termine le match en cours'):''}</small>
      </div></div></section>`:'';
    const modeSettings=career && window.__rlcFilstaMenus && S.difficulties?.length ? `<section class="doc-platform" data-mode-settings>
      <div class="doc-platform-k">${tr('Bot difficulty by mode','Difficulté des bots par mode')}</div>
      <div class="rlc-mode-grid">${[1,2,3].map(n=>{
        const current=career.rlcModeDifficulty?.[n]||'';
        return `<label>${n}v${n}<select data-mode-level="${n}" ${locked?'disabled':''}>
          <option value="">${tr('Use general difficulty','Difficulté générale')}</option>
          ${S.difficulties.map(d=>`<option value="${esc(d.id)}" ${current===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}
        </select></label>`;
      }).join('')}</div>
      <small role="status">${locked?tr('Finish the match to change difficulty.','Termine le match pour changer la difficulté.'):tr('Saved automatically for this career. Applies next match.','Enregistrement automatique pour cette carrière. Applicable au prochain match.')}</small></section>` : '';
    const format=career?.u64 ? 64 : career?.tierB ? 32 : career?.rlcTournamentFormat || 16;
    const plan=career?.rlcRegionalPlan;
    const upgrade = career?.calendar==='rlcs' && window.__rlcFilstaMenus ? `<section class="doc-platform">
      <div class="doc-platform-k">${tr('Regional Open entries','Équipes par Open régional')}</div>
      <p>${tr('Next split. Clubs outside the field keep their contracts.','Au prochain split. Les clubs hors sélection conservent leurs contrats.')}</p>
      ${plan ? `<p>${plan.deferred?tr('Deferred','Reporté')+' · ':''}S${plan.season} · Split ${plan.split}</p>` : career.rlcTournamentUpgrade ? `<p>${career.rlcTournamentUpgrade.size||64} · ${tr('Next season','Saison prochaine')}</p>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0">
      ${career.regions.filter(r=>!r.id.endsWith('_b')&&/^[a-z0-9_-]+$/i.test(r.id)).map(r=>{
        const current=career.rlcRegionalSizes?.[r.id]??format;
        const chosen=plan?.sizes[r.id]??current;
        return `<label>${r.id.toUpperCase()} · ${current} → <select data-rlc-region-size="${r.id}">${[16,32,64].map(n=>`<option ${n===chosen?'selected':''}>${n}</option>`).join('')}</select></label>`;
      }).join('')}</div>
      <button type="button" class="btn sm primary" data-rlc-upgrade-format ${career.pendingMatch!=null?'disabled':''}>${tr('Save for next split','Enregistrer pour le prochain split')}</button>
      ${plan?`<button type="button" class="btn sm" data-rlc-upgrade-format="cancel">${tr('Cancel changes','Annuler les changements')}</button>`:''}</section>` : '';
    const configured = id
      ? tr('Shortcut stored', 'Raccourci enregistré') : tr('Off', 'Désactivé');
    const content = `<section class="doc-platform" id="rlc-steam-setup">
      <div class="rlc-steam-top"><div class="doc-platform-k">Steam Input · Epic Games</div>
        <span class="doc-platform-v" data-rlc-steam-state>${configured}</span></div>
      <p class="doc-intro">${tr('Use your Steam controller profile in career matches with the Epic edition.',
        'Utilise ton profil manette Steam en match de carrière avec la version Epic.')}</p>
      <details ${id ? '' : 'open'}><summary>${tr('Set up the Steam shortcut', 'Configurer le raccourci Steam')}</summary>
        <ol class="rlc-steam-steps">
          <li>${tr('In Steam, add RLCareer-Overhaul.exe as a non-Steam game.',
            'Dans Steam, ajoute RLCareer-Overhaul.exe comme jeu non-Steam.')}
            <button type="button" class="btn sm ghost" data-rlc-steam="path">${tr('Copy launcher path', 'Copier le chemin du lanceur')}</button></li>
          <li>${tr('In its properties, enable Steam Input and paste this into Launch Options:',
            'Dans ses propriétés, active Steam Input et colle ceci dans les options de lancement :')}
            <code>--steam-input-proxy</code>
            <button type="button" class="btn sm ghost" data-rlc-steam="options">${tr('Copy option', 'Copier l’option')}</button></li>
          <li>${tr('Create a desktop shortcut from that Steam library entry and import the .url file below.',
            'Crée le raccourci bureau depuis cette entrée Steam, puis importe le fichier .url ci-dessous.')}</li>
        </ol>
      </details>
      <form class="rlc-steam-fields" id="rlc-steam-form">
        <button type="button" class="btn sm primary" data-rlc-steam="pick">${tr('Import shortcut', 'Importer le raccourci')}</button>
        <input type="file" id="rlc-steam-file" accept=".url" hidden>
        <div class="rlc-steam-field">
        <label for="rlc-epic-steam-shortcut">${tr('Shortcut URL', 'URL du raccourci')}</label>
        <input class="rlc-steam-url" id="rlc-epic-steam-shortcut" type="text" spellcheck="false" autocomplete="off" maxlength="64"
          aria-label="${tr('Steam shortcut URL', 'URL du raccourci Steam')}" placeholder="steam://rungameid/…" value="${id ? 'steam://rungameid/' + id : ''}">
        </div>
        <button type="submit" class="btn sm ghost">${tr('Save URL', 'Enregistrer l’URL')}</button>
        <button type="button" class="btn sm ghost" data-rlc-steam="clear">${tr('Disable', 'Désactiver')}</button>
      </form>
      <div class="doc-platform-v rlc-steam-status" role="status"></div>
    </section>`;
    const template = document.createElement('template');
    template.innerHTML = original.apply(this,args);
    const page = template.content.querySelector('.doc-page');
    if (page) {
      const panel = document.createElement('div');
      panel.className='ptabs rlc-settings-tabs';
      const native=Array.from(page.querySelectorAll('.doc-card > .card-b > .doc-section'));
      const pages=new Map();
      function tab(key,title,html,sections=[]){
        const body=document.createElement('div');
        body.className='rlc-options';
        body.dataset.rlcSettingsPanel=key;
        body.innerHTML=html;
        body.append(...sections);
        if(body.children.length)pages.set(key,{title,body});
        return body;
      }
      const extras=document.createElement('template');
      extras.innerHTML=window.rlcModifierPanel?.()||'';
      const [presentation,careerOptions]=extras.content.children;
      tab('general',tr('Interface','Interface'),appearance+(window.rlcScalePanel?.()||'')+(presentation?.outerHTML||''),native.slice(0,1));
      tab('career',tr('Career & matches','Carrière et matchs'),matchOverlay+(career?'<section class="doc-card"><label class="card-b" style="display:flex;gap:12px;padding:16px"><input type="checkbox" id="rlc-tech-pauses" '+(career.rlcTechPauses===false?'':'checked')+'>'+tr('Technical pauses · this save only','Pauses techniques · cette sauvegarde')+'</label></section>':'')+modeSettings+upgrade+(careerOptions?.outerHTML||''));
      if(career)tab('cheats','Cheats',`<section class="doc-card rlc-cheat-card"><label class="rlc-cheat-toggle">
        <input type="checkbox" data-cheat-toggle ${career.rlcCheats===true?'checked':''} ${locked?'disabled':''}>
        <span><strong>${tr('Enable cheats for this save','Activer les cheats pour cette sauvegarde')}</strong>
        <small>${tr('Changes are saved immediately and remain when cheats are turned off.','Les changements sont enregistrés immédiatement et conservés après désactivation.')}</small></span></label>
        <small role="status">${locked?tr('Finish the match first','Termine le match en cours'):''}</small></section>`+cheats);
      tab('ai',tr('Local AI','IA locale'),window.rlcLocalAiPanel?.(tr)||'');
      tab('audio',tr('Audio','Audio'),(window.rlcMusicPanel?.(tr)||'')+(audioSettings?.(tr)||''));
      tab('game',tr('Game & controls','Jeu et contrôles'),content,native.slice(1,2));
      tab('system',tr('Connections','Connexions'),'<section class="doc-card"><div class="card-h">'+tr('Launcher','Lanceur')+'</div><div class="card-b"><button class="btn sm" type="button" data-rlc-desktop-shortcut>'+tr('Create desktop shortcut','Créer un raccourci sur le bureau')+'</button> <span role="status"></span></div></section>',native.slice(3,4));
      const mod=tab('support',tr('Help & updates','Aide et mises à jour'),'',native.filter((_,i)=>i===2||i>=4));
      for(const body of page.querySelectorAll('.doc-card > .card-b')){
        if(!body.children.length && !body.textContent.trim())body.parentElement.remove();
      }
      mod.append(...page.querySelectorAll(':scope > :not(.setup-nav)'));
      if(!pages.has('support'))pages.set('support',{title:tr('Help','Aide'),body:mod});
      if(!pages.has(setupSection))setupSection='general';
      for(const [key,{title,body}] of pages){
        const active=key===setupSection;
        body.hidden=!active;
        panel.insertAdjacentHTML('beforeend','<button type="button" class="ptab'+(active?' active':'')+'" data-rlc-settings="'+key+'" aria-pressed="'+active+'">'+title+'</button>');
      }
      const heading=document.createElement('h2');
      heading.textContent=tr('Settings','Paramètres');
      page.append(heading,panel,...Array.from(pages.values(),item=>item.body));
      const signature = document.createElement('footer');
      signature.className = 'rlc-setup-signature';
      signature.textContent = 'RLCareer Overhaul · Ettyg99';
      if (modVersion) {
        const version = document.createElement('span');
        version.textContent = ' v' + modVersion;
        signature.append(version);
      }
      mod.append(signature);
    }
    return template.innerHTML;
  }
  renderSetup.rlcSteamInput = true;
  doctorHtml = renderSetup;
  if (typeof preDoorHtml === 'function') {
    style.textContent += `
      .rlc-changelog { width:min(94%,54rem); margin:1rem auto; text-align:left; }
      .rlc-changelog summary {display:flex;align-items:center;justify-content:space-between;gap:1rem;cursor:pointer;
        list-style:none;padding:.8rem 1rem;background:var(--navy-2);border:1px solid color-mix(in srgb,var(--text) 20%,transparent);
        border-radius:var(--r-sm);font-weight:750}
      .rlc-changelog summary::-webkit-details-marker{display:none}
      .rlc-changelog summary::after{content:'+';color:var(--accent);font-size:1.3em}
      .rlc-changelog[open] summary::after{content:'−'}
      .rlc-changelog summary .rlc-changelog-label,.rlc-changelog .rlc-changelog-subtitle{
        display:block;visibility:visible;opacity:1;color:var(--text,#eee);font:inherit;font-weight:750;letter-spacing:normal}
      .rlc-changelog summary .rlc-changelog-label{margin-right:auto}
      .rlc-changelog small{color:var(--text-dim);margin-left:auto;font-variant-numeric:tabular-nums}
      .rlc-changelog-body{max-height:min(42vh,24rem);overflow:auto;padding:.8rem 1rem}
      .rlc-changelog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:.75rem}
      .rlc-changelog-grid section{padding:.8rem;background:var(--navy-2);border-inline-start:2px solid var(--accent)}
      .rlc-changelog-grid .rlc-changelog-subtitle{margin:0 0 .35rem;font-size:1em}
      .rlc-changelog-grid p{margin:0;color:var(--text-dim)}
    `;
    const groups = [
      [tr("Career Ranked","Classé de carrière"),tr("Play or simulate 1v1, 2v2 and 3v3. Each queue tracks placements, MMR and history across four-month seasons.","Joue ou simule en 1v1, 2v2 et 3v3. Chaque file suit les placements, le MMR et les résultats sur des saisons de quatre mois.")],
      [tr("Friends and parties","Amis et groupes"),tr("Find recent opponents, manage requests and invite career friends from Rocket League. Party cars use career presets.","Retrouve tes adversaires récents, gère les demandes et invite tes amis depuis Rocket League. Les voitures du groupe utilisent les préréglages de carrière.")],
      [tr("Opens and World Editor","Opens et éditeur de monde"),tr("Set 16, 32 or 64 entries per region. Edit player ratings, create clubs and choose difficulty by playlist.","Choisis 16, 32 ou 64 équipes par région. Modifie les notes, crée des clubs et règle la difficulté par mode.")],
      [tr("Player and Manager","Joueur et Manager"),tr("Play as a pro or create a player. Manage your role with the coach or make recruitment and budget decisions as a manager.","Incarne un pro ou crée ton joueur. Négocie ta place avec le coach ou gère les recrutements et le budget en mode Manager.")],
      [tr("Career Events","Événements de carrière"),tr("Follow trials, duos, transfer rumors and unexpected events. Eight reputation scores track how your decisions are perceived.","Suis les essais, les duos, les rumeurs de transfert et les imprévus. Huit dimensions de réputation reflètent tes décisions.")],
      [tr("Y and local AI","Y et IA locale"),tr("Talk to players and staff, follow creators and see rivalries develop. Choose one of three optional local models in Settings.","Échange avec les joueurs et le staff, suis les créateurs et vois évoluer les rivalités. Trois modèles locaux sont proposés dans les paramètres.")],
      [tr("Interviews and News","Interviews et actualités"),tr("Simulation pauses for interviews. Write or choose an answer, face a follow-up and see your promises revisited after later results.","La simulation s’arrête pour les interviews. Écris ou sélectionne une réponse. Le journaliste peut rebondir et tes promesses peuvent refaire surface.")],
      [tr("Strategies and Quick Chat","Stratégies et chat rapide"),tr("Draw kickoff and in-game plans. Bots initiate calls and react to orders, passes and changing roles.","Dessine tes plans d’engagement et de jeu. Les bots prennent des initiatives et réagissent aux ordres, aux passes et aux changements de rôle.")],
      [tr("Garage and rewards","Garage et récompenses"),tr("Equip purchased bodies, collect club kits and seasonal titles, open expanded drops and track credit receipts.","Équipe tes carrosseries achetées, récupère les tenues et titres, ouvre des drops enrichis et suis les crédits reçus.")],
      [tr("Career Wiki and Honours","Wiki et palmarès"),tr("Explore linked profiles, playoff brackets, standings and player statistics. Ranked games stay separate from club honours.","Explore les profils, les tableaux de playoffs, les classements et les statistiques. Le classé reste séparé du palmarès des clubs.")],
      [tr("Settings and session","Paramètres et session"),tr("Enable Cheats per save, customize local assets or use Sim the Rest in eligible matches. The launcher checks session readiness before play.","Active les cheats par sauvegarde, personnalise les médias ou simule la fin des matchs compatibles. Le lanceur vérifie la session avant de jouer.")]
    ];
    const changelog = () => '<details class="rlc-changelog"><summary><strong class="rlc-changelog-label">' +
        'Changelog</strong><small>v' + String(modVersion || '') + '</small></summary>' +
        '<div class="rlc-changelog-body"><p>' + tr('Changes since public v0.11.16.', 'Nouveautés depuis la version publique v0.11.16.') +
        '</p><div class="rlc-changelog-grid">' + groups.map(([title,body]) =>
          '<section><strong class="rlc-changelog-subtitle" role="heading" aria-level="3">'+title+'</strong><p>'+body+'</p></section>').join('')+'</div></div></details>';
    function mountChangelog() {
      const doors=document.querySelector('.pre-doors.three');
      const footer=doors?.closest('.pre')?.querySelector('.pre-foot');
      if (footer && !footer.parentElement.querySelector('.rlc-changelog')) {
        footer.insertAdjacentHTML('afterend',changelog());
      }
    }
    new MutationObserver(mountChangelog).observe(document.body,{childList:true,subtree:true});
    mountChangelog();
  }
  function renameSetup() {
    for (const button of document.querySelectorAll('[data-tab="setup"]')) {
      if (button.childElementCount === 0 && /^(setup(?: & community bots)?|configuration)$/i.test(button.textContent.trim())) {
        button.textContent = tr('Settings','Paramètres');
      }
    }
  }
  new MutationObserver(renameSetup).observe(document.body,{childList:true,subtree:true});
  renameSetup();

  function status(panel, message) {
    panel.querySelector('[role="status"]').textContent = message;
  }
  function save(panel, raw) {
    const id = parse(raw);
    if (!id) {
      status(panel, tr('Select the .url file Steam created for the mod launcher.',
        'Sélectionne le fichier .url que Steam a créé pour le lanceur du mod.'));
      return false;
    }
    localStorage.setItem(key, id);
    panel.querySelector('#rlc-epic-steam-shortcut').value = 'steam://rungameid/' + id;
    panel.querySelector('[data-rlc-steam-state]').textContent = tr('Shortcut stored', 'Raccourci enregistré');
    status(panel, tr('Saved. Start the next career match from the Hub.',
      'Enregistré. Lance ton prochain match de carrière depuis le Hub.'));
    return true;
  }

  document.addEventListener('submit', event => {
    if (event.target?.id !== 'rlc-steam-form') return;
    event.preventDefault();
    const panel = event.target.closest('#rlc-steam-setup');
    save(panel, panel.querySelector('#rlc-epic-steam-shortcut').value);
  });
  document.addEventListener('change', async event => {
    if(event.target.matches?.('[data-mode-level]')){
      const el=event.target, panel=el.closest('[data-mode-settings]'), saveId=S.saveId;
      const inputs=[...panel.querySelectorAll('[data-mode-level]')];
      const levels=Object.fromEntries(inputs.map(input=>[input.dataset.modeLevel,input.value]));
      const previous=S.career.rlcModeDifficulty?.[el.dataset.modeLevel]||'';
      const note=panel.querySelector('[role=status]');
      inputs.forEach(input=>input.disabled=true);
      note.textContent=tr('Saving…','Enregistrement…');
      try{
        const reply=await window.hub.setDayNote({day:'rlc-mode-difficulty/v1',text:JSON.stringify(levels)});
        if(saveId!==S.saveId)return;
        if(!reply?.ok || !reply.career)throw Error();
        S={...S,...reply};
        note.textContent=tr('Saved for the next match.','Enregistré pour le prochain match.');
      }catch{
        el.value=previous;
        note.textContent=tr('Could not save difficulty.','Impossible d’enregistrer la difficulté.');
      }finally{inputs.forEach(input=>input.disabled=false);}
      return;
    }
    if(event.target.id==='rlc-tech-pauses'){
      const box=event.target,save=S.saveId;
      box.disabled=true;
      try{
        const reply=await window.hub.setDayNote({day:'rlc-tech/v1',text:box.checked?'on':'off'});
        if(save!==S.saveId)return;
        if(!reply?.ok)throw Error();
        S={...S,...reply};
      }catch{box.checked=!box.checked;showToast(tr('Could not save','Échec de sauvegarde'),'error')}
      finally{box.disabled=false}
      return;
    }
    if (event.target?.matches?.('[data-rlc-visual-style]')) {
      if (visualsAvailable && ['hub','overhaul','light','colorful'].includes(event.target.value)) {
        localStorage.setItem(visualKey,event.target.value);
        document.dispatchEvent(new Event('rlc-visual-style-change'));
      }
      return;
    }
    if (event.target?.id !== 'rlc-steam-file') return;
    const panel = event.target.closest('#rlc-steam-setup');
    const file = event.target.files?.[0];
    if (!file || file.size > 8192) return;
    try {
      const content = await file.text();
      const url = /^URL\s*=\s*(.+)$/im.exec(content)?.[1] || '';
      save(panel, url);
    } catch {
      status(panel, 'Could not read the shortcut.');
    } finally {
      event.target.value = '';
    }
  });
  document.addEventListener('click', async event => {
    const upgrade = event.target.closest?.('[data-rlc-upgrade-format]');
    if (upgrade) {
      if(upgrade.disabled) return;
      const cancel=upgrade.dataset.rlcUpgradeFormat==='cancel';
      const c=S.career;
      const target=JSON.stringify(Object.fromEntries([...upgrade.closest('section').querySelectorAll('[data-rlc-region-size]')].map(el=>{
        const id=el.dataset.rlcRegionSize;
        return [id,cancel?(c.rlcRegionalSizes?.[id]??(c.u64?64:c.tierB?32:16)):Number(el.value)];
      })));
      const save = S.saveId;
      upgrade.disabled = true;
      try {
        const reply = await window.hub.setDayNote({day:'rlc-regional-sizes/v1',text:target});
        if (S.saveId!==save) return;
        if (!reply?.ok || !reply.career) throw new Error('The format change could not be saved.');
        S = {...S,...reply};
        render();
      } catch {
        if (S.saveId===save) showToast(tr('Could not schedule the format change.','Impossible de programmer le changement de format.'),'error');
      } finally { upgrade.disabled = false; }
      return;
    }
    const shortcut=event.target.closest?.('[data-rlc-desktop-shortcut]');
    if (shortcut) {
      const status=shortcut.nextElementSibling;
      shortcut.disabled=true;
      try {
        const reply=await window.hub.setDayNote({day:'rlc-desktop-shortcut/v1',text:''});
        if (!reply?.ok) throw new Error(reply?.error || '');
        status.textContent=tr('Shortcut created.','Raccourci créé.');
      } catch (error) {
        status.textContent=error.message || tr('Could not create the shortcut.','Impossible de créer le raccourci.');
      } finally { shortcut.disabled=false; }
      return;
    }
    const settings=event.target.closest?.('[data-rlc-settings]');
    if (settings) {
      setupSection=settings.dataset.rlcSettings;
      const page=settings.closest('.doc-page');
      for (const button of page.querySelectorAll('[data-rlc-settings]')) {
        const active=button===settings;
        button.classList.toggle('active',active);
        button.setAttribute('aria-pressed',String(active));
      }
      for (const panel of page.querySelectorAll('[data-rlc-settings-panel]')) {
        panel.hidden=panel.dataset.rlcSettingsPanel!==setupSection;
      }
      return;
    }
    const button = event.target?.closest?.('[data-rlc-steam]');
    if (!button) return;
    const panel = button.closest('#rlc-steam-setup');
    const action = button.dataset.rlcSteam;
    if (action === 'pick') { panel.querySelector('#rlc-steam-file').click(); return; }
    if (action === 'clear') {
      localStorage.removeItem(key);
      panel.querySelector('#rlc-epic-steam-shortcut').value = '';
      panel.querySelector('[data-rlc-steam-state]').textContent = tr('Off', 'Désactivé');
      status(panel, tr('The Hub will use its standard Epic launch.', 'Le Hub utilisera le lancement Epic habituel.'));
      return;
    }
    const value = action === 'path' ? launcherPath : '--steam-input-proxy';
    try {
      await navigator.clipboard.writeText(value);
      status(panel, tr('Copied.', 'Copié.'));
    } catch {
      status(panel, value);
    }
  });
  if (document.querySelector('.doc-page') && typeof render === 'function') render();
}

module.exports = { installCareerExtras, installCareerSetup, installDesktopShortcut };

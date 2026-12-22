'use strict';

const quickChatCatalog = [
  { name: 'Orders', opener: '↑', options: [
    ['got','I got it!'], ['go','Go for it!'], ['center','Go center!'], ['leave','Leave it!'], ['demo','Bump the defender!']
  ] },
  { name: 'Kick-off', opener: '↓', options: [
    ['got','I got it!'], ['go','Go for it!'], ['hold','Stay back!'], ['follow','Cheat up!'], ['boost','Grab boost!'],
    ['speedflip','Speedflip'], ['cheat','Cheat kickoff'], ['fake','Fake kickoff'], ['delay','Delay kickoff'],
    ['spanish','Spanish kickoff'], ['wall','Wall pass'], ['dir_left','Directional left'], ['dir_right','Directional right']
  ] },
  { name: 'Requests', opener: '←', options: [
    ['defend','Defend?'], ['attack','Attack?'], ['receive','Center?'], ['pass-mid','Pass mid?'], ['pass','Pass?']
  ] },
  { name: 'Support', opener: '→', options: [
    ['rotate','Rotate back?'], ['receive','Center?'], ['pass','Pass?'], ['defend','Defend?']
  ] }
];

async function installQuickChat(engine, curtain, fs, path, getPreferences, catalog, strategyDirectory, dialogs, window, handlers) {
  if (typeof engine?.setDayNote !== 'function' || !curtain?.renderHub) return null;
  if (engine.setDayNote.rlcQuickChat) return engine.setDayNote.rlcQuickChat;
  const config = {
    enabled: true,
    botCalls: true,
    groups: catalog.map(() => true),
    keys: ['', '', '', '', 'XboxTypeS_DPad_Up', 'XboxTypeS_DPad_Left', 'XboxTypeS_DPad_Right', 'XboxTypeS_DPad_Down'],
    bindings: catalog.flatMap(category => category.options.slice(0, 4)),
    strategyBindings:['play1','play2','play3','play-reset']
  };
  const defaults = [
    { id:'kick1', name:'Fast support', base:'speedflip', second:'up', third:'goal' },
    { id:'kick2', name:'Fake and cover', base:'fake', second:'goal', third:'pad' },
    { id:'play1', name:'High pressure', lead:'attack', support:'center' },
    { id:'play2', name:'Boost and bump', lead:'attack', support:'starve' },
    { id:'kick3', name:'Delayed cover', base:'delay', second:'up', third:'goal' },
    { id:'kick4', name:'Wall support', base:'wall', second:'pad', third:'goal' },
    { id:'play3', name:'Defensive shape', lead:'defend', support:'rotate' },
    { id:'play4', name:'Demo pressure', lead:'attack', support:'demo' }
  ];
  const strategies = defaults.map(plan => ({ ...plan }));
  let directory, suspended = false, party = [], activeStyle = '';
  const styles = {
    balanced:['native','native','native'], pressure:['attack','center','rotate'],
    defensive:['defend','rotate','defend'], demos:['attack','demo','rotate'],
    boost:['attack','starve','rotate']
  };
  let retry;
  const token = process.env.RLC_INVENTORY_LAUNCH_TOKEN || String(process.pid);
  function update(input = {}) {
    if (!input || typeof input !== 'object') return;
    // Older versions saved "enabled: false" even when users only edited bindings.
    // Only the new explicit preference can turn coordination off.
    if (typeof input.coordinationEnabled === 'boolean') config.enabled = input.coordinationEnabled;
    if (typeof input.botCalls === 'boolean') config.botCalls = input.botCalls;
    if (Array.isArray(input.groups)) config.groups = catalog.map((_, index) => input.groups[index] !== false);
    if (Array.isArray(input.keys)) {
      const keys = input.keys;
      const keyboard = /^(?:[A-Z]|(?:Zero|One|Two|Three|Four|Five|Six|Seven|Eight|Nine)|(?:Up|Left|Right|Down)|F(?:[1-9]|1[0-2]))$/;
      const controller = /^XboxTypeS_(?:DPad_(?:Up|Left|Right|Down)|[ABXY]|LeftShoulder|RightShoulder|LeftThumbStick|RightThumbStick)$/;
      if (keys.length === 8 && keys.every((key, index) => key === '' ||
          (typeof key === 'string' && (index < 4 ? keyboard : controller).test(key))) &&
          new Set(keys.filter(Boolean)).size === keys.filter(Boolean).length) config.keys = [...keys];
    }
    if (Array.isArray(input.strategies)) {
      const bases = ['speedflip','cheat','fake','delay','spanish','wall'];
      const boostPads = ['back-left','back-right','mid-left','mid-right','front-left','front-right'];
      const roles = ['up','pad','goal','position',...boostPads];
      const tactics = ['attack','center','rotate','defend','demo','starve','position','native'];
      const seen = new Set();
      const custom = input.strategies.filter(plan => {
        if (!/^(kick|play)-[a-z0-9]{6,24}$/.test(plan?.id || '') || seen.has(plan.id)) return false;
        seen.add(plan.id);
        return true;
      }).slice(0,24);
      const cleanKick = (plan,fallback) => {
        const number = (field,min,max,base) => Number.isFinite(plan[field]) ?
          Math.max(min,Math.min(max,plan[field])) : base;
        const valid = (field, options) => options.includes(plan[field]) ? plan[field] : fallback[field];
        const stages = ['none','pad','midboost','goal','up','position',...boostPads];
        const sequence = Object.fromEntries(['taker','second','third'].flatMap(role =>
          [1,2].flatMap(step=>{
          const key=role+'Step'+step;
          return [[key,valid(key,stages) || 'none'],[key+'X',number(key+'X',-3500,3500,0)],
            [key+'Y',number(key+'Y',-4500,-250,-2200)]];
        })));
        return {...sequence,base:valid('base',bases),second:valid('second',roles),third:valid('third',roles),
          taker:valid('taker',['car1','car2','car3','native','left','right','0','1','2','3','4']) || 'native',
          coTaker:plan.coTaker !== plan.taker && valid('coTaker',['none','car1','car2','car3']) || 'none',
          contact:plan.contact==='mawkzy'?'sideflip':valid('contact',['normal','hood50','sideflip','fake50']) || 'normal',
          exit:valid('exit',['recover','midboost',...boostPads]) || 'recover',
          midSide:valid('midSide',['auto','left','right']) || 'auto',
          followup:valid('followup',['normal','receive','returnPass']) || 'normal',
          fakeDistance:number('fakeDistance',750,1600,1150),
          secondX:number('secondX',-3500,3500,0),secondY:number('secondY',-4500,-250,-2600),
          thirdX:number('thirdX',-3500,3500,0),thirdY:number('thirdY',-4500,-250,-3900),
          delay:number('delay',.15,.85,.45),cheat_y:number('cheat_y',650,2800,1600)};
      };
      const cleaned = [...defaults,...custom].map(fallback => {
        const plan = input.strategies.find(plan => plan?.id === fallback.id) || {};
        const name = typeof plan.name === 'string' ? plan.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,24) : '';
        if (fallback.id.startsWith('kick')) {
          const base = cleanKick(plan,{base:'speedflip',second:'up',third:'goal',...fallback});
          const variants = Object.fromEntries(Object.entries(plan.variants || {}).filter(([key,value]) =>
            /^[0-4]{1,3}$/.test(key) && [...key].sort().join('') === key && new Set(key).size === key.length &&
            value && typeof value === 'object').map(([key,value]) => [key,cleanKick({...base,...value},base)]));
          return {id:fallback.id,name:name || fallback.name || 'Kickoff plan',...base,variants};
        }
        const style = Object.hasOwn(styles,plan.style) ? plan.style : 'custom';
        const chosen = styles[style] || ['lead','support','cover'].map((role,i) => {
          const action = plan[role] ?? fallback[role];
          return tactics.includes(action) && action !== 'position' ? action : ['native','native','native'][i];
        });
        return {id:fallback.id,name:name || fallback.name || 'Play style',style,lead:chosen[0],support:chosen[1],cover:chosen[2]};
      });
      strategies.splice(0,strategies.length,...cleaned);
    }
    if (typeof input.activeStyle === 'string') activeStyle = strategies.some(p=>p.id===input.activeStyle && !p.base) ? input.activeStyle : '';
    if (Array.isArray(input.strategyBindings)) config.strategyBindings = config.strategyBindings.map((_,i)=> input.strategyBindings[i]);
    const bindings = Array.isArray(input.bindings) ? input.bindings : config.bindings.map(pair=>pair[0]);
    config.bindings = catalog.flatMap((category,group) => category.options.slice(0,4).map((fallback,direction) => {
      const id=bindings[group*4+direction];
      const plan=strategies.find(plan=>plan.id===id && (group===1 && plan.base));
      return plan ? [plan.id,plan.name] : category.options.find(pair=>pair[0]===id) || fallback;
    }));
  }
  try { update(await getPreferences()); } catch {}

  function write(dir, name, value) {
    const file = path.join(dir, name);
    const temporary = file + '.' + token + '.tmp';
    fs.writeFileSync(temporary, value);
    try { fs.renameSync(temporary, file); }
    finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  engine.yTeamStyles=()=>strategies.filter(p=>!p.base).map(({id,name})=>({id,name}));
  let careerStyle='';
  function publish(attempt = 0) {
    clearTimeout(retry);
    if (!directory) return;
    try {
      write(directory, 'inventory-strategies.json', JSON.stringify({ token, party, strategies, activeStyle:careerStyle||activeStyle }));
      write(directory, 'inventory-quick-chat.tsv', [
        [token, Number(config.enabled && !suspended), Number(config.botCalls && !suspended), Date.now() + 7200000].join(' '),
        ...config.bindings.map((pair,index) => config.groups[Math.floor(index/4)] ? pair.join('\t') : '\t'),
        'keys\t' + config.keys.join('\t'),
        ...config.strategyBindings.map((id,i)=>{
          const plan=strategies.find(plan=>!plan.base && plan.id===id);
          const fallback=strategies.find(plan=>plan.id==='play'+(i+1));
          const selected=plan || fallback;
          const pair=id==='play-reset' || !plan && i===3 ? ['play-reset','Default play style']:[selected.id,selected.name];
          return config.groups[1] ? pair.join('\t') : '\t';
        }), ''
      ].join('\n'));
    } catch (error) {
      // The game or bot may briefly hold the file open on Windows.
      if (attempt < 3 && ['EBUSY', 'EPERM', 'EACCES'].includes(error.code))
        retry = setTimeout(() => publish(attempt + 1), 100);
    }
  }
  function transferStrategy(day,text) {
    if (!strategyDirectory) return {ok:false,error:'Strategies folder unavailable.'};
    const limit=160000;
    try {
      fs.mkdirSync(strategyDirectory,{recursive:true});
      const importing=day==='rlc-strategy-import/v1';
      let plan;
      if (importing) {
        const [file]=dialogs?.showOpenDialogSync(window,{
          title:'Import strategy',defaultPath:strategyDirectory,properties:['openFile'],
          filters:[{name:'RLCareer strategy',extensions:['json']}]
        }) || [];
        if (!file) return {ok:false,cancelled:true};
        const info=fs.statSync(file);
        if (!info.isFile() || info.size>limit) return {ok:false,error:'Invalid strategy file.'};
        const data=JSON.parse(fs.readFileSync(file,'utf8'));
        if (data?.format!=='rlcareer-strategy' || data.version!==1) return {ok:false,error:'Unsupported strategy format.'};
        plan=data.plan;
      } else {
        if (typeof text!=='string' || text.length>limit) return {ok:false,error:'Invalid strategy.'};
        plan=JSON.parse(text);
      }
      if (!plan || typeof plan.name!=='string' || !/^(?:kick|play)/.test(plan.id || '') ||
          typeof plan.id!=='string') return {ok:false,error:'Invalid strategy.'};
      const customCount=strategies.filter(entry=>/^(kick|play)-/.test(entry.id)).length;
      if (importing && customCount>=24) return {ok:false,error:'The custom strategy library is full.'};
      const kind=plan.id.startsWith('kick')?'kick':'play';
      const id=kind+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
      const previous=[...strategies], bindings=config.bindings;
      let normalized;
      try {
        update({strategies:[{...plan,id}]});
        normalized=strategies.find(item=>item.id===id);
      } finally {
        strategies.splice(0,strategies.length,...previous);
        config.bindings=bindings;
      }
      if (!normalized) return {ok:false,error:'Invalid strategy.'};
      if (importing) return {ok:true,plan:normalized};
      const name=(normalized.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || kind).slice(0,36);
      for (let n=1;n<=999;n++) {
        const file=kind+'-'+name+(n===1?'':'-'+n)+'.json';
        try {
          fs.writeFileSync(path.join(strategyDirectory,file),
            JSON.stringify({format:'rlcareer-strategy',version:1,plan:normalized},null,2)+'\n',{flag:'wx'});
          return {ok:true,file:'assets/strategies/'+file};
        } catch (error) { if (error.code!=='EEXIST') throw error; }
      }
      return {ok:false,error:'Too many exports with that name.'};
    } catch { return {ok:false,error:'Could not read or write the strategy file.'}; }
  }
  const setNote = engine.setDayNote;
  function quickChatNote(state, day, text) {
    if (day==='rlc-strategy-export/v1' || day==='rlc-strategy-import/v1')
      return {ok:false,transfer:transferStrategy(day,text)}; // The Hub reduces successful note writes to a save snapshot.
    if (day !== 'rlc-quick-chat/v1') return setNote.apply(this, arguments);
    if (typeof text !== 'string' || text.length > 160000) return { ok: false };
    try { update(JSON.parse(text)); } catch { return { ok: false }; }
    publish();
    return { ok: true };
  }
  Object.assign(quickChatNote, setNote);
  quickChatNote.rlcQuickChat = (dir, mute = false, names, style) => { if (names) {party = names;careerStyle=engine.yTeamStyles().some(p=>p.id===style)?style:'';} directory = dir; suspended = mute; publish(); };
  engine.setDayNote = quickChatNote;
  // Preferences do not mutate a career. Publish them even while Hub saves are locked.
  const nativeNote = handlers?.get('set-day-note');
  if (nativeNote) handlers.set('set-day-note', function(event, note, ...rest) {
    if (event.sender === window.webContents && note?.day === 'rlc-quick-chat/v1')
      return quickChatNote(null, note.day, note.text);
    return nativeNote.call(this, event, note, ...rest);
  });

  function cue(dir, key) {
    try {
      if (key && !fs.existsSync(path.join(dir, 'inventory-timeout.wav'))) return;
      write(dir, 'inventory-music.txt', key ? key + ' ' + (Date.now() + 180000) : '');
    } catch { /* A soundtrack failure must leave the match available. */ }
  }
  const renderHub = curtain.renderHub;
  const lower = curtain.lower;
  const render = curtain.render;
  curtain.renderHub = function renderWithMusic(options) {
    if (options.query?.talk && options.show !== false) {
      cue(path.dirname(options.dir), 'timeout-' + token + '-' + options.fxId + '-' + options.next);
    } else if (!options.query && (options.kind === 'game' || options.kind === 'series')) {
      cue(path.dirname(options.dir), '');
    }
    return renderHub.apply(this, arguments);
  };
  curtain.lower = function stopMusic(dir) {
    cue(path.dirname(dir), '');
    return lower.apply(this, arguments);
  };
  curtain.render = function renderInitial(...args) {
    if (args[0]?.dir) cue(path.dirname(args[0].dir), '');
    return render.apply(this, args);
  };
  return quickChatNote.rlcQuickChat;
}

function installQuickChatUi(catalog) {
  if (typeof topbarHtml !== 'function' || typeof tabInnerHtml !== 'function' || document.__rlcQuickChatUi || topbarHtml.rlcQuickChat) return;
  const key = 'rlc-quick-chat';
  const get = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const style = document.createElement('style');
  style.textContent = `
    .rlc-qc{max-width:1050px;margin-inline:auto}
    .rlc-qc-toolbar{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between}
    .rlc-qc-switches{display:flex;flex-wrap:wrap;gap:10px}
    .rlc-qc-switches label{display:flex;align-items:center;gap:8px;padding:7px 11px;background:var(--navy-2);border-radius:var(--r-sm)}
    .rlc-qc-switches input{accent-color:var(--accent)}
    .rlc-qc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;margin:18px 0}
    .rlc-qc-group{margin:0;padding:15px 17px;border:1px solid color-mix(in srgb,var(--text) 15%,transparent);border-radius:var(--r-sm);background:var(--navy-2)}
    .rlc-qc-group legend{display:flex;align-items:center;gap:8px;padding:0 6px;font-size:var(--f-label);font-weight:800}
    .rlc-qc-hint{color:var(--text-dim);font-size:var(--f-small);margin:6px 0}
    .rlc-qc-key{display:grid;place-items:center;min-width:29px;height:28px;border:1px solid color-mix(in srgb,var(--text) 25%,transparent);border-radius:6px;font:700 16px/1 sans-serif}
    .rlc-qc-group legend .rlc-qc-key{color:var(--accent)}
    .rlc-qc-slot{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:10px;margin-top:8px}
    .rlc-qc-slot select{width:100%;min-height:36px;padding:5px 9px;font:inherit;color:var(--text);background:var(--navy-3,var(--navy-2));border:1px solid color-mix(in srgb,var(--text) 23%,transparent);border-radius:var(--r-sm)}
    .rlc-qc-slot select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .rlc-qc-footer{display:flex;align-items:center;gap:12px}
  `;
  document.head.append(style);
  let controls = false, kickoffConfig = 'kickoff', strategyKind = 'kick', strategySlot = '', mapRole = 'second', kickoffSize = 3, kickoffLayout = '', drag;
  const presets = [
    { id:'kick1', name:'Fast support', base:'speedflip', second:'up', third:'goal' },
    { id:'kick2', name:'Fake and cover', base:'fake', second:'goal', third:'pad' },
    { id:'play1', name:'High pressure', lead:'attack', support:'center' },
    { id:'play2', name:'Boost and bump', lead:'attack', support:'starve' },
    { id:'kick3', name:'Delayed cover', base:'delay', second:'up', third:'goal' },
    { id:'kick4', name:'Wall support', base:'wall', second:'pad', third:'goal' },
    { id:'play3', name:'Defensive shape', lead:'defend', support:'rotate' },
    { id:'play4', name:'Demo pressure', lead:'attack', support:'demo' }
  ];
  const esc = value => String(value ?? '').replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));
  const jobs = [['up','Cheat up'],['pad','Corner boost'],['goal','Cover goal'],['position','Move to marker']];
  const plays = [['attack','Pressure the ball'],['center','Support in the middle'],['rotate','Rotate back'],
    ['defend','Defend'],['demo','Look for a demo'],['starve','Steal opponent boost'],['position','Move to marker'],['native','Default behavior']];
  const kickoff = [['speedflip','Speedflip'],['cheat','Cheat'],['fake','Fake'],['delay','Delay'],
    ['spanish','Spanish'],['wall','Wall pass']];
  const select = (plan, field, title, options) => '<label class="rlc-qc-slot"><span>' + title + '</span><select name="' +
    plan.id + '-' + field + '">' + options.map(([value, name]) => '<option value="' + value + '"' +
    (plan[field] === value ? ' selected' : '') + '>' + name + '</option>').join('') + '</select></label>';
  const directions = ['Up', 'Left', 'Right', 'Down'];
  const numbers = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine'];
  const keyboard = [
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(key => [key, key]),
    ...numbers.map((key, index) => [key, String(index)]),
    ...directions.map(key => [key, 'Arrow ' + key]),
    ...Array.from({ length:12 }, (_, i) => ['F' + (i + 1), 'F' + (i + 1)])
  ];
  const controller = [
    ...directions.map(key => ['DPad_' + key, 'D-pad ' + key]),
    ...['A','B','X','Y'].map(key => [key, key]),
    ['LeftShoulder','LB / L1'], ['RightShoulder','RB / R1'],
    ['LeftThumbStick','LS / L3'], ['RightThumbStick','RS / R3']
  ].map(([key, text]) => ['XboxTypeS_' + key, text]);
  const defaultKeys = ['', '', '', '', ...directions.map(key => 'XboxTypeS_DPad_' + key)];
  const controlHtml = (keys, title, offset, options) => '<fieldset class="rlc-qc-group"><legend>' +
    title + '</legend>' + directions.map((name, i) => {
      const index = offset + i;
      const key = keys[index] ?? defaultKeys[index];
      return '<label class="rlc-qc-slot"><span>' + name + '</span><select name="key' + index + '">' +
        [['','Unassigned'], ...options].map(([value, text]) => '<option value="' + value + '"' +
          (value === key ? ' selected' : '') + '>' + text + '</option>').join('') + '</select></label>';
    }).join('') + '</fieldset>';
  const styles = document.createElement('style');
  styles.textContent = `
    .rlc-strategy{max-width:1400px;margin:0 auto;overflow-y:auto;overscroll-behavior:contain;max-height:var(--rlc-strategy-height,calc(100dvh - 175px));scrollbar-gutter:stable}
    .rlc-strategy [hidden]{display:none!important}
    .rlc-strategy .ptabs{display:flex;flex-wrap:wrap;gap:6px;margin:0}
    .rlc-strategy-head,.rlc-field-tools,.rlc-strategy-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .rlc-strategy-head{padding-bottom:14px;margin-bottom:16px;border-bottom:1px solid #496172;justify-content:space-between}
    .rlc-strategy-library{display:flex;align-items:center;gap:8px;min-width:0}
    .rlc-strategy select{max-width:100%;min-height:34px;padding:4px 8px;border:1px solid #516879;border-radius:4px;background:var(--navy-3,var(--navy-2));color:inherit}
    .rlc-field-tools{justify-content:space-between;margin-bottom:8px}
    .rlc-field-setup{display:grid;gap:8px;margin-bottom:12px}
    .rlc-route-key{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:var(--f-small)}
    .rlc-route-key span{display:inline-flex;align-items:center;gap:6px}
    .rlc-route-key i{display:inline-block;width:18px;border-top:2px dashed #9ed5f6}
    .rlc-route-key .rlc-ball-key{border-color:#ffe293;border-top-style:solid}
    .rlc-strategy-actions{justify-content:space-between;border-top:1px solid #496172;padding-top:12px;margin-top:16px}
    .rlc-strategy-controls details{border:1px solid #496172;border-radius:6px;padding:9px 12px}
    .rlc-strategy-controls summary{cursor:pointer}
    .rlc-strategy button[aria-pressed=true]{border-color:#85b3ce}
    .rlc-field{max-width:470px;margin-inline:auto}
    .rlc-strategy-layout{display:grid;grid-template-columns:minmax(255px, .90fr) minmax(330px,1.10fr);gap:22px}
    .rlc-field{position:relative;display:block;width:100%;aspect-ratio:4/5;padding:0;cursor:crosshair;touch-action:none;overflow:hidden;border:1px solid #5b7c8e;border-radius:12px;background:linear-gradient(180deg,#56342b 0%,#233847 48%,#25475e 100%);color:#eaf5fe}
    .rlc-field:focus-visible{outline:2px solid #9ed5f6}
    .rlc-field-ink,.rlc-field-markers{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
    .rlc-field-markers{font:800 12px system-ui}.rlc-field-markers [data-role-marker]{pointer-events:all;cursor:grab}.rlc-field-markers [data-role-marker]:active{cursor:grabbing}
    .rlc-strategy h3{margin:0 0 8px}
    .rlc-strategy-controls{min-width:0;display:grid;gap:9px;align-content:start}
    .rlc-strategy-controls fieldset{margin:0}
    .rlc-strategy-controls input{min-width:0;width:100%;padding:6px;background:var(--navy-3,var(--navy-2));border:1px solid #516879;border-radius:4px;color:inherit}
    .rlc-strategy input:focus-visible{outline:2px solid var(--accent)}
    .rlc-coordinates{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .rlc-strategy .rlc-qc-slot{grid-template-columns:minmax(95px,.7fr) 1fr}
    .rlc-strategy .rlc-qc-footer{margin:14px 0}
    .card.rlc-strategy {
      background:var(--navy-1); border:1px solid var(--rule); border-radius:10px;
      scrollbar-color:var(--raise-line) transparent; padding:0;
    }
    .rlc-strategy > .card-b { padding:0; overflow:visible }
    .rlc-strategy > .card-h {
      display:flex; align-items:center; gap:18px; padding:16px 24px 8px; background:var(--panel);
      font-size:clamp(1.45rem,2vw,2rem); font-weight:800; font-style:italic; text-transform:uppercase;
    }
    .rlc-strategy > .card-h::after {
      content:""; height:1px; flex:1; background:linear-gradient(90deg,var(--accent),transparent);
    }
    .rlc-strategy .rlc-strategy-head {
      margin:0; padding:8px 24px 16px; background:var(--panel); border-color:var(--rule);
    }
    .rlc-strategy .rlc-strategy-library {
      display:grid; grid-template-columns:auto minmax(0,1fr) auto auto;
      width:min(100%,520px); margin-inline-start:auto;
    }
    .rlc-strategy .rlc-strategy-library .btn { white-space:nowrap; padding-inline:clamp(7px,1vw,15px) }
    .rlc-strategy .ptab { padding:8px 14px; border-radius:5px; background:var(--navy-1); color:var(--text-dim); border:1px solid var(--rule) }
    .rlc-strategy .ptab:is(.active,[aria-pressed=true]),.rlc-strategy [data-rlc-preview] {
      background:var(--accent); color:var(--accent-ink); border-color:var(--accent); font-weight:800;
    }
    .rlc-strategy .ptab:hover { border-color:var(--accent); transform:none }
    #rlc-strategy-form { padding:clamp(12px,1.35vw,22px) }
    .rlc-strategy-layout { grid-template-columns:minmax(0,1fr) minmax(0,1.06fr); gap:18px; align-items:start }
    .rlc-strategy-layout > :first-child,.rlc-strategy-controls:not(:has(> .rlc-strategy-controls)) {
      min-width:0; padding:clamp(12px,1.2vw,20px); border:1px solid var(--rule);
      border-radius:9px; background:var(--panel);
    }
    .rlc-strategy h3 { margin:0; font-size:1.28rem; text-transform:uppercase; font-style:italic; color:var(--text) }
    .rlc-strategy .rlc-field-tools { margin-bottom:14px }
    .rlc-strategy .rlc-field-setup { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px 14px; margin-bottom:16px }
    .rlc-strategy .rlc-field-setup .ptabs { align-self:end }
    .rlc-strategy .rlc-field-setup .ptab { flex:1; padding-inline:4px; min-height:36px }
    .rlc-strategy .rlc-qc-slot { display:grid; align-items:center; gap:8px; min-width:0; margin:0 }
    .rlc-strategy .rlc-field-setup .rlc-qc-slot,.rlc-strategy [data-style-roles] .rlc-qc-slot { grid-template-columns:minmax(0,1fr); gap:5px }
    .rlc-strategy .rlc-qc-slot > span,.rlc-strategy-library label {
      font-size:.8rem; font-weight:700; letter-spacing:.055em; text-transform:uppercase; color:var(--text-dim);
    }
    #rlc-strategy-form input,.rlc-strategy .rlc-qc-slot select,.rlc-strategy-library select {
      min-width:0; width:100%; min-height:36px; box-sizing:border-box; padding:6px 10px;
      background:var(--navy-1); color:var(--text); border:1px solid var(--raise-line); border-radius:5px;
    }
    .rlc-strategy .rlc-strategy-library select { width:100%; min-width:0; text-overflow:ellipsis }
    .rlc-strategy :is(select,input,summary,button):focus-visible { outline:2px solid var(--accent); outline-offset:2px }
    .rlc-strategy .rlc-field {
      max-width:clamp(280px,43vh,500px); border-radius:18px; border-color:var(--raise-line);
      background:repeating-linear-gradient(0deg,#ffffff04 0 10%,transparent 10% 20%),
        radial-gradient(ellipse at 50% 0%,#a0543659,transparent 58%),
        radial-gradient(ellipse at 50% 100%,#158ee960,transparent 60%),#102236;
      box-shadow:inset 0 0 36px #07162588; transform:none;
    }
    .rlc-strategy .rlc-route-key { justify-content:center; margin-top:12px; color:var(--text-dim) }
    .rlc-strategy .rlc-strategy-controls { gap:14px }
    .rlc-strategy fieldset[data-strategy-role] {
      min-width:0; display:grid; gap:10px; padding:12px 15px 15px;
      border:1px solid var(--rule); border-radius:7px; background:var(--panel-2);
    }
    .rlc-strategy [data-strategy-role] legend {
      padding:0 6px; font-size:1rem; letter-spacing:.025em; color:var(--text); font-weight:800;
    }
    .rlc-strategy [data-strategy-car] { color:var(--car-color) }
    .rlc-strategy .rlc-strategy-controls details { border:0; border-top:1px solid var(--rule); border-radius:0; padding:10px 0 0 }
    .rlc-strategy summary { color:var(--accent); font-weight:700 }
    .rlc-strategy details .rlc-qc-slot { margin-top:9px }
    .rlc-strategy details .rlc-qc-slot > span { border-left:2px solid var(--car-color,var(--accent)); padding-left:10px }
    .rlc-strategy [data-style-roles] { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px }
    .rlc-strategy .rlc-qc-hint { margin:0; color:var(--text-dim); line-height:1.45 }
    .rlc-strategy .rlc-strategy-actions { border-color:var(--rule); gap:8px; margin-top:18px; padding-top:16px }
    .rlc-strategy .rlc-qc-footer { margin:0; display:flex; flex-wrap:wrap; gap:9px; width:100%; align-items:center }
    .rlc-strategy [data-rlc-strategy-delete] { color:#ff9e9e; margin-left:auto }
    @media(max-width:960px){
      .rlc-strategy-layout,.rlc-strategy [data-style-roles]{grid-template-columns:1fr}
      .rlc-strategy .rlc-field{max-width:400px;margin:auto}
    }
    @media(max-width:550px){
      .rlc-strategy .rlc-strategy-library { grid-template-columns:minmax(0,1fr) auto auto; gap:4px }
      .rlc-strategy-library label { position:absolute; clip-path:inset(50%); width:1px; height:1px }
      .rlc-strategy .rlc-strategy-library .btn { font-size:.72rem; padding-inline:5px }
      .rlc-strategy .rlc-field-setup,.rlc-strategy .rlc-qc-slot { grid-template-columns:minmax(0,1fr) }
    }
  `;
  document.head.append(styles);
  const strategyDrafts = new Map();
  const markerColors = ['#eef7ff','#69d9fa','#d5a5ff'];
  const roleNames = {base:'First car',second:'Second car',third:'Third car',lead:'First to the ball',support:'Support',cover:'Third in rotation'};
  const spawns = [[2048,-2560],[-2048,-2560],[256,-3840],[-256,-3840],[0,-4608]];
  const spawnNames = ['Left diagonal','Right diagonal','Left back','Right back','Center back'];
  const stylesList = [['balanced','Balanced'],['pressure','High pressure'],['defensive','Defensive'],
    ['demos','Demo pressure'],['boost','Boost starvation'],['custom','Custom roles']];
  const plansFrom = data => {
    const saved=Array.isArray(data.strategies) ? data.strategies : [];
    return [...presets.map(p=>({...p,...saved.find(item=>item?.id===p.id),id:p.id})),
      ...saved.filter(p=>/^(kick|play)-[a-z0-9]{6,24}$/.test(p?.id || ''))];
  };
  const layouts = size => Array.from({length:31},(_,i)=>i+1).map(mask =>
    spawns.map((_,i)=>i).filter(i=>mask & (1<<i)).join('')).filter(key=>key.length===size).sort();
  const carOrder = (size, formation) => [...(formation || layouts(size)[0])]
    .sort((a,b)=>Math.hypot(...spawns[a])-Math.hypot(...spawns[b])||spawns[b][0]-spawns[a][0]);
  const takerIndex = (cars, choice) => {
    if (/^car[123]$/.test(choice)) return Number(choice[3])-1 < cars.length ? Number(choice[3])-1 : 0;
    const spawn = choice==='left'||choice==='right' ?
      [...cars].sort((a,b)=>(spawns[b][0]-spawns[a][0])*(choice==='left'?1:-1))[0] : choice;
    return Math.max(0,cars.indexOf(spawn));
  };
  const secondTakerIndex = (cars, primary, choice) => {
    const index = /^car[123]$/.test(choice) ? Number(choice[3])-1 : -1;
    return index >= 0 && index < cars.length && index !== takerIndex(cars,primary) ? index : -1;
  };
  const roleCars = (cars, primary, secondary) => {
    const first = takerIndex(cars,primary);
    const second = secondTakerIndex(cars,primary,secondary);
    return [first,...(second < 0 ? [] : [second]),
      ...cars.map((_,i)=>i).filter(i=>i!==first && i!==second)];
  };
  const fieldInk = '<svg class="rlc-field-ink" viewBox="0 0 400 500" preserveAspectRatio="none" aria-hidden="true">' +
    '<g fill="none" stroke="#bfd7e2" stroke-opacity=".53" stroke-width="1.5"><rect x="26" y="24" width="348" height="452" rx="33"/>' +
    '<path d="M26 250h348 M143 24v-15h114v15 M143 476v15h114v-15"/><circle cx="200" cy="250" r="44"/></g>' +
    '<g fill="#e0b56d"><circle cx="57" cy="62" r="5"/><circle cx="343" cy="62" r="5"/><circle cx="57" cy="438" r="5"/><circle cx="343" cy="438" r="5"/></g>' +
    '<text x="200" y="466" fill="#cfefff" text-anchor="middle" font-size="12">YOUR GOAL</text></svg>';
  const numeric = (name,label,value,min,max,step=1,hidden=false) => '<label '+ (hidden?'hidden ':'') +
    'class="rlc-qc-slot"><span>' + label + '</span><input type="number" required name="' + name + '" value="' +
    Number(value) + '" min="' + min + '" max="' + max + '" step="' + step + '"></label>';
  const previewTimers = new WeakMap();
  const boostPads = [
    ['back-left','Own corner · left',3072,-4096],['back-right','Own corner · right',-3072,-4096],
    ['mid-left','Midfield · left',3584,0],['mid-right','Midfield · right',-3584,0],
    ['front-left','Opponent corner · left',3072,4096],['front-right','Opponent corner · right',-3072,4096]
  ];
  const boostChoices = boostPads.map(([id,label])=>[id,label]);
  const boostTargets = Object.fromEntries(boostPads.map(([id,,x,y])=>[id,[x,y]]));
  function strategyHtml(data) {
    const kick = strategyKind === 'kick';
    const available = plansFrom(data).filter(plan => Boolean(plan.base) === kick);
    const saved = available.find(item => item.id === strategySlot) || available[0];
    const draft = strategyDrafts.get(saved.id) || saved;
    const plan = {...draft,...(kickoffLayout && kick ? draft.variants?.[kickoffLayout] : null),id:saved.id,name:draft.name};
    const chainOptions = [['none','End sequence'],['pad','Take back boost'],['midboost','Take midfield boost'],
      ...boostChoices,['goal','Cover goal'],['up','Cheat up'],['position','Move to marker']];
    const roles = kick ? ['base','second','third'].slice(0,kickoffSize) : ['lead','support','cover'];
    const cars = kick ? carOrder(kickoffSize,kickoffLayout) : [];
    const roleOrder = kick ? roleCars(cars,plan.taker,plan.coTaker) : [];
    const choices = cars.map((_,n)=>['car'+(n+1),'Car '+(n+1)]);
    const withStored = choice => /^car[123]$/.test(choice) && Number(choice[3]) > cars.length ?
      [...choices,[choice,'Car '+choice[3]+' · 3v3 only']] : choices;
    const card = (role,i) => {
      const first=role==='base', coords=kick&&!first;
      const chain=first?'taker':role;
      const chained=kick && [1,2].some(step=>plan[chain+'Step'+step] && plan[chain+'Step'+step]!=='none');
      const steps=kick ? '<details'+(chained?' open':'')+'><summary>Action sequence</summary>' +
        [1,2].map((step,i)=>{
          const key=chain+'Step'+step;
          return select({...plan,[key]:plan[key] || 'none'},key,i?'Finally':'Then',chainOptions) +
            numeric(plan.id+'-'+key+'X','X',plan[key+'X'] ?? 0,-3500,3500,1,true) +
            numeric(plan.id+'-'+key+'Y','Y',plan[key+'Y'] ?? -2200,-4500,-250,1,true);
        }).join('') + '</details>' : '';
      return '<fieldset class="rlc-qc-group" data-strategy-role="' + role + '" style="border-left:3px solid ' +
        markerColors[kick?roleOrder[i]:i] + '"><legend>' + roleNames[role] +
        (kick?' <span data-strategy-car>· Car '+(roleOrder[i]+1)+'</span>':'') + '</legend>' + select({...plan,cover:plan.cover || 'native'},role,'Action',
          first?kickoff:kick?[...jobs,...boostChoices]:plays.filter(([id])=>id!=='position')) +
        (coords ? numeric(plan.id+'-'+role+'X','X',plan[role+'X'] ?? 0,-3500,3500,1,true) +
          numeric(plan.id+'-'+role+'Y','Y',plan[role+'Y'] ?? -2600,-4500,-250,1,true) : '') + steps + '</fieldset>';
    };
    return '<section class="card rlc-strategy" tabindex="0" aria-label="Strategies"><div class="card-h">Strategies</div><div class="card-b">' +
      '<div class="rlc-strategy-head"><div class="ptabs" aria-label="Strategy type">' +
      [['kick','Kickoff'],['play','Play style']].map(([value,label]) =>
        '<button type="button" class="ptab ' + (value===strategyKind?'active':'') + '" data-rlc-strategy-kind="' + value + '">' + label + '</button>').join('') +
      '</div><div class="rlc-strategy-library"><label for="rlc-strategy-library">Plan</label><select id="rlc-strategy-library" data-rlc-strategy-library>' +
      available.map(item=>'<option value="'+item.id+'"'+(item.id===plan.id?' selected':'')+'>'+esc(item.name)+'</option>').join('') +
      '</select><button class="btn ghost" type="button" data-rlc-strategy-new>New plan</button>' +
      '<button class="btn ghost" type="button" data-rlc-strategy-import>Import plan</button></div></div>' +
      '<form id="rlc-strategy-form" data-plan="' + plan.id + '"><div class="' + (kick?'rlc-strategy-layout':'rlc-strategy-controls') + '">' +
      (kick ? '<div><div class="rlc-field-tools"><h3>Kickoff preview</h3>' +
      '<button type="button" class="btn ghost" data-rlc-preview>Play preview</button></div><div class="rlc-field-setup">' +
      '<div class="ptabs" aria-label="Team size">'+[1,2,3].map(n=>'<button type="button" class="ptab '+(n===kickoffSize?'active':'')+'" data-rlc-size="'+n+'">'+n+'v'+n+'</button>').join('')+'</div>' +
      '<label class="rlc-qc-slot"><span>Starting formation</span><select data-rlc-layout><option value="">All formations · default</option>' +
      layouts(kickoffSize).map(key=>'<option value="'+key+'"'+(key===kickoffLayout?' selected':'')+'>'+[...key].map(i=>spawnNames[i]).join(' / ')+(draft.variants?.[key]?' •':'')+'</option>').join('')+
      '</select></label>' +
      (kickoffSize>1 ? select({...plan,taker:/^car[123]$/.test(plan.taker) ? plan.taker :
        'car'+(1+takerIndex(cars,plan.taker))},'taker','Kickoff taker',withStored(plan.taker)) +
        select({...plan,coTaker:plan.coTaker || 'none'},'coTaker','Second kickoff taker',
          [['none','None'],...withStored(plan.coTaker)]) : '') +
      '</div><p class="rlc-qc-hint" data-rlc-double-hint hidden>The second taker drives for the ball with a speed flip.</p>' +
      '<button class="rlc-field" type="button" aria-label="Drag a destination marker or click to place the selected role">' + fieldInk +
      '<svg class="rlc-field-markers" viewBox="0 0 400 500" preserveAspectRatio="none" aria-hidden="true"></svg></button>' +
      '<div class="rlc-route-key"><span><i></i>Car route</span><span><i class="rlc-ball-key"></i>Expected ball route</span></div></div>' : '') +
      '<div class="rlc-strategy-controls"><h3>' + (kick?'Kickoff roles':'Team behavior') + '</h3>' +
      '<label class="rlc-qc-slot"><span>Name</span><input maxlength="24" required name="' + plan.id + '-name" value="' + esc(plan.name) + '"></label>' +
      (kick ? roles.map(card).join('') +
        (roles.length>1 ? '<div class="ptabs" aria-label="Destination to edit">' + roles.slice(1).map(role=>
          '<button type="button" class="ptab" data-rlc-map-role="' + role + '">Move ' + roleNames[role].toLowerCase() + '</button>').join('') +
          '</div><p class="rlc-qc-hint">Drag a destination on the field or select a role and click.</p>' : '') +
        '<details open><summary>50/50 and follow-up</summary>' +
        select({...plan,contact:plan.contact==='mawkzy'?'sideflip':plan.contact || 'normal'},'contact','Ball contact',[
          ['normal','Normal 50/50'],['hood50','Mawkzy 50/50 + wavedash'],['sideflip','Side-flip 50/50'],['fake50','Approach, then fake']]) +
        select({...plan,exit:plan.exit || 'recover'},'exit','Taker after the challenge',[
          ['recover','Recover into rotation'],['midboost','Midfield boost · choose side'],...boostChoices]) +
        '<div data-rlc-mid-side>' + select({...plan,midSide:plan.midSide || 'auto'},'midSide','Midfield boost side',[
          ['auto','Nearest to taker start'],['left','Left'],['right','Right']]) + '</div>' +
        (roles.length>1 ? '<div data-rlc-kick-followup>'+select({...plan,followup:plan.followup || 'normal'},'followup','Second car after contact',[
          ['normal','Follow role'],['receive','Receive the ball'],['returnPass','Receive and pass to taker']]) +
          '<p class="rlc-qc-hint">The second car’s action sequence takes priority over its automatic follow-up.</p></div>' : '') + '</details>' +
        '<details><summary>Advanced kickoff timing</summary>' + numeric(plan.id+'-delay','Delay (s)',plan.delay ?? .45,.15,.85,.05) +
        numeric(plan.id+'-cheat_y','Cheat depth',plan.cheat_y ?? 1600,650,2800) +
        numeric(plan.id+'-fakeDistance','Fake turn distance',plan.fakeDistance ?? 1150,750,1600,1) + '</details>' :
        select({...plan,style:plan.style || 'custom'},'style','Play style',stylesList) +
        '<div data-style-roles>'+roles.map(card).join('')+'</div><p class="rlc-qc-hint">The style stays active until you call another style or Default play style.</p>') +
      '</div></div><div class="rlc-strategy-actions"><div class="rlc-qc-footer"><button type="submit" class="btn primary">Save plan</button>' +
      '<button type="button" class="btn ghost" data-rlc-strategy-discard>Discard changes</button>' +
      '<button type="button" class="btn ghost" data-rlc-strategy-export>Export plan</button>' +
      (kick && kickoffLayout ? '<button type="button" class="btn ghost" data-rlc-inherit>Use default formation plan</button>' : '')+
      (/^(kick|play)-/.test(plan.id)?'<button type="button" class="btn ghost" data-rlc-strategy-delete>Delete strategy</button>':'') +
      (!kick ? '<button type="button" class="btn ghost" data-rlc-active-style>' +
        (data.activeStyle===plan.id?'Deactivate play style':'Use as team style')+'</button>' : '')+
      '<span role="status"></span></div><span class="rlc-qc-hint">' +
      (kick?'Bind plans in Quick Chat and call them during the countdown.':'Bind styles in Quick Chat')+'</span></div></form></div></section>';
  }
  function readStrategy(form) {
    const id=form.dataset.plan;
    const updated=Object.fromEntries([...new FormData(form)].map(([field,value])=>[
      field.slice(id.length+1),form.elements.namedItem(field).type==='number'?Number(value):value
    ]));
    const previous=strategyDrafts.get(id) || plansFrom(get()).find(p=>p.id===id);
    const {name,...settings}=updated;
    return kickoffLayout && id.startsWith('kick') ?
      {...previous,id,name,variants:{...previous?.variants,[kickoffLayout]:settings}} :
      {...previous,...updated,id};
  }
  function paintStrategy(form, animate=false) {
    const id=form.dataset.plan, value=name=>form.elements.namedItem(id+'-'+name)?.value;
    if (!id.startsWith('kick')) {
      form.querySelector('[data-style-roles]').hidden=value('style')!=='custom';
      return;
    }
    const numbered = carOrder(kickoffSize,kickoffLayout);
    const primary = value('taker');
    const secondary = form.elements.namedItem(id+'-coTaker');
    if (secondary) {
      const first = /^car[123]$/.test(primary) ? primary : 'car'+(1+takerIndex(numbered,primary));
      if (secondary.value === first) secondary.value = 'none';
      for (const option of secondary.options) option.disabled = option.value === first;
    }
    const double = secondTakerIndex(numbered,primary,secondary?.value) >= 0;
    const assigned = roleCars(numbered,primary,secondary?.value);
    const starts = assigned.map(i=>spawns[numbered[i]]);
    const roles = ['base','second','third'].slice(0,starts.length);
    if (!roles.includes(mapRole) && !form.elements.namedItem(id+'-'+mapRole) || mapRole==='base') mapRole=roles[1];
    for (const [i,role] of roles.entries()) {
      const card=form.querySelector('[data-strategy-role="'+role+'"]');
      if (!card) continue;
      card.hidden = double && role==='second';
      card.style.borderLeftColor=markerColors[assigned[i]];
      card.style.setProperty('--car-color',markerColors[assigned[i]]);
      card.querySelector('[data-strategy-car]').textContent='· Car '+(assigned[i]+1);
    }
    const followup = form.querySelector('[data-rlc-kick-followup]');
    if (followup) followup.hidden = double;
    const secondMarker = form.querySelector('[data-rlc-map-role="second"]');
    if (secondMarker) secondMarker.hidden = double;
    form.querySelector('[data-rlc-double-hint]').hidden = !double;
    if (double && (mapRole==='second' || mapRole?.startsWith('secondStep'))) mapRole=roles[2];
    const project=([x,y])=>[200-x*.0415,250-y*.0437];
    const svg=form.querySelector('.rlc-field-markers');
    clearTimeout(previewTimers.get(form));
    previewTimers.delete(form);
    const button=form.querySelector('[data-rlc-preview]');
    button.textContent=animate?'Stop preview':'Play preview';
    const tactic=value('base'), contactMode=value('contact');
    const sideFlip=['sideflip','mawkzy'].includes(contactMode);
    const fake=contactMode==='fake50' && starts.length>1;
    const after=double ? 'normal' : value('followup');
    const side=Math.sign(starts[0][0])||1;
    const supportSide=Math.sign(starts[1]?.[0])||side;
    const wallSide=-side;
    const boostSide=value('midSide')==='left'?1:value('midSide')==='right'?-1:side;
    const exit=value('exit');
    form.querySelector('[data-rlc-mid-side]').hidden=exit!=='midboost';
    const boostSpot=exit==='midboost'?[boostSide*3584,0]:boostTargets[exit];
    const reception=[supportSide*330,-1850];
    const ballTargets={
      speedflip:[[0,2200]],cheat:[[0,1800]],fake:[[0,-1650],[supportSide*750,-2350]],
      delay:[[0,-400],[side*600,1400]],spanish:[[side*1120,-350],[side*2460,-1150]],
      wall:[[wallSide*1750,680],[wallSide*4000,1440],[wallSide*2290,2580]]
    };
    const contact=tactic==='delay'?(Number(value('delay'))||0)+.78:tactic==='fake'?.72:.78;
    const ballRoute=double && (fake || tactic==='fake') ? ballTargets.speedflip :
      fake?[reception]:sideFlip?[[side*540,1600]]:contactMode==='hood50'?[[0,280]]:ballTargets[tactic]||ballTargets.speedflip;
    const ballPath=[[0,0],...ballRoute,...(after==='returnPass' && starts.length>1 && boostSpot?[boostSpot]:[])].map(project);
    const pathFor=points=>points.map(([x,y],j)=>(j?'L':'M')+x+' '+y).join(' ');
    const motionTag=(path,delay,duration)=>'<animateMotion begin="indefinite" data-delay="'+delay+
      '" dur="'+duration+'s" fill="freeze" path="'+path+'"/>';
    const arrow=(points,color)=>{
      const [x,y]=points.at(-1), [px,py]=points.at(-2);
      const angle=Math.atan2(y-py,x-px);
      return '<path d="M'+(x-Math.cos(angle-.55)*10)+' '+(y-Math.sin(angle-.55)*10)+' L'+x+' '+y+
        ' L'+(x-Math.cos(angle+.55)*10)+' '+(y-Math.sin(angle+.55)*10)+'" stroke="'+color+'" stroke-width="2" fill="none"/>';
    };
    let lastMotion = Math.max(contact + .9, 1.7);
    svg.innerHTML = starts.map((start,i)=>{
      const role=roles[i], coTaker=double && i===1, action=coTaker?'speedflip':value(role), side=Math.sign(start[0])||1;
      const targets={speedflip:[0,0],cheat:[0,0],fake:[side*850,-2700],delay:[0,0],
        spanish:[side*2550,-700],wall:[-side*3550,250],up:[start[0]*.15,-Number(value('cheat_y'))],
        pad:[side*3072,-4096],goal:[0,-4100],...boostTargets};
      const endpoint=action==='position'?[Number(value(role+'X'))||0,Number(value(role+'Y'))||0]:targets[action]||start;
      let route=['wall','spanish'].includes(action)?[[(action==='wall'?-side:side)*360,-300],[0,0],endpoint]:[endpoint];
      if (i===0 && fake) {
        const length=Math.hypot(...start)||1, distance=Number(value('fakeDistance'))||1150;
        route=[[start[0]*distance/length,start[1]*distance/length]];
      } else if (i===0 && sideFlip) {
        route=[[side*135,-320],[0,0]];
      } else if (i===0 && contactMode==='hood50') {
        route=[[0,-150]];
      }
      if (i===0 && boostSpot) route.push(boostSpot);
      const chain=i===0?'taker':role;
      const chained=coTaker ? [] : [chain+'Step1',chain+'Step2'].filter(key=>value(key) && value(key)!=='none');
      if (i===1 && !chained.length && ['receive','returnPass'].includes(after)) route.push(reception);
      const markers=i===0||coTaker?[]:[[role,endpoint]];
      for (const key of chained) {
        const step=value(key);
        const point=step==='position'?[Number(value(key+'X'))||0,Number(value(key+'Y'))||0] :
          step==='midboost'?[Math.sign(start[0] || 1)*3584,0]:targets[step];
        route.push(point);
        if (step==='position') markers.push([key,point]);
      }
      const points=[start,...route].map(project);
      const path=pathFor(points);
      const [x,y]=points.at(-1),[sx,sy]=points[0],color=markerColors[assigned[i]];
      const delay=action==='delay'?Number(value('delay'))||0:0;
      const duration=chained.length ? 1.25 + .65*chained.length : points.length>2?1.7:1.05;
      lastMotion = Math.max(lastMotion,delay+duration);
      const number='<text x="0" y="4" fill="#122534" text-anchor="middle">'+(assigned[i]+1)+'</text>';
      const pawn='<circle r="9" fill="'+color+'" stroke="#132e3d" stroke-width="2"/>'+number;
      // Keep origin and destination legible while the moving pawn is in flight.
      const moving=animate?'<g transform="translate('+sx+' '+sy+')"><g>'+pawn+
        motionTag(pathFor(points.map(([a,b])=>[a-sx,b-sy])),delay,duration)+'</g></g>':
        '<g transform="translate('+sx+' '+sy+')">'+pawn+'</g>';
      return '<path d="'+path+'" stroke="'+color+'" stroke-opacity=".72" stroke-width="2" stroke-dasharray="6 4" fill="none"/>' +
        arrow(points,color) +
        '<circle cx="'+x+'" cy="'+y+'" r="7" fill="#172d3a" stroke="'+color+'" stroke-width="2"/>' +
        markers.map(([key,point])=>{
          const [mx,my]=project(point);
          return '<circle data-role-marker="'+key+'" cx="'+mx+'" cy="'+my+'" r="'+(key===mapRole?10:7)+'" fill="#172d3a" stroke="'+color+'" stroke-width="2"/>';
        }).join('')+moving;
    }).join('')+'<path d="'+pathFor(ballPath)+'" stroke="#ffe293" stroke-width="2.6" fill="none"/>'+arrow(ballPath,'#ffe293')+
      '<g transform="translate(200 250)"><g><circle r="8" fill="#fff1bc" stroke="#593c17" stroke-width="2"/>'+
      '<path d="M-3 -1 L0 -3 L3 -1 L2 2 L-2 2 Z" fill="#674b29"/>'+
      (animate?motionTag(pathFor(ballPath.map(([x,y])=>[x-200,y-250])),contact,.9):'')+'</g></g>';
    for (const motion of svg.querySelectorAll('animateMotion')) motion.beginElementAt(Number(motion.dataset.delay));
    if (animate) previewTimers.set(form,setTimeout(()=>{
      if (form.isConnected) paintStrategy(form);
    },Math.ceil((lastMotion+.22)*1000)));
    for (const button of form.querySelectorAll('[data-rlc-map-role]')) {
      const selected=button.dataset.rlcMapRole===mapRole;
      button.classList.toggle('active',selected);
      button.setAttribute('aria-pressed',String(selected));
    }
  }
  function moveMarker(form, field, event) {
    if (!mapRole || !form.elements.namedItem(form.dataset.plan+'-'+mapRole)) return;
    const rect=field.getBoundingClientRect(), id=form.dataset.plan;
    const coords=[Math.round((200-(event.clientX-rect.left)*400/rect.width)/.0415),
      Math.round((250-(event.clientY-rect.top)*500/rect.height)/.0437)];
    form.elements.namedItem(id+'-'+mapRole).value='position';
    for (const [i,axis] of ['X','Y'].entries()) {
      const input=form.elements.namedItem(id+'-'+mapRole+axis);
      input.value=Math.max(Number(input.min),Math.min(Number(input.max),coords[i]));
    }
    strategyDrafts.set(id,readStrategy(form));
    paintStrategy(form);
  }
  const originalTop = topbarHtml;
  const originalTab = tabInnerHtml;
  topbarHtml = function quickChatTop(...args) {
    return originalTop.apply(this, args).replace(/<button\b[^>]*\bdata-tab=["'](?:inbox|agency)["']/,
      match => '<button type="button" class="' + (tab === 'rlc-quick-chat' ? 'active' : '') +
        '" data-action="tab" data-tab="rlc-quick-chat">Quick Chat</button>' +
        '<button type="button" class="' + (tab === 'rlc-strategies' ? 'active' : '') +
        '" data-action="tab" data-tab="rlc-strategies">Strategies</button>' + match);
  };
  topbarHtml.rlcQuickChat = true;
  tabInnerHtml = function quickChatTab(...args) {
    if (tab === 'rlc-strategies') {
      queueMicrotask(() => {
        const form=document.getElementById('rlc-strategy-form');
        if (!form) return;
        const panel=form.closest('.rlc-strategy');
        panel.style.setProperty('--rlc-strategy-height',
          Math.max(160,window.innerHeight-panel.getBoundingClientRect().top-18)+'px');
        paintStrategy(form);
      });
      return strategyHtml(get());
    }
    if (tab !== 'rlc-quick-chat') return originalTab.apply(this, args);
    const data = get();
    const arrows = ['↑', '←', '→', '↓'];
    const names = directions;
    const plans = plansFrom(data);
    const optionsHtml = (options, selected) => options.map(([id,label]) => '<option value="' + id + '"' +
      (id===selected?' selected':'')+'>'+label+'</option>').join('');
    const strategyOptions = [...plans.filter(plan=>!plan.base).map(plan=>[plan.id,esc(plan.name)]),
      ['play-reset','Default play style']];
    const groups = catalog.map((category,group)=>{
      const bindingRows=arrows.map((arrow,i)=>{
        const slot=group*4+i;
        const options=[...category.options,...plans.filter(p=>group===1&&p.base).map(p=>[p.id,esc(p.name)])];
        const chosen=options.some(([id])=>id===data.bindings?.[slot])?data.bindings[slot]:category.options[i][0];
        return '<label class="rlc-qc-slot"><kbd class="rlc-qc-key" aria-hidden="true">'+arrow+
          '</kbd><select name="slot'+slot+'" aria-label="'+category.name+' · '+names[i]+'">'+optionsHtml(options,chosen)+'</select></label>';
      }).join('');
      const strategiesRows=arrows.map((arrow,i)=>'<label class="rlc-qc-slot"><kbd class="rlc-qc-key" aria-hidden="true">'+arrow+
        '</kbd><select name="strategy'+i+'" aria-label="Strategies · '+names[i]+'">'+
        optionsHtml(strategyOptions,data.strategyBindings?.[i] ?? (i===3?'play-reset':'play'+(i+1)))+'</select></label>').join('');
      const modes=group!==1 ? '' : '<div class="ptabs" aria-label="D-pad down mode">'+
        ['kickoff','strategies'].map(mode=>'<button type="button" class="ptab '+(kickoffConfig===mode?'active':'')+
          '" data-qc-kick-mode="'+mode+'" aria-pressed="'+(kickoffConfig===mode)+'">'+(mode==='kickoff'?'Kickoff':'Strategies')+'</button>').join('')+
        '</div>';
      const rows=group!==1 ? bindingRows : '<div data-qc-kick-panel="kickoff"'+(kickoffConfig==='kickoff'?'':' hidden')+'>'+bindingRows+'</div>'+
        '<div data-qc-kick-panel="strategies"'+(kickoffConfig==='strategies'?'':' hidden')+'>'+strategiesRows+'</div>';
      return '<fieldset class="rlc-qc-group"><legend><kbd class="rlc-qc-key">'+category.opener+'</kbd>'+
        (group===1?'Kickoff / Strategies':category.name)+'</legend><div class="rlc-qc-options"><label><input type="checkbox" name="group'+group+'"'+
        ((data.groups?.[group] ?? true)?' checked':'')+'> Enable this category</label>'+modes+'</div>'+rows+'</fieldset>';
    }).join('');
    const toolbar = '<div class="ptabs"><button type="button" class="ptab' + (controls ? '' : ' active') +
      '" data-rlc-qc-tab="messages" aria-pressed="' + !controls + '">Messages</button>' +
      '<button type="button" class="ptab' + (controls ? ' active' : '') +
      '" data-rlc-qc-tab="controls" aria-pressed="' + controls + '">Key bindings</button></div>';
    if (controls) {
      const keys = Array.isArray(data.keys) ? data.keys : defaultKeys;
      return '<section class="card rlc-qc"><div class="card-h">Quick Chat</div><div class="card-b">' + toolbar +
        '<form id="rlc-quick-chat-controls"><p class="rlc-qc-hint">Use the same four inputs to open a category and select a message. Assigned keys take precedence during a local match.</p>' +
        '<div class="rlc-qc-grid">' + controlHtml(keys,'Keyboard',0,keyboard) + controlHtml(keys,'Controller',4,controller) +
        '</div><div class="rlc-qc-footer"><button class="btn primary" type="submit">Save key bindings</button>' +
        '<button class="btn ghost" type="reset">Restore defaults</button><span role="status"></span></div></form></div></section>';
    }
    return '<section class="card rlc-qc"><div class="card-h">Quick Chat</div><div class="card-b">' +
      toolbar + '<form id="rlc-quick-chat-form"><div class="rlc-qc-toolbar"><div class="rlc-qc-switches">' +
      '<label><input name="enabled" type="checkbox"' + (data.coordinationEnabled !== false ? ' checked' : '') + '> Enable team coordination</label>' +
      '<label><input name="botCalls" type="checkbox"' + (data.botCalls !== false ? ' checked' : '') +
      '> Bot callouts</label></div></div>' + '<div class="rlc-qc-grid">' + groups + '</div>' +
      '<p class="rlc-qc-hint">See Key bindings to assign inputs to these slots. Kick-off calls are available before the first touch.</p>' +
      '<div class="rlc-qc-footer"><button class="btn primary" type="submit">Save settings</button>' +
      '<span role="status"></span></div></form></div></section>';
  };
  async function save(form, settings) {
    const status = form.querySelector('[role="status"]');
    let persisted = false;
    try {
      localStorage.setItem(key, JSON.stringify(settings));
      persisted = true;
    } catch {}
    try {
      const result = await window.hub.setDayNote({ day: 'rlc-quick-chat/v1', text: JSON.stringify(settings) });
      if (result?.ok === false) throw new Error('Quick Chat settings rejected');
      if (status) status.textContent = persisted ? 'Saved' : 'Applied for this session';
    } catch {
      if (status) status.textContent = persisted ? 'Saved for next launch' : 'Could not save settings';
    }
  }
  document.addEventListener('input', event => {
    const form = event.target.form;
    if (form?.id !== 'rlc-strategy-form' || !event.target.name) return;
    paintStrategy(form);
    strategyDrafts.set(form.dataset.plan,readStrategy(form));
  });
  document.addEventListener('click', event => {
    const modeButton=event.target.closest?.('[data-qc-kick-mode]');
    if (modeButton?.dataset?.qcKickMode) {
      kickoffConfig=modeButton.dataset.qcKickMode;
      const group=modeButton.closest('fieldset');
      for (const button of group.querySelectorAll('[data-qc-kick-mode]')) {
        const selected=button.dataset.qcKickMode===kickoffConfig;
        button.classList.toggle('active',selected);
        button.setAttribute('aria-pressed',String(selected));
      }
      for (const pane of group.querySelectorAll('[data-qc-kick-panel]')) pane.hidden=pane.dataset.qcKickPanel!==kickoffConfig;
      return;
    }
    const selector=event.target.closest?.('.rlc-strategy button');
    if (selector?.closest?.('.rlc-strategy')) {
      const {rlcStrategyKind,rlcMapRole,rlcSize}=selector.dataset;
      const form=selector.closest('form');
      if (rlcMapRole) { mapRole=rlcMapRole; paintStrategy(form); return; }
      if (selector.hasAttribute('data-rlc-strategy-import') || selector.hasAttribute('data-rlc-strategy-export')) {
        const importing=selector.hasAttribute('data-rlc-strategy-import');
        const status=document.querySelector('#rlc-strategy-form [role="status"]');
        const call={day:importing?'rlc-strategy-import/v1':'rlc-strategy-export/v1',
          text:importing?'':JSON.stringify(readStrategy(form))};
        void window.hub.setDayNote(call).then(async reply=>{
          const result=reply?.transfer || reply;
          if (result?.cancelled) return;
          if (!result?.ok) throw Error(result?.error || 'Strategy transfer failed.');
          if (!importing) { if (status) status.textContent='Exported to '+result.file; return; }
          const settings=get();
          strategySlot=result.plan.id;
          strategyKind=strategySlot.startsWith('kick')?'kick':'play';
          kickoffLayout='';
          await save(document.getElementById('rlc-strategy-form'),{...settings,strategies:[...plansFrom(settings),result.plan]});
          render();
          const message=document.querySelector('#rlc-strategy-form [role="status"]');
          if (message) message.textContent='Imported '+result.plan.name;
        }).catch(error=>{ if (status) status.textContent=error.message; });
        return;
      }
      if (selector.hasAttribute('data-rlc-active-style')) {
        const settings=get(), id=form.dataset.plan;
        const updated=readStrategy(form);
        strategyDrafts.delete(id);
        const activeStyle=settings.activeStyle===id?'':id;
        void save(form,{...settings,activeStyle,strategies:plansFrom(settings).map(p=>p.id===id?updated:p)});
        selector.textContent=activeStyle?'Deactivate play style':'Use as team style';
        return;
      }
      if (selector.hasAttribute('data-rlc-preview')) { paintStrategy(form,!previewTimers.has(form)); return; }
      if (selector.matches('.rlc-field')) return;
      if (selector.hasAttribute('data-rlc-strategy-new')) {
        const settings=get(), saved=plansFrom(settings);
        if (saved.length>=32) return;
        const id=strategyKind+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
        const plan=strategyKind==='kick'?{id,name:'New kickoff',base:'speedflip',second:'up',third:'goal'}:{id,name:'New play style',style:'balanced'};
        strategySlot=id; kickoffLayout='';
        localStorage.setItem(key,JSON.stringify({...settings,strategies:[...saved,plan]}));
        render(); return;
      }
      if (selector.hasAttribute('data-rlc-strategy-delete')) {
        const settings=get(), id=form.dataset.plan;
        if (!window.confirm('Delete this strategy?')) return;
        strategyDrafts.delete(id);
        void save(form,{...settings,activeStyle:settings.activeStyle===id?'':settings.activeStyle,
          strategies:plansFrom(settings).filter(p=>p.id!==id)});
        strategySlot=''; kickoffLayout=''; render(); return;
      }
      if (selector.hasAttribute('data-rlc-inherit')) {
        const id=form.dataset.plan, plan={...(strategyDrafts.get(id)||plansFrom(get()).find(p=>p.id===id))};
        plan.variants={...plan.variants}; delete plan.variants[kickoffLayout];
        strategyDrafts.set(id,plan); kickoffLayout=''; render(); return;
      }
      if (selector.hasAttribute('data-rlc-strategy-discard')) strategyDrafts.delete(form.dataset.plan);
      else if (rlcStrategyKind) { strategyKind=rlcStrategyKind; strategySlot=''; kickoffLayout=''; }
      else if (rlcSize) { kickoffSize=Number(rlcSize); kickoffLayout=''; }
      else return;
      render(); return;
    }
    const button = event.target.closest?.('[data-rlc-qc-tab]');
    if (!button) return;
    controls = button.dataset.rlcQcTab === 'controls';
    render();
    document.querySelector('[data-rlc-qc-tab="' + button.dataset.rlcQcTab + '"]')?.focus();
  });
  document.addEventListener('keydown', event => {
    const field=event.target;
    if (!field.matches?.('.rlc-field') || !mapRole || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    const form=field.closest('form'), id=form.dataset.plan;
    const action=form.elements.namedItem(id+'-'+mapRole);
    if (!action) return;
    event.preventDefault();
    action.value='position';
    const axis=event.key==='ArrowLeft'||event.key==='ArrowRight'?'X':'Y';
    const input=form.elements.namedItem(id+'-'+mapRole+axis);
    const step=['ArrowLeft','ArrowUp'].includes(event.key)?100:-100;
    input.value=Math.max(Number(input.min),Math.min(Number(input.max),Number(input.value)+step));
    strategyDrafts.set(id,readStrategy(form));
    paintStrategy(form);
  });
  document.addEventListener('pointerdown', event => {
    const field=event.target.closest?.('.rlc-field');
    if (!field || event.button!==0) return;
    const form=field.closest('form');
    const marker=event.target.dataset?.roleMarker;
    if (marker) mapRole=marker;
    if (!mapRole) return;
    drag={field,form,id:event.pointerId};
    field.setPointerCapture(event.pointerId);
    moveMarker(form,field,event);
  });
  document.addEventListener('pointermove',event=>{
    if (drag?.id===event.pointerId) moveMarker(drag.form,drag.field,event);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    document.addEventListener(type,event=>{if(drag?.id===event.pointerId) drag=undefined;});
  document.addEventListener('reset', event => {
    const form = event.target;
    if (form?.id !== 'rlc-quick-chat-controls') return;
    event.preventDefault();
    defaultKeys.forEach((value, i) => { form.elements.namedItem('key' + i).value = value; });
    void save(form, { ...get(), keys:[...defaultKeys] });
  });
  document.addEventListener('change', event => {
    const input = event.target;
    if (input?.hasAttribute?.('data-rlc-strategy-library')) { strategySlot=input.value; kickoffLayout=''; render(); return; }
    if (input?.hasAttribute?.('data-rlc-layout')) { kickoffLayout=input.value; render(); return; }
    if (input?.name === 'enabled' && input.form?.id === 'rlc-quick-chat-form')
      void save(input.form, { ...get(), coordinationEnabled: input.checked });
  });
  document.addEventListener('submit', event => {
    if (event.target?.id === 'rlc-strategy-form') {
      event.preventDefault();
      const form=event.target, id=form.dataset.plan, settings=get(), updated=readStrategy(form);
      strategyDrafts.delete(id);
      void save(form,{...settings,strategies:plansFrom(settings).map(plan=>plan.id===id?updated:plan)});
      const selected=form.closest('.rlc-strategy')?.querySelector('[data-rlc-strategy-library] option[value="'+id+'"]');
      if (selected) selected.textContent=updated.name;
      return;
    }
    if (event.target?.id === 'rlc-quick-chat-controls') {
      event.preventDefault();
      const form = event.target, values = new FormData(form);
      const keys = defaultKeys.map((_, i) => values.get('key' + i));
      const assigned = keys.filter(Boolean);
      if (new Set(assigned).size !== assigned.length) {
        form.querySelector('[role="status"]').textContent = 'Assign each key to only one direction.';
        return;
      }
      void save(form, { ...get(), keys });
      return;
    }
    if (event.target?.id !== 'rlc-quick-chat-form') return;
    event.preventDefault();
    const form = event.target, values = new FormData(form);
    const settings = { ...get(), coordinationEnabled: values.has('enabled'), botCalls: values.has('botCalls'),
      groups: catalog.map((_,i)=>values.has('group'+i)),
      bindings: Array.from({ length: catalog.length*4 }, (_, i) => values.get('slot' + i)),
      strategyBindings: Array.from({ length:4 },(_,i)=>values.get('strategy'+i)) };
    void save(form,settings);
  });
  document.__rlcQuickChatUi = true;
}

module.exports = { quickChatCatalog, installQuickChat, installQuickChatUi };

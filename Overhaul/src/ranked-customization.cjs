'use strict';

function rankedCommunityData(creators = []) {
  const observedOn = '2026-12-06';
  const profiles = [
    { name:'Musty', role:'creator', mmr:[1158,1878,1300], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/steam/76561198372811861/mmr?playlist=11' },
    { name:'SunlessKhan', role:'creator', mmr:[800,1419,1455], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/steam/76561198985794684' },
    { name:'Rizzo', role:'creator', mmr:[1101,1693,1507], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/steam/76561198044109673/overview' },
    { name:'Squishy', role:'creator', mmr:[1325,2038,2017], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/steam/76561198286759507/overview' },
    { name:'Kronovi', role:'creator', mmr:[806,1432,1531], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/steam/76561198217503809/overview' },
    { name:'JamaicanCoconut', role:'creator', mmr:[1267,2015,1820], observedOn,
      source:'https://rocketleague.tracker.network/rocket-league/profile/psn/JamaicanCoconut' },
    { name:'Retals', role:'creator', level:1.16 },
    { name:'MelOnGuyz', role:'player', rating:54, mmr:[806,1096,896], observedOn:'2026-12-11',
      source:'https://rocketleague.tracker.network/rocket-league/profile/epic/Mel0nGuyz/overview' },
    { name:'TenacityTV', role:'creator', mmr:[1079,1865,1603], observedOn:'2026-12-07',
      source:'https://rocketleague.tracker.network/rocket-league/profile/epic/tenacitytv/mmr?playlist=11',
      performance:[
        {games:72,goals:5.29,shots:9.88,assists:null,saves:3.35,accuracy:53.6},
        {games:1957,goals:1.26,shots:3.53,assists:0.73,saves:1.80,accuracy:35.7},
        {games:1035,goals:0.68,shots:2.20,assists:0.50,saves:1.22,accuracy:31.1}
      ] },
    { name:'Ferra', role:'coach', mmr:[null,2000,null], observedOn:'2019-05',
      source:'https://www.reddit.com/r/RocketLeagueEsports/comments/bo4vt6/' },
    { name:'Kassio', role:'coach', mmr:[null,1969,null], observedOn:'2019-05',
      source:'https://www.reddit.com/r/RocketLeagueEsports/comments/bo4vt6/' },
    { name:'Lethamyr', role:'creator', level:1.04 }, { name:'SpookLuke', role:'creator', level:.91 },
    { name:'Wayton Pilkin', role:'creator', level:.91 }, { name:'Rocket Sledge', role:'creator', level:.76 },
    { name:'Thanovic', role:'creator', level:.95 }, { name:'Kevpert', role:'creator', level:.88 },
    { name:'Feer', role:'creator', level:.91 }, { name:'JohnnyBoi_i', role:'creator', level:.86 }
  ];
  const key = name => String(name || '').toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^mel0nguyz$/,'melonguyz');
  const known = new Set([...profiles.map(profile => key(profile.name)), 'amustycow', 'spookyluke']);
  for (const creator of creators) {
    const name = key(creator.name);
    if (!name || known.has(name)) continue;
    profiles.push({ name:creator.name, role:'creator' });
    known.add(name);
  }
  return profiles;
}

function installTenacityCreator(engine) {
  const creators = engine?.creatorList?.();
  if (!Array.isArray(creators)) return;
  const key=name=>String(name || '').toLowerCase().replace(/0/g,'o').replace(/[^a-z0-9]/g,'');
  const profiles=[
    {name:'TenacityTV',handle:'tenacitytv',followers:508000,youtube:'TenacityTv',
      line:'Rocket League challenges and ranked sessions.',
      posts:['Hazo called that a clean rotation. I counted three cuts in one game.',
        'That series was over the second they stopped trusting second man. Watch the replay.',
        'Hazo, if you want every touch, queue ones.',
        'A reverse sweep does not make the first three games any less ugly.',
        'Hazo blamed the kickoff. The back post was open for the entire replay.',
        'Somebody tell that back line that grabbing corner boost is not defending.',
        'I watched the whole series. Most of the goals started with the same bad challenge.',
        'Hazo finally left the ball for his teammate. Look what happened: an actual passing play.']},
    {name:'Retals',handle:'retals',followers:349000,youtube:'retals',
      line:'Rocket League creator and former RLCS pro.',
      posts:['Watching the Open today. The midfield battles have been great.','Back in ranked. Going to work on those first touches.','A good challenge starts before anyone jumps.']},
  ];
  for (let i=creators.length-1;i>=0;i--)
    if ([creators[i].name,creators[i].handle].some(name=>key(name)==='melonguyz')) creators.splice(i,1);
  let next=Math.max(0,...creators.map(c=>Number(c.id)||0))+1;
  for (const profile of profiles) {
    const found=creators.find(c=>[c.name,c.handle].some(name=>key(name)===key(profile.name)));
    if (found) {
      if (profile.handle==='tenacitytv' || !found.posts?.length) found.posts=profile.posts;
    } else creators.push({id:next++,kind:'creator',region:'na',...profile});
  }
  if (!engine.makeCustomPlayer || engine.generateLeague?.rlcMelonPlayer) return;
  const addPlayer=state=>{
    if (!Array.isArray(state?.players) || state.rlcMelonRatingVersion===2) return;
    state.rlcMelonPlayer=true;
    const mmr=[806,1096,896];
    let player=state.players.find(player=>key(player.name)==='melonguyz');
    if (!player) {
      if (!Number.isSafeInteger(state.nextId)) return;
      const id=Math.max(state.nextId,...state.players.map(player=>player.id+1));
      state.nextId=id+1;
      player=engine.makeCustomPlayer({name:'MelOnGuyz',rating:54},{id,teamId:-1});
      player.contractSeasons=0;
      state.players.push(player);
    }
    if (player.custom && player.rating===62) {
      player.rating=player.ratingExact=54;
      delete player.rlcAttributes;
    }
    player.rlcWorldMmr ??= mmr;
    state.rlcMelonRatingVersion=2;
  };
  for (const method of ['generateLeague','migrateState']) {
    const native=engine[method];
    if (!native) continue;
    engine[method]=Object.assign(function(...args) {
      const result=native.apply(this,args);
      addPlayer(method==='generateLeague' ? result : result?.players ? result : args[0]);
      return result;
    },native,{rlcMelonPlayer:true});
  }
}

function installTenacityVisuals(avatar,bannerAsset,handle='tenacitytv') {
  const marker='rlc-creator-visuals-'+handle;
  if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) ||
      typeof accountFaceHtml!=='function' || typeof xProfileHtml!=='function' ||
      document.getElementById(marker)) return;
  const isTenacity = account=>account?.kind==='creator' &&
    String(account.handle || account.creator?.handle || '').toLowerCase()===handle;
  const style = document.createElement('style');
  style.id = marker;
  const banner = bannerAsset ? "background-image:url('"+bannerAsset+"');background-position:center;background-size:cover" :
    "background-image:linear-gradient(100deg,#13232c 15%,#173b32 56%,transparent 100%),url('"+avatar+
    "');background-color:#173b32;background-position:center,right 14%;background-size:cover,auto 220%;background-repeat:no-repeat";
  style.textContent = '.rlc-creator-photo { object-fit:cover; }';
  document.head.append(style);
  if (handle==='tenacitytv') window.__rlcTenacityAvatar = avatar;
  const nativeFace = accountFaceHtml;
  accountFaceHtml = function (account,classes,...args) {
    return isTenacity(account) ? '<img class="x-avatar-img rlc-creator-photo '+esc(classes || '')+
      '" src="'+avatar+'" alt="">' : nativeFace.call(this,account,classes,...args);
  };
  const nativeProfile = xProfileHtml;
  xProfileHtml = function (key,...args) {
    const html = nativeProfile.call(this,key,...args);
    if (!isTenacity(xAccountOf(key))) return html;
    return html.replace(/(<div class="xs-banner" style=")[^"]*(")/,
      "$1" + banner + "$2");
  };
}

function installWorldRanked(world, engine) {
  const verify = world?.checkWorld;
  if (!verify || verify.rlcWorldMmr || typeof world.applyWorld !== 'function' ||
      typeof engine?.generateLeague !== 'function') return;
  const clean = values => [0,1,2].map(index => {
    const value = values?.[index];
    return Number.isInteger(value) && value >= 0 && value <= 4000 ? value : null;
  });
  world.checkWorld = Object.assign(function (input, ...args) {
    const result = verify.call(this,input,...args);
    for (const player of result.world?.players || []) {
      const source = input?.players?.find(item => item.id === player.id);
      const values = clean(source?.rlcWorldMmr);
      if (values.some(value => value != null)) player.rlcWorldMmr = values;
    }
    return result;
  },verify,{rlcWorldMmr:true});
  const apply = world.applyWorld;
  world.applyWorld = Object.assign(function (base,draft,...args) {
    const result = apply.call(this,base,draft,...args);
    result.rlcWorldMmr = Object.fromEntries((draft?.players || []).flatMap(player => {
      const values = clean(player.rlcWorldMmr);
      return values.some(value => value != null) ? [[world.nameKey(player.name),values]] : [];
    }));
    return result;
  },apply);
  const generate = engine.generateLeague;
  engine.generateLeague = Object.assign(function (options,...args) {
    const state = generate.call(this,options,...args);
    const ranked = options?.real?.rlcWorldMmr;
    if (!ranked || !state) return state;
    for (const player of state.players || []) {
      const name = world.nameKey(player.name);
      if (player.id !== state.userPlayerId && Object.hasOwn(ranked,name)) player.rlcWorldMmr = clean(ranked[name]);
    }
    return state;
  },generate);
}

function installRankedCustomizationUi(rules) {
  if (document.getElementById('rlc-ranked-customization')) return;
  const t = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const modes = ['1v1','2v2','3v3'];
  const start = modes.map((_,index) => rules.startOptions(index+1).find(item => item.title === 'Grand Champion III').mmr);
  let selected = [...start], pending;
  if (typeof preStartHtml === 'function') {
    const original = preStartHtml;
    preStartHtml = function (...args) {
      const html = original.apply(this,args);
      const template = document.createElement('template');
      template.innerHTML = html;
      const button = template.content.querySelector('[data-action="pre-start"]');
      if (!button) return html;
      button.insertAdjacentHTML('beforebegin','<fieldset class="rlc-start-rank"><legend>' +
        t('Starting ranked tiers','Rangs classés de départ') + '</legend>' + modes.map((label,index) =>
        '<label>' + label + '<select data-rlc-start-rank="' + index + '">' + rules.startOptions(index+1).map(item =>
          '<option value="' + item.mmr + '"' + (selected[index]===item.mmr?' selected':'') +
          '>' + esc(item.title) + '</option>').join('') + '</select></label>').join('') + '</fieldset>');
      return template.innerHTML;
    };
    const draw = render;
    render = Object.assign(function (...args) {
      const choice = pending;
      if (choice && preStep === 'door' && S?.career && S.saveId && S.saveId !== choice.previous) {
        pending = null;
        selected = [...start];
        if (S.career.rlcPro) return draw.apply(this,args);
        const save = S.saveId;
        window.hub.setDayNote({ day:'rlc-ranked-start/v1',text:JSON.stringify(choice.ranks) }).then(response => {
          if (S?.saveId !== save) return;
          if (!response?.ok || !response.career?.rlcRanked) {
            showToast('Could not save starting ranks.','error');
            return;
          }
          S.career.rlcRanked = response.career.rlcRanked;
          render();
        }).catch(() => { if (S?.saveId === save) showToast('Could not save starting ranks.','error'); });
      }
      return draw.apply(this,args);
    },draw);
    document.addEventListener('click', event => {
      const action = event.target.closest?.('[data-action]')?.dataset.action;
      if (action === 'pre-start') pending = { previous:S?.saveId, ranks:[...selected] };
      else if (pending && action) pending = null;
    },true);
  }
  if (typeof wPlayerFormHtml === 'function') {
    const original = wPlayerFormHtml;
    wPlayerFormHtml = Object.assign(function (...args) {
      const html = original.apply(this,args);
      const player = wPlayer && wMade(wPlayer);
      if (!player) return html;
      const template = document.createElement('template');
      template.innerHTML = html;
      const target = template.content.querySelector('.rlc-world-attributes') ||
        template.content.querySelector('.wed-row3');
      target?.insertAdjacentHTML('afterend','<fieldset class="rlc-world-mmr"><legend>' +
        t('Starting MMR','MMR de départ') + '</legend>' + modes.map((label,index) =>
        '<label class="wed-field"><span>' + label + '</span><input type="number" step="1" min="0" max="4000" data-rlc-world-mmr="' +
        index + '" placeholder="' + t('Auto','Auto') + '" value="' +
        (Number.isInteger(player.rlcWorldMmr?.[index]) ? player.rlcWorldMmr[index] : '') +
        '"></label>').join('') + '</fieldset>');
      return template.innerHTML;
    },original);
  }
  document.addEventListener('change',event => {
    const input = event.target;
    if (input.dataset?.rlcStartRank != null) selected[Number(input.dataset.rlcStartRank)] = Number(input.value);
    if (input.dataset?.rlcWorldMmr == null || !wPlayer) return;
    const player = wMade(wPlayer);
    if (!player) return;
    if (!input.validity.valid) {
      input.reportValidity();
      input.value = player.rlcWorldMmr?.[input.dataset.rlcWorldMmr] ?? '';
      return;
    }
    const values = player.rlcWorldMmr ??= [null,null,null];
    values[Number(input.dataset.rlcWorldMmr)] = input.value === '' ? null : Number(input.value);
    wSaveSoon();
  },true);
  const style = document.createElement('style');
  style.id = 'rlc-ranked-customization';
  style.textContent = `
    .pre.pre-start-screen { padding-block-start:clamp(54px,8vh,95px); }
    .pre-start-screen .pre-head { margin:0 auto 16px; }
    .pre.pre-start-screen .pre-form {
      width:min(1090px,calc(100% - 48px)); display:grid; grid-template-columns:repeat(2,minmax(0,1fr));
      align-items:start; gap:18px; padding:24px; border:1px solid var(--rule); border-radius:14px;
      background:var(--panel); box-shadow:0 20px 60px #0005;
    }
    .pre-start-screen .pre-field { margin:0; min-width:0; }
    .pre-start-screen :is(.pre-field:has(.pre-diffs),.rlc-start-rank,.pre-go) { grid-column:1/-1; }
    .pre-start-screen .pre-diffs { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
    .pre-start-screen .pre-form .pre-diff { border:1px solid var(--rule); border-radius:7px; background:var(--panel-2); }
    .pre-start-screen .pre-form .pre-diff.on {
      border-color:var(--teal); background:color-mix(in srgb,var(--panel-2) 85%,var(--teal));
    }
    .pre-start-screen .pre-go { justify-self:end; min-width:210px; }
    .office-window:is(.ow-preview,.ow-fulltime) { --stickout:clamp(0px,4vw,85px); overflow:auto; }
    .ow-preview .mp .mp-board, .mp.ft .ft-board {
      border:1px solid var(--rule); border-radius:14px; background:var(--panel);
      box-shadow:0 20px 60px #0005;
    }
    .ow-preview .mp > .mp-title, .mp.ft > .mp-title {
      color:var(--text); background:transparent; font-weight:850; letter-spacing:.075em;
    }
    .ow-preview .mp-head { display:grid; gap:12px; padding-block-end:12px; }
    .ow-preview .mh-clubs {
      position:relative; gap:20px; padding:12px 16px; border:1px solid var(--rule);
      border-radius:9px; background:var(--panel-2);
    }
    .ow-preview .mp-pitchbox {
      border-radius:9px; background:linear-gradient(180deg,#244346,#182c39);
    }
    .ow-preview .mp > .mp-bar, .mp.ft > .ft-actions {
      border:1px solid var(--rule); border-radius:10px; background:var(--panel);
    }
    .ow-preview [data-action="launch-match"] {
      background:color-mix(in srgb,var(--panel-2) 74%,var(--teal)); color:var(--head);
    }
    .mp.ft .ft-tabs { max-width:100%; overflow-x:auto; }
    .mp.ft .ft-main { align-items:start; gap:clamp(8px,2vw,24px); }
    .mp.ft :is(.ft-club,.ft-mid,.ft-sheet) {
      border:1px solid var(--rule); border-radius:9px; background:var(--panel-2); padding:12px; min-width:0;
    }
    .mp.ft .ft-mid { font-variant-numeric:tabular-nums; }
    .mp.ft .ft-score { letter-spacing:-.03em; }
    .mp.ft .ft-sheet .ft-sh-row:nth-child(even) { background:#ffffff0b; }
    :is(.rlc-start-rank,.rlc-world-mmr) {
      display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px;
      border:1px solid var(--rule); border-radius:6px; padding:10px; margin:10px 0;
    }
    :is(.rlc-start-rank,.rlc-world-mmr) legend { font-weight:750; padding:0 6px; color:var(--text); }
    .rlc-start-rank label { display:grid; gap:5px; min-width:0; color:var(--text-dim); }
    .rlc-start-rank select {
      min-width:0; width:100%; min-height:36px; border:1px solid var(--rule); border-radius:4px;
      padding:5px; font:inherit; color:var(--text); background:var(--panel-2);
    }
    @media(max-width:600px) {
      .rlc-start-rank { grid-template-columns:1fr; }
      .pre.pre-start-screen .pre-form,.pre-start-screen .pre-diffs { grid-template-columns:1fr; }
      .pre-start-screen .pre-go { justify-self:stretch; }
      .mp.ft .ft-main { gap:5px; }
      .mp.ft :is(.ft-club,.ft-mid,.ft-sheet) { padding:5px; }
    }
  `;
  document.head.append(style);
}

module.exports = { rankedCommunityData, installTenacityCreator, installTenacityVisuals, installWorldRanked, installRankedCustomizationUi };

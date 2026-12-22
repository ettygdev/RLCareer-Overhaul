'use strict';

function readLocalTournamentModules(fs, path, inflate, directory) {
  const file = path.join(directory,'modifier-dev.exe');
  const stats = fs.statSync(file,{throwIfNoEntry:false});
  if (!stats?.isFile() || stats.size > 128 * 1024 * 1024) return null;
  const required = new Set(['version.json',...[
    'btier-loader.js','btier-state.js','btier-season.js','btier-cups.js','btier-promotion.js',
    'btier-reserve.js','btier-board.js','btier-series.js','btier-world.js','u64-pool.js','u64-club.js','u64-market.js',
    'ux-swiss.js','ux-majors.js','ux-prize.js','ux-awards.js','ux-standings.js','ux-trophies.js',
    'atier-extra-teams.json','btier-teams.json','u64-teams.json'
  ].map(name=>'src/engine/'+name)]);
  const bytes = fs.readFileSync(file);
  const end = bytes.lastIndexOf(Buffer.from([80,75,5,6]));
  if (end < 0 || end + 22 > bytes.length) return null;
  const central = end - bytes.readUInt32LE(end+12);
  const base = central - bytes.readUInt32LE(end+16);
  if (base < 0 || central < base) return null;
  const files = {};
  const logos = new Map(), aliases = new Map();
  for (let cursor = central; cursor + 46 <= end && bytes.readUInt32LE(cursor) === 0x02014b50;) {
    const length = bytes.readUInt16LE(cursor+28);
    const startName = cursor+46;
    const name = bytes.toString('utf8',startName,startName+length).replaceAll('\\','/');
    const logo = /^src\/teams_logos\/output_logos\/([^/]+)\.svg$/i.exec(name);
    const manifest = /^src\/teams_logos\/(?:all|tier_b)_team_abbreviations\.json$/.test(name);
    if (required.has(name) || logo || manifest) {
      const offset = base + bytes.readUInt32LE(cursor+42);
      const format = bytes.readUInt16LE(cursor+10);
      const size = bytes.readUInt32LE(cursor+20), unpacked = bytes.readUInt32LE(cursor+24);
      if (offset+30 > central || bytes.readUInt32LE(offset) !== 0x04034b50 ||
          size > 2000000 || unpacked > 2000000 || ![0,8].includes(format)) return null;
      const start = offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
      if (start+size > central) return null;
      const data = bytes.subarray(start,start+size);
      const payload = format === 8 ? inflate(data,{maxOutputLength:2000000}) : data;
      if (payload.length !== unpacked) return null;
      const source = payload.toString('utf8');
      if (logo) {
        if (unpacked <= 64000 && /<svg[\s>]/i.test(source)) logos.set(logo[1],source);
      } else if (manifest) {
        for (const [tag,club] of Object.entries(JSON.parse(source))) if (typeof club === 'string') aliases.set(club,tag);
      } else {
        if (Object.hasOwn(files,path.basename(name))) return null;
        files[path.basename(name)] = source;
      }
    }
    cursor = startName + length + bytes.readUInt16LE(cursor+30) + bytes.readUInt16LE(cursor+32);
  }
  if (Object.keys(files).length !== required.size) return null;
  const version = JSON.parse(files['version.json']);
  if (version.version !== '0.14.0' || version.game !== '0.2.0-beta.36') return null;
  files.crest = Object.fromEntries([...aliases].flatMap(([club,tag]) => {
    const svg = logos.get(tag) || logos.get(tag.replace(/[^A-Za-z0-9]/g,''));
    return svg ? [[club,svg]] : [];
  }));
  files.abbrevs = Object.fromEntries(aliases);
  return files;
}

function installTournamentFormats(engine, events, path, files, size, ipcMain, window, world, bases = {}, portraitFiles = [], extensions, runtime) {
  if (!files || !engine?.generateLeague || !engine.clubPreview || !events || engine.__btier || engine.uxSwiss)
    return false;
  if (engine.generateLeague.rlcTournamentFormats) return engine.generateLeague.rlcTournamentPresentation;
  const modules = new Map();
  const inactive = { install() {}, wrap() {} };
  const data = new Set(['atier-extra-teams.json','btier-teams.json','u64-teams.json']);
  function load(name) {
    if (modules.has(name)) return modules.get(name);
    const module = { exports:{} };
    const require = dependency => {
      if (dependency === 'path') return path;
      if (dependency === 'fs') return { readFileSync(file) {
        const key = path.basename(file);
        if (!data.has(key)) throw new Error('Unsupported tournament database: ' + key);
        return files[key];
      }};
      const key = path.basename(dependency);
      if (data.has(key)) return JSON.parse(files[key]);
      if (/^\.\/[a-z][a-z0-9-]*$/.test(dependency))
        return Object.hasOwn(files,key+'.js') ? load(key+'.js') : inactive;
      throw new Error('Unsupported tournament dependency: ' + dependency);
    };
    let source=files[name];
    // Reserve clubs keep their IDs, contracts and history. Reuse the Swiss
    // guard's try/finally around native Open draws, including direct entry.
    if(name==='ux-swiss.js' || name==='ux-majors.js'){
      source=source.replace('s.teams.filter((t) => t.tier', 's.teams.filter((t) => !t.rlcRegionalReserve && t.tier');
      if(name==='ux-swiss.js') source=source.replace('function hideOn(s) {', `function hideOn(s) {
        if(s && s.rlcRegionalSizes) for(const t of s.teams) if(t.rlcRegionalReserve){
          hidden.push([t,t.region]); t.region += '_x';
        }`);
    }
    if (name==='btier-world.js') {
      source=source.replace('applyWorldWithTierB(real, world)', 'applyWorldWithTierB(real, world, market)')
        .replace('apply.call(this, withTierB, world)','apply.call(this, withTierB, world, market)');
    }
    if (name==='btier-loader.js') {
      const valid='(t.players.length === PLAYERS_PER_TEAM || (t.custom && t.players.length > PLAYERS_PER_TEAM && t.players.length <= 7))';
      // Custom editor rosters include substitutes.
      source=source.replace(/t\.players\.length (!==|===) PLAYERS_PER_TEAM/g,
        (_,operator)=>(operator==='!=='?'!':'')+valid);
    }
    if (name==='btier-state.js' || name==='u64-pool.js') {
      source=source.replace('p.custom ? { ...p }','p.custom || p.marketSource ? { ...p }');
    }
    new Function('module','exports','require','__dirname',source)(module,module.exports,require,'');
    modules.set(name,module.exports);
    return module.exports;
  }
  const handlers = ipcMain?._invokeHandlers;
  const bet = handlers?.get('place-bet');
  if (window && typeof bet !== 'function') return false;
  const native = { ...engine };
  const log = line => console.log('[Overhaul tournaments] '+line);
  const { wrapEngine } = load('btier-state.js');
  const split = wrapEngine({...native}, { events,log,bets:false,social:false,u64:false });
  const unified = wrapEngine({...native}, { events,log,bets:false,social:false,u64:true });
  const prize = files['ux-prize.js'] ? load('ux-prize.js')(events) : {};
  const previous = {...native};
  load('ux-swiss.js').install(previous,{events,log});
  const worldTiers = load('btier-world.js');
  if (world?.checkWorld && world.applyWorld && !world.__btierWorld) {
    const nativeApply = world.applyWorld;
    const editor = worldTiers.wrapWorld({...world},{log});
    world.checkWorld = Object.assign(editor.checkWorld,world.checkWorld);
    world.applyWorld = Object.assign(function (...args) {
      return (size === 16 ? nativeApply : editor.applyWorld).apply(this,args);
    },nativeApply);
  }
  const portraitKey = name => String(name || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const portraits = Object.fromEntries(portraitFiles.filter(name=>/^[^/\\:?#]+\.(?:png|webp|jpe?g)$/i.test(name))
    .map(name=>[portraitKey(path.basename(name,path.extname(name))),name]));
  const presentation = {
    crest:files.crest || {},
    prize,
    portraits,
    tierB:worldTiers.editorRegions(undefined,native.clubStars,files.abbrevs),
    extra:Object.fromEntries(Object.entries(bases).map(([year,base])=>
      [year,worldTiers.editorExtraA(base,native.clubStars,files.abbrevs)]))
  };
  function crestNames(real) {
    const regions = [...(real?.regions || []),...(real?.tierBWorld?.regions || [])];
    return new Map(regions.flatMap(region=>region.teams || []).filter(team=>team.origName)
      .map(team=>[team.name,team.origName]));
  }
  function bindCrest(team, renamed) {
    if (!team || team.nation || team.national) return;
    if (team.logo && !String(team.logo).startsWith('btier:')) return;
    const name = [team.name,team.origName,renamed?.get(team.name),String(team.logo || '').slice(6)]
      .find(candidate=>candidate && Object.hasOwn(presentation.crest,candidate));
    if (name) team.logo = 'btier:'+name;
  }
  function bindPortrait(player) {
    const portrait = portraits[portraitKey(player?.name)];
    if (portrait && !player.src && !player.face && !player.photo) player.photo = portrait;
  }

  const choose = state => state?.u64 ? unified : state?.tierB?.cups ? split : state?.uxSwiss ? previous : native;
  const normalize = value=>String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function upgradeSeason(state, size, sizes) {
    const real = bases[state.rosterYear] || bases[2027] || bases[2026];
    if (!real) throw new Error('The original roster database is unavailable.');
    let seed = (Number(state.userTeamId) || 0) + state.season*65537;
    const rand = ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const format = size===64 ? unified : split;
    const donor = format.generateLeague({ mode:'manager',teamName:real.regions[0].teams[0].name,real,
      rosterYear:state.rosterYear,calendar:'rlcs',economy:state.economy,startDate:state.currentDate,extended:true },rand);
    if (size===64 ? !donor.u64 : !donor.tierB) throw new Error('The expanded roster could not be generated.');
    const teams = state.teams.map(team=>{
      if (team.national || team.nation) return team;
      const current = {...team,region:team.region?.replace(/_b$/,'')};
      if (current.tier==='B') delete current.tier;
      return current;
    });
    const players = state.players.map(player=>/_b$/.test(player.home) ? {...player,home:player.home.replace(/_b$/,'')} : player);
    const names = new Set(players.map(player=>normalize(player.name)));
    const donorPlayers = new Map(donor.players.map(player=>[player.id,player]));
    let nextTeam = teams.reduce((max,team)=>Math.max(max,team.id),-1)+1;
    let nextPlayer = players.reduce((max,player)=>Math.max(max,player.id),-1)+1;
    let nextManager = teams.reduce((max,team)=>Math.max(max,team.manager?.id || 0),0)+1;
    const regions = size===64 ? real.regions : [...real.regions,...donor.tierB.regions];
    for (const region of regions) {
      const current = teams.filter(team=>team.region===region.id && !team.nation && !team.national);
      const additions = donor.teams.filter(team=>team.region===region.id && !team.nation && !team.national)
        .sort((a,b)=>a.u64Rank-b.u64Rank);
      const kept = new Set(current.flatMap(team=>[team.name,team.origName].filter(Boolean).map(normalize)));
      for (const candidate of additions) {
        const target = sizes?.[region.id] ?? (size===64 ? 64 : additions.length);
        if (current.length>=target) break;
        if (kept.has(normalize(candidate.name))) continue;
        const team = {...candidate,id:nextTeam++,playerIds:[],lineup:[]};
        if (team.manager) team.manager = {...team.manager,id:nextManager++,since:state.currentDate};
        const remap = new Map();
        for (const id of candidate.playerIds) {
          const source = donorPlayers.get(id);
          if (!source) continue;
          const player = {...source,id:nextPlayer++,teamId:team.id,home:region.id,isUser:false};
          if (names.has(normalize(player.name))) {
            player.name = team.abbrev+' Academy '+player.id;
            player.followers = 0;
            player.real = false;
          }
          names.add(normalize(player.name));
          remap.set(id,player.id);
          team.playerIds.push(player.id);
          players.push(player);
        }
        team.lineup = candidate.lineup.map(id=>remap.get(id)).filter(id=>id!=null);
        bindCrest(team);
        teams.push(team);
        current.push(team);
        kept.add(normalize(team.name));
      }
      if (current.length<(sizes?.[region.id] ?? (size===64 ? 64 : additions.length))) throw new Error('Could not fill '+region.name+' without removing existing clubs.');
      const startingRanks = new Map(additions.map(team=>[normalize(team.name),team.u64Rank]));
      current.sort((a,b)=>(startingRanks.get(normalize(a.name)) || 65)-(startingRanks.get(normalize(b.name)) || 65));
      if (sizes) {
        const points=t=>Number(state.ranking?.[t.id] || state.lastRanking?.[t.id] || 0);
        current.sort((a,b)=>Number(b.id===state.userTeamId)-Number(a.id===state.userTeamId)||
          points(b)-points(a)||Number(!!a.rlcRegionalReserve)-Number(!!b.rlcRegionalReserve));
        current.forEach((t,i)=>{if(i<sizes[region.id]) delete t.rlcRegionalReserve; else t.rlcRegionalReserve=true;});
      }
      if (size===64) current.forEach((team,index)=>{team.u64Rank=index+1;});
    }
    const club = teams.find(team=>team.id===state.userTeamId);
    const u64 = sizes && state.u64 ? structuredClone(state.u64) : donor.u64;
    const active = new Set(teams.map(team=>normalize(team.name)));
    for (const entries of Object.values(u64?.reserve?.orgs || {})) {
      for (let i=entries.length-1;i>=0;i--) if (active.has(normalize(entries[i].name))) entries.splice(i,1);
    }
    const draft = {...state,teams,players,u64,userRegion:club?.region || state.userRegion?.replace(/_b$/,''),
      regions:state.regions.filter(region=>!region.id.endsWith('_b')),
      events:structuredClone(state.events),
      uxMajors:structuredClone(state.uxMajors),uxSwiss:structuredClone(state.uxSwiss)};
    if (size===64) delete draft.tierB;
    else {
      draft.tierB={...donor.tierB,cups:[],season:undefined};
      load('btier-season.js').createSeason(split,events,{log}).initSeason(draft);
    }
    if (sizes) {
      const plan=state.rlcRegionalPlan;
      // hold() may update the feed when it clears a pre-drawn Open.
      draft.news=state.news?.slice();
      draft.headlines=state.headlines?.slice();
      const upcoming=draft.events.filter(e=>e.kind==='open' && e.split>=plan.split && e.stage!=='done');
      const ids=new Set(upcoming.map(e=>e.id));
      const affected=e=>ids.has(e.openId) && (e.swiss || e.kind==='challenger');
      const old=draft.uxMajors?.events || [];
      if(!ids.size || old.some(e=>affected(e)&&e.stage!=='pending') ||
          state.fixtures.some(f=>ids.has(f.eventId)&&f.played) ||
          upcoming.some(e=>!['pending','held','groups'].includes(e.stage))) throw Error('Draw already started');
      draft.rlcRegionalSizes=sizes;
      draft.fixtures=state.fixtures.filter(f=>!ids.has(f.eventId));
      for(const open of upcoming){
        if(open.stage==='groups' || open.stage==='held'){
          for(const k of ['groupCount','groupSize','qualifierCount','playoffSeeds']) delete open[k];
          Object.assign(open,{stage:'pending',opened:false,field:[],groups:[],slots:[]});
        }
        delete draft.uxSwiss?.planned?.[open.id];
        delete draft.uxSwiss?.hide?.[open.id];
      }
      // Only import newly planned qualifiers. Preserve prior rounds and international events.
      const keep=old.filter(e=>!affected(e));
      draft.uxMajors={...draft.uxMajors,events:[],planned:{},winter:{}};
      format.uxMajors.plan(draft);
      const generated=draft.uxMajors;
      generated.events=keep.concat(generated.events.filter(e=>affected(e)||(!state.uxMajors && !e.openId)));
      if(state.uxMajors) draft.uxMajors={...state.uxMajors,events:generated.events};
      format.uxSwiss.plan(draft);
      format.uxSwiss.hold(draft);
      for(const e of upcoming) for(const [region,count] of Object.entries(sizes)){
        const rounds=draft.uxMajors.events.filter(x=>x.openId===e.id&&x.swiss&&x.region===region);
        if(rounds.length!==(count===64?2:count===32?1:0)) throw Error('Insufficient qualification dates for '+region);
      }
      if(state.tierB) state.rlcFormerTierB=state.tierB;
      for(const key of ['teams','players','regions','userRegion','events','fixtures','uxSwiss','uxMajors','nextId','u64','rlcRegionalSizes']) state[key]=draft[key];
      state.rlcTournamentFormat=Math.max(...Object.values(sizes));
      delete state.tierB;
      delete state.rlcRegionalPlan;
      return;
    }
    if (draft.uxMajors) {
      draft.uxMajors.events = (draft.uxMajors.events || []).filter(event=>event.season!==state.season);
      delete draft.uxMajors.planned?.[state.season];
      delete draft.uxMajors.winter?.[state.season];
    }
    for (const event of draft.events || []) {
      delete draft.uxSwiss?.planned?.[event.id];
      delete draft.uxSwiss?.hide?.[event.id];
    }
    format.uxMajors?.plan(draft);
    format.uxSwiss?.plan(draft);
    if (state.tierB) state.rlcFormerTierB = {season:state.tierB.season,history:state.tierB.history || []};
    Object.assign(state,{teams,players,u64,userRegion:draft.userRegion,regions:draft.regions,events:draft.events,
      nextId:draft.nextId,uxMajors:draft.uxMajors,uxSwiss:draft.uxSwiss,rlcTournamentFormat:size});
    if (size===64) delete state.tierB;
    else state.tierB=draft.tierB;
    delete state.rlcTournamentUpgrade;
  }
  function nextSplit(s){
    const major=s.events.find(e=>e.kind==='major' && e.split===1);
    const first=s.events.filter(e=>e.kind==='open' && e.split===2).sort((a,b)=>a.startDate.localeCompare(b.startDate))[0];
    // Allow edits during the break until the earliest possible qualifier draw.
    if(major?.endDate && first && Date.parse(first.startDate)-Date.parse(s.currentDate)>6*86400000 &&
        !s.uxMajors?.events?.some(e=>e.openId===first.id && e.swiss && e.stage!=='pending'))
      return {season:s.season,split:2,after:major.endDate};
    return {season:s.season+1,split:1};
  }
  function applyPlan(s){
    const plan=s?.rlcRegionalPlan;
    if(!plan || s.pendingMatch!=null || s.season!==plan.season || (plan.after && s.currentDate<=plan.after)) return;
    try{upgradeSeason(s,64,plan.sizes);}
    catch(error){
      log('Regional change deferred: '+error.message);
      s.rlcRegionalPlan={season:s.season+1,split:1,sizes:plan.sizes,deferred:true};
    }
  }
  for (const [name,fn] of Object.entries(native)) {
    if (name === 'generateLeague' || name === 'clubPreview' || typeof fn !== 'function' ||
        (!['startNextSeason','advance','nextUserSeries'].includes(name) && [split,unified,previous].every(api=>api[name]===fn))) continue;
    engine[name] = Object.assign(function (state,...args) {
      const transition=['advance','nextUserSeries','startNextSeason'].includes(name);
      if(transition) applyPlan(state);
      const originalSeason = state?.season;
      const result = choose(state)[name].call(this,state,...args);
      if(transition) applyPlan(state);
      if (name==='startNextSeason' && state.rlcTournamentUpgrade && !state.u64 && state.season!==originalSeason) {
        try { upgradeSeason(state,state.rlcTournamentUpgrade.size || 64); }
        catch (error) { log('Saved format upgrade deferred: '+error.message); }
      }
      return result;
    },fn);
  }
  const validLevels=levels=>levels && typeof levels==='object' && !Array.isArray(levels) &&
    [1,2,3].every(n=>levels[n]==='' || engine.DIFFICULTIES.some(d=>d.id===levels[n]));
  function saveLevels(state,levels){
    if([1,2,3].some(n=>levels[n])) state.rlcModeDifficulty={1:levels[1],2:levels[2],3:levels[3]};
    else delete state.rlcModeDifficulty;
  }
  if (typeof engine.setDayNote==='function') {
    const nativeNote = engine.setDayNote;
    engine.setDayNote = Object.assign(function (state,day,text,...args) {
      if(day==='rlc-mode-difficulty/v1'){
        if(!state || state.pendingMatch!=null || state.liveGame) return {ok:false};
        let levels;
        try{levels=JSON.parse(text);}catch{return {ok:false};}
        if(!validLevels(levels)) return {ok:false};
        saveLevels(state,levels);
        return {ok:true};
      }
      if(day==='rlc-regional-sizes/v1'){
        if(state?.calendar!=='rlcs'||state.pendingMatch!=null) return {ok:false};
        const regions=state.regions.filter(r=>!r.id.endsWith('_b')).map(r=>r.id);
        let sizes;
        try{sizes=JSON.parse(text);}catch{return {ok:false};}
        if(!sizes || Array.isArray(sizes) || Object.keys(sizes).length!==regions.length ||
          !regions.every(id=>[16,32,64].includes(sizes[id]))) return {ok:false};
        const base=state.u64?64:state.tierB?32:16;
        if(regions.every(id=>sizes[id]===(state.rlcRegionalSizes?.[id]??base))) delete state.rlcRegionalPlan;
        else state.rlcRegionalPlan={...nextSplit(state),sizes};
        delete state.rlcTournamentUpgrade;
        return {ok:true};
      }
      if (day!=='rlc-tournament-upgrade/v1') return nativeNote.call(this,state,day,text,...args);
      const target=Number(text);
      const current=state.u64 ? 64 : state.tierB ? 32 : state.rlcTournamentFormat || 16;
      if (![32,64].includes(target) || target<=current || state.calendar!=='rlcs' ||
          target<=(state.rlcTournamentUpgrade?.size || 0) || state.pendingMatch!=null) return {ok:false};
      state.rlcTournamentUpgrade = {requested:state.currentDate,season:state.season+1,size:target};
      return {ok:true};
    },nativeNote);
  }
  let creation;
  const difficultyOf=engine.difficultyOf;
  if(difficultyOf) engine.difficultyOf=Object.assign(function(state,...args){
    const choices=state?.rlcModeDifficulty;
    if(choices && state.pendingMatch!=null){
      const active=state.rlcRanked?.active;
      const ranked=active?.fixture?.id===state.pendingMatch;
      const fixture=ranked?active.fixture:engine.fixtureById(state,state.pendingMatch);
      if(fixture && !fixture.spectating && !fixture.played){
        const mode=ranked?active.mode:engine.teamSizeOf(fixture);
        const choice=engine.DIFFICULTIES.find(d=>d.id===choices[mode]);
        if(choice) return choice;
      }
    }
    return difficultyOf.call(this,state,...args);
  },difficultyOf);
  const formatApi = () => size === 64 ? unified : size === 32 ? split : native;
  const migrate = engine.migrateState;
  if (typeof migrate === 'function') engine.migrateState = Object.assign(function (state,...args) {
    const result = migrate.call(this,state,...args);
    for (const team of (result?.teams || state?.teams || [])) bindCrest(team);
    return result;
  },migrate);
  engine.clubPreview = Object.assign(function (real,...args) {
    const list = formatApi().clubPreview.call(this,real,...args);
    const renamed = crestNames(real);
    for (const region of list || []) for (const club of region.clubs || []) {
      bindCrest(club,renamed);
      for (const player of club.players || []) bindPortrait(player);
    }
    return list;
  },native.clubPreview);
  engine.generateLeague = Object.assign(function (config,...args) {
    const setup=creation;
    creation=null;
    const format = size;
    const options = format === 16 || !config ? config : {...config,extended:true};
    const state = formatApi().generateLeague.call(this,options,...args);
    if (state) state.rlcTournamentFormat = format;
    if(state && setup && setup.until>=Date.now()){
      saveLevels(state,setup.difficulty);
      if(setup.cheats)state.rlcCheats=true;
      if(state.calendar==='rlcs' && setup.sizes){
        const ids=state.regions.filter(r=>!r.id.endsWith('_b')).map(r=>r.id);
        if(!ids.every(id=>[16,32,64].includes(setup.sizes[id]))) throw Error('Regional settings do not match this world.');
        const sizes=Object.fromEntries(ids.map(id=>[id,setup.sizes[id]]));
        if(format===32 || ids.some(id=>sizes[id]!==format)){
          state.rlcRegionalPlan={split:1,season:state.season,sizes};
          upgradeSeason(state,64,sizes);
        }
      }
    }
    native.generateLeague.rlcApplyWorldSettings?.(state,options?.real);
    const renamed = crestNames(options?.real);
    for (const team of state?.teams || []) bindCrest(team,renamed);
    return state;
  },native.generateLeague,{rlcTournamentFormats:true,rlcTournamentPresentation:presentation});
  if (window) handlers.set('place-bet',function (event, payload, ...args) {
    if(payload?.kind==='rlc-creation/v1'){
      if(event.sender!==window.webContents) return {ok:false};
      creation=null;
      const {sizes,difficulty}=payload;
      if(!validLevels(difficulty) ||
         (sizes!==null && (!sizes || typeof sizes!=='object' || Array.isArray(sizes) ||
          !Object.values(sizes).every(n=>[16,32,64].includes(n))))) return {ok:false};
      creation={sizes,cheats:payload.cheats===true,difficulty:{1:difficulty[1],2:difficulty[2],3:difficulty[3]},until:Date.now()+30000};
      return {ok:true};
    }
    if (payload?.kind !== 'rlc-tournament-format/v1') return bet.call(this,event,payload,...args);
    if (event.sender !== window.webContents || ![16,32,64].includes(payload.size)) return {ok:false};
    size = payload.size;
    return {ok:true};
  });
  if(extensions && files.extensions) {
    engine.uxAwards=unified.uxAwards;
    extensions(engine,events,world,ipcMain,files.extensions,load,unified,presentation,bases,log,runtime);
  }
  return presentation;
}

module.exports = { readLocalTournamentModules, installTournamentFormats };

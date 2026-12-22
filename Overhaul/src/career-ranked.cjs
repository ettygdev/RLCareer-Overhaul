'use strict';

function careerRankedRules(imports = [], coaches = [], community = [], playerObservations = {}) {
  // Observed entry floors, in 1v1, 2v2, 3v3 order. https://omnistats.org/mmr-chart
  const floors = [
    [-100,145,215,275,335,395,455,515,575,635,695,755,815,875,934,994,1048,1107,1166,1226,1288,1341],
    [-100,169,232,291,352,411,472,533,593,653,712,772,835,914,994,1075,1195,1314,1435,1575,1715,1860],
    [-100,175,235,295,355,415,475,535,595,655,715,775,835,915,995,1075,1195,1315,1435,1575,1712,1862]
  ];
  const doublesDivisions = [
    [119,138,157],[179,198,217],[239,258,277],[299,318,337],[359,378,397],[419,438,457],
    [479,498,517],[539,558,577],[599,618,637],[659,678,697],[719,738,757],[779,798,817],
    [844,868,892],[924,948,972],[1004,1028,1052],[1095,1128,1162],[1214,1248,1282],
    [1335,1368,1402],[1462,1498,1537],[1601,1638,1677],[1744,1788,1832]
  ];
  const starts = floors.map(playlist => playlist[20]);
  const doublesReference = { zen:2684, rw9:2775, dralii:2736, nass:2679, reisplasma:2083 };
  const names = ['Bronze','Silver','Gold','Platinum','Diamond','Champion','Grand Champion'];
  const roman = ['I','II','III'];
  const titles = names.flatMap(name => roman.map(level => name + ' ' + level)).concat('Supersonic Legend');
  const validMode = mode => Number.isInteger(mode) && mode >= 1 && mode <= starts.length;
  const validMmr = value => Number.isSafeInteger(value) && value >= 0 && value <= 4000;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const official = new Map();
  for (const row of Array.isArray(imports) ? imports : []) {
    if (!row || !Number.isSafeInteger(row.playerId) || typeof row.name !== 'string' ||
        !datePattern.test(row.observedOn) || !/^https:\/\//.test(row.source) || !row.mmr) continue;
    const saved = official.get(row.playerId);
    if (!saved || saved.observedOn < row.observedOn) official.set(row.playerId, row);
  }

  function rankDetails(mmr, mode) {
    const thresholds = floors[mode - 1];
    const index = Math.max(0,thresholds.findLastIndex(threshold => mmr >= threshold));
    const from = thresholds[index];
    const until = thresholds[index+1];
    if (until == null) return { title:titles[index], division:null };
    const divisions = mode === 2 ? doublesDivisions[index] : doublesDivisions[index].map(value =>
      Math.round(from + (until - from) * (value - floors[1][index]) / (floors[1][index + 1] - floors[1][index])));
    return { title:titles[index], division:1 + divisions.filter(threshold => mmr >= threshold).length };
  }

  const ssl = mode => floors[mode - 1].at(-1);
  const modes = [1,2,3];
  const bounded = (mmr, floor = 0) => Math.min(4000, Math.max(floor, mmr));
  const tag = name => String(name || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const publicProfiles = new Map((playerObservations.profiles || []).map(profile => [tag(profile.name),profile]));
  const observationsRevision = publicProfiles.size ? playerObservations.observedOn : null;
  const startOptions = mode => titles.map((title,index) => ({
    title, mmr:index === 0 ? 75 : floors[mode-1][index]
  }));
  function configureStart(state, ranks) {
    if (state.rlcPro) return false;
    if (!Array.isArray(ranks) || ranks.length !== 3 ||
        !ranks.every((mmr,index) => startOptions(index + 1).some(option => option.mmr === mmr))) return false;
    const data = state.rlcRanked ??= initialState();
    if (data.starts || data.active || data.history?.length ||
        Object.keys(data.players?.[state.userPlayerId] || {}).length) return false;
    data.starts = [...ranks];
    return true;
  }

  function previousModelSeed(player, mode) {
    const row = official.get(player.id);
    const observed = row?.mmr?.[`${mode}v${mode}`];
    if (player.real && row?.name === player.name && validMmr(observed))
      return { mmr:observed, source:'observed', observedOn:row.observedOn };
    const reference = player.real && mode === 2 ? doublesReference[String(player.name).toLowerCase()] : undefined;
    if (Number.isInteger(reference)) return { mmr:reference, source:'estimated' };
    const start = starts[mode - 1];
    const overall = Number.isFinite(player.rating) ? player.rating : 70;
    const strength = Math.min(1,Math.max(0,(overall - 68) / 30));
    const elite = [1800,2750,2200][mode-1];
    const mmr = Math.round(start - 42 + (elite - start + 42) * strength ** 1.65);
    return { mmr, source:'estimated' };
  }

  function publicRating(player,mode) {
    if (!player.real) return null;
    const profile = publicProfiles.get(tag(player.name));
    const mmr = profile?.mmr?.[mode-1];
    if (!validMmr(mmr) || mmr < ssl(mode)) return null;
    if (profile.born && player.born && profile.born !== player.born) return null;
    if (profile.nation && player.nation?.length > 2 && tag(profile.nation) !== tag(player.nation)) return null;
    return { mmr, source:'observed', observedOn:observationsRevision, url:playerObservations.sources?.[mode-1] };
  }

  function seed(player, mode, includePublic = true) {
    const customMmr = player.rlcWorldMmr?.[mode-1];
    if (validMmr(customMmr)) return { mmr:customMmr, source:'custom' };
    if (player.community || player.generated) {
      const row = player.community;
      const observed = row?.mmr?.[mode-1];
      if (validMmr(observed))
        return { mmr:observed, source:'observed', observedOn:row.observedOn, url:row.source };
      return { mmr:player.seedMmr[mode-1], source:player.generated ? 'generated' : 'estimated' };
    }
    const original = previousModelSeed(player,mode);
    if (original.source === 'observed' && original.mmr >= ssl(mode)) return original;
    const observed = includePublic && publicRating(player,mode);
    if (observed) return observed;
    const overall = Number.isFinite(player.rating) ? player.rating : 70;
    const factor = Math.min(1,Math.max(0,(overall-65)/33));
    const ceiling = [1820,2760,2310][mode-1];
    const estimated = Math.round(ssl(mode) + 10 + (ceiling-ssl(mode)-10)*factor**1.55);
    return { mmr:Math.max(original.mmr,estimated), source:'estimated' };
  }

  function oldEstimate(player, mode) {
    const overall = Number.isFinite(player.rating) ? player.rating : 70;
    return Math.max(100,Math.round([1320,1700,1690][mode-1] + (overall-86)*[31,37,36][mode-1]));
  }

  function previousSeed(player, mode) {
    const overall = Number.isFinite(player.rating) ? player.rating : 70;
    const strength = Math.min(1, Math.max(0, (overall - 68) / 30));
    const start = [1320,1700,1690][mode-1];
    if (player.real && String(player.name).toLowerCase() === 'zen') return [1900,2500,2500][mode-1];
    return Math.round(start - 42 + ([1930,2570,2550][mode-1] - start + 42) * strength ** 1.65);
  }

  function rating(state, player, mode, base) {
    const human = player.id === state.userPlayerId;
    const data = state.rlcRanked;
    const imported = human && !state.rlcPro ? { mmr:data?.starts?.[mode-1] ?? starts[mode-1], source:'career' } : (base || seed(player,mode));
    const saved = data?.players?.[player.id]?.[mode];
    if (!validMmr(saved)) return imported;
    if (human || player.community || player.generated || imported.source === 'custom')
      return { ...imported, mmr:saved, source:'career' };
    if (data.model === 4) return { mmr:bounded(saved,ssl(mode)),source:'career' };
    const previous = data.model === 3 ? previousModelSeed(player,mode).mmr :
      data.model === 2 ? previousSeed(player,mode) : oldEstimate(player,mode);
    const value = imported.mmr + saved - previous;
    return { mmr:bounded(value, ssl(mode)), source:'career' };
  }

  function peak(state, player, mode) {
    const current = rating(state,player,mode).mmr;
    const saved = state.rlcRanked?.peaks?.[player.id]?.[mode] ?? 0;
    const history = player.id === state.userPlayerId
      ? (state.rlcRanked?.history || []).filter(match => match.mode === mode).map(match => match.mmr) : [];
    return Math.max(current,saved,...history);
  }

  function upgrade(state) {
    const data = state?.rlcRanked;
    if (!data) return;
    prepareMemory(data);
    if (data.model === 4 && (!observationsRevision || data.observationsRevision === observationsRevision)) return;
    if (data.model === 4 && data.active?.fixture && !data.active.fixture.played) return;
    for (const player of state.players || []) {
      const current = data.players?.[player.id];
      if (!current) continue;
      for (const mode of [1,2,3]) {
        if (!validMmr(current[mode])) continue;
        if (data.model !== 4) current[mode] = rating(state,player,mode).mmr;
        else if (player.id !== state.userPlayerId) {
          const observed = seed(player,mode);
          const previous = seed(player,mode,false);
          if (observed.mmr !== previous.mmr) current[mode] = bounded(current[mode] + observed.mmr - previous.mmr,ssl(mode));
        }
      }
    }
    data.model = 4;
    data.observationsRevision = observationsRevision;
    data.peaks ??= {};
  }

  const communityByName = new Map(community.map(row => [tag(row.name),row]));
  function extraProfile(id, name, overall, seedMmr, details) {
    return { id,name,rating:overall,form:0,teamId:-1,real:false,age:22,season:{},...details,seedMmr };
  }

  function localTitle(player, mode) {
    const level = player.mmr / ssl(mode);
    const random = randomFrom('ranked-title:' + player.id);
    const roll = random();
    if (roll < (player.profile?.generated ? .25 : .12)) return null;
    if (level >= 1 && roll > .78) return ['S35_SuperSonic_Legend',''];
    if (level >= .82 && roll > .65) return ['AutoTour_23_GrandChampion_1','S23 Grand Champion Tournament Winner'];
    if (level >= .82 && roll > .42) return ['S34_Grand_Champion',''];
    return [['XP_RocketDemigod',''],['XP_SupersonicLegend',''],['XP_SupremeRival','']][Math.floor(random()*3)];
  }

  function localBotCeiling(mmr, mode) {
    if (mmr >= ssl(mode)) return Infinity;
    return Math.round(40 + 35 * Math.max(0,mmr / ssl(mode)) ** 1.8);
  }

  function extras(state, roleFilter) {
    const identity = name => tag(name).replace(/^mel0nguyz$/,'melonguyz');
    const taken = new Set(roleFilter ? [] : (state.players || []).map(player => identity(player.name)));
    const profiles = [], ids = new Set();
    function add(person, role) {
      if (roleFilter && role !== roleFilter) return;
      const name = person.name;
      const key = identity(name);
      if (!key || taken.has(key)) return;
      taken.add(key);
      const row = communityByName.get(key) || person;
      const random = randomFrom(role + ':' + key);
      const id = -100000 - Math.floor(random()*800000000);
      const observed = row.mmr || [];
      const best = Math.max(0,...modes.map(mode => Number.isInteger(observed[mode-1])
        ? observed[mode-1]/ssl(mode) : 0));
      const level = best ? Math.max(.45,Math.min(1.2,best)) : person.level ?? .69+random()*.38;
      const overall = row.rating ?? Math.min(95, Math.round(45+38*level));
      const values = modes.map(mode => bounded(Math.round(ssl(mode)*level*(.89+random()*.14))));
      if (ids.has(id)) return;
      ids.add(id);
      profiles.push(extraProfile(id,name,overall,values,{ role,community:row }));
    }
    for (const coach of [...coaches,...(state.rlcCoaches?.customProfiles || [])]) add(coach,'coach');
    for (const profile of community.filter(row => row.role === 'creator' || row.role === 'player')) add(profile,profile.role);
    return profiles;
  }

  function entry(state, player, mode) {
    const details = rating(state, player, mode);
    return { id:player.id,name:player.name,...details,rating:player.rating,
      custom:Number.isInteger(player.rlcWorldMmr?.[mode-1]),
      ...((player.community || player.generated) ? { profile:player,role:player.role } : {}) };
  }

  function rankedPopulation(state, mode, roster) {
    const saved = state.rlcRanked?.generated || {};
    const used = new Set([...roster,...Object.values(saved)].map(player => tag(player.name)));
    const starts = ['aero','arc','axi','cali','cinder','cryo','echo','ember','flux','haze','io','juno',
      'kairo','lumi','mira','nova','nyx','onyx','orbit','raze','rift','sable','shade','solar','vex','zeno'];
    const ends = ['bit','drift','edge','flip','forge','glide','goal','loop','lock','mist','peak',
      'pulse','rush','shift','sky','spin','tap','tide','turn','wave','wing','wire','zone'];
    const population = new Map(Object.values(saved).map(player => [player.id,player]));
    const thresholds = floors[mode-1];
    for (let tier=0; tier<thresholds.length; tier++) {
      const count = tier === thresholds.length-1 ? 9 : 34-tier;
      const lower = Math.max(0,thresholds[tier]);
      const upper = (thresholds[tier+1] ?? lower+520)-1;
      for (let slot=0; slot<count; slot++) {
        const id = -910000000-mode*10000-tier*100-slot;
        if (population.has(id)) continue;
        const random = randomFrom('ranked-population:' + state.userPlayerId + ':' + id);
        const nickname = () => starts[Math.floor(random()*starts.length)] + ends[Math.floor(random()*ends.length)];
        let name = nickname();
        while (used.has(tag(name))) name = nickname() + (10 + Math.floor(random()*990));
        if (random() < .36) name = name[0].toUpperCase()+name.slice(1);
        used.add(tag(name));
        const value = Math.round(lower+(upper-lower)*(slot+.2+random()*.6)/count);
        const ratio = value/ssl(mode);
        const values = modes.map(playlist => bounded(Math.round(ssl(playlist)*ratio)));
        values[mode-1] = value;
        const overall = Math.round(Math.min(96,40+ratio*41));
        population.set(id,extraProfile(id,name,overall,values,{ generated:true,role:'generated' }));
      }
    }
    return [...population.values()];
  }

  function candidates(state, mode, includeUser = false) {
    const roster = [...(state.players || []),...extras(state)];
    const active=roster.filter(p=>!p.retired && !p.generated).map(p=>entry(state,p,mode));
    const limit=active.map(p=>p.mmr).sort((a,b)=>b-a)[119] ?? (includeUser?0:Infinity);
    const pool=rankedPopulation(state,mode,roster).map(p=>entry(state,p,mode)).filter(p=>p.mmr<limit);
    return active.filter(p=>includeUser || p.id!==state.userPlayerId).concat(pool);
  }

  function leaderboard(state, mode) {
    return candidates(state, mode, true).sort((a,b) => b.mmr-a.mmr || a.name.localeCompare(b.name) || a.id-b.id);
  }

  function generatedPool(state, mode, mmr, names) {
    const band = Math.floor(mmr/55);
    const random = randomFrom('local-players:' + state.userPlayerId + ':' + mode + ':' + band);
    const handles = state.players.map(player => tag(player.name)).filter(handle => handle.length >= 3);
    const patterns = handles.length ? handles : ['arion','vexel','silva','kaido'];
    const pick = values => values[Math.floor(random()*values.length)];
    const ranked = [];
    const lower = band*55;
    const upper = Math.min(4000, (mmr < ssl(mode) ? ssl(mode)-1 : 4000),lower+54);
    for (let index=0; index<20; index++) {
      const id = -900000000-mode*100000-band*25-index;
      let name = '';
      for (let attempt=0; attempt<12; attempt++) {
        const first = pick(patterns), second = pick(patterns);
        const suggestion = first.slice(0,2+Math.floor(random()*3)) + second.slice(-2-Math.floor(random()*3));
        if (names.has(tag(suggestion)) || !/[a-z]/.test(suggestion)) continue;
        name = random()<.45 ? suggestion[0].toUpperCase()+suggestion.slice(1) : suggestion;
        if (random()<.16) name += String(2+Math.floor(random()*98));
        if (!names.has(tag(name))) break;
        name = '';
      }
      while (!name || names.has(tag(name))) name = 'Velo' + Math.floor(100000+random()*900000);
      const value = Math.max(0,Math.round(lower+random()*(upper-lower)));
      const ratio = Math.min(1.25, value/ssl(mode));
      const overall = Math.round(Math.min(96,40+ratio*41));
      const values = modes.map(playlist => bounded(Math.round(ssl(playlist)*ratio)));
      values[mode-1] = value;
      random(); // Keep existing generated identities stable across saves.
      const saved = state.rlcRanked?.generated?.[id];
      const profile = saved && !names.has(tag(saved.name))
        ? saved : extraProfile(id,name,overall,values,{ generated:true,role:'generated' });
      names.add(tag(profile.name));
      ranked.push(entry(state,profile,mode));
    }
    return ranked;
  }

  function skill(team, mode, field='mmr') {
    if(team.length===1)return team[0][field];
    let sum=0,highest=-Infinity;
    for(const entry of team){const value=entry[field];sum+=value;if(value>highest)highest=value}
    const mean=sum/team.length;
    const weight = highest >= starts[mode-1] - 580 ? .65 : .35;
    return mean + (highest - mean) * weight;
  }

  function simulationSkill(team, mode) {
    // MMR sets the matchup. Overall adds bounded information about form on the pitch
    // when players with similar ladder ratings have different career attributes.
    const influence = team.reduce((sum,player)=>{
      if (!Number.isFinite(player.rating)) return sum;
      const expected = Math.min(96,40 + 41 * player.mmr / ssl(mode));
      return sum + Math.min(14,Math.max(-14,player.rating-expected)) * 14;
    },0) / team.length;
    return skill(team,mode) + influence;
  }

  function findMatch(state, mode, random = Math.random) {
    const human = state.players.find(player => player.id === state.userPlayerId && !player.retired);
    if (!human) return null;
    const user = entry(state,human,mode);
    const party = state.rlcInventory?.social?.party || [];
    if (party.length >= mode) return null;
    const people = candidates(state,mode);
    const partners = party.map(id => people.find(player => player.id === id)).filter(Boolean);
    if (partners.length !== party.length) return null;
    const group = [user,...partners];
    const target = skill(group,mode);
    const needed = mode * 2 - group.length;
    const allowed = people.filter(other => !party.includes(other.id) && (target >= ssl(mode) || other.profile ||
      other.custom) &&
      Math.abs(other.mmr-target) <= 75);
    const top=people.filter(p=>!p.profile?.generated).sort((a,b)=>b.mmr-a.mmr);
    const cutoff=top.length<119?Infinity:Math.max(top[119]?.mmr??0,Math.min(user.mmr,top[118].mmr));
    if (target>=cutoff) {
      for (let i=allowed.length-1;i>=0;i--) if (allowed[i].profile?.generated) allowed.splice(i,1);
      for (const p of top.sort((a,b)=>Math.abs(a.mmr-target)-Math.abs(b.mmr-target))) {
        if (allowed.length>=needed+8) break;
        if (!party.includes(p.id) && !allowed.includes(p)) allowed.push(p);
      }
    } else if (allowed.length < needed + 3) {
      const names = new Set([...state.players,...people,...partners].map(player => tag(player.name)));
      const used = new Set([...allowed,...partners].map(player => player.id));
      const generated = generatedPool(state,mode,target,names).filter(player => !used.has(player.id) && player.mmr<cutoff);
      allowed.push(...generated.filter(player => Math.abs(player.mmr-target) <= 75));
      if (allowed.length < needed) allowed.push(...generated.filter(player => !allowed.includes(player)));
    }
    const recent = new Set((state.rlcRanked?.history || []).filter(match => match.mode === mode).slice(0,3)
      .flatMap(match => [...(match.teammates || []),...(match.opponents || [])]).map(tag));
    const distance = player => Math.abs(player.mmr-target) + (recent.has(tag(player.name)) ? 32 : 0);
    const closest = allowed.sort((a,b) => distance(a)-distance(b));
    const shortlist = closest.slice(0,32);
    if (shortlist.length < needed) return null;
    let awayParty=[];
    if (mode>1 && random()<.28) {
      const clubs=new Map(state.players.map(player=>[player.id,player.teamId]));
      const memory=state.rlcRanked?.memory || {};
      const candidates=shortlist.map(lead=>[lead,...shortlist.filter(other=>{
        if (other===lead) return false;
        const club=clubs.get(lead.id);
        const bond=memory[lead.id]?.[other.id];
        const reverse=memory[other.id]?.[lead.id];
        return (club>=0 && club===clubs.get(other.id)) || bond?.friendSince || reverse?.friendSince ||
          Math.max(bond?.chemistry || 0,reverse?.chemistry || 0)>=4;
      })].slice(0,mode)).filter(group=>group.length>=2);
      if (candidates.length) awayParty=candidates[Math.floor(random()*candidates.length)];
    }
    let match, cost = Infinity;
    for (let trial = 0; trial < 24; trial++) {
      const remaining = shortlist.filter(player=>!awayParty.includes(player));
      const seats = Array.from({ length:needed-awayParty.length }, () => remaining.splice(Math.floor(random() * remaining.length), 1)[0]);
      const home = [...group,...seats.slice(0, mode - group.length)];
      const away = [...awayParty,...seats.slice(mode - group.length)];
      const balance = Math.abs(skill(home,mode)-skill(away,mode)) +
        (Math.abs(skill(home,mode)-target)+Math.abs(skill(away,mode)-target))*.2 +
        seats.filter(player => recent.has(tag(player.name))).length*12;
      if (balance < cost) { match = { home, away,awayParty:awayParty.map(player=>player.id) }; cost = balance; }
    }
    return match;
  }

  function adjustment(player, own, rival, mode, won, ownValue=skill(own,mode), rivalValue=skill(rival,mode)) {
    const expected = 1 / (1 + 10 ** ((rivalValue - (.55*ownValue+.45*player.mmr)) / 400));
    return Math.sign(Number(won) - expected) * Math.max(1, Math.round(Math.abs(Number(won) - expected) * 18));
  }

  function randomFrom(text) {
    let seed = 2166136261;
    for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    return () => {
      seed += 0x6d2b79f5;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  const memoryIndexes = new WeakMap();
  const preparedMemory = new WeakMap();
  // Peer ID, three counters, two exact scores, mode and two date indexes.
  const memoryRecordSize = 31;
  const fitsCounter = value=>Number.isInteger(value) && value>=0 && value<=65535;
  function packMemory(memory, cache) {
    const {dates,dateIds,actors,dirty} = cache;
    function encodeDate(date) {
      if (!date) return 0;
      if (!dateIds.has(date)) {
        dates.push(date);
        dateIds.set(date,dates.length);
      }
      return dateIds.get(date);
    }
    for (const actor of dirty) {
      const peers = memory[actor], keys = Object.keys(peers);
      const bytes = Buffer.allocUnsafe(keys.length*memoryRecordSize);
      const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      let legacy = false;
      for (const [index,key] of keys.entries()) {
        const peer = Number(key), opinion = peers[key];
        const date = encodeDate(opinion?.date), friendSince = encodeDate(opinion?.friendSince);
        if ((peer|0)!==peer || String(peer)!==key || !opinion ||
            !fitsCounter(opinion.wins) || !fitsCounter(opinion.losses) || !fitsCounter(opinion.against) ||
            !Number.isFinite(opinion.chemistry) || !Number.isFinite(opinion.frustration) ||
            !modes.includes(opinion.mode) || date>65535 || friendSince>65535) {
          legacy = true;
          break;
        }
        const offset = index*memoryRecordSize;
        view.setInt32(offset,peer,true);
        view.setUint16(offset+4,opinion.wins,true);
        view.setUint16(offset+6,opinion.losses,true);
        view.setUint16(offset+8,opinion.against,true);
        view.setFloat64(offset+10,opinion.chemistry,true);
        view.setFloat64(offset+18,opinion.frustration,true);
        view.setUint8(offset+26,opinion.mode);
        view.setUint16(offset+27,date,true);
        view.setUint16(offset+29,friendSince,true);
      }
      actors[actor] = legacy ? peers : bytes.toString('base64');
    }
    dirty.clear();
    return [dates,actors];
  }
  function unpackMemory(packed) {
    const result = {};
    const [dates,actors] = Array.isArray(packed) ? packed : [];
    if (!Array.isArray(dates) || !actors || typeof actors!=='object') return result;
    for (const [actor,record] of Object.entries(actors)) {
      if (!Number.isSafeInteger(Number(actor))) continue;
      if (record && typeof record==='object') {
        result[actor] = record;
        continue;
      }
      const peers = result[actor] = {};
      if (typeof record!=='string' || !record) continue;
      const bytes = Buffer.from(record,'base64');
      if (bytes.length%memoryRecordSize) continue;
      const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      for (let i=0;i<bytes.length;i+=memoryRecordSize) {
        const id = view.getInt32(i,true);
        const opinion = peers[id] = {wins:view.getUint16(i+4,true),losses:view.getUint16(i+6,true),
          against:view.getUint16(i+8,true),chemistry:view.getFloat64(i+10,true),
          frustration:view.getFloat64(i+18,true),mode:view.getUint8(i+26)};
        const date = dates[view.getUint16(i+27,true)-1], friendSince = dates[view.getUint16(i+29,true)-1];
        if (date!==undefined) opinion.date = date;
        if (friendSince!==undefined) opinion.friendSince = friendSince;
      }
    }
    return result;
  }
  function prepareMemory(data) {
    if (!data) return;
    if (preparedMemory.has(data)) return preparedMemory.get(data);
    const packed = data.memoryV1;
    const fromPacked = !data.memory && Array.isArray(packed?.[0]) && packed[1] && typeof packed[1]==='object';
    const memory = data.memory ?? unpackMemory(packed);
    const dates = fromPacked ? packed[0] : [];
    const cache = {dates,dateIds:new Map(dates.map((date,index)=>[date,index+1])),
      actors:fromPacked ? packed[1] : {},dirty:new Set(fromPacked ? [] : Object.keys(memory))};
    delete data.memoryV1;
    // Electron snapshots use enumerable properties. Only the save serializer
    // needs every simulated bot's private relationships.
    Object.defineProperty(data,'memory',{value:memory,writable:true,configurable:true,enumerable:false});
    Object.defineProperty(data,'toJSON',{configurable:true,value() {
      const {dirty,actors} = cache;
      return dirty.size || Object.keys(actors).length ? {...this,memoryV1:packMemory(this.memory,cache)} : {...this};
    }});
    preparedMemory.set(data,cache);
    return cache;
  }
  function memoryIndex(memory, protectedPeer) {
    const heap = [];
    const indices = new Map();
    let order = 0;
    let size = 0;
    function before(a,b) {
      if (a.wins !== b.wins) return a.wins < b.wins;
      if (a.date !== b.date) return a.date < b.date;
      return a.numeric !== b.numeric ? a.numeric < b.numeric : a.order < b.order;
    }
    function swap(a,b) {
      const peer = heap[a];
      heap[a] = heap[b];
      heap[b] = peer;
      indices.set(heap[a].key,a);
      indices.set(peer.key,b);
    }
    function fix(index) {
      if (index && before(heap[index],heap[(index-1)>>1])) {
        while (index) {
          const parent = (index-1)>>1;
          if (!before(heap[index],heap[parent])) break;
          swap(index,parent);
          index = parent;
        }
      } else {
        for (let child=index*2+1; child<heap.length; child=index*2+1) {
          if (child+1 < heap.length && before(heap[child+1],heap[child])) child++;
          if (!before(heap[child],heap[index])) break;
          swap(index,child);
          index = child;
        }
      }
    }
    function add(key, opinion) {
      size++;
      if (key === protectedPeer) return;
      const numeric = Number(key);
      const index = heap.length;
      heap.push({key,wins:opinion.wins,date:opinion.date,
        numeric:numeric>=0 && numeric<4294967295 && String(numeric)===key ? numeric : Infinity,order:order++});
      indices.set(key,index);
      fix(index);
    }
    for (const [key,opinion] of Object.entries(memory)) add(key,opinion);
    return {
      protectedPeer,
      evict() {
        if (size < 64 || !heap.length) return;
        const {key} = heap[0];
        delete memory[key];
        size--;
        indices.delete(key);
        const tail = heap.pop();
        if (heap.length) {
          heap[0] = tail;
          indices.set(tail.key,0);
          fix(0);
        }
      },
      set(key,opinion,isNew) {
        if (isNew) return add(key,opinion);
        const index = indices.get(key);
        if (index == null) return;
        const peer = heap[index];
        if (peer.wins === opinion.wins && peer.date === opinion.date) return;
        peer.wins = opinion.wins;
        peer.date = opinion.date;
        fix(index);
      }
    };
  }

  function remember(state,actor,other,side,won,mode) {
    prepareMemory(state.rlcRanked).dirty.add(String(actor));
    const memory = state.rlcRanked.memory[actor] ??= {};
    const newPeer = !memory[other];
    const protectedPeer = String(state.userPlayerId);
    let indexed = memoryIndexes.get(memory);
    if (!indexed || indexed.protectedPeer !== protectedPeer) {
      indexed = memoryIndex(memory,protectedPeer);
      memoryIndexes.set(memory,indexed);
    }
    // Drop the lowest-priority existing opponent before recording a new one.
    // The local user's entry is never a candidate for eviction.
    if (newPeer) indexed.evict();
    const opinion = memory[other] ??= { wins:0,losses:0,against:0,chemistry:0,frustration:0 };
    const temperament = side ? randomFrom('temperament:'+actor)() : 0;
    opinion.mode = mode;
    opinion.date = state.currentDate;
    if (side && won) {
      opinion.wins++;
      opinion.chemistry = Math.min(20,opinion.chemistry+1+temperament);
      opinion.frustration = Math.max(0,opinion.frustration-1);
      if (opinion.wins >= 3 && opinion.chemistry >= 4) opinion.friendSince ??= state.currentDate;
    } else if (side) {
      opinion.losses++;
      opinion.frustration = Math.min(20,opinion.frustration+(opinion.losses > 1 ? .75+temperament : .25));
    } else opinion.against++;
    indexed.set(String(other),opinion,newPeer);
  }

  function socialNotice(social,kind,name) {
    const id = social.nextNotice = (social.nextNotice || 0)+1;
    const notices = social.notices ??= [];
    notices.push({ id,kind,name,at:Date.now() });
    if (notices.length > 12) notices.shift();
  }

  function socialChance(state,id,kind) {
    prepareMemory(state.rlcRanked);
    const me = state.players.find(player => player.id === state.userPlayerId);
    if (!me) return 0;
    const bot = [...state.players,...extras(state),...Object.values(state.rlcRanked?.generated || {})].find(player => player.id === id);
    if (!bot) return .28;
    const opinion = state.rlcRanked?.memory?.[id]?.[me.id];
    const teammate = me.teamId >= 0 && me.teamId === bot.teamId;
    if (kind === 'friend' && (opinion?.wins || opinion?.losses || teammate)) return 1;
    if (kind === 'party-accept' && teammate) return .98;
    const mode = opinion?.mode || 2;
    const gap = rating(state,bot,mode).mmr-rating(state,me,mode).mmr;
    const outgoing = randomFrom('sociability:'+id)();
    const club = state.teams?.find(team => team.id === me.teamId);
    const reach = Math.min(.13,Math.log10(1+Math.max(0,me.followers || 0))/65 +
      Math.log10(1+Math.max(0,club?.followers || 0))/130 + (club?.region ? .015 : 0));
    const skillGap = gap > 0 ? -Math.min(.62,gap/580) : Math.min(.27,-gap/900);
    return Math.max(.03,Math.min(.96,.27+outgoing*.28+reach+skillGap+
      (opinion?.wins ? .15 : 0)+(opinion?.chemistry || 0)*.023-(opinion?.frustration || 0)*.027-
      (kind==='party' || kind==='party-accept' ? .06 : 0)));
  }

  function activity(player) {
    const random = randomFrom('activity:' + player.id + ':' + player.name);
    // Individual preferences affect the draw, not a permanent queue assignment.
    return [.12+random()*.22,.77+random()*.25,.09+random()*.16];
  }

  const sessionCache=new WeakMap();
  function sessionProfile(player){
    let item=sessionCache.get(player);
    if(!item||item.name!==player.name||item.id!==player.id||item.rating!==player.rating||item.real!==player.real){
      item={name:player.name,id:player.id,rating:player.rating,real:player.real,weights:activity(player),base:[]};
      sessionCache.set(player,item);
    }
    return item;
  }
  function simulateDay(state, date, batch) {
    if (!Array.isArray(state.players) || !datePattern.test(date)) return;
    const data = state.rlcRanked ??= initialState();
    if (data.simulatedThrough && data.simulatedThrough >= date) return;
    upgrade(state);
    const teams = new Map((state.teams || []).filter(team => team.id >= 0).map(team => [team.id,team]));
    const booked = new Set((state.fixtures || []).filter(fixture => fixture.date === date && !fixture.rlcRanked)
      .flatMap(fixture => [fixture.homeId,fixture.awayId]));
    // A multi-day advance runs synchronously after the Hub settles the roster.
    // Rebuild it on the next advance so transfers and edits remain visible.
    const roster = batch?.roster ?? [...state.players,...extras(state)];
    if (batch) batch.roster = roster;
    const actors = roster.filter(player => !player.retired && player.id !== state.userPlayerId &&
        !(booked.has(player.teamId) && teams.has(player.teamId)))
      .map(player => {
        const random = randomFrom('session:' + date + ':' + player.id);
        const games = [0,0,0];
        if (random() < .04) return { player,games };
        const weights = sessionProfile(player).weights;
        const roll=random()*(weights[0]+weights[1]+weights[2]);
        const main=roll<weights[0]?0:roll<weights[0]+weights[1]?1:2;
        games[main] = 4 + Math.floor(random()*6);
        for (const index of [0,1,2]) {
          if (index !== main && random() < Math.min(.85,weights[index])) games[index] = 2 + Math.floor(random()*4);
        }
        return { player,games };
      });
    const counts = data.simulated ??= {};
    // Defer creating a persistent bot-to-bot relationship until a pair
    // actually queues together twice. Preserve both results when they do.
    function teammate(player,peer,won,mode){
      const {id,actor}=player;
      if(!data.memory?.[id]?.[peer]){
        // Each actor only has a handful of partners per day. Keep first results across modes.
        const first=actor.partners??=[];
        let at=0;
        while(at<first.length&&first[at]!==peer)at+=2;
        if(at===first.length){first.push(peer,won?mode:-mode);return}
        const prior=first[at+1];
        first[at]=first[first.length-2];first[at+1]=first[first.length-1];
        first.length-=2;
        remember(state,id,peer,true,prior>0,Math.abs(prior));
      }
      remember(state,id,peer,true,won,mode);
    }
    for (const mode of [1,2,3]) {
      const random = randomFrom('ranked:' + date + ':' + state.userPlayerId + ':' + mode);
      const pool = actors.filter(entry => entry.games[mode-1] > 0)
        .map(actor => {
          const {player,games}=actor;
          const base=player.community||player.generated||player.rlcWorldMmr?seed(player,mode):
            (sessionProfile(player).base[mode]??=seed(player,mode));
          const mmr=rating(state,player,mode,base).mmr;
          const id=player.id;
          const track=counts[id]??={};
          return { actor, id, mmr, ability:base.mmr, remaining:games[mode-1],
            ratings:data.players[id]??={},peaks:(data.peaks??={})[id]??={},record:track[mode]??={wins:0,losses:0},
            floor:player.community || validMmr(player.rlcWorldMmr?.[mode-1]) ? 0 : ssl(mode),sort:mmr+random()*75 };
        });
      const seats = mode*2;
      const blue=new Array(mode),orange=new Array(mode);
      const group=new Array(seats);
      while (pool.length) {
        pool.sort((a,b) => a.sort-b.sort);
        for (let index=0; index<pool.length; index+=seats) {
          group.length=Math.min(seats,pool.length-index);
          for(let i=0;i<group.length;i++)group[i]=pool[index+i];
          const center = group.length<seats ? group.reduce((sum,player) => sum + player.mmr,0)/group.length : 0;
          while (group.length < seats) {
            const mmr = bounded(Math.round(center + random()*40 - 20));
            group.push({ mmr,ability:mmr });
          }
          // Stable insertion sort for 2–6 seats. Equal ratings retain their seeded order.
          for(let i=1;i<seats;i++){
            const item=group[i];
            let j=i;
            while(j&&group[j-1].mmr<item.mmr){group[j]=group[j-1];j--}
            group[j]=item;
          }
          let nb=0,no=0;
          for(let seat=0;seat<group.length;seat++){
            const player=group[seat];
            if(seat%4===0||seat%4===3)blue[nb++]=player;else orange[no++]=player;
          }
          const blueWon=random()<1/(1+10**((skill(orange,mode,'ability')-skill(blue,mode,'ability'))/400));
          const blueSkill=skill(blue,mode),orangeSkill=skill(orange,mode);
          // Background matches form bonds with teammates. Only revisit existing
          // opponent histories, so strangers cannot evict useful social ties.
          for(let seat=0;seat<group.length;seat++){
            const player=group[seat];
            if(player.id==null)continue;
            const onBlue=seat%4===0||seat%4===3,won=onBlue===blueWon;
            const team=onBlue?blue:orange,opponent=onBlue?orange:blue;
            for(const peer of team)if(peer.id!=null && peer!==player)teammate(player,peer.id,won,mode);
            const known=data.memory?.[player.id];
            if(known)for(const peer of opponent)if(peer.id!=null && known[peer.id])remember(state,player.id,peer.id,false,won,mode);
            const own=onBlue?blueSkill:orangeSkill,rival=onBlue?orangeSkill:blueSkill;
            const mmr=bounded(player.mmr+adjustment(player,team,opponent,mode,won,own,rival),player.floor);
            player.remaining--;
            const {ratings,peaks,record}=player;
            peaks[mode] = Math.max(peaks[mode] || 0, player.mmr, mmr);
            ratings[mode] = player.mmr = mmr;
            player.sort = mmr + random()*75;
            record[won ? 'wins' : 'losses']++;
          }
        }
        let remaining=0;
        for(const player of pool)if(player.remaining>0)pool[remaining++]=player;
        pool.length=remaining;
      }
    }
    data.simulatedThrough = date;
  }

  function rewardWin(season,tier){
    if(season.level>=8 || tier<=season.level*3)return;
    if(++season.wins===10){
      season.level++;
      season.wins=0;
    }
  }
  function ensureRewards(state){
    const s=state.rlcSeason;
    if(!s || Number.isInteger(s.level))return;
    s.level=s.wins=0;
    // Older saves only tracked a peak. Reconstruct eligible wins from retained results.
    const left={};
    const eligible=[];
    for(const g of state.rlcRanked?.history||[]){
      if(g.season!==s.number)continue;
      const count=state.rlcRanked?.queues?.[g.mode];
      if(count && left[g.mode]==null && s.placements[g.mode]===10)left[g.mode]=count.wins+count.losses;
      if(left[g.mode]>10&&g.won&&!g.abandoned&&!g.forfeited)eligible.push(g);
      left[g.mode]=(left[g.mode]||0)-1;
    }
    for(const g of eligible.reverse())rewardWin(s,titles.indexOf(rankDetails(g.mmr,g.mode).title)+1);
  }
  function initialState() {
    return { model:4, observationsRevision, next:0, players:{}, peaks:{}, queues:{}, history:[], active:null };
  }

  return { rewardWin,ensureRewards,validMode, startOptions, configureStart, ssl, rank: (mmr,mode) => rankDetails(mmr,mode).title, rankDetails,
    nativeTier: (mmr,mode) => titles.indexOf(rankDetails(mmr,mode).title) + 1, rating, peak, upgrade,
    leaderboard, extras, localTitle, localBotCeiling, findMatch, skill, simulationSkill, adjustment, simulateDay, initialState, remember,
    socialNotice, socialChance };
}

function installCareerRanked(engine, rules, scoreBug, curtain) {
  const keys = ['setDayNote','fixtureById','teamById','sideLineup','lineupFor','userSideId','applyUserResult','nextUserSeries','migrateState'];
  if (!engine || !keys.every(key => typeof engine[key] === 'function') || engine.setDayNote.rlcRanked) return false;

  function wrap(key, handler) {
    const native = engine[key];
    engine[key] = Object.assign(function (...args) { return handler.call(this, native, ...args); }, native);
  }
  const active = state => state?.rlcRanked?.active;
  const ownFixture = (state, fixture) => Boolean(fixture?.rlcRanked && active(state)?.fixture.id === fixture.id);
  const ownSide = (state, id) => active(state)?.teams.find(team => team.id === id);
  const fail = rankedError => ({ ok:false, rankedError });

  function cycle(state,date=state?.currentDate){
    if(state?.userPlayerId==null||!Number.isFinite(Date.parse(date)))return;
    engine.rlcWelcome?.(state);
    const season=state.rlcSeason??={number:25,start:date,placements:{},best:0};
    rules.ensureRewards(state);
    const data=state.rlcRanked;
    if(data?.active)return;
    for(;;){
      const start=new Date(season.start);
      const next=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+5,0));
      next.setUTCDate(Math.min(season.anchor||start.getUTCDate(),next.getUTCDate()));
      if(!Number.isFinite(next.getTime()))return;
      season.ends=next.toISOString().slice(0,10);
      if(next.getTime()>Date.parse(date))break;
      season.anchor??=start.getUTCDate();
      if(season.level)engine.rlcSeasonAward?.(state,season.number,season.level);
      if(data){
        data.queues={};
        const ratings=data.players?.[state.userPlayerId];
        for(const size of [1,2,3])if(Number.isFinite(ratings?.[size]))
          ratings[size]=Math.round(ratings[size]*.9+60);
      }
      Object.assign(season,{number:season.number+1,start:next.toISOString().slice(0,10),placements:{},best:0,level:0,wins:0});
    }
  }

  function newsroom(s){
    if(s?.mode!=='player'||!Number.isSafeInteger(s.nextId)||!s.players||!s.teams)return;
    const me=s.players.find(p=>p.id===s.userPlayerId),club=s.teams.find(t=>t.id===s.userTeamId);
    if(!me)return;
    const y=s.social??={posts:[]},m=y.careerPress??={memory:{},former:[],stories:[],topics:[]};
    const today=s.currentDate,age=d=>(Date.parse(today)-Date.parse(d))/86400000;
    const t=(en,fr)=>String(y.yLanguage||y.yDmLang||s.lang||'en').startsWith('fr')?fr:en;
    const team=club&&!s.freeAgency?club.id:null,coach=club?.rlcMentalCoach;
    const live=p=>p&&p!==me&&!p.retired&&!y.yBlocked?.[p.id];
    const by=id=>s.players.find(p=>p.id===id&&live(p));
    const mate=s.players.find(p=>live(p)&&team!=null&&p.teamId===team);
    const cap=n=>Math.min(100,Math.max(0,n)),trust=n=>s.trust=cap((s.trust??50)+n);
    const key='club:'+team,staff='coach:'+(coach?.id??team);
    function remember(k,event,detail,change=0){
      const h=m.memory[k]??={score:50,events:[]};
      h.score=cap(h.score+change);
      h.events=[...h.events,{date:today,event,detail,club:team}].slice(-8);
    }
    function bond(p,n){
      if(!p)return;
      const link=(y.yRelationships??={})[p.id]??={used:0,kinds:[]};
      link.trust=cap((link.trust??s.playerTalk?.synergy?.[p.id]?.n??50)+n);
      if(Number.isFinite(p.morale))p.morale=cap(p.morale+Math.sign(n)*2);
    }
    function post(a,kind,text,tag,reply,role){
      if(!a||!text||kind==='player'&&!live(a))return;
      const row={id:s.nextId++,date:today,kind,authorId:a.id,name:a.name,handle:a.handle||engine.handleFor?.(a.name)||a.name,
        followers:a.followers||0,verified:kind==='team'||a.followers>=50000,text,likes:0,replies:0,reposts:0,views:0,
        rlcMedia:tag,rlcSubject:text,rlcRole:role||kind};
      if(reply){row.replyTo=reply.id;row.targetId=reply.authorId;reply.replies=(reply.replies||0)+1}
      (y.posts??=[]).unshift(row);
      if(y.posts.length>220)(y.archive??=[]).unshift(...y.posts.splice(220));
      m.topics=[{date:today,tag},...m.topics].slice(0,30);
      return row;
    }
    function news(headline,body){
      const a={headline,body,category:'player',teamId:team,playerId:me.id,data:{kind:'pressUpdate'}};
      if(engine.pushNews)engine.pushNews(s,()=>((s.nextId%97)/97),a);
      else (s.news??=[]).unshift({...a,id:s.nextId++,date:today});
    }
    function dm(id,line,urgent=false,request){
      if(id===-1){if(!coach)return;engine.rlcMediaCoach?.(s)}
      if(id!==-1&&!by(id)||y.yBlocked?.[id])return;
      const threads=y.yDms??={},log=threads[id]||[];
      if(!urgent&&(age(y.yLastInitiative)<10||age(log.at(-1)?.date)<5||log.at(-1)?.initiated||
        age([...log].reverse().find(v=>v.initiated)?.date)<30||age(y.yInvitationDates?.[request])<30))return;
      if(!urgent)(y.yInvitationDates??={})[request]=today;
      y.yDmSeq=(y.yDmSeq||0)+1;
      threads[id]=[...log,{uid:y.yDmSeq,date:today,mine:false,text:line,dmLang:t('en','fr'),initiated:true,yUnread:true,
        pressRequest:request,pressClub:team,dmIntent:'initiative'}].slice(-80);
      y.yLastInitiative=today;
      return true;
    }
    function schedule(p){
      const a=p.choice,peer=by(a==='back'?p.mate:p.peer??p.rival??p.target),profile=engine.rlcYCharacter?.(peer||mate||me,s)?.traits||{};
      const severe=['coach','club','leak'].includes(a);
      const feud=a==='taunt'||!p.written&&!p.priorAnswer&&a==='bold'&&(p.kind==='drama'||p.us>p.them);
      const impact=1+Number(me.followers>=50000)+Number(!!p.major)+Number((profile.sensitivity||0)>65);
      const penalty=4+2*impact+Math.floor((y.yReputationDebt||0)/10);
      if((!m.promise||m.promise.club!==team)&&(a==='promise'||!p.written&&!p.priorAnswer&&p.kind==='contract'&&a==='bold')){
        m.promise={club:team,title:a==='bold',date:today,quote:p.statement,impact};
      }
      if(a==='exit'){
        remember(key,'departure',p.statement,-8);
        trust(-4);
      }
      if(a==='back'&&peer){
        bond(peer,6+impact);remember('player:'+peer.id,'support',p.statement,10);
      }
      if(severe){
        trust(-penalty);
        remember(key,a,p.statement,-penalty);
        remember(staff,a,p.statement,-penalty);
        if(a==='leak'){
          p.fine=Math.floor(Math.max(0,Math.min((s.wallet?.balance||0)*.05,(me.wage||0)*.25)));
          if(p.fine)s.wallet.balance-=p.fine;
          y.yReputationDebt=Math.min(100,(y.yReputationDebt||0)+penalty);
        }
      }
      if(feud&&peer){
        const rival=(y.yRivals??={})[peer.id]??={};
        if(!rival.active){rival.since=today;delete rival.closed;delete rival.publicId}
        rival.active=true;rival.latest=today;delete rival.peace;delete rival.apology;
        bond(peer,-penalty);remember('player:'+peer.id,'rivalry',p.statement,-penalty);
      }
      if(a==='sorry'||!p.written&&!p.priorAnswer&&p.kind==='drama'&&a==='team'&&p.peer!=null){
        settle(p.peer!=null?peer:null);return;
      }
      if(severe||feud||['exit','back'].includes(a)){
        m.stories=m.stories.filter(d=>!(d.club===team&&(severe&&d.severe||feud&&d.feud&&d.peer===peer?.id||a===d.action&&d.peer===peer?.id)));
        m.stories.push({club:team,date:today,stage:0,peer:peer?.id,quote:p.statement,action:a,severe,feud,impact});
        m.stories=m.stories.slice(-6);
      }
    }
    function settle(peer){
      for(const d of m.stories)if(d.club===team&&(peer?d.peer===peer.id:d.severe))d.closed=true;
      const rival=y.yRivals?.[peer?.id];
      if(rival?.active){rival.apology=today;rival.wait=2}
      bond(peer,4);trust(2);
      remember(key,'apology',peer?.name||club?.name,3);
      if(peer)remember('player:'+peer.id,'apology',me.name,4);
      post(club,'team',me.name+t(' has opened talks to clear the air.',' a accepté de discuter pour apaiser les tensions.'),'FairPlay');
    }
    function result(f,opp,us,them){
      if(m.fixture===f.id)return;
      m.fixture=f.id;
      const win=us>them,stage=String(f.stage||''),final=/^(grand[ _-]?)?final$/i.test(stage);
      const event=s.events?.find(e=>e.id===f.eventId);
      const qualifier=/qualif/i.test([stage,event?.kind,event?.name].join(' '));
      const major=final||qualifier||/playoff|semi|quarter|knockout/i.test(stage);
      const strength=id=>{const ps=s.players.filter(p=>!p.retired&&p.teamId===id).map(p=>p.rating||0).sort((a,b)=>b-a).slice(0,3);return ps.reduce((a,b)=>a+b,0)/(ps.length||1)};
      const gap=strength(team)-strength(opp?.id);
      m.losses=win?0:(m.losses||0)+1;
      let question=win&&m.former.includes(opp?.id)?['How does beating your former club feel?','Que ressens-tu après avoir battu ton ancien club ?']:
        major&&!win&&gap>=5?['You were favourites. What went wrong?','Vous étiez favoris. Comment expliquer cette défaite ?']:
        major&&win&&gap<=-5?['What does this breakthrough mean for a team of your size?','Que représente cet exploit pour une petite structure comme la vôtre ?']:
        m.losses>=3?['How will you stop this losing streak?','Comment mettre fin à ces '+m.losses+' défaites de suite ?']:null;
      if(qualifier&&win&&gap<=-5&&final){
        const id='qualification:'+team;
        if(!m.memory[id]){
          remember(id,'first qualifying final won',event?.name||stage);
          question=['What does winning a qualifier as underdogs mean to this club?','Que représente cette victoire en finale des qualifications pour un club aussi peu attendu ?'];
        }
      }
      const v=m.promise;
      if(v&&v.club===team&&(!v.title||final&&!qualifier)){
        delete m.promise;
        const delta=(win?350:-180)*v.impact;
        me.followers=Math.max(0,(me.followers||0)+delta);trust(win?4:-4);
        remember(key,win?'kept':'broken',v.quote,win?6:-6);
        question=['You said “'+v.quote+'” How do you feel now?','Tu avais dit « '+v.quote+' ». Et maintenant ?'];
        const line=me.name+t(win?' delivers':' falls short',win?' tient parole':' manque son objectif');
        news(line,v.quote);post(engine.creatorList?.()?.[0],'creator',line+' · '+v.quote,'Flashback');
      }
      return {question,major,rival:s.players.find(p=>live(p)&&p.teamId===opp?.id)?.id};
    }
    function daily(){
      if(m.day===today||s.liveGame||s.pendingMatch!=null)return;
      m.day=today;
      const creators=engine.creatorList?.()||[],day=Math.floor(Date.parse(today)/86400000);
      if(!Number.isFinite(day))return;
      const writer=creators[day%creators.length],host=creators[(day+1)%creators.length];
      const cast=(line,tag,role='journalist')=>post(writer,'creator',line,tag,null,role);
      const roster=s.players.filter(p=>live(p)&&p.teamId===team&&team!=null);
      if(m.inquiry&&(m.inquiry.club!==team||age(m.inquiry.date)>3))delete m.inquiry;
      if(m.team!==team){
        m.team=team;m.roster=null;m.losses=0;delete m.bench;
        if(m.promise?.club!==team)delete m.promise;
      }
      const ids=roster.map(p=>p.id);
      if(m.roster&&club){
        for(const id of m.roster.filter(id=>!ids.includes(id))){
          const old=by(id);if(!old)continue;
          remember('player:'+id,'former teammate',club.name);
          post(club,'team',t('Thank you, ','Merci ')+old.name+'!','Roster');
        }
        for(const p of roster.filter(p=>!m.roster.includes(p.id)))post(club,'team',t('Welcome ','Bienvenue ')+p.name+'!','Roster');
      }
      m.roster=ids;
      if(team!=null&&club.lineup?.length>=3){
        const out=!club.lineup.includes(me.id);
        if(m.bench!==out&&(out||m.bench!=null))queuePress(s,{id:'bench-'+today,kind:'drama',opponent:club.name,
          question:out?['How do you feel about being on the bench?','Comment vis-tu ta mise sur le banc ?']:['What changed to earn your spot back?','Comment as-tu retrouvé ta place ?']});
        m.bench=out;
      }
      const conflict=y.posts?.find(p=>p.yPublicConflict&&age(p.date)<=2&&y.yRivals?.[p.authorId]?.active&&by(p.authorId));
      if(conflict&&team!=null&&m.lastConflict!==conflict.id){
        m.lastConflict=conflict.id;
        remember('player:'+conflict.authorId,'public conflict',conflict.text?.slice(0,120)||conflict.name,-5);
        if(!m.stories.some(d=>d.feud&&d.peer===conflict.authorId)&&!y.yRelationships?.[conflict.authorId]?.yComplaint)
          m.stories.push({club:team,date:conflict.date,stage:0,peer:conflict.authorId,quote:conflict.text?.slice(0,120)||conflict.name,author:conflict.name,action:'dispute',feud:true,impact:1});
      }
      for(const d of m.stories){
        if(d.closed||team!==d.club||age(d.date)<d.stage+1)continue;
        const p=by(d.peer),line=(d.author||me.name)+' « '+d.quote+' »',tag=d.feud?'Rivalry':'Press';
        if(d.feud&&(!y.yRivals?.[d.peer]?.active||y.yRivals?.[d.peer]?.apology)){d.closed=true;continue}
        switch(++d.stage){
          case 1:{
            const root=cast((d.author?'Y · ':t('Interview recap · ','Retour sur l’interview · '))+line,tag);
            if(p&&!d.author)post(p,'player',d.action==='back'?t('Thanks for backing me.','Merci de me soutenir.'):d.feud?t('See you on the pitch.','On se retrouve sur le terrain.'):t('We should discuss this together.','On devrait en parler ensemble.'),tag,root);
            if(d.action==='back'||d.action==='exit')d.closed=true;
            break;
          }
          case 2:{
            const root=post(host,'creator',t('Podcast · What happens next? ','Podcast · Et maintenant ? ')+line,tag,null,'podcast host');
            const fan=creators.find(c=>c!==host&&c.id!==host?.id);
            post(fan,'creator',t('As a fan, I want to hear both sides.','En tant que fan, je veux entendre les deux versions.'),tag,root,'supporter');
            dm(-1,t('We need to talk about that interview. Will you apologise?','Il faut parler de cette interview. Tu comptes présenter tes excuses ?'),true);
            post(club,'team',t('We have asked for a clarification from ','Nous avons demandé des explications à ')+me.name,tag);
            queuePress(s,{id:'response-'+d.date+'-'+d.action,kind:'drama',opponent:club.name,peer:d.peer,
              question:['The club asks for an apology. “'+d.quote+'” How will you respond?','Le club demande des excuses. « '+d.quote+' » Que réponds-tu ?']});
            break;
          }
          default:{
            if(age(d.date)<5){d.stage--;break}
            d.closed=true;trust(-d.impact);
            const reserve=roster.find(p=>!club.lineup?.includes(p.id)&&!p.injured&&!p.suspended);
            const slot=club.lineup?.indexOf(me.id)??-1;
            const bench=s.trust<35&&reserve&&slot>=0&&club.lineup.length===3&&club.playerIds?.includes(reserve.id);
            if(bench){club.lineup[slot]=reserve.id;queuePress(s,{id:'bench-'+today,kind:'drama',opponent:club.name,question:['How do you react to being dropped?','Comment réagis-tu à ta mise sur le banc ?']});m.bench=true}
            news(club.name+t(' · Unresolved dispute',' · Tensions persistantes'),line+(bench?t(' · Dropped from the starting three',' · Écarté du trio titulaire'):''));
          }
        }
      }
      m.stories=m.stories.filter(d=>!d.closed&&d.club===team&&age(d.date)<14);
      if(m.tip&&age(m.tip.date)>=3){
        const tip=m.tip;delete m.tip;
        const p=by(tip.id);
        if(p)post(creators.find(a=>a.id===tip.writer),'creator',p.name+(p.teamId===tip.team?t(' · Confirmed',' · Confirmé'):t(' · Update: no confirmed move to ',' · Rectificatif, aucun transfert confirmé vers ')+tip.name),'Mercato',null,'journalist');
      }
      const pending=s.careerMove?.offers?.find(o=>!o.resolved&&(!o.status||o.status==='pending'));
      if(writer&&pending?.id!=null&&pending.id!==m.requested&&team!=null&&!m.inquiry){
        m.requested=pending.id;
        m.inquiry={id:s.nextId++,club:team,date:today,writer:writer.id,name:writer.name,offer:pending.id};
      }
      if(day%3===0&&writer){
        const pool=s.players.filter(live);
        const upcoming=s.fixtures?.find(f=>!f.played&&!f.rlcRanked&&f.date>=today&&f.homeId!=null&&f.awayId!=null);
        const a=s.teams.find(x=>x.id===upcoming?.homeId),b=s.teams.find(x=>x.id===upcoming?.awayId);
        const free=pool.find(p=>p.teamId==null||p.teamId<0);
        const top=[...pool,me].sort((a,b)=>((b.rating||0)+Math.log10(1+(b.followers||0)))-((a.rating||0)+Math.log10(1+(a.followers||0)))).slice(0,5);
        switch(day%5){
          case 0:if(free){post(free,'player','LFT · '+t('Open to trials','Disponible pour des essais'),'LFT');break}
          case 1:if(a&&b){
            const root=cast(t('Prediction · ','Pronostic · ')+a.name+' vs '+b.name+' → '+(day%2?a:b).name,'Predictions','analyst');
            if(host?.id!==writer.id)post(host,'creator',t('My pick is ','Je vois plutôt ')+(day%2?b:a).name+' !','Predictions',root,'analyst');break
          }
          case 2:{
            const reliability=45+Array.from(writer.name||'').reduce((n,c)=>n+c.charCodeAt(0),0)%51;
            const listed=pool.find(p=>p.transferListed),p=day%100<reliability?listed:pool[day%pool.length];
            const teams=s.teams.filter(x=>x.id!==p?.teamId&&x.id>=0),dest=p&&teams[day%teams.length];
            if(dest){
              cast(t('Rumour','Rumeur')+' ('+reliability+'%) · '+p.name+' → '+dest.name+' ?', 'Mercato');
              m.tip={date:today,id:p.id,writer:writer.id,team:dest.id,name:dest.name};
              if(team===dest.id)queuePress(s,{id:'replacement-'+today,kind:'rumor',opponent:p.name,question:['Could '+p.name+' take your spot?',p.name+' pourrait prendre ta place ?']});
              break;
            }
          }
          case 3:if(top.length)cast(t('Community · Top 5 ','Classement communautaire · Top 5 ')+top.map(p=>p.name).join(' / '),'Top5','community analyst');break;
          default:if(a&&b)cast(t('Podcast · How can ','Podcast · Comment ')+b.name+t(' counter ',' peut contrer ')+a.name+' ?','Podcast','tactical analyst');
        }
      }
      if(day%7===0&&!s.rlcDynamics?.trial&&!(age(y.yLastInitiative)<10)){
        const old=s.players.find(p=>live(p)&&m.memory['player:'+p.id]?.events.some(e=>e.event==='former teammate')&&p.teamId!==team);
        const rookie=roster.find(p=>p.age<=19),rival=s.players.find(p=>live(p)&&y.yRivals?.[p.id]?.active);
        const free=s.players.find(p=>live(p)&&(p.teamId==null||p.teamId<0));
        const pool=[[old,'Can we clear the air and play together again?','On se réconcilie et on rejoue ensemble ?'],
          [rookie,'Could you help me with rotations?','Tu peux me conseiller sur les rotations ?'],
          [rival,'Settle it in ranked?','On règle ça en ranked ?'],
          [free,'I’m putting a team together. Interested?','Je monte une équipe. Ça te tente ?'],
          [me.transferListed&&old,'Can we discuss a transfer in private?','On peut parler transfert en privé ?']].filter(v=>v[0]);
        if(pool.length){
          const [p,en,fr]=pool[(day/7)%pool.length];
          const type=({'Can':'reconcile','Could':'mentor','Settle':'rival','I’m':'recruit'})[en.split(' ')[0]];
          const request=en.includes('transfer')?'transfer':type;
          if(dm(p.id,t(en,fr),false,request))remember(p.id===-1?staff:'player:'+p.id,request,t(en,fr));
        }
      }
    }
    function verify(text){
      const q=m.inquiry;
      if(!q||q.club!==team||age(q.date)>3||![q.id+'/confirm',q.id+'/pass'].includes(text))return false;
      if(text.endsWith('/confirm')){
        if(!s.careerMove?.offers?.some(o=>o.id===q.offer&&!o.resolved&&(!o.status||o.status==='pending')))return false;
        const line=t('Exclusive · ','Exclusivité · ')+me.name+t(' confirms an offer. No deal yet.',' confirme une offre. Rien de signé.');
        post(engine.creatorList?.()?.find(p=>p.id===q.writer),'creator',line,'Mercato',null,'journalist');
        news(line,q.name);trust(-3);remember(key,'disclosure',line,-4);
      }
      delete m.inquiry;return true;
    }
    return {daily,result,schedule,m,mate,remember,post,verify};
  }
  function queuePress(state,p){
    if(state?.mode!=='player'||state.freeAgency||state.userTeamId==null||state.userTeamId<0)return;
    const history=state.rlcPressSeen??=[];
    if(history.includes(p.id)||state.rlcPress?.id===p.id)return;
    history.push(p.id);if(history.length>80)history.shift();
    const room=newsroom(state),mate=room?.mate;
    const options={
      coach:['I disagree with the coach.','Je conteste les choix du coach.'],
      club:['Management let us down.','La direction nous a lâchés.'],
      exit:['I am requesting a transfer.','Je demande mon transfert.'],
      promise:['We will win our next series.','On gagnera la prochaine série.']
    };
    if(mate)options.back=['I stand by '+mate.name+'.','Je soutiens '+mate.name+'.'];
    if(p.rival!=null||p.peer!=null)options.taunt=['They won’t stand a chance.','Ils n’ont aucune chance.'];
    if(p.kind==='drama'&&(p.peer!=null||room?.m.stories.length))options.sorry=['I apologise publicly.','Je présente mes excuses publiques.'];
    if(p.kind==='contract'||p.offer)options.leak=['I can confirm private contract talks.','Je confirme des discussions contractuelles confidentielles.'];
    if(room?.m.promise)delete options.promise;
    if(p.followup)delete options.leak;
    const item={...p,options,mate:mate?.id,date:state.currentDate,club:state.userTeamId};
    const current=state.rlcPress;
    if(current&&!current.choice&&current.club===item.club&&current.date===state.currentDate){
      const queue=state.rlcPressQueue??=[];
      if(queue.length<5)queue.push(item);
    }else{
      state.rlcPress=item;
      state.rlcPressQueue=[];
    }
  }
  function contract(state){
    if(state?.mode!=='player')return;
    const p=state.players?.find(v=>v.id===state.userPlayerId);
    if(p)return {club:state.userTeamId,wage:p.wage,term:p.contractSeasons,free:state.freeAgency};
  }
  function pressEvents(state,before){
    const now=contract(state);
    if(!now||now.free||state.pendingMatch!=null||state.liveGame)return;
    const club=engine.teamById(state,now.club);
    if(!club)return;
    if(before&&(before.free||before.club!==now.club||now.term>before.term||now.wage!==before.wage&&now.wage!=null&&before.wage!=null))
    {
      const room=newsroom(state),move=!before.free&&before.club!==now.club;
      if(move&&room&&room.m.move!==[before.club,now.club,state.currentDate].join('/')){
        room.m.move=[before.club,now.club,state.currentDate].join('/');
        delete room.m.promise;delete room.m.inquiry;room.m.losses=0;
        room.m.former=[...new Set([...room.m.former,before.club])];
        room.remember('club:'+before.club,'departure',club.name,-5);
        for(const id of room.m.roster||[])room.remember('player:'+id,'former teammate',club.name);
        room.post(club,'team',club.name+' · '+state.players.find(p=>p.id===state.userPlayerId).name+' ✓','Mercato');
      }
      queuePress(state,{id:['deal',now.club,now.wage,now.term,state.currentDate].join('-'),kind:'contract',opponent:club.name,
        question:move?['What do you say to fans questioning this move?','Que réponds-tu aux supporters qui contestent ton transfert ?']:null});
    }
    if(state.rlcPress?.kind==='contract'&&state.rlcPress.date===state.currentDate&&!state.rlcPress.choice)return;
    const fresh=row=>row?.id!=null&&row.date<=state.currentDate&&Date.parse(state.currentDate)-Date.parse(row.date)<=2*86400000;
    const offer=state.careerMove?.offers?.find(row=>row?.id!=null&&!row.resolved&&(!row.status||row.status==='pending'));
    const drama=state.social?.posts?.find(p=>p.yPublicConflict&&fresh(p)&&state.social.yRivals?.[p.authorId]?.active);
    if(drama)queuePress(state,{id:'dispute-'+drama.id,kind:'drama',opponent:drama.name,peer:drama.authorId});
    const rumor=state.news?.find(n=>fresh(n)&&!['pressUpdate','interview'].includes(n.data?.kind)&&(n.playerId===state.userPlayerId||n.teamId===now.club)&&
      /rumou?r|rumeur|linked with|in talks|interest in|approach|discussion|convoite/i.test([n.category,n.data?.kind,n.headline].join(' ')));
    if(rumor)queuePress(state,{id:'rumor-'+rumor.id,kind:'rumor',opponent:rumor.headline?.slice(0,115)||club.name});
    else if(offer)queuePress(state,{id:'offer-'+now.club+'-'+offer.id,offer:true,kind:'rumor',opponent:club.name});
    else if(state.careerMove?.request)queuePress(state,{id:'exit-'+now.club+'-'+state.season,kind:'rumor',opponent:club.name});
  }
  function publishInterview(state,item,player,fr){
    if(item.choice==='skip'||!Number.isSafeInteger(state.nextId))return;
    const topic=item.kind||'series';
    const statement=item.quote||({
      contract:[['I owe this contract to the team.','Ce contrat, je le dois au collectif.'],['I signed to win titles.','J’ai signé pour gagner des titres.'],['I’ll let my performances speak.','Je laisserai mes performances parler.']],
      rumor:[['I stand by my teammates.','Je reste solidaire de mes coéquipiers.'],['I’m keeping my options open.','Je garde toutes les portes ouvertes.'],['I won’t speculate about transfers.','Je ne spéculerai pas sur le mercato.']],
      drama:[['I want to sort this out privately.','Je veux régler ça en privé.'],['I stand by what I said.','Je maintiens mes propos.'],['Let’s leave this behind and play.','Tournons la page et jouons.']],
      series:[item.us>item.them?['The team made the difference.','Le collectif a fait la différence.']:['I take responsibility for the loss.','J’assume cette défaite.'],item.us>item.them?['Our rivals will need to step up.','Nos rivaux vont devoir hausser leur niveau.']:['Our rotations cost us the series.','Nos rotations nous ont coûté la série.'],['We have work to do in practice.','On a du travail à l’entraînement.']]
    })[topic][['team','bold','quiet'].indexOf(item.choice)][Number(fr)];
    item.statement=statement;
    const headline=player.name+' · '+({contract:fr?'Nouveau contrat':'New contract',drama:fr?'Tensions avec '+item.opponent:'Dispute with '+item.opponent,rumor:fr?'Rumeur de transfert':'Transfer rumor',series:item.us+'–'+item.them+' vs '+item.opponent})[topic];
    const article={headline,body:item.opponent+' — « '+statement+' »',category:topic==='rumor'||topic==='contract'?'transfer':'player',playerId:player.id,teamId:item.club,data:{kind:'interview',press:item.id}};
    if(engine.pushNews)engine.pushNews(state,()=>((state.nextId%97)/97),article);
    else (state.news??=[]).unshift({...article,id:state.nextId++,date:state.currentDate,source:'Y',writer:'Press'});
    const social=state.social??={posts:[]};
    const list=engine.creatorList?.()||[];
    const author=list[state.nextId%list.length]||state.players.find(p=>p.teamId===item.club&&p.id!==player.id&&!p.retired&&!social.yBlocked?.[p.id]);
    if(!author)return;
    const response=item.choice==='bold'?(fr?'Ça va faire réagir le vestiaire.':'That will get the locker room talking.'):
      item.choice==='team'?(fr?'Un discours qui rassemble.':'That brings the team together.'):(fr?'La réponse viendra sur le terrain.':'The next game will tell us more.');
    const post={id:state.nextId++,date:state.currentDate,kind:list.length?'creator':'player',authorId:author.id,name:author.name,
      handle:author.handle||engine.handleFor?.(author.name)||author.name,followers:author.followers||0,verified:author.followers>=50000,
      text:player.name+' « '+statement+' » '+response,rlcInterview:item.id,rlcSubject:headline+' — '+statement,likes:0,replies:0,reposts:0,views:0};
    social.posts??=[];social.posts.unshift(post);
    if(social.posts.length>220)(social.archive??=[]).unshift(...social.posts.splice(220));
  }
  for(const key of ['answerCareerOffer','completeTransfer','signComeback','answerContractCounter','processContractTalks','setTransferRequest','fastCareerOffers']){
    if(typeof engine[key]==='function')wrap(key,function(native,state,...args){
      const prior=contract(state);
      const result=native.call(this,state,...args);
      if(state?.players){engine.rlcWelcome?.(state);pressEvents(state,prior)}
      return result;
    });
  }
  function press(state,fixture){
    if(state.mode!=='player'||!fixture?.played||fixture.spectating||fixture.rlcRanked||
      ![fixture.homeId,fixture.awayId].includes(state.userTeamId)||state.rlcPress?.id===fixture.id)return;
    const home=fixture.homeId===state.userTeamId;
    const [us,them]=home?[fixture.homeWins,fixture.awayWins]:[fixture.awayWins,fixture.homeWins];
    if(!Number.isInteger(us)||!Number.isInteger(them)||us===them)return;
    const opponent=engine.teamById(state,home?fixture.awayId:fixture.homeId);
    queuePress(state,{id:fixture.id,opponent:opponent?.name||'—',us,them,...newsroom(state)?.result(fixture,opponent,us,them)});
  }
  wrap('setDayNote', function (native, state, day, text) {
    if(day==='rlc-media/v1')return newsroom(state)?.verify(text)?{ok:true}:fail('expired');
    if(day==='rlc-interview/v1'){
      const item=state?.rlcPress;
      const player=state?.players?.find(p=>p.id===state.userPlayerId);
      let custom,interpretation,live;
      if(typeof text==='string'&&text.startsWith('{')){
        try{
          const packet=JSON.parse(text);
          if(packet?.live===true){
            if(typeof packet.answer!=='string'||packet.answer.length>1800||state.mode!=='player'||state.freeAgency||state.liveGame||state.pendingMatch!=null)return fail('invalid');
            live=packet;text=packet.answer;
          }
        }catch{return fail('invalid')}
      }
      if(typeof text==='string'&&text.startsWith('{')){
        let input;
        try{input=JSON.parse(text)}catch{return fail('invalid')}
        if(!input||!item||input.id!==item.id||typeof input.statement!=='string'||
          state.mode!=='player'||state.freeAgency||state.liveGame||state.pendingMatch!=null)return fail('invalid');
        custom=input.statement.trim().replace(/\s+/g,' ');
        if(!custom||custom.length>240||/[<>\x00-\x1f\u202a-\u202e]/.test(custom))return fail('invalid');
        const label=input.impact??input.tone??'neutral';
        if(!['neutral','quiet','team','bold','back','sorry','coach','club','promise','taunt','departure'].includes(label))return fail('invalid');
        interpretation=label==='neutral'?'quiet':label;
        if(interpretation==='back'&&(!item.options?.back||!state.players.some(p=>p.id===item.mate&&p.teamId===item.club&&!p.retired)))interpretation='team';
        if(interpretation==='taunt'&&!item.options?.taunt)interpretation='bold';
        if(interpretation==='sorry'&&!item.options?.sorry)interpretation='team';
        if(interpretation==='promise'&&!item.options?.promise)interpretation='bold';
        if(interpretation==='departure')interpretation='exit';
        if(!['team','bold','quiet'].includes(interpretation)&&!Object.hasOwn(item.options||{},interpretation))interpretation='quiet';
        text=item.id+'/'+interpretation+(input.fr?'/fr':'');
      }
      const french=String(text).endsWith('/fr');
      if(french)text=text.slice(0,-3);
      const choice=String(text).split('/')[1];
      if(player&&item?.statement&&choice==='follow'&&text===item.id+'/follow'&&item.club===state.userTeamId&&!item.followup&&!item.followed&&item.date===state.currentDate){
        item.followed=true;
        queuePress(state,{id:'follow-'+item.id,kind:item.kind,peer:item.peer,rival:item.rival,us:item.us,them:item.them,opponent:item.opponent,followup:true,
          question:['You said “'+item.statement+'” What will you do next?','Tu as dit « '+item.statement+' ». Concrètement, quelle suite ?']});
        return {ok:true};
      }
      const option=Object.hasOwn(item?.options||{},choice)&&item.options[choice];
      if(option&&(state.liveGame||state.pendingMatch!=null||state.freeAgency))return fail('busy');
      if(!player||!item||item.choice||item.club!==state.userTeamId||text!==item.id+'/'+choice||
         !option&&!['team','bold','quiet','skip'].includes(choice))return fail('expired');
      const beforeTrust=state.trust??50;
      if(!custom&&choice==='exit'&&!engine.setTransferRequest?.(state,true)?.ok)return fail('transfer');
      item.choice=choice;
      if(item.priorAnswer&&!custom&&['team','bold','quiet'].includes(choice)){
        item.quote=choice==='team'?(french?'On décidera ensemble de la suite.':'We’ll decide together as a team.'):
          choice==='bold'?(french?'Je maintiens ce que j’ai dit.':'I stand by what I said.'):(french?'Je préfère laisser parler nos résultats.':'I’d rather let our results speak.');
      }
      if(custom){item.quote=custom;item.written=true;item.interpretation=interpretation}
      else if(option)item.quote=option[Number(french)];
      const won=item.kind==='contract'||item.us>item.them;
      item.gain=choice==='bold'?(won?350:125):choice==='team'?75:0;
      item.mood=choice==='team'?3:choice==='bold'?-2:choice==='quiet'?1:0;
      // Use the same trust baseline as Y, including legacy player careers.
      item.trust=choice==='team'?2:choice==='bold'?(won?-1:-3):0;
      if(item.trust){
        const links=(state.social??={posts:[]}).yRelationships??={};
        for(const peer of state.players){
          if(peer===player||peer.retired||peer.teamId!==item.club)continue;
          const link=links[peer.id]??={day:null,used:0,kinds:[]};
          const legacy=state.playerTalk?.synergy?.[peer.id]?.n;
          const prior=link.trust??(legacy==null?50:engine.rlcTalk?.synergyOf(state,peer.id)??legacy);
          link.trust=Math.max(0,Math.min(100,prior+item.trust));
        }
      }
      if(item.kind==='drama'&&item.peer!=null){
        const links=state.social.yRelationships??={};
        const peer=links[item.peer]??={trust:50,kinds:[],used:0};
        peer.trust=Math.max(0,Math.min(100,(peer.trust??50)+(choice==='team'?5:choice==='bold'?-6:0)));
      }
      if(item.kind&&choice!=='skip')state.trust=Math.max(0,Math.min(100,(state.trust??50)+(choice==='team'?2:choice==='bold'?-2:0)));
      if(item.gain)player.followers=(player.followers||0)+item.gain;
      for(const peer of state.players)if(peer.teamId===item.club&&!peer.retired&&peer!==player&&Number.isFinite(peer.morale))
        peer.morale=Math.max(0,Math.min(100,peer.morale+item.mood));
      publishInterview(state,item,player,french);
      if(item.statement)newsroom(state)?.schedule(item);
      item.clubTrust=(state.trust??50)-beforeTrust;
      state.rlcLastInterview=item;
      const next=state.rlcPressQueue?.shift();
      if(next&&next.club===state.userTeamId)state.rlcPress=next;
      else if(live&&item.statement&&!item.followup&&!item.followed&&choice!=='skip'){
        item.followed=true;
        queuePress(state,{id:'follow-'+item.id,kind:item.kind,peer:item.peer,rival:item.rival,us:item.us,them:item.them,opponent:item.opponent,
          followup:true,priorQuestion:String(live.question||'').slice(0,200),priorAnswer:item.statement,
          question:['How do you plan to put that into practice?','Comment comptes-tu traduire ça sur le terrain ?']});
      }
      return {ok:true};
    }
    if(day==='rlc-ranked-simulate/v1'||day==='rlc-ranked-queue/v1'||day==='rlc-ranked-start/v1')cycle(state);
    if (day === 'rlc-ranked-simulate/v1') {
      const request=/^([123]):(10|[1-9])$/.exec(text);
      const mode=Number(request?.[1] ?? text), count=Number(request?.[2] ?? 10);
      if (!rules.validMode(mode) || !state || state.pendingMatch!=null || state.liveGame || state.sacked || state.freeAgency)
        return fail('busy');
      if ((state.rlcInventory?.social?.party?.length || 0)>=mode) return fail('party-size');
      const data=state.rlcRanked ??= rules.initialState();
      rules.upgrade(state);
      const active=data.active;
      const results=[];
      try {
        for (let game=0;game<count;game++) {
          const match=rules.findMatch(state,mode);
          if (!match) break;
          for (const player of [...match.home,...match.away])
            if (player.profile?.generated) (data.generated ??= {})[player.id]=player.profile;
          const fixture={id:700000000+(++data.next),date:state.currentDate,games:[]};
          data.active={...match,fixture,mode};
          const cohesion=team=>team.reduce((total,player)=>total+team.reduce((sum,mate)=>{
            const opinion=data.memory?.[player.id]?.[mate.id];
            return sum+(opinion?.chemistry || 0)*.6-(opinion?.frustration || 0)*.3;
          },0),0);
          const gap=rules.simulationSkill(match.home,mode)-rules.simulationSkill(match.away,mode)+cohesion(match.home)-
            cohesion(match.away)-Math.max(0,match.awayParty.length-1)*6;
          const goals=mean=>{
            const limit=Math.exp(-mean);
            let score=0,roll=Math.random();
            while (score<12 && roll>limit) {score++;roll*=Math.random();}
            return score;
          };
          const homeShare=1/(1+10**(-gap/400));
          const score=[goals(4.4*homeShare),goals(4.4*(1-homeShare))];
          const overtime=score[0]===score[1];
          if (overtime) score[Math.random()<homeShare?0:1]++;
          const won=score[0]>score[1];
          settle(state,fixture,{teamGoals:score[0],oppGoals:score[1],overtime,simulated:true},won,false);
          results.push(won);
        }
      } finally { data.active=active; }
      return results.length ? {ok:true,rankedSimulation:{games:results.length,wins:results.filter(Boolean).length}}
        : fail('roster');
    }
    if (day === 'rlc-ranked-start/v1') {
      if (!state || typeof text !== 'string' || text.length > 40) return fail('start');
      try { return { ok:rules.configureStart(state, JSON.parse(text)) }; } catch { return fail('start'); }
    }
    if(day==='rlc-y-chat/v1'){
      const result=native.apply(this,[state,day,text]);
      if(result?.ok&&typeof text==='string'&&text.includes('dm-send'))pressEvents(state);
      return result;
    }
    if (day !== 'rlc-ranked-queue/v1') return native.apply(this, [state, day, text]);
    if (engine.rlcSessionReady && !engine.rlcSessionReady()) return fail('launch');
    const mode = Number(text);
    if (!rules.validMode(mode)) return fail('playlist');
    if (!state || state.pendingMatch != null || state.sacked || state.freeAgency) return fail('busy');
    if ((state.rlcInventory?.social?.party?.length || 0) >= mode) return fail('party-size');
    rules.upgrade(state);
    const match = rules.findMatch(state, mode);
    if (!match) return fail('roster');

    const data = state.rlcRanked ??= rules.initialState();
    const id = 700000000 + ++data.next;
    for (const player of [...match.home,...match.away]) {
      if (player.profile?.generated) (data.generated ??= {})[player.id] = player.profile;
    }
    const teams = [
      { id:id * 2, name:'Blue', tag:'BLU', color:'#3f85c5', playerIds:match.home.map(player => player.id) },
      { id:id * 2 + 1, name:'Orange', tag:'ORG', color:'#d48742', playerIds:match.away.map(player => player.id) },
    ];
    const fixture = { id, homeId:teams[0].id, awayId:teams[1].id, date:state.currentDate,
      bestOf:1, played:false, spectating:false, games:[], homeWins:0, awayWins:0, rlcRanked:true };
    const party = new Set(state.rlcInventory?.social?.party || []);
    data.active = { fixture, teams, mode, ...match, partyNames:match.home.filter(p => party.has(p.id)).map(p => p.name) };
    return { ok:true };
  });
  engine.setDayNote.rlcRanked = true;
  engine.setDayNote.rlcRankedSocial = rules;
  let presentation, presentingState, completedAt = 0, completedResult;
  engine.setDayNote.rlcRankedAbandon = report => {
    const state = presentingState;
    if (!state?.liveGame || !presentation || presentation.played || state.pendingMatch !== presentation.id ||
        String(report?.matchId) !== String(presentation.id) || report.abandoned !== true || report.estimated ||
        !Number.isSafeInteger(report.seq) || report.seq <= Math.max(state.matchResultAfter || 0,state.lastResultSeq || 0)) return false;
    settle(state,presentation,report,false,true);
    return true;
  };
  engine.setDayNote.rlcRankedPresentation = () => presentation;
  engine.rlcRankedSslLine=id=>{
    const match=presentingState?.rlcRanked?.active;
    if(match&&match.fixture===presentation&&presentation.id===id&&!presentation.played&&!presentation.spectating&&
       match.home.some(p=>p.id===presentingState.userPlayerId))return engine.rlcSslTitle?.(presentingState);
  };
  engine.setDayNote.rlcRankedResult = () => completedResult;
  engine.setDayNote.rlcRankedMatch = () => {
    const active = presentingState?.rlcRanked?.active;
    return active && active.fixture === presentation && !presentation.played ? active : null;
  };
  engine.setDayNote.rlcRankedCompleted = () => {
    const recorded = completedAt && Date.now() - completedAt < 60000;
    completedAt = 0;
    return Boolean(recorded);
  };

  if (typeof scoreBug?.specFor === 'function') {
    const native = scoreBug.specFor;
    scoreBug.specFor = function (options, ...args) {
      return options?.fx?.rlcRanked ? null : native.call(this, options, ...args);
    };
  }
  if (typeof curtain?.raise === 'function' && typeof curtain.render === 'function' &&
      typeof curtain.renderHub === 'function') {
    const { raise, render, renderHub } = curtain;
    curtain.raise = function (options, ...args) {
      if (presentation && String(options?.matchId) === String(presentation.id)) {
        curtain.lower?.(options.dir);
        return -1;
      }
      return raise.call(this, options, ...args);
    };
    curtain.render = function (options, ...args) {
      return options?.at === -1 ? Promise.resolve({ ready:false }) : render.call(this, options, ...args);
    };
    curtain.renderHub = function (options, ...args) {
      return options?.at === -1 ? Promise.resolve({ ready:false }) : renderHub.call(this, options, ...args);
    };
  }

  function needsInterview(state){
    const p=state?.rlcPress;
    return !!(p&&!p.choice&&state.mode==='player'&&!state.freeAgency&&p.club===state.userTeamId&&!state.liveGame&&state.pendingMatch==null);
  }
  function runWithLadder(native,state,...args) {
    if(args.length&&needsInterview(state))return {stopped:'decision'};
    cycle(state);
    const prior=contract(state);
    const before = Date.parse(state?.currentDate);
    const result = native.call(this,state,...args);
    cycle(state);
    const after = Date.parse(state?.currentDate);
    if (Number.isFinite(before) && after > before) {
      pressEvents(state,prior);
      newsroom(state)?.daily();
      if(state.mode==='player'&&!state.freeAgency){
        for(const f of state.fixtures||[])if(f.played&&!f.rlcRanked&&!f.scrim&&!f.uxScrim&&
          (f.homeId===state.userTeamId||f.awayId===state.userTeamId)&&Date.parse(f.date)>=before&&Date.parse(f.date)<=after&&
          !state.rlcPressSeen?.includes(f.id))press(state,f);
      }
      if(needsInterview(state)&&result&&typeof result==='object')result.stopped='decision';
      const day = 86400000, batch = {};
      for (let now=Math.max(before+day,after-364*day); now<=after; now+=day)
        rules.simulateDay(state,new Date(now).toISOString().slice(0,10),batch);
    }
    return result;
  }

  for (const key of ['advance','startNextSeason'])
    if (typeof engine[key] === 'function') wrap(key,runWithLadder);

  wrap('fixtureById', function (native, state, id) {
    const fixture = active(state)?.fixture;
    return fixture?.id === id && fixture ? fixture : native.call(this, state, id);
  });
  if (typeof engine.playerById === 'function') wrap('playerById', function (native,state,id) {
    const match = active(state);
    const entrant = match && [...match.home,...match.away].find(player => player.id === id);
    return entrant?.profile ?? native.call(this,state,id);
  });
  if (typeof engine.botRating === 'function') wrap('botRating', function (native,rating,state,...args) {
    const value = native.call(this,rating,state,...args);
    const match = active(state);
    if (!match || match.fixture.played || state.pendingMatch !== match.fixture.id) return value;
    const ceiling=rules.localBotCeiling(match.home[0].mmr,match.mode);
    return Math.min(ceiling,Math.max(43,Number.isFinite(value)?value:57));
  });
  if (typeof engine.matchTitleLines === 'function') wrap('matchTitleLines', function (native,state,ids,...args) {
    const lines = native.call(this,state,ids,...args);
    const match = active(state);
    const rankedMatch = match && !match.fixture.played && state.pendingMatch === match.fixture.id;
    const fixture = rankedMatch ? match.fixture : state.fixtures?.find(entry => entry.id === state.pendingMatch);
    if (!fixture || fixture.played) return lines;
    const players = rankedMatch ? [...match.home,...match.away] :
      (state.players || []).filter(player => ids.includes(player.id))
        .map(player => ({ ...player,mmr:Math.round(rules.ssl(3)*.65) }));
    for (const player of players) {
      if (player.id === state.userPlayerId || !ids.includes(player.id)) continue;
      const key = player.name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g,'');
      if (!key) continue;
      const existing = lines.findIndex(line => line.startsWith(key+'\t'));
      if (existing >= 0 && lines[existing].split('\t').slice(1).some(Boolean)) continue;
      const title = player.profile?.title || rules.localTitle(player,rankedMatch ? match.mode : 3);
      if (!title) continue;
      const line = [key,...title].join('\t');
      if (existing < 0) lines.push(line);
      else lines[existing] = line;
    }
    return lines;
  });
  wrap('teamById', function (native, state, id) {
    return ownSide(state, id) ?? native.call(this, state, id);
  });
  wrap('sideLineup', function (native, state, fixture, ...args) {
    if (ownFixture(state, fixture)) {
      presentation = fixture;
      presentingState = state;
      return active(state).teams[0].playerIds.slice();
    }
    if (fixture && (!presentation || state?.pendingMatch !== presentation.id)) presentation = presentingState = null;
    return native.call(this, state, fixture, ...args);
  });
  wrap('userSideId', function (native, state, fixture, ...args) {
    return ownFixture(state, fixture) ? fixture.homeId : native.call(this, state, fixture, ...args);
  });
  wrap('lineupFor', function (native, state, team, fixture, ...args) {
    const side = ownSide(state, team?.id);
    return side ? side.playerIds.slice() : native.call(this, state, team, fixture, ...args);
  });
  wrap('nextUserSeries', function (native, state, random, finishedId, ...args) {
    if (active(state)?.fixture.id === finishedId && finishedId != null) return;
    return runWithLadder.call(this,native,state,random,finishedId,...args);
  });
  wrap('migrateState', function (native, state, ...args) {
    if (active(state)?.fixture.id === state?.pendingMatch && state?.pendingMatch != null) {
      state.pendingMatch = null;
      state.liveGame = false;
      delete state.matchResultAfter;
    }
    const result = native.call(this, state, ...args);
    rules.upgrade(state);
    cycle(state);
    return result;
  });
  if(typeof engine.simulateFixture==='function')wrap('simulateFixture',function(native,state,f,...args){
    const played=f?.played,res=native.call(this,state,f,...args);
    if(!played&&f?.played&&!f.scrim&&!f.uxScrim&&!res?.error)press(state,f);
    return res;
  });
  wrap('applyUserResult', function (native, state, fixture, report, ...args) {
    if (!ownFixture(state, fixture)) {
      const wasPlayed=fixture?.played;
      const result=native.call(this,state,fixture,report,...args);
      if(!wasPlayed&&!result?.error)press(state,fixture);
      return result;
    }
    if (fixture.played) return { seriesOver:true, alreadyPlayed:true };
    const forfeited = Boolean(report?.rlcForfeit);
    const { teamGoals:goals, oppGoals:against } = report?.rlcForfeit || report || {};
    if (state.pendingMatch !== fixture.id || report?.abandoned || report?.estimated ||
        ![goals, against].every(value => Number.isSafeInteger(value) && value >= 0) || (!forfeited && goals === against) ||
        (report?.matchId != null && String(report.matchId) !== String(fixture.id)))
      return { error:'No completed ranked game was recorded.' };

    return settle(state,fixture,report,(!forfeited || report.rlcForfeit.opponent===true) && goals > against,false);
  });

  function settle(state,fixture,report,won,abandoned) {
    const data = state.rlcRanked;
    const { mode, home, away } = data.active;
    const score = report.rlcForfeit || report;
    const goals = Number.isSafeInteger(score.teamGoals) ? score.teamGoals : null;
    const against = Number.isSafeInteger(score.oppGoals) ? score.oppGoals : null;
    for (const [team, opponent, victory] of [[home,away,won],[away,home,!won]]) {
      for (const player of team) {
        const ratings = data.players[player.id] ??= {};
        const peaks = (data.peaks ??= {})[player.id] ??= {};
        const earlyLeavePenalty = abandoned && player.id === state.userPlayerId ? 4 : 0;
        const change = rules.adjustment(player,team,opponent,mode,victory) - earlyLeavePenalty;
        const model = state.players.find(p => p.id === player.id);
        const floor = model && player.id !== state.userPlayerId && !Number.isInteger(model.rlcWorldMmr?.[mode-1])
          ? rules.ssl(mode) : 0;
        ratings[mode] = Math.min(4000, Math.max(floor, player.mmr + change));
        peaks[mode] = Math.max(peaks[mode] ?? 0, player.mmr, ratings[mode]);
        if (!abandoned && player.id !== state.userPlayerId) {
          const activity = ((data.played ??= {})[player.id] ??= {});
          const record = activity[mode] ??= { wins:0,losses:0 };
          record[victory ? 'wins' : 'losses']++;
        }
      }
    }
    const mmr = data.players[state.userPlayerId][mode];
    if(!state.rlcSeason)cycle(state);
    const season=state.rlcSeason;
    if(season&&!abandoned&&(!report.rlcForfeit||report.rlcForfeit.opponent)){
      rules.ensureRewards(state);
      if(won && season.placements[mode]===10)rules.rewardWin(season,rules.nativeTier(mmr,mode));
      season.placements[mode]=Math.min(10,(season.placements[mode]||0)+1);
      if(season.placements[mode]===10)season.best=Math.max(season.best,rules.nativeTier(mmr,mode));
    }
    const totals = data.queues[mode] ??= { wins:0, losses:0 };
    totals[won ? 'wins' : 'losses']++;
    data.history.unshift({ season:season?.number,id:fixture.id, date:fixture.date, mode, goals, against, won, mmr, abandoned,
      ...(report.simulated ? { simulated:true } : {}),
      ...(data.active.awayParty?.length ? { awayParty:away.filter(player=>data.active.awayParty.includes(player.id)).map(player=>player.name) } : {}),
      ...(report.rlcForfeit?.opponent ? { opponentForfeited:true } : report.rlcForfeit ? { forfeited:true } : {}),
      delta:mmr-home[0].mmr, teammates:home.slice(1).map(player => player.name),
      opponents:away.map(player => player.name) });
    data.history.length = Math.min(data.history.length, 100);
    Object.assign(fixture, { played:true, userPlayed:true, homeGoals:goals, awayGoals:against,
      homeWins:Number(won), awayWins:Number(!won) });
    if (!abandoned) {
      if(!report.simulated&&state.mode==='player'&&engine.rlcTalk){
        for(const peer of home.slice(1)){
          if(peer.id!==state.userPlayerId&&state.players.some(p=>p.id===peer.id&&!p.retired)){
            engine.rlcTalk.moveBond(state,{kind:'player',id:peer.id},won?4:3);
            engine.yPlayedTogether?.(state,peer,won);
          }
        }
      }
      for (const [team,opponent,victory] of [[home,away,won],[away,home,!won]]) {
        for (const player of team) {
          if (player.id === state.userPlayerId) continue;
          for (const peer of team) if (peer.id !== player.id) rules.remember(state,player.id,peer.id,true,victory,mode);
          for (const peer of opponent) rules.remember(state,player.id,peer.id,false,victory,mode);
        }
      }
      const recent = [...home.slice(1), ...away].map(({ id, name }) => ({ id, name, date:fixture.date }));
      const seen = new Set(recent.map(player => player.id));
      data.recent = [...recent, ...(data.recent || []).filter(player => !seen.has(player.id))].slice(0, 40);
      if (state.rlcInventory) {
        const social = state.rlcInventory.social ??= { requests:[],friends:[] };
        for (const peer of recent) {
          if(peer.id===state.userPlayerId || (state.rlcPro && peer.name.toLowerCase()===state.rlcPro.name.toLowerCase()))continue;
          const teammate = home.some(player => player.id === peer.id);
          const id = /^zen$/i.test(peer.name) ? 'zen' : peer.id;
          const friend = social.friends.some(row => row.id === id);
          if (Math.random() >= rules.socialChance(state,peer.id,friend ? 'party' : 'incoming')*(teammate ? .36 : .11)) continue;
          const previous = social.requests.find(row => row.id === id);
          if (!friend && !previous?.nativeNotified && previous?.status !== 'pending' &&
              previous?.status !== 'declined' && previous?.date !== state.currentDate) {
            const request = { id,name:peer.name,rankedId:peer.id,status:'pending',date:state.currentDate };
            if (previous) social.requests[social.requests.indexOf(previous)] = request;
            else social.requests.push(request);
            rules.socialNotice(social,'friend-request',peer.name);
          } else if (friend && (social.party?.length || 0) < 2 && !(social.party || []).includes(peer.id)) {
            const requests = social.partyRequests ??= [];
            if (!requests.includes(peer.id) && requests.length < 8) {
              requests.push(peer.id);
              rules.socialNotice(social,'party-request',peer.name);
            }
          }
        }
      }
    }
    if(!report.simulated){
      if(!abandoned)completedAt = Date.now();
      completedResult = { fixtureId:fixture.id, mode, players:[...home,...away].map((player,index) => {
        const rating = data.players[player.id][mode];
        const tier = rules.nativeTier(rating,mode);
        const oldTier = rules.nativeTier(player.mmr,mode);
        const oldDivision = rules.rankDetails(player.mmr,mode).division;
        const { title, division } = rules.rankDetails(rating,mode);
        return { name:player.name, rating, previous:player.mmr, tier, oldTier, title, division, oldDivision, local:index === 0 };
      }) };
      engine.rlcPublishRanked?.(completedResult);
    }
    fixture.games.push({ homeGoals:goals, awayGoals:against, overtime:Boolean(report.overtime), left:abandoned });
    return { seriesOver:true, gameNo:1, bestOf:1, homeWins:fixture.homeWins, awayWins:fixture.awayWins };
  }
  return true;
}

module.exports = { careerRankedRules, installCareerRanked };

'use strict';

function patchCareerRegionSource(source, controlledRosters = false) {
  // Match the native Hub functions before compiling the patched engine in memory.
  if (!controlledRosters) return null;
  // beta.38 renamed the local variables in each native transfer path.
  // Choose a complete set for one build and reject missing or ambiguous anchors.
  const beta38 = source.includes('function maybeAiTransfer(_0x323028,_0x285208){');
  const edits = beta38 ? [
    ['if(_0x285208()>0.18)return;', 'if(_0x285208()>0.10)return;'],
    ['_0x262e3e=[];for(const _0x3acbaf', '_0x262e3e=[];if(!overhaulNeedsRosterMove(_0x323028,_0x1a3324))return;for(const _0x3acbaf'],
    ["completeTransfer(_0x323028,_0x4d37ac['p'],", "if(!overhaulMakeRosterSpace(_0x323028,_0x1a3324,_0x4d37ac['p']))return;completeTransfer(_0x323028,_0x4d37ac['p'],"],
    [">=squadTarget(_0x5f19fc)",">=overhaulRosterCap(_0x3f4166)"],
    ["_0x292a95['playerIds'][_0xc7b77f(0x42a)]<ROSTER_MAX", "_0x292a95.playerIds.length<overhaulRosterCap(_0x292a95)&&overhaulNeedsRosterMove(_0x103f5d,_0x292a95)"],
    ["_0x2e14a3[_0xc7b77f(0x533)]['length']<ROSTER_MAX", "_0x2e14a3.playerIds.length<overhaulRosterCap(_0x2e14a3)&&overhaulNeedsRosterMove(_0x103f5d,_0x2e14a3)"],
    [">FA_RELEASE_DOWN_TO",">overhaulRosterCap(_0x301e25)"],
    ["&&_0x2219bb[_0x4ce25f(0x650)]>0x13", ""],
    [">=ACADEMY_UNDER",">=overhaulRosterCap(_0x557843)"],
    ["!aiManages(_0x50adec,_0x42d369)||", "!aiManages(_0x50adec,_0x42d369)||_0x42d369.playerIds.length>=overhaulRosterCap(_0x42d369)||"],
    ["<squadTarget(_0x50adec)","<overhaulRosterCap(_0x5a3806)"]
  ] : [
    ['if(_0x538b3e()>0.18)return;', 'if(_0x538b3e()>0.10)return;'],
    ['_0x151572=[];for(const _0x375fe5', '_0x151572=[];if(!overhaulNeedsRosterMove(_0x18381f,_0x23675d))return;for(const _0x375fe5'],
    ["completeTransfer(_0x18381f,_0x2eb270['p'],", "if(!overhaulMakeRosterSpace(_0x18381f,_0x23675d,_0x2eb270['p']))return;completeTransfer(_0x18381f,_0x2eb270['p'],"],
    [">=squadTarget(_0x2d533)",">=overhaulRosterCap(_0x2e1d7d)"],
    ["_0x11e5e7['playerIds']['length']<ROSTER_MAX", "_0x11e5e7.playerIds.length<overhaulRosterCap(_0x11e5e7)&&overhaulNeedsRosterMove(_0x408288,_0x11e5e7)"],
    ["_0x21df29[_0x4d48a6(0x267)]['length']<ROSTER_MAX", "_0x21df29.playerIds.length<overhaulRosterCap(_0x21df29)&&overhaulNeedsRosterMove(_0x408288,_0x21df29)"],
    [">FA_RELEASE_DOWN_TO",">overhaulRosterCap(_0x93e689)"],
    ["&&_0x44d2ac[_0x519b29(0x2fe)]>0x13", ""],
    [">=ACADEMY_UNDER",">=overhaulRosterCap(_0x1e6a09)"],
    ["!aiManages(_0xad54d2,_0x103c18)||", "!aiManages(_0xad54d2,_0x103c18)||_0x103c18.playerIds.length>=overhaulRosterCap(_0x103c18)||"],
    ["<squadTarget(_0xad54d2)","<overhaulRosterCap(_0x484ca9)"]
  ];
  if (!edits.every(([before]) => source.indexOf(before) >= 0 && source.indexOf(before) === source.lastIndexOf(before))) return null;
  for (const [before,after] of edits) source = source.replace(before,after);
  return source + `
function overhaulRosterCap(club) {
  if (club.national || club.nation) return club.playerIds.length;
  const bucket = nameSeed(club.name) % 100;
  if (!club.orgless && club.u64Rank > 0 && club.u64Rank <= 12 && bucket === 0) return 5;
  return bucket < 28 ? 4 : 3;
}
function overhaulNeedsRosterMove(state, club) {
  if (club.national || club.rlcRosterMoveSeason === state.season && club.rlcRosterMoveWindow === windowKey(state))
    return false;
  const starters = autoLineup(state, club).map(id=>playerById(state,id)).filter(Boolean);
  if (starters.length < 3 || starters.some(player=>player.wantsOut || player.refusing)) return true;
  const recent = [];
  for (let i=state.fixtures.length-1;i>=0 && recent.length<6;i--) {
    const fixture = state.fixtures[i];
    if (!fixture.played || fixture.rlcRanked || (fixture.homeId!==club.id && fixture.awayId!==club.id)) continue;
    const home = fixture.homeWins ?? fixture.homeGoals;
    const away = fixture.awayWins ?? fixture.awayGoals;
    if (Number.isFinite(home) && Number.isFinite(away)) recent.push((home-away)*(fixture.homeId===club.id ? 1 : -1));
  }
  if (recent.length < 4) return false;
  const strength = teamStrength(state,starters.map(player=>player.id));
  const requiredWins = strength >= 80 ? Math.ceil(recent.length*.5) : Math.ceil(recent.length/3);
  return recent.filter(result=>result>0).length < requiredWins;
}
function overhaulMakeRosterSpace(state, club, incoming) {
  const cap = overhaulRosterCap(club);
  if (club.playerIds.length > cap) return false;
  if (club.playerIds.length === cap) {
    const outgoing = club.playerIds.map(id=>playerById(state,id)).filter(player=>player&&!player.isUser&&!player.retired)
      .sort((a,b)=>Number(!!b.wantsOut)-Number(!!a.wantsOut)||a.rating-b.rating)[0];
    if (!outgoing || (!outgoing.wantsOut && incoming.rating<outgoing.rating+3)) return false;
    completeTransfer(state,outgoing,club,null,0,0,null);
    clubMoveMail(state,outgoing,club,null,0);
  }
  club.rlcRosterMoveWindow = windowKey(state);
  club.rlcRosterMoveSeason = state.season;
  return true;
}
`;
}

function installCareerRegions(Module, fs, parent, patch, controlledRosters = false) {
  const native = Object.values(Module._cache).find(entry => /[\\/]app\.asar[\\/]engine[\\/]league\.js$/i.test(entry.filename || ''));
  const engine = native?.exports;
  if (!engine || !controlledRosters || engine.advance?.rlcRegionsInstalled) return Boolean(engine?.advance?.rlcRegionsInstalled);
  const raw = fs.readFileSync(native.filename,'utf8');
  const rosterSource = patch(raw,true);
  if (controlledRosters && !rosterSource) console.warn('[Overhaul] AI roster policy did not match this Hub build.');
  // Accelerate only the beta.38 ID lookups we know. Preserve special teams
  // (duels, nations), misses, and modified rosters via the native fallback.
  let source=rosterSource||raw;
  const markers=[
    ['function playerById(_0x58e0f0,_0x46573a){','_0x58e0f0.players','_0x46573a'],
    ['function teamById(_0x45321c,_0x44efdf){','_0x45321c.teams','_0x44efdf']
  ];
  if(markers.every(([prefix])=>source.includes(prefix))){
    for(const [prefix,list,id] of markers)source=source.replace(prefix,prefix+
      'const fast=rlcIndexedPerson('+list+','+id+');if(fast)return fast;');
    source+='\n'+`
      const rlcLookup=new WeakMap();
      function rlcIndexedPerson(rows,id){
        if(!Array.isArray(rows)||rows.length<32)return;
        let entry=rlcLookup.get(rows);
        if(!entry||entry.size!==rows.length){
          const index=new Map();
          for(let i=rows.length-1;i>=0;i--)index.set(rows[i].id,i);
          entry={index,size:rows.length};rlcLookup.set(rows,entry);
        }
        const i=entry.index.get(id);
        if(i!==undefined && rows[i]?.id===id)return rows[i];
      }`;
  }else if(!rosterSource)return false;
  // Scale native inquiries without overriding sporting or financial eligibility.
  const appeal='return _0x154058*(0.6+0.4*_0x24f10e)*_0x2f4266*_0x48520a*_0x4e46b4;';
  if(source.includes(appeal))source=source.replace(appeal,
    'const rep=_0x42e717.rlcDynamics?.rep;const weight=rep?Math.max(.5,Math.min(1.5,1+(rep.sport+rep.pro+rep.clutch+rep.team+rep.loyalty-250)/400)):1;'+
    appeal.replace('return ','return weight*'));
  const foreign='(careerRegion(_0x2dce84)===_0x240eb2(0x13e)?CAREER_ABROAD:CAREER_ABROAD_ASKED)';
  if(source.includes(foreign))source=source.replace(foreign,'('+foreign+'*(1+((_0x2dce84.rlcDynamics?.rep?.world??50)-50)/125))');
  const slotMarker='function majorSlots(_0x594f81){';
  const dynamicSlots=source.includes(slotMarker);
  if(dynamicSlots)source=source.replace(slotMarker,slotMarker+
    'const custom=_0x594f81?.rlcDynamics?.major;if(custom?.slots&&custom.season<=_0x594f81.season)return custom.slots;');
  const sorted="_0xa918d0=_0x467dd3['sort']";
  const allowed='_0x467dd3[\'includes\'](_0x4178a5[_0x2bee7b(0x1f9)])';
  const selection=source.includes(sorted)&&source.includes(allowed);
  if(selection){
    source=source.replace(sorted,`rlcChoice=_0x4178a5.rlcSelection,
      rlcOK=rlcChoice&&rlcChoice.player===_0x4178a5.userPlayerId&&rlcChoice.club===_0x4178a5.userTeamId&&
        rlcChoice.season===_0x4178a5.season&&rlcChoice.coach===_0x2391e4.rlcMentalCoach?.id,
      rlcSit=rlcOK&&!rlcChoice.start&&_0x467dd3.filter(id=>id!==rlcChoice.player).length>=3,
      _0xa918d0=_0x467dd3.filter(id=>!rlcSit||id!==rlcChoice.player)['sort']`)
      .replace('promisedStart(_0x4178a5)||_0x5e9812','promisedStart(_0x4178a5)||_0x5e9812||rlcOK&&rlcChoice.start')
      .replace(allowed,'!rlcSit&&'+allowed);
  }
  const game = new Module.Module(native.filename, parent);
  game.filename = native.filename;
  game.paths = native.paths;
  game._compile(source,native.filename);
  const supported = ['advance','startNextSeason'];
  if(typeof game.exports.careerAppeal==='function'&&engine.careerAppeal)supported.push('careerAppeal','processCareerBids');
  if(selection)supported.push('managerPick','userLineup','lineupFor','sideLineup');
  if (!supported.every(key => typeof game.exports[key] === 'function' && typeof engine[key] === 'function')) return false;
  for (const key of supported) {
    const run=game.exports[key];
    engine[key]=Object.assign(function(...args){
      // Player career adds a custom XP tier after loading the engine.
      const tier=args[0]?.coach?.tier;
      if(tier&&engine.COACHES?.[tier]&&game.exports.COACHES)
        game.exports.COACHES[tier]=engine.COACHES[tier];
      return run.apply(this,args);
    },engine[key]);
  }
  if(dynamicSlots&&typeof game.exports.majorSlotsFor==='function'){
    engine.majorSlotsFor=game.exports.majorSlotsFor;
    engine.majorSlotsFor.rlcDynamic=true;
  }
  if(selection)engine.managerPick.rlcSelection=true;
  engine.advance.rlcRegionsInstalled = true;
  engine.advance.rlcRosterPolicy = Boolean(rosterSource);
  return true;
}

module.exports = { patchCareerRegionSource, installCareerRegions };

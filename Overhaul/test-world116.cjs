const assert=require('node:assert/strict');
const engine=require('./.build/engine/league'),events=require('./.build/engine/events');
const real=require('./.build/data/rlcs-2027.json');
const {installCareerRegions,patchCareerRegionSource}=require('./src/career-regions.cjs');
const Module=require('module'),fs=require('fs');
const filename=require.resolve('./.build/engine/league');
const surrogate={_cache:{test:{filename:filename.replace('.build','app.asar'),exports:engine}},Module:class extends Module.Module{
  _compile(src){this.filename=filename;this.paths=module.paths;super._compile(src,filename)}
}};
assert(installCareerRegions(surrogate,{readFileSync:()=>fs.readFileSync(filename,'utf8')},module,patchCareerRegionSource,true));
const files={...require('./vendor/filsta/tournaments.json'),extensions:require('./src/modifier-bundle.cjs').modifierBundle().files};
require('./src/tournament-formats.cjs').installTournamentFormats(engine,events,require('path'),files,64,
 {_invokeHandlers:new Map([['place-bet',()=>{}]])},{webContents:{}},require('./.build/engine/world'),{2027:real},[],
 require('./src/modifier-systems.cjs').installModifierSystems,{sim:require('./.build/engine/sim-model')});
const r=require('./src/career-ranked.cjs'),y=require('./src/y-chat.cjs');
y.installYChat(engine,y.createDmRelationships,r.careerRankedRules);
r.installCareerRanked(engine,r.careerRankedRules());
require('./src/career-dynamics.cjs').installDynamics(engine);
let seed=123;
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(const mode of ['manager','player']){
 const s=engine.generateLeague({teamName:real.regions[0].teams[0].name,real:structuredClone(real),rosterYear:2027,startDate:engine.careerStartFor(2027),calendar:'rlcs',economy:'real',mode,playerName:'Test'},rng);
 const run=()=>engine.advance(s,rng,'day');run();
 const d=s.rlcDynamics;
 assert(d);assert(engine.setDayNote.rlcRanked);assert(engine.majorSlotsFor.rlcDynamic);
 const club=engine.teamById(s,s.userTeamId),opp=s.teams.find(c=>c.id!==club.id&&c.region===club.region);
 function decide(code){
  const q={id:s.nextId++,club:s.userTeamId,until:99999,code,options:['yes'],dest:opp.id,text:code};
  d.pending.push(q);assert.equal(engine.setDayNote(s,'rlc-dynamics/v1',q.id+'/0').ok,mode==='manager',code);
 }
 decide('cup');assert.equal(s.customTournaments?.events?.length||0,mode==='manager'?1:0);
 decide('friendly');if(mode==='manager')assert(s.uxScrims.list.length||d.log[0].code==='booking');
 if(mode==='player'){
  for(const k of ['captain','bench','raise','format','visa','admin','camp'])decide(k);
  club.rlcMentalCoach={id:'coach',name:'Ferra'};s.trust=80;s.social??={posts:[]};
  const send=(text,gen=false)=>{const a=engine.setDayNote(s,'rlc-y-chat/v1',JSON.stringify({player:s.userPlayerId,id:-1,ySocial:'dm-send',text,language:'fr',lang:'fr',generative:gen,replyKey:'coach-116-'+text.length}));assert(a.ok,JSON.stringify(a));return s.social.yDms[-1].at(-1)};
  const msg=send('Je veux jouer en 1v1 et être sur le banc en 3v3',true);
  assert.match(msg.text,/1v1 titulaire.*3v3 banc/);
  const check=st=>{
    assert.deepEqual(engine.uxClub.fmtLineup(st,'1v1'),[st.userPlayerId]);
    for(const ids of [engine.userLineup(st),engine.managerPick(st),engine.lineupFor(st,engine.teamById(st,st.userTeamId),null)]){
      assert.equal(ids.length,3);assert(!ids.includes(st.userPlayerId));
    }
  };
  check(s);check(JSON.parse(JSON.stringify(s)));
  s.trust=10;assert.match(send('Je veux jouer en 3v3').text,/confiance/);check(s);
  s.trust=80;assert.match(send('Je veux jouer en 3v3 et être sur le banc en 1v1').text,/3v3 titulaire/);
  assert(engine.userLineup(s).includes(s.userPlayerId));assert(!engine.uxClub.fmtLineup(s,'1v1').includes(s.userPlayerId));
 }
 for(let i=0;i<3;i++)run();
 const base=engine.majorSlotsFor(s,'eu');
 d.major={season:s.season+1,slots:{eu:base+1}};
 assert.equal(engine.majorSlotsFor(s,'eu'),base);s.season++;
 assert.equal(engine.majorSlotsFor(s,'eu'),base+1);
 assert.equal(engine.majorSlotsFor({...s,rlcDynamics:undefined},'eu'),base);
 console.log('REAL116_OK',mode);
}

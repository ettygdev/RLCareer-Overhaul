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
assert.equal(engine.advance.rlcRosterPolicy,true);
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
const social=require('./src/coach-social.cjs');
social.installCoachSocial(engine,require('./src/coach-catalog.json'),social.coachAudience,social.coachArchiveKey);
const mode=process.argv[2]||'manager';
let s=engine.generateLeague({teamName:real.regions[0].teams[0].name,real:structuredClone(real),rosterYear:2027,startDate:engine.careerStartFor(2027),calendar:'rlcs',economy:'real',mode,playerName:'Test'},rng);
for(let i=0;i<1400&&s.season<3;i++){
 const before=s.currentDate,out=engine.advance(s,rng,'day');
 if(i%50===0)console.log(i,s.season,s.currentDate,JSON.stringify(s).length,s.social?.archive?.length);
 if(engine.seasonComplete(s)){
 const n=s.season;engine.startNextSeason(s,rng);assert.equal(s.season,n+1);
 s=JSON.parse(JSON.stringify(s));engine.migrateState(s);const sizes={};for(const team of s.teams)if(team.id!==s.userTeamId&&!team.national&&!team.nation){
   const ids=team.playerIds;assert.equal(new Set(ids).size,ids.length);
   for(const id of ids)assert.equal(engine.playerById(s,id)?.teamId,team.id);
   sizes[ids.length]=(sizes[ids.length]||0)+1;
 }
 console.log('reload',s.season,s.currentDate,sizes);continue}
 if(out?.stopped==='matchday'){const f=s.fixtures.find(x=>x.id===out.fixtureId);assert(f&&!f.played);engine.simulateFixture(s,f,rng);continue}
 if(s.rlcPress&&!s.rlcPress.choice){engine.setDayNote(s,'rlc-interview/v1',s.rlcPress.id+'/skip');continue}
 if(out?.stopped==='free-agent'){assert(engine.joinFreeAgentClub(s,s.freeAgency.offers[0].id).ok);continue}
 if(before===s.currentDate){console.log('STOP',i,before,JSON.stringify(out)?.slice(0,200),s.rlcPress?.id,s.rlcPress?.choice);break}
}
assert.equal(s.season,3);

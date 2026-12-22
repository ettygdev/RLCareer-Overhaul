const assert=require('node:assert/strict');
const engine=require('./.build/engine/league'),events=require('./.build/engine/events');
const real=require('./.build/data/rlcs-2027.json');
const files={...require('./vendor/filsta/tournaments.json'),extensions:require('./src/modifier-bundle.cjs').modifierBundle().files};
const size=Number(process.argv[2]||16);
require('./src/tournament-formats.cjs').installTournamentFormats(engine,events,require('path'),files,size,
 {_invokeHandlers:new Map([['place-bet',()=>{}]])},{webContents:{}},require('./.build/engine/world'),{2027:real},[],
 require('./src/modifier-systems.cjs').installModifierSystems,{sim:require('./.build/engine/sim-model')});
let seed=123;
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const s=engine.generateLeague({teamName:real.regions[0].teams[0].name,real:structuredClone(real),rosterYear:2027,startDate:engine.careerStartFor(2027),calendar:'rlcs',economy:'real',mode:size===32?'player':'manager',playerName:'Test'},rng);
const sizes=Object.fromEntries(s.regions.filter(r=>!r.id.endsWith('_b')).map((r,i)=>[r.id,[16,32,64][i%3]]));
assert.equal(engine.setDayNote(s,'rlc-regional-sizes/v1','{"eu":17}').ok,false);
const request=()=>engine.setDayNote(s,'rlc-regional-sizes/v1',JSON.stringify(sizes));
assert.equal(request().ok,true);
assert.equal(s.rlcRegionalPlan.split,2);
assert.equal(engine.setDayNote(s,'rlc-regional-sizes/v1',JSON.stringify(Object.fromEntries(Object.keys(sizes).map(id=>[id,size])))).ok,true);
assert.equal(s.rlcRegionalPlan,undefined);
request();
assert.equal(s.rlcRegionalSizes,undefined);
const prev=s.events.find(e=>e.kind==='major'&&e.split===1);
s.currentDate=new Date(Date.parse(prev.endDate)+86400000).toISOString().slice(0,10);
for(const e of s.events.concat(s.uxMajors?.events||[]))if(e.endDate<s.currentDate)e.stage='done';
engine.advance(s,rng,'day');
assert.deepEqual(s.rlcRegionalSizes,sizes);
for(const [id,n] of Object.entries(sizes)){
 assert.equal(s.teams.filter(t=>t.region===id&&!t.rlcRegionalReserve&&!t.nation).length,n);
 for(const o of s.events.filter(e=>e.kind==='open'&&e.split===2)){
 const q=s.uxMajors.events.filter(e=>e.openId===o.id&&e.region===id&&e.swiss);
 assert.equal(q.length,n===64?2:n===32?1:0);
 }
}
console.log('PASS',size,sizes);

const open=s.events.find(e=>e.kind==='open'&&e.split===2);
s.currentDate=open.startDate;
engine.advance(s,rng,'day');
console.log('DRAW',open.stage,open.field.length,s.uxMajors.events.filter(e=>e.swiss&&e.openId===open.id).map(e=>[e.region,e.stage,e.field.length]));
assert.equal(open.field.length,16);
assert.ok(open.field.every(id=>!s.teams.find(t=>t.id===id)?.rlcRegionalReserve));
for(const e of s.uxMajors.events.filter(e=>e.swiss&&e.openId===open.id)){
 assert.equal(e.field.length,e.playin?64:32);
 assert.equal(e.stage,'done');
}
s.pendingMatch=null;
for(const id in sizes)sizes[id]=16;
request();
assert.equal(s.rlcRegionalPlan.season,s.season+1);
for(const e of s.events.concat(s.uxMajors.events))e.stage='done';
s.currentDate=s.events.at(-1).endDate;
engine.startNextSeason(s,rng);
console.log('NEXT',s.season,s.rlcRegionalPlan);
assert.deepEqual(s.rlcRegionalSizes,sizes);
assert.ok(!s.uxMajors.events.some(e=>e.swiss&&e.season===s.season));

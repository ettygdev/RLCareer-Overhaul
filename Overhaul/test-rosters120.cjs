'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {patchCareerRegionSource:patch,installCareerRegions:install}=require('./src/career-regions.cjs');
const file=require.resolve('./.build/engine/league'),raw=fs.readFileSync(file,'utf8');
if(process.argv[2]){
 const fd=fs.openSync(process.argv[2],'r');
 function read(at,n){const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b}
 const h=read(0,16),entry=JSON.parse(read(16,h.readUInt32LE(12))).files.engine.files['league.js'];
 assert(read(8+h.readUInt32LE(4)+Number(entry.offset),entry.size).equals(Buffer.from(raw)));
 fs.closeSync(fd);
}
assert.equal(patch(raw,false),null);
const edited=patch(raw,true);assert(edited.includes('overhaulMakeRosterSpace(_0x323028'));
const broken=raw.replace('>FA_RELEASE_DOWN_TO','> FA_RELEASE_DOWN_TO');
assert.equal(patch(broken,true),null);
assert.equal(patch(raw+'/*>FA_RELEASE_DOWN_TO*/',true),null);
const M=require('node:module');
function check(src,active,expected){
 const engine={...require(file)},before=engine.advance;
 const loader={_cache:{league:{filename:file.replace('.build','app.asar'),exports:engine}},Module:class extends M.Module{
  _compile(code){this.filename=file;this.paths=module.paths;super._compile(code,file)}
 }};
 const run=()=>install(loader,{readFileSync:()=>src},module,patch,active);
 assert.equal(run(),active);
 if(!active){assert.equal(before,engine.advance);return}
 assert.equal(engine.advance.rlcRosterPolicy,expected);
 const once=engine.advance;assert(run());assert.equal(engine.advance,once);
}
check(raw,false,false);check(raw,true,true);
const warn=console.warn;let warning='';
try{console.warn=m=>warning+=m;check(broken,true,false)}finally{console.warn=warn}
assert.match(warning,/did not match/);
const m=new M.Module(file,module);m.filename=file;m.paths=module.paths;
m._compile(edited+'\nmodule.exports={overhaulRosterCap,overhaulMakeRosterSpace,overhaulNeedsRosterMove,generateLeague,careerStartFor,windowKey,playerById};',file);
const e=m.exports;
let seed=123;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const real=require('./.build/data/rlcs-2027.json');
const s=e.generateLeague({teamName:real.regions[0].teams[0].name,real,rosterYear:2027,startDate:e.careerStartFor(2027),calendar:'rlcs',economy:'real',mode:'manager'},rand);
const team=s.teams.find(t=>t.id!==s.userTeamId&&t.playerIds.length===e.overhaulRosterCap(t));
assert(team);
const ids=team.playerIds.slice(),user=e.playerById(s,ids[0]);
user.isUser=true;user.rating=99;user.wantsOut=true;
for(const id of ids.slice(1)){const p=e.playerById(s,id);p.rating=70;p.wantsOut=false;}
assert(e.overhaulNeedsRosterMove(s,team));user.rating=1;
assert(!e.overhaulMakeRosterSpace(s,team,{rating:72}));
assert.deepEqual(team.playerIds,ids);
assert(e.overhaulMakeRosterSpace(s,team,{rating:73}));
assert(team.playerIds.includes(user.id));assert.equal(team.playerIds.length,ids.length-1);
assert(!e.overhaulNeedsRosterMove(s,team));
assert.equal(e.overhaulRosterCap({...team,national:true}),ids.length-1);
console.log('ROSTERS120_OK');



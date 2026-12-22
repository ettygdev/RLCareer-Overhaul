const assert=require('node:assert/strict');
const engine={...require('./.build/engine/league')};
const real=require('./.build/data/rlcs-2027.json');
const {installCareerExtras}=require('./src/career-extras.cjs');
let seed=123;
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
assert.equal(installCareerExtras(engine),'installed');
for(const scenario of ['missing','missingAssists','missingScorers','complete','away','spectate']){
const s=engine.generateLeague({teamName:real.regions[0].teams[0].name,real:structuredClone(real),rosterYear:2027,startDate:engine.careerStartFor(2027),calendar:'rlcs',economy:'real',mode:'player',playerName:'Test'},rng);
const away=s.teams.find(t=>t.id!==s.userTeamId&&t.playerIds.length>=3&&!t.national);
const f={id:s.nextId++,date:s.currentDate,homeId:s.userTeamId,awayId:away.id,bestOf:5,games:[],played:false};
if(scenario==='away')[f.homeId,f.awayId]=[f.awayId,f.homeId];
if(scenario==='spectate')f.spectating=true;
s.fixtures.push(f);
const ids=[engine.sideLineup(s,f),engine.lineupFor(s,away,f)];
if(!f.spectating&&!ids[0].includes(s.userPlayerId))ids[0][0]=s.userPlayerId;
const players=ids.flatMap((line,team)=>line.map((id,i)=>({name:engine.playerById(s,id).name,team,me:!f.spectating&&id===s.userPlayerId,bot:f.spectating||id!==s.userPlayerId,goals:i?0:team?1:2,assists:i===1?1:0,saves:0,shots:2,score:300})));
assert.equal(players.length,6);
const report={players,teamGoals:2,oppGoals:1};
const apply=()=>engine.applyUserResult(s,f,report,rng);

const counts=ids.flat().map(id=>engine.playerById(s,id).season.games);
if(scenario==='complete'){f.scorerIds=[];f.assistIds=[]}
assert.equal(apply().gameNo,1);
assert(f.games[0].measured);
assert.equal(f.scorerIds.length,3);assert.equal(f.assistIds.length,3);
assert.equal(f.assistIds.filter(n=>n===-1).length,1);
const oldGoals=f.scorerIds.slice(),oldAssists=f.assistIds.slice();
if(scenario==='missingAssists')delete f.assistIds;
if(scenario==='missingScorers'||scenario==='away')delete f.scorerIds;
const keepGoals=f.scorerIds,keepAssists=f.assistIds;
assert.equal(apply().gameNo,2);
if(keepGoals)assert.equal(f.scorerIds,keepGoals);
if(keepAssists)assert.equal(f.assistIds,keepAssists);
assert.deepEqual(f.scorerIds.slice(0,3),oldGoals);
assert.deepEqual(f.assistIds.slice(0,3),keepAssists?oldAssists:[-1,-1,-1]);
assert.equal(apply().seriesOver,true);
assert.equal(apply().alreadyPlayed,true);
assert.equal(f.games.length,3);assert.equal(f.scorerIds.length,9);assert.equal(f.assistIds.length,9);
ids.flat().forEach((id,i)=>assert.equal(engine.playerById(s,id).season.games,counts[i]+3));
console.log(scenario,'OK');
}

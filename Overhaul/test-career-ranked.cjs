'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { careerRankedRules, installCareerRanked } = require('./src/career-ranked.cjs');

test('opposing clubmates can queue together without forcing a party in every ranked match', () => {
  const state=world(), rules=careerRankedRules();
  for (const player of state.players) {
    player.teamId=7;
    player.rlcWorldMmr=[1100,1100,1100];
  }
  state.rlcRanked=rules.initialState();
  state.rlcRanked.players[state.userPlayerId]={3:1100};
  const group=rules.findMatch(state,3,()=>.1);
  assert.ok(group.awayParty.length>=2);
  assert.ok(group.awayParty.every(id=>group.away.some(player=>player.id===id)));
  assert.equal(new Set([...group.home,...group.away].map(player=>player.id)).size,6);
  assert.equal(rules.findMatch(state,3,()=>.8).awayParty.length,0);
});

test('native ranked simulation records ten matches and respects party capacity', () => {
  const state=world(), e=engine();
  installCareerRanked(e,careerRankedRules());
  state.rlcInventory={social:{party:[state.players[1].id],friends:[],requests:[]}};
  assert.equal(e.setDayNote(state,'rlc-ranked-simulate/v1','1').ok,false);
  const reply=e.setDayNote(state,'rlc-ranked-simulate/v1','2');
  assert.equal(reply.rankedSimulation.games,10);
  assert.equal(state.rlcRanked.history.length,10);
  assert.ok(state.rlcRanked.history.every(match=>match.simulated && match.teammates[0]===state.players[1].name));
  assert.equal(e.setDayNote.rlcRankedResult(),undefined);
  assert.equal(state.rlcRanked.active,null);
  assert.equal(e.setDayNote(state,'rlc-ranked-simulate/v1','2:11').ok,false);
  assert.equal(e.setDayNote(state,'rlc-ranked-simulate/v1','2:1').rankedSimulation.games,1);
  assert.equal(e.setDayNote(state,'rlc-ranked-simulate/v1','2:7').rankedSimulation.games,7);
  assert.equal(state.rlcRanked.history.length,18);
});

test('career overall affects simulated play at the same MMR without changing matchmaking or MMR adjustments',()=>{
  const rules=careerRankedRules(), state=world();
  state.players[0].rating=92;
  state.rlcRanked=rules.initialState();
  state.rlcRanked.players[1]={2:1695};
  const match=rules.findMatch(state,2,()=>.75);
  const human=match.home[0];
  assert.equal(human.rating,92);
  const comparison=[{...human,rating:82},...match.home.slice(1)];
  assert.equal(rules.skill(match.home,2),rules.skill(comparison,2));
  assert.equal(rules.adjustment(human,match.home,match.away,2,true),
    rules.adjustment(comparison[0],comparison,match.away,2,true));
  const advantage=rules.simulationSkill(match.home,2)-rules.simulationSkill(comparison,2);
  assert.ok(advantage>=50 && advantage<=70);
});

const world = () => ({
  currentDate:'2027-01-03', userPlayerId:1, pendingMatch:null,
  players:Array.from({ length:24 }, (_, i) => ({ id:i+1, name:'Player '+(i+1), rating:77+i%13, real:i!==2 })),
  fixtures:[{ id:10, homeId:11, awayId:12 }],
  teams:[{ id:11 },{ id:12 }]
});
const engine = () => ({
  setDayNote: () => 'native note',
  fixtureById: (state, id) => state.fixtures.find(match => match.id === id),
  playerById: (state, id) => state.players.find(player => player.id === id),
  matchTitleLines: () => [],
  teamById: (state, id) => state.teams.find(team => team.id === id),
  sideLineup: () => [1],
  lineupFor: () => [2],
  userSideId: () => 11,
  nextUserSeries: () => 'native next',
  migrateState: state => state,
  applyUserResult: () => 'native result'
});

test('social opinions survive a reload and the first loss preserves chemistry', () => {
  const rules = careerRankedRules(), state = world();
  state.rlcRanked = rules.initialState();
  state.rlcRanked.players = { 1:{2:2000}, 2:{2:2000}, 4:{2:2700}, 5:{2:1500} };
  const cold = rules.socialChance(state,2,'party');
  for (let game = 0; game < 4; game++) rules.remember(state,2,1,true,true,2);
  const warm = rules.socialChance(state,2,'party');
  assert.ok(warm > cold);
  assert.equal(rules.socialChance(state,2,'friend'),1);
  state.players[0].teamId = state.players[1].teamId = 11;
  assert.equal(rules.socialChance(state,2,'party-accept'),.98);
  assert.equal(rules.socialChance(state,2,'party'),warm);
  assert.ok(rules.socialChance(state,4,'party-accept') < .98);
  const reloaded = JSON.parse(JSON.stringify(state));
  rules.remember(reloaded,2,1,true,false,2);
  assert.equal(reloaded.rlcRanked.memory[2][1].chemistry,state.rlcRanked.memory[2][1].chemistry);
  assert.equal(reloaded.rlcRanked.memory[2][1].friendSince,state.currentDate);
  assert.ok(rules.socialChance(reloaded,2,'party') > cold);
  assert.ok(rules.socialChance(state,4,'incoming') < rules.socialChance(state,5,'incoming'));
  state.rlcRanked.players[4][2] = 2060;
  const withoutFollowers = rules.socialChance(state,4,'incoming');
  state.players[0].followers = 300000;
  assert.ok(rules.socialChance(state,4,'incoming') > withoutFollowers);
});

test('legacy ranked memories are packed in saves and omitted from renderer snapshots', () => {
  const rules = careerRankedRules(), state = world();
  const opinion = {wins:5,losses:1,against:2,chemistry:3.375,frustration:0.125,mode:2,
    date:'2027-01-03',friendSince:'2027-01-02'};
  const legacy = {2:{'-3':opinion},5:{1:{...opinion}}};
  state.rlcRanked = {...rules.initialState(),memory:legacy};
  rules.upgrade(state);
  const snapshot = structuredClone(state);
  assert.equal(snapshot.rlcRanked.memory,undefined);
  assert.equal(snapshot.rlcRanked.memoryV1,undefined);
  const loaded = JSON.parse(JSON.stringify(state));
  const packed = {...loaded.rlcRanked.memoryV1[1]};
  assert.equal(typeof packed[2],'string');
  rules.upgrade(loaded);
  assert.deepEqual(loaded.rlcRanked.memory,legacy);
  rules.remember(loaded,2,-3,true,true,2);
  const updated = JSON.parse(JSON.stringify(loaded)).rlcRanked.memoryV1[1];
  assert.notEqual(updated[2],packed[2]);
  assert.equal(updated[5],packed[5]);
});

test('ranked groups reserve teammates and reject playlists with insufficient seats', () => {
  const rules = careerRankedRules(), state = world(), e = engine();
  installCareerRanked(e,rules);
  state.rlcInventory = {social:{party:[2,4]}};
  assert.equal(e.setDayNote(state,'rlc-ranked-queue/v1','2').rankedError,'party-size');
  const match = rules.findMatch(state,3,() => .5);
  assert.deepEqual(match.home.map(player => player.id),[1,2,4]);
  assert.ok(match.away.every(player => ![1,2,4].includes(player.id)));
});

test('public season observations are scoped to identity and rebase an existing save once', () => {
  const catalog = require('./src/ranked-player-mmr.json');
  const state = world();
  const player = Object.assign(state.players[1], { name:'Atow.', real:true, nation:'Belgium', born:'2007-02-22' });
  const updated = careerRankedRules([], [], [],catalog);
  const base = careerRankedRules().rating(state,player,2).mmr;
  assert.equal(updated.rating(state,player,2).mmr,2529);
  assert.equal(updated.rating(state,player,1).mmr,1604);
  assert.equal(updated.rating(state,{ ...player,nation:'France' },2).source,'estimated');
  state.rlcRanked = { model:4, players:{ 1:{2:1700}, 2:{2:base+31} } };
  updated.upgrade(state);
  assert.equal(updated.rating(state,player,2).mmr,2560);
  updated.upgrade(state);
  assert.equal(updated.rating(state,player,2).mmr,2560);
  assert.equal(updated.rating(state,state.players[0],2).mmr,1700);
});

test('each playlist starts in GC3, observed values are identity- and playlist-scoped', () => {
  const state = world();
  const rules = careerRankedRules([
    {playerId:2,name:'Player 2',observedOn:'2026-10-10',source:'https://example.com/mmr',mmr:{'2v2':1900}},
    {playerId:3,name:'Player 3',observedOn:'2026-10-10',source:'https://example.com/mmr',mmr:{'2v2':1900}},
    {playerId:4,name:'Wrong handle',observedOn:'2026-10-10',source:'https://example.com/mmr',mmr:{'2v2':1900}}
  ]);
  for (const mode of [1,2,3]) {
    const start = rules.rating(state,state.players[0],mode).mmr;
    assert.equal(rules.rank(start,mode),'Grand Champion III');
    assert.equal(rules.leaderboard(state,mode).filter(player => !player.profile?.generated).length,state.players.length);
  }
  assert.deepEqual(rules.rating(state,state.players[1],2),{mmr:1900,source:'observed',observedOn:'2026-10-10'});
  assert.equal(rules.rating(state,state.players[1],3).source,'estimated');
  assert.equal(rules.rating(state,state.players[2],2).source,'estimated');
  assert.equal(rules.rating(state,state.players[3],2).source,'estimated');
  assert.ok(rules.rating(state,{ id:35,rating:91 },2).mmr > rules.rating(state,{ id:36,rating:63 },2).mmr);
});

test('top 120 and elite matchmaking exclude generated profiles', () => {
  const state=world(), rules=careerRankedRules();
  state.players=Array.from({length:155},(_,i)=>({id:i+1,name:'Pro'+i,real:true,rating:85,rlcWorldMmr:[1600+i,2100+i,1950+i]}));
  state.rlcRanked=rules.initialState();
  state.rlcRanked.players[1]={1:1750,2:2250,3:2100};
  for (const mode of [1,2,3]) {
    const board=rules.leaderboard(state,mode);
    assert.ok(board.slice(0,120).every(p=>!p.profile?.generated));
    const game=rules.findMatch(state,mode,()=>.5);
    assert.ok([...game.home,...game.away].every(p=>!p.profile?.generated));
  }
});

test('all playlists have stable fictional players across the entire ladder', () => {
  const state = world(), rules = careerRankedRules();
  assert.equal(rules.leaderboard(state,1).length,state.players.length);
  for(let id=100;id<225;id++) state.players.push({id,name:'Elite'+id,real:true,rating:94,rlcWorldMmr:[2500,3000,3000]});
  for (const mode of [1,2,3]) {
    const generated = rules.leaderboard(state,mode).filter(player => player.role === 'generated');
    const ranks = new Map();
    for (const player of generated) {
      const rank = rules.rank(player.mmr,mode);
      ranks.set(rank,(ranks.get(rank) || 0)+1);
    }
    assert.equal(ranks.size,22);
    assert.ok(ranks.get('Bronze I') > ranks.get('Grand Champion III'));
    assert.ok(ranks.get('Grand Champion III') > ranks.get('Supersonic Legend'));
    assert.equal(new Set(generated.map(player => player.name.toLowerCase())).size,generated.length);
    assert.deepEqual(rules.leaderboard(structuredClone(state),mode),rules.leaderboard(state,mode));
    const player = generated[0];
    state.rlcRanked ??= rules.initialState();
    (state.rlcRanked.generated ??= {})[player.id] = player.profile;
    state.rlcRanked.players[player.id] = { [mode]: player.mmr + 9 };
    const updated = rules.leaderboard(state,mode).filter(entry => entry.id === player.id);
    assert.deepEqual(updated.map(entry => entry.mmr),[player.mmr + 9]);
  }
});

test('native bot launch helpers resolve both sides, without adding calendar entries', () => {
  const state = world(), e = engine();
  assert.ok(installCareerRanked(e,careerRankedRules()));
  assert.equal(installCareerRanked(e,careerRankedRules()),false);
  assert.equal(e.setDayNote(state,'native',''),'native note');
  assert.equal(e.setDayNote(state,'rlc-ranked-queue/v1','4').ok,false);
  const oldFixture = structuredClone(state.fixtures[0]);
  for (const mode of [1,2,3]) {
    assert.equal(e.setDayNote(state,'rlc-ranked-queue/v1',String(mode)).ok,true);
    const {fixture} = state.rlcRanked.active;
    assert.equal(e.fixtureById(state,fixture.id),fixture);
    assert.equal(e.userSideId(state,fixture),fixture.homeId);
    const our = e.sideLineup(state,fixture);
    const other = e.lineupFor(state,e.teamById(state,fixture.awayId),fixture);
    assert.equal(our.length,mode);
    assert.equal(other.length,mode);
    assert.equal(our[0],state.userPlayerId);
    assert.equal(new Set([...our,...other]).size,mode*2);
    assert.equal(fixture.bestOf,1);
    assert.deepEqual(state.fixtures,[oldFixture]);
  }
  assert.equal(e.fixtureById(state,10),state.fixtures[0]);
  assert.equal(e.applyUserResult(state,state.fixtures[0],{}),'native result');
  assert.equal(e.nextUserSeries(state,Math.random,10),'native next');
});

test('results persist once and affect only the selected playlist', () => {
  const state = world(), e = engine(), rules = careerRankedRules();
  installCareerRanked(e,rules);
  state.mode='player';
  state.rlcInventory={social:{party:[2],friends:[],requests:[]}};
  const baseline = rules.rating(state,state.players[0],3).mmr;
  e.setDayNote(state,'rlc-ranked-queue/v1','3');
  const {fixture,away,home} = state.rlcRanked.active;
  e.rlcTalk=require('./vendor/filsta/extension/engine/player-talk.js');
  const partner={kind:'player',id:home[1].id};
  const initial=e.rlcTalk.bondOf(state,partner);
  state.pendingMatch = fixture.id;
  assert.equal(e.setDayNote(state,'rlc-ranked-queue/v1','3').ok,false);
  assert.ok(e.applyUserResult(state,fixture,{teamGoals:1,oppGoals:1}).error);
  assert.ok(e.applyUserResult(state,fixture,{teamGoals:4,oppGoals:1,abandoned:true}).error);
  assert.ok(e.applyUserResult(state,fixture,{teamGoals:4,oppGoals:1,matchId:2}).error);
  assert.equal(e.applyUserResult(state,fixture,{teamGoals:4,oppGoals:1,matchId:fixture.id}).seriesOver,true);
  assert.equal(e.applyUserResult(state,fixture,{teamGoals:4,oppGoals:1}).alreadyPlayed,true);
  assert.equal(e.nextUserSeries(state,Math.random,fixture.id),undefined);
  assert.equal(state.rlcRanked.history.length,1);
  assert.ok(state.rlcRanked.players[1][3]>baseline);
  assert.equal(e.rlcTalk.bondOf(state,partner),initial+4);
  assert.equal(e.rlcTalk.bondOf(state,{kind:'player',id:away[0].id}),initial);
  assert.equal(state.rlcRanked.players[1][2],undefined);
  assert.ok(state.rlcRanked.players[away[0].id][3]<away[0].mmr);
  assert.deepEqual(state.rlcRanked.queues[3],{wins:1,losses:0});
  const loaded = JSON.parse(JSON.stringify(state));
  e.migrateState(loaded);
  assert.equal(loaded.pendingMatch,null);
  assert.equal(rules.rating(loaded,loaded.players[0],3).mmr,state.rlcRanked.players[1][3]);
  e.setDayNote(loaded,'rlc-ranked-queue/v1','3');
  loaded.pendingMatch = loaded.rlcRanked.active.fixture.id;
  e.applyUserResult(loaded,loaded.rlcRanked.active.fixture,{teamGoals:1,oppGoals:4});
  assert.deepEqual(loaded.rlcRanked.queues[3],{wins:1,losses:1});
  assert.ok(loaded.rlcRanked.history[0].delta < 0);
});

test('opponent FF preserves score and counts as a placement win',()=>{
  for(const mode of [1,2,3]){
    const s=world(), e=engine();
    installCareerRanked(e,careerRankedRules());
    e.setDayNote(s,'rlc-ranked-queue/v1',String(mode));
    const {fixture}=s.rlcRanked.active;
    s.pendingMatch=fixture.id;
    e.applyUserResult(s,fixture,{matchId:fixture.id,teamGoals:6,oppGoals:1,
      rlcForfeit:{teamGoals:6,oppGoals:1,opponent:true}});
    const last=s.rlcRanked.history[0];
    assert.deepEqual([last.won,last.opponentForfeited,last.goals,last.against],[true,true,6,1]);
    assert.ok(last.delta>0);
    assert.equal(s.rlcSeason.placements[mode],1);
  }
});

test('a ranked forfeit is a completed loss and retains the actual goals', () => {
  for (const [mode, teamGoals, oppGoals] of [[1,0,0],[2,4,1],[3,1,4]]) {
    const state = world(), e = engine(), rules = careerRankedRules();
    installCareerRanked(e, rules);
    e.setDayNote(state, 'rlc-ranked-queue/v1', String(mode));
    const {fixture, home, away} = state.rlcRanked.active;
    state.pendingMatch = fixture.id;
    const report = { matchId:fixture.id, teamGoals, oppGoals:teamGoals === oppGoals ? oppGoals + 1 : oppGoals,
      rlcForfeit:{ teamGoals, oppGoals } };
    const result = e.applyUserResult(state, fixture, report);
    assert.deepEqual([result.seriesOver,result.homeWins,result.awayWins], [true,0,1]);
    assert.deepEqual([fixture.homeGoals,fixture.awayGoals], [teamGoals,oppGoals]);
    assert.equal(state.rlcRanked.history[0].forfeited, true);
    assert.equal(e.setDayNote.rlcRankedResult().fixtureId,fixture.id);
    assert.equal(state.rlcRanked.history[0].abandoned, false);
    const playerResult = e.setDayNote.rlcRankedResult().players[0];
    assert.equal(playerResult.rating,home[0].mmr + rules.adjustment(home[0],home,away,mode,false));
    assert.equal(playerResult.oldDivision,rules.rankDetails(home[0].mmr,mode).division);
    assert.equal(playerResult.division,rules.rankDetails(playerResult.rating,mode).division);
    assert.equal(e.applyUserResult(state, fixture, report).alreadyPlayed, true);
  }
});

test('small rosters use ranked-only bots and interrupted games can be queued again', () => {
  const state = world(), e = engine();
  installCareerRanked(e,careerRankedRules());
  state.players.length = 5;
  assert.deepEqual(e.setDayNote(state,'rlc-ranked-queue/v1','3'),{ok:true});
  const active = state.rlcRanked.active;
  for (const match of [...active.home.slice(1),...active.away]) {
    const bot = e.playerById(state,match.id);
    assert.ok(bot.generated && Number.isFinite(bot.rating));
    assert.equal(state.players.some(player => player.id === bot.id),false);
  }
  e.setDayNote(state,'rlc-ranked-queue/v1','2');
  state.pendingMatch = state.rlcRanked.active.fixture.id;
  const previous = state.pendingMatch;
  e.migrateState(state);
  assert.equal(state.pendingMatch,null);
  assert.equal(state.rlcRanked.history.length,0);
  e.setDayNote(state,'rlc-ranked-queue/v1','2');
  assert.notEqual(state.rlcRanked.active.fixture.id,previous);
});

test('GC3 division starts, calibrated seeds and weighted results match the local policy', () => {
  const rules = careerRankedRules(), state = world();
  assert.deepEqual(rules.rankDetails(1715,2),{title:'Grand Champion III',division:1});
  assert.deepEqual(rules.rankDetails(1744,2),{title:'Grand Champion III',division:2});
  assert.deepEqual(rules.rankDetails(1700,2),{title:'Grand Champion II',division:4});
  assert.equal(rules.rankDetails(2500,2).division,null);
  assert.equal(rules.rankDetails(0,1).title,'Bronze I');
  assert.equal(rules.rating(state,{ id:72, name:'zen', real:true, rating:95 },2).mmr,2684);
  assert.equal(rules.rating(state,{ id:72, name:'Reisplasma', real:true, rating:73 },2).mmr,2083);
  const legacy = { ...state, rlcRanked:{ model:2, players:{ 1:{2:1699}, 72:{2:2511} } } };
  assert.equal(rules.rating(legacy,{ id:72, name:'zen', real:true, rating:95 },2).mmr,2695);
  assert.equal(rules.rating(legacy,state.players[0],2).mmr,1699);
  assert.equal(rules.rank(rules.rating(state,{ id:73, rating:50 },3).mmr,3),'Supersonic Legend');
  const low = {mmr:1740}, high = {mmr:1870}, team = [low,high], opponent = [{mmr:1810},{mmr:1810}];
  assert.ok(rules.adjustment(low,team,opponent,2,true)>rules.adjustment(high,team,opponent,2,true));
  assert.ok(rules.adjustment(low,team,opponent,2,false)>rules.adjustment(high,team,opponent,2,false));
  state.rlcRanked = { players:{ 1:{3:1700}, 2:{3:1500} } };
  const expected = rules.rating(state,state.players[1],3).mmr;
  rules.upgrade(state);
  assert.equal(state.rlcRanked.players[1][3],1700);
  assert.equal(state.rlcRanked.players[2][3],expected);
  rules.upgrade(state);
  assert.equal(state.rlcRanked.players[2][3],expected);
});

test('independent ranked starts, SSL migration, verified profiles and custom MMR survive reload', () => {
  const state = world(), e = engine();
  const { rankedCommunityData, installWorldRanked } = require('./src/ranked-customization.cjs');
  const rules = careerRankedRules([], [{ name:'Ferra' },{ name:'Fictional coach' }], rankedCommunityData());
  installCareerRanked(e,rules);
  const starts = [rules.startOptions(1)[0].mmr,rules.startOptions(2)[12].mmr,rules.startOptions(3)[21].mmr];
  assert.equal(e.setDayNote(state,'rlc-ranked-start/v1','[-1,835,1862]').ok,false);
  assert.equal(e.setDayNote(state,'rlc-ranked-start/v1',JSON.stringify(starts)).ok,true);
  assert.equal(e.setDayNote(state,'rlc-ranked-start/v1',JSON.stringify(starts)).ok,false);
  const reloaded = JSON.parse(JSON.stringify(state));
  assert.deepEqual([1,2,3].map(mode => rules.rating(reloaded,reloaded.players[0],mode).mmr),starts);
  assert.equal(rules.leaderboard(state,2).find(player => player.name === 'Musty').mmr,1878);
  assert.equal(rules.leaderboard(state,2).find(player => player.name === 'Ferra').observedOn,'2019-05');
  assert.equal(rules.leaderboard(state,2).find(player => player.name === 'Fictional coach').source,'estimated');
  const before = structuredClone(state.players);
  const chosen = rules.findMatch(state,1,() => .3);
  assert.ok(chosen.away[0].profile.generated);
  assert.ok(Math.abs(chosen.away[0].mmr-starts[0]) <= 55);
  assert.deepEqual(state.players,before);

  const editor = {
    nameKey: name => name.toLowerCase(),
    checkWorld: input => ({ world:{players:input.players.map(({id,name}) => ({id,name}))} }),
    applyWorld: () => ({})
  };
  const generate = { generateLeague:world };
  installWorldRanked(editor,generate);
  const draft = editor.checkWorld({ players:[{ id:'custom',name:'Player 2',rlcWorldMmr:[0,1255,7000] }] }).world;
  const saved = generate.generateLeague({ real:editor.applyWorld({},draft) });
  assert.deepEqual(saved.players[1].rlcWorldMmr,[0,1255,null]);
  assert.equal(rules.rating(saved,saved.players[1],1).mmr,0);
  assert.equal(rules.rating(saved,saved.players[1],2).mmr,1255);
  assert.equal(rules.rank(rules.rating(saved,saved.players[1],3).mmr,3),'Supersonic Legend');
});

test('ranked clears non-native presentation and penalizes only a tracked early exit', async () => {
  const state = world(), e = engine();
  const scoreBug = {specFor:()=>1};
  const calls = [];
  const curtain = {raise:()=>7,lower:dir=>calls.push(dir),render:()=>2,renderHub:()=>3};
  installCareerRanked(e,careerRankedRules(),scoreBug,curtain);
  e.setDayNote(state,'rlc-ranked-queue/v1','2');
  const fixture = state.rlcRanked.active.fixture;
  e.sideLineup(state,fixture);
  assert.equal(scoreBug.specFor({fx:fixture}),null);
  assert.equal(scoreBug.specFor({fx:state.fixtures[0]}),1);
  assert.equal(curtain.raise({matchId:fixture.id,dir:'data'}),-1);
  assert.deepEqual(calls,['data']);
  assert.deepEqual(await curtain.render({at:-1}),{ready:false});
  assert.deepEqual(await curtain.renderHub({at:-1}),{ready:false});
  state.pendingMatch = fixture.id;
  state.matchResultAfter = 80;
  const report={matchId:fixture.id,abandoned:true,seq:81};
  assert.equal(e.setDayNote.rlcRankedAbandon(report),false);
  state.liveGame = true;
  assert.equal(e.setDayNote.rlcRankedAbandon({...report,seq:80}),false);
  assert.equal(e.setDayNote.rlcRankedAbandon(report),true);
  assert.equal(e.setDayNote.rlcRankedAbandon(report),false);
  assert.equal(state.rlcRanked.history[0].abandoned,true);
  assert.ok(state.rlcRanked.history[0].delta < 0);
  assert.equal(e.setDayNote.rlcRankedCompleted(),false);
});

test('AI ladders run once per date, with different activity by mode and no human rating changes', () => {
  const league=world(), rules=careerRankedRules(), e=engine();
  league.players=Array.from({ length:160 }, (_,i)=>({id:i+1,name:'Player '+(i+1),rating:68+i%31,real:true}));
  e.advance=state=>{state.currentDate='2027-01-08';};
  installCareerRanked(e,rules);
  e.advance(league);
  const state=league.rlcRanked;
  assert.equal(state.simulatedThrough,'2027-01-08');
  assert.ok(Object.keys(state.simulated).length>80);
  const totals=[1,2,3].map(mode=>Object.values(state.simulated).reduce((sum,modes)=>sum+
    (modes[mode]?.wins||0)+(modes[mode]?.losses||0),0));
  assert.ok(totals[1]>totals[0] && totals[0]>totals[2]);
  assert.ok(Object.values(state.simulated).some(modes=>modes[2] && !modes[1]));
  assert.equal(state.players[1],undefined);
  assert.equal(state.history.length,0);
  assert.equal(state.simulated[1],undefined);
  const snapshot=JSON.stringify(state);
  rules.simulateDay(league,'2027-01-08');
  assert.equal(JSON.stringify(state),snapshot);
  const second=world();
  second.players=league.players;
  e.advance(second);
  assert.equal(JSON.stringify(second.rlcRanked),snapshot);
});

test('AI run multi-game sessions and members of teams with fixtures sit out', () => {
  const date = '2027-01-03';
  const league = world(), rules = careerRankedRules();
  league.fixtures[0].date = date;
  league.players[1].teamId = 11;
  league.players[2].teamId = 12;
  rules.simulateDay(league,date);
  const counts = league.rlcRanked.simulated;
  assert.equal(counts[2],undefined);
  assert.equal(counts[3],undefined);
  assert.ok(Object.keys(counts).length >= 17);
  for (const modes of Object.values(counts)) {
    assert.ok(Object.values(modes).some(record => record.wins + record.losses >= 4));
  }
  rules.simulateDay(league,'2027-01-04');
  assert.ok(counts[2] || counts[3]);
});

test('ranked peer eviction keeps the user and follows wins, recency and stable ties after reload', () => {
  const rules = careerRankedRules(), league = world(), actor = 100;
  league.rlcRanked = rules.initialState();
  for (let peer=1; peer<=64; peer++) rules.remember(league,actor,peer,false,false,2);
  league.currentDate = '2027-01-04';
  rules.remember(league,actor,2,false,false,2);
  rules.remember(league,actor,4,true,true,2);
  rules.remember(league,actor,-10,false,false,2);
  const memory = league.rlcRanked.memory[actor];
  assert.equal(Object.keys(memory).length,64);
  assert.ok(memory[1] && memory[2] && memory[4]);
  assert.equal(memory[3],undefined);
  const reloaded = JSON.parse(JSON.stringify(league));
  for (const state of [league,reloaded]) rules.remember(state,actor,-20,false,false,2);
  assert.equal(memory[5],undefined);
  assert.deepEqual(reloaded.rlcRanked.memory[actor],memory);
});

test('native bot difficulty is capped only during sub-SSL ranked and bot titles are populated', () => {
  const state = world(), rules = careerRankedRules(), e = engine();
  e.botRating = () => 90;
  installCareerRanked(e,rules);
  rules.configureStart(state,[75,75,75]);
  e.setDayNote(state,'rlc-ranked-queue/v1','3');
  const {fixture,home,away} = state.rlcRanked.active;
  const ids = [...home,...away].map(player => player.id);
  assert.equal(e.botRating(70,state),90);
  state.pendingMatch = fixture.id;
  assert.equal(e.botRating(70,state),40);
  assert.ok(e.matchTitleLines(state,ids).some(line => /\tXP_/.test(line)));
  fixture.played = true;
  assert.equal(e.botRating(70,state),90);
});
test('Pros favour doubles and vary sessions, including zen',()=>{
 const rules=careerRankedRules();
 const s={players:Array.from({length:24},(_,i)=>({id:i+1,name:i?'Test'+i:'zen',real:true,rating:92,teamId:1})),userPlayerId:99,teams:[{id:1}],fixtures:[]};
 for(let i=0;i<90;i++)rules.simulateDay(s,new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10));
 for(const player of s.players){
   const counts=[1,2,3].map(mode=>{const r=s.rlcRanked.simulated[player.id][mode];return r.wins+r.losses});
   assert.ok(counts[0]>0 && counts[2]>0 && counts[1]>Math.max(counts[0],counts[2]));
 }
});

test('SSL before pendingMatch, no spectator leak and one fallback kit per club',()=>{
  const e=engine(),state=world();
  require('./src/inventory.cjs').installInventoryEngine(e,require('./.build/setup/locker.js'),
    {choices:()=>[]},{send(){}},require('fs'),require('path'),null,require('./src/title-catalog.json'),require('./src/career-shop-defaults.json'));
  installCareerRanked(e,careerRankedRules());
  Object.assign(state,{mode:'player',userTeamId:11});
  state.teams[0].name='Unbranded FC';
  state.players[0].teamId=11;
  e.rlcWelcome(state);e.rlcWelcome(state);
  assert.equal(state.rlcInventory.shopCredits,500);
  assert.equal(Object.keys(state.rlcInventory.owned).length,1);
  state.rlcInventory.presets[0].title='id:S37_SuperSonic_Legend';
  assert.ok(e.setDayNote(state,'rlc-ranked-queue/v1','2').ok);
  const f=state.rlcRanked.active.fixture;
  e.sideLineup(state,f);
  const expected='@you\tS37_SuperSonic_Legend\tS23 Supersonic Legend';
  assert.deepEqual(e.matchTitleLines(state,[1]),[expected]);
  assert.equal(e.rlcRankedSslLine(f.id),expected);
  f.spectating=true;
  assert.equal(e.rlcRankedSslLine(f.id),undefined);
  assert.deepEqual(e.matchTitleLines(state,[1]),[]);
});

test('S25 calendar, placements, licensed locker grants and post-series interview',()=>{
  const e=engine(), rules=careerRankedRules(), state=world();
  e.advance=(s,date)=>s.currentDate=date;
  e.applyUserResult=(s,f)=>{f.played=true;return {seriesOver:true}};
  require('./src/inventory.cjs').installInventoryEngine(e,require('./.build/setup/locker.js'),
    {choices:()=>[]},{send(){}},require('fs'),require('path'),null,require('./src/title-catalog.json'),require('./src/career-shop-defaults.json'));
  installCareerRanked(e,rules);
  Object.assign(state,{mode:'player',userTeamId:11,currentDate:'2027-01-31'});
  state.teams[0].name='Gentle Mates';
  state.teams[1].name='SSG';
  state.players[0].teamId=11;
  Object.assign(state.players[1],{teamId:11,morale:61});
  e.migrateState(state);
  e.migrateState(state);
  assert.equal(state.rlcInventory.shopCredits,500);
  assert.ok(state.rlcInventory.lastKit.names.some(n=>n.includes('Gentle Mates')));
  assert.ok(e.setDayNote(state,'rlc-ranked-simulate/v1','2:10').ok);
  assert.deepEqual(state.rlcSeason.placements,{2:10});
  assert.equal(state.rlcSeason.wins,0);
  for(let n=0;n<10;n++)rules.rewardWin(state.rlcSeason,1);
  rules.rewardWin(state.rlcSeason,3);
  assert.deepEqual([state.rlcSeason.level,state.rlcSeason.wins],[1,0]);
  for(let n=0;n<70;n++)rules.rewardWin(state.rlcSeason,22);
  assert.equal(state.rlcSeason.level,8);
  const before=state.rlcRanked.players[1][2];
  e.advance(state,'2027-05-30');
  assert.equal(state.rlcSeason.number,25);
  e.advance(state,'2027-05-31');
  assert.equal(state.rlcRanked.players[1][2],Math.round(before*.9+60));
  assert.deepEqual(state.rlcSeason.placements,{});
  assert.equal(state.rlcRanked.history.length,10);
  const a=state.rlcInventory.rankedAwards[0];
  assert.deepEqual(a.titles.map(t=>t.display),['S25 Grand Champion','S25 Supersonic Legend']);
  assert.match(a.prize,/Supersonic Legend/);
  const f=Object.assign(state.fixtures[0],{homeWins:3,awayWins:2});
  e.applyUserResult(state,f,{});
  const peer=state.players[1].id;
  state.playerTalk={synergy:{[peer]:{n:65}}};
  assert.ok(e.setDayNote(state,'rlc-interview/v1','10/team').ok);
  assert.equal(state.players[1].morale,64);
  assert.equal(e.setDayNote(state,'rlc-interview/v1','10/bold').ok,false);
  assert.equal(state.social.yRelationships[peer].trust,67);
  state.userTeamId=state.players[0].teamId=12;
  assert.equal(state.rlcSeason.level,0);
  for(let n=0;n<70;n++)rules.rewardWin(state.rlcSeason,19);
  e.advance(state,'2028-01-31');
  assert.equal(state.rlcInventory.shopCredits,1000);
  assert.ok(state.rlcInventory.lastKit.names.some(n=>n.includes('Spacestation')));
  assert.equal(state.rlcSeason.number,28);
  assert.equal(state.rlcInventory.rankedAwards[1].titles[0].display,'S26 Grand Champion');
  // Peak SSL, but one win short of each of the next reward levels.
  for(const [level,rank,titleCount] of [[0,null,0],[6,'Champion',0],[7,'Grand Champion',1],[8,'Supersonic Legend',2]]){
    const s=JSON.parse(JSON.stringify(state)), season=s.rlcSeason;
    Object.assign(season,{best:22,level,wins:level===8?0:9,placements:{2:10}});
    e.advance(s,season.ends);
    const prize=s.rlcInventory.rankedAwards.find(a=>a.number===28);
    if(!level){assert.equal(prize,undefined);continue}
    assert.equal(prize.rank,rank);
    assert.equal(prize.rewardLevel,level);
    assert.equal(prize.titles.length,titleCount);
    assert.equal(prize.prize.replace(/^S(?:eason )?\d+ (?:- )?/,''),rank);
    if(level===7)assert.equal(prize.titles[0].display,'S28 Grand Champion');
    if(level===8)assert.equal(prize.titles[1].display,'S28 Supersonic Legend');
  }
});

test('legacy saves reconstruct only post-placement wins, once across playlists',()=>{
  const rules=careerRankedRules(), s=world();
  s.rlcSeason={number:25,placements:{1:10,2:10,3:9},best:22};
  const games=(mode,count)=>Array.from({length:count},()=>({mode,season:25,won:true,mmr:2100}));
  s.rlcRanked={queues:{1:{wins:16,losses:1},2:{wins:15,losses:0},3:{wins:9,losses:0}},
    history:[{mode:1,season:25,won:false,forfeited:true},...games(1,16),...games(2,15),...games(3,9)]};
  rules.ensureRewards(s);
  rules.ensureRewards(s);
  assert.deepEqual([s.rlcSeason.level,s.rlcSeason.wins],[1,1]);
});

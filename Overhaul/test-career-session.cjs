'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { installCareerSession } = require('./src/career-session.cjs');

for (const menuConfirmed of [true,false]) test(
  menuConfirmed ? 'playing a different fixture after warmup starts RLBot and retains Rocket League' :
    'a missing menu confirmation preserves the connected Rocket League runtime for a later match', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'overhaul-session-'));
  const previousToken = process.env.RLC_INVENTORY_LAUNCH_TOKEN;
  const token = 'career-ranked-test';
  process.env.RLC_INVENTORY_LAUNCH_TOKEN = token;
  const desktop = new EventEmitter();
  t.after(() => {
    desktop.emit('closed');
    fs.rmSync(root, { force: true, recursive: true });
    if (previousToken == null) delete process.env.RLC_INVENTORY_LAUNCH_TOKEN;
    else process.env.RLC_INVENTORY_LAUNCH_TOKEN = previousToken;
  });
  const put = (file, content = '') => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    return target;
  };
  put('cfg/plugins.cfg');
  fs.mkdirSync(path.join(root, 'plugins'));
  put('saves/test.json', '{}');
  const spec = put('rlbot_match.json');
  const server = put('RLBotServer.exe');
  const options = { spec, script: put('start_match.py'), python: put('python.exe') };
  const nativeDrillScript = put('resources/rlbot/drills/start_drill.py');
  const gameExe = put('Game/Binaries/Win64/RocketLeague.exe');
  put('resources/rlbot/drills/map/RLCareer_Rings_01_P.udk','ring map');
  put('resources/rlbot/drills/map/RLCareerDrillAssets.upk','shared assets');
  let pid = 123;
  let serverRunning = false;
  let serverStarts = 0;
  let match;
  let lockerPreparedFor = 0;
  const launch = {
    startGameVerbatim() {},
    launchSteamToMenu() {
      assert.equal(fs.readFileSync(path.join(root,'Game/TAGame/CookedPCConsole/mods/rlcareer-drills/RLCareer_Rings_01_P.upk'),'utf8'),'ring map');
      assert.equal(fs.readFileSync(path.join(root,'Game/TAGame/CookedPCConsole/mods/rlcareer-drills/RLCareerDrillAssets.upk'),'utf8'),'shared assets');
    },
    async startMatch(input) {
      match = JSON.parse(fs.readFileSync(input.spec, 'utf8'));
      if (match.cars[0] === 'Career 2v2') assert.equal(phase(),'idle');
      assert.equal(serverRunning, true);
      assert.equal(lockerPreparedFor, serverStarts);
      return { ok: true };
    }
  };
  const handlers = new Map();
  const locked = {ok:false,error:'A match is in progress.'};
  handlers.set('set-day-note',()=>locked);
  const status = [];
  let endDrill;
  let stops = 0;
  let returns = 0;
  const commandsSent = [];
  const rendererEvents = [];
  const curtainEvents = [];
  const curtain = {
    raise(options) { curtainEvents.push(options.matchId); return 42; },
    async render() { return { ready:true }; }
  };
  const onTop = [];
  const childOptions = [];
  handlers.set('play-match', async (_event, lineup) => {
    if (lineup?.rejectStartup) return {ok:false,error:'RCON unavailable'};
    if (lineup?.fixtureId != null) return {ok:true, payload:lineup};
    if (!serverRunning) {
      status.push('normal mode');
      return { ok: false };
    }
    fs.writeFileSync(spec, JSON.stringify({ serverPath: server, launcher: 'Epic', cars: lineup }));
    return launch.startMatch(options);
  });
  handlers.set('start-drill', async () => {
    assert.equal(serverRunning,true);
    new cp.ChildProcess().spawn({ file:options.python,
      args:[options.python,nativeDrillScript,'rings','--launcher','Epic'] });
    void new Promise(resolve => { endDrill = resolve; }).then(() => new cp.ChildProcess().spawn({
      file:'taskkill', args:['taskkill','/F','/IM','RocketLeague.exe']
    }));
    return { ok:true };
  });
  handlers.set('stop-drill', () => { stops++; return { ok:true }; });
  const electron = {
    ipcMain: { _invokeHandlers: handlers },
    app: { getPath: () => root, getAppPath: () => path.join(root,'resources','app.asar') },
    dialog: { showMessageBox(_window, options) { assert.fail(options.detail || 'Unexpected server error'); } }
  };
  desktop.webContents = { send: (...args) => rendererEvents.push(args) };
  desktop.isDestroyed = () => false;
  desktop.show = desktop.focus = () => {};
  desktop.setAlwaysOnTop = value => onTop.push(value);
  const league = { setDayNote() {} };
  let menuActivationAttempted = false;
  const rcon = {
    async send(commands) {
      commandsSent.push(commands);
      if (commands.includes('unreal_command "disconnect"')) returns++;
      if (commands.includes('plugin load rlccareersession')) {
        menuActivationAttempted = true;
        if (menuConfirmed) put('data/rlcareermode/overhaul-ready-menu.tsv',token+'\t'+pid+'\n');
      }
    },
    readConfig(file) {
      assert.equal(file, path.join(root, 'cfg', 'config.cfg'));
      return { port: 9002 };
    },
    async rlcPrepareLocker(config) {
      assert.equal(config.port, 9002);
      await new Promise(resolve => setImmediate(resolve));
      lockerPreparedFor = serverStarts;
      return true;
    }
  };
  const cp = {
    ChildProcess: class { spawn(options) { childOptions.push(options); } },
    execFile(_command, _args, _options, callback) { callback(null, String(pid)); },
    spawn(command, args) {
      assert.equal(command, options.python);
      assert.equal(args[2], options.script);
      assert.equal(args[3], server);
      assert.match(args[1], /start_server_ourselves/);
      const child = new EventEmitter();
      queueMicrotask(() => {
        serverStarts++;
        serverRunning = true;
        child.emit('exit', 0);
      });
      return child;
    }
  };
  const sessionFs = Object.create(fs);
  installCareerSession(electron, desktop, sessionFs, path, cp, launch, rcon, league, '', '', '',
    null, { bakkesModDir: () => root }, curtain, Buffer.from('local ranked plugin').toString('base64'));

  const state = { currentDate:'2027-08-03', userTeamId:menuConfirmed ? 2 : null,
    teams:[{id:1,playerIds:[1,2,3]}, {id:2,playerIds:[4,5,6]}],
    fixtures:menuConfirmed ? [] : [{id:690000000,played:true,eventId:4}], pendingMatch:null };
  const initial=structuredClone(state);
  const request = data => league.setDayNote(state, 'rlc-session/v1', JSON.stringify(data));
  for (const key of ['play-match','start-drill']) {
    const denied=await handlers.get(key)({sender:desktop.webContents},9);
    assert.equal(denied.ok,false);
    assert.match(denied.error,/Start Rocket League/);
  }
  assert.equal(league.setDayNote(state,'rlc-ranked-queue/v1','2').rankedError,'launch');
  {
  const interrupted=path.join(root,'saves','interrupted.json');
  const exhibition={id:690000000,date:'2026-10-01',homeId:2,awayId:1,bestOf:1,games:[],homeWins:0,awayWins:0,played:false,spectating:false};
  const legacy={state:{mode:'player',teams:state.teams,currentDate:exhibition.date,userTeamId:2,pendingMatch:exhibition.id,fixtures:[exhibition]}};
  for(const patch of [{eventId:4},{games:[{}]},{played:true},{bestOf:5}]){
    const original=JSON.stringify({...legacy,state:{...legacy.state,fixtures:[{...exhibition,...patch}]}});
    fs.writeFileSync(interrupted,original);
    assert.equal(sessionFs.readFileSync(interrupted,'utf8'),original);
  }
  fs.writeFileSync(interrupted,JSON.stringify(legacy));
  const recovered=JSON.parse(sessionFs.readFileSync(interrupted,'utf8'));
  assert.equal(recovered.state.pendingMatch,null);
  assert.deepEqual(recovered.state.fixtures,[]);
  assert.deepEqual(JSON.parse(fs.readFileSync(interrupted+'.before-start-rl.bak','utf8')),legacy);
  }
  const failed=request({type:'prepare',saveId:'test'});
  await handlers.get('play-match')({sender:desktop.webContents},{fixtureId:failed.fixtureId,rejectStartup:true});
  assert.equal(request({type:'status',id:failed.warmupId}).warmupFinished,true);
  const rejected=request({type:'finish',id:failed.warmupId});
  assert.equal(rejected.sessionRunning,false);
  assert.equal(rejected.warmupError,'RCON unavailable');
  assert.equal(league.rlcSessionReady(),false);
  onTop.length=0;
  const warmup = request({ type: 'prepare', saveId: 'test' });
  assert.equal(state.fixtures.length,initial.fixtures.length+1);
  const temporary=state.fixtures.at(-1);
  const targetSave=path.join(root,'saves','test.json');
  sessionFs.writeFileSync(targetSave,Buffer.from(JSON.stringify({state})));
  assert.equal(fs.readFileSync(targetSave,'utf8'),'{}');
  assert.equal(temporary.id,menuConfirmed ? 690000000 : 690000001);
  assert.equal(temporary.homeId,menuConfirmed ? 2 : 1);
  assert.notEqual(temporary.homeId,temporary.awayId);
  assert.equal(temporary.date,state.currentDate);
  assert.equal(temporary.eventId,undefined);
  assert.equal(temporary.bestOf,1);
  const launchWarmup=handlers.get('play-match'), hubEvent={sender:desktop.webContents};
  const payload={fixtureId:warmup.fixtureId,allowBasicBots:false};
  assert.deepEqual(await launchWarmup(hubEvent,payload),{ok:true,payload});
  assert.match((await launchWarmup(hubEvent,{...payload,fixtureId:8})).error,/Start Rocket League/);
  assert.match((await launchWarmup({sender:{}},payload)).error,/Start Rocket League/);
  assert.deepEqual(onTop,[true]);
  desktop.webContents.send('play-status',{ pending:warmup.fixtureId,phase:'starting' });
  desktop.webContents.send('play-status',{ pending:null,phase:'starting' });
  desktop.webContents.send('career-updated');
  assert.deepEqual(rendererEvents,[['career-updated',undefined]]);
  const at = curtain.raise({ matchId:warmup.fixtureId });
  assert.deepEqual(await curtain.render({ at }),{ ready:false });
  assert.deepEqual(curtainEvents,[]);
  launch.launchSteamToMenu({ exe:gameExe });
  state.pendingMatch = warmup.fixtureId;
  const control = (type,id=warmup.warmupId,sender=desktop.webContents) =>
    handlers.get('set-day-note')({sender},{day:'rlc-session/v1',text:JSON.stringify({type,id})});
  assert.deepEqual(await control('status'),{ok:true,warmupFinished:false});
  assert.equal(await control('status','other'),locked);
  assert.equal(await control('finish',warmup.warmupId,{}),locked);
  assert.equal(await control('prepare'),locked);
  fs.writeFileSync(spec, JSON.stringify({ serverPath: server, launcher: 'NoLaunch', cars: ['PEX'] }));
  const now=Date.now;
  try {
    Date.now=()=>now()+109000;
    assert.equal((await control('status')).warmupFinished,false);
    if(!menuConfirmed)await rcon.send([]);
    Date.now=()=>now()+(menuConfirmed?110000:155000);
    assert.equal((await control('status')).warmupFinished,false);
    if (!menuConfirmed) Date.now=()=>now()+155000+(menuActivationAttempted?51000:0);
    assert.deepEqual(await launch.startMatch(options), { ok: false });
  } finally { Date.now=now; }
  let nativeFocus;
  const focused = new Promise(resolve => { nativeFocus = resolve; });
  desktop.focus = nativeFocus;
  desktop.isFocused = () => true;
  put('data/rlcareermode/overhaul-session-request.tsv',token+'\t987\thub\t0\n');
  await Promise.race([focused, new Promise((_,reject) => {
    const timeout = setTimeout(() => reject(new Error('Native Switch to Hub waited for the renderer')),1500);
    timeout.unref();
  })]);
  desktop.focus = () => {};
  const warmupResult = await control('finish');
  assert.equal(await control('status'),locked);
  assert.equal(warmupResult.warmupReady, menuConfirmed);
  assert.equal(warmupResult.sessionRunning, true);
  assert.deepEqual(onTop,[true,false]);
  assert.equal(state.pendingMatch, null);
  assert.equal(serverStarts, 0);
  assert.equal(lockerPreparedFor, 0);
  assert.equal(curtain.raise({ matchId:9 }),42);
  assert.deepEqual(await curtain.render({ at:42 }),{ ready:true });
  desktop.webContents.send('play-status',{ pending:9,phase:'starting' });
  assert.equal(rendererEvents.at(-1)[1].pending,9);

  assert.deepEqual(state,initial);
  state.fixtures.push({id:9,played:false});
  const play = handlers.get('play-match');
  const event = { sender: desktop.webContents };
  assert.deepEqual(await play(event, ['VIT']), { ok: true });
  assert.match(fs.readFileSync(path.join(root,'data/rlcareermode/overhaul-focus-travel.tsv'),'utf8'), /^career-ranked-test\t123\t\d+\n$/);
  assert.equal(serverStarts, 1);
  assert.deepEqual(match, { launcher: 'NoLaunch', cars: ['VIT'], serverPath: server });
  assert.equal(JSON.parse(fs.readFileSync(spec, 'utf8')).launcher, 'Epic');
  assert.equal(fs.readdirSync(root).some(file => file.startsWith('rlbot_match.json.')), false);

  serverRunning = false;
  assert.deepEqual(await play(event, ['NRG']), { ok: true });
  assert.equal(serverStarts, 2);
  assert.deepEqual(match.cars, ['NRG']);

  const drill = handlers.get('start-drill');
  assert.deepEqual(await drill(event,{ kind:'rings' }),{ ok:true });
  assert.equal(childOptions.at(-1).args.at(-1),'NoLaunch');
  assert.equal((await play(event,['during drill'])).ok,false);
  endDrill();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(childOptions.at(-1).file,'tasklist.exe');
  assert.equal(stops,1);
  assert.equal(returns,1);
  assert.deepEqual(await drill(event,{ kind:'rings' }),{ ok:true });
  assert.deepEqual(await handlers.get('stop-drill')(event),{ ok:true });
  assert.equal(stops,2);
  assert.equal(returns,2);
  const rankedId = 700000001;
  league.setDayNote.rlcRankedPresentation = () => ({ id:rankedId });
  const matchTitles=path.join(root,'data','rlcareermode','titles.txt');
  const ssl='@you\tS37_SuperSonic_Legend\tS23 Supersonic Legend';
  league.rlcRankedSslLine=id=>id===rankedId?ssl:null;
  fs.writeFileSync(matchTitles,'bot\tXP_Test\t\n@you\told\t\n');
  await rcon.send(['rlcareer_arm '+rankedId]);
  assert.equal(fs.readFileSync(matchTitles,'utf8'),'bot\tXP_Test\t\n'+ssl+'\n');
  assert.ok(commandsSent.at(-1).includes('rlcareer_scorebug 0'));
  let rankedCompleted = true;
  league.setDayNote.rlcRankedCompleted = () => {
    const status = rankedCompleted;
    rankedCompleted = false;
    return status;
  };
  league.setDayNote.rlcRankedResult = () => ({ fixtureId:rankedId,mode:1, players:[
    { local:true, rating:1345, previous:1337, tier:22, oldTier:21, title:'Supersonic Legend', name:'You' },
    { local:false, rating:1337, previous:1345, tier:21, oldTier:22, division:4, title:'Grand Champion III', name:'Bot' }
  ] });
  league.rlcPublishRanked(league.setDayNote.rlcRankedResult());
  assert.ok(fs.existsSync(path.join(root,'data','rlcareermode','overhaul-ranked-result.tsv')));
  await rcon.send(['rcon_refresh_allowed','unreal_command "exit"']);
  assert.equal(returns,2);
  assert.equal(commandsSent.flat().filter(command => command === 'unreal_command "exit"').length, 0);
  assert.equal(cp.execFileSync('taskkill',['/F','/IM','RocketLeague.exe']),'');
  const resultFile = path.join(root,'data','rlcareermode','overhaul-ranked-result.tsv');
  assert.match(fs.readFileSync(resultFile,'utf8'), /\n1\t1345\t1337\t22\t21\t0\tSupersonic Legend\tYou\n/);
  await rcon.send(['rlcareer_arm 8']);
  assert.equal(fs.existsSync(resultFile),false);
  assert.ok(commandsSent.at(-1).includes('rlcareer_scorebug 1'));

  const data = path.join(root, 'data', 'rlcareermode');
  const phaseFile = path.join(data, 'overhaul-ranked-queue.tsv');
  const inventoryFile = path.join(data, 'overhaul-session.tsv');
  const phase = () => fs.existsSync(phaseFile) ? fs.readFileSync(phaseFile, 'utf8').trim().split('\t').at(-1) : '';
  async function waitFor(check) {
    const deadline = Date.now() + 7000;
    while (!check() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(check(), fs.readFileSync(path.join(root, 'overhaul-session.log'), 'utf8'));
  }
  const queueResults = [];
  let releaseFirstSearch;
  const firstSearch = new Promise(resolve => { releaseFirstSearch = resolve; });
  let rankedSnapshotFailed = false;
  const renderer = { window:{
    __rlcCareerGarage:{ async snapshot() {
      return [['title', 'Career title', 1], ['shop-credits', 'Credits', 500]];
    } },
    __rlcNativeRankedSnapshot() {
      if (!rankedSnapshotFailed) {
        rankedSnapshotFailed = true;
        throw new Error('test ranked exporter failure');
      }
      return [['ranked-rating', 11, 21, 0, 1700]];
    }
  } };
  desktop.webContents.executeJavaScript = async script => {
    if (script.includes('__rlcNativeRankedQueue')) {
      assert.match(script, /\(2\)$/);
      assert.equal(phase(), 'searching');
      if (!queueResults.length) await firstSearch;
      const result = await play(event, ['Career 2v2']);
      queueResults.push(result);
      return result;
    }
    return await vm.runInNewContext(script, renderer);
  };
  const command = (owner, id, action, index) => put('data/rlcareermode/overhaul-session-request.tsv',
    [owner, id, action, index].join('\t') + '\n');
  command(token, 1, 'ranked-queue', 2);
  await waitFor(() => phase() === 'searching');
  await waitFor(() => rankedSnapshotFailed);
  assert.match(fs.readFileSync(inventoryFile, 'utf8'), /title\tCareer title\t1\nshop-credits\tCredits\t500/);
  assert.deepEqual(match.cars, ['NRG']);
  command(token, 2, 'ranked-cancel', 0);
  await waitFor(() => phase() === 'idle');
  releaseFirstSearch();
  await waitFor(() => queueResults.length === 1);
  assert.equal(queueResults[0].cancelled, true);
  assert.deepEqual(match.cars, ['NRG']);
  command(token, 3, 'ranked-queue', 2);
  await waitFor(() => queueResults.length === 2);
  assert.deepEqual(queueResults[1], { ok:true });
  assert.deepEqual(match.cars, ['Career 2v2']);
  assert.equal(match.launcher, 'NoLaunch');
  assert.equal(phase(), 'idle');
  const completedStarts = serverStarts;

  // Rocket League can reach the native scoreboard without producing last_result.json on forfeit.
  league.setDayNote.rlcRankedMatch = () => ({ fixture:{ id:rankedId } });
  await rcon.send(['rlcareer_arm ' + rankedId]);
  const nativeSeq = Math.floor(Date.now() / 1000);
  const lastResult = put('data/rlcareermode/last_result.json',
    JSON.stringify({ matchId:'8', seq:nativeSeq, teamGoals:2, oppGoals:1 }));
  put('data/rlcareermode/match_state.json', JSON.stringify({ matchId:String(rankedId), seq:nativeSeq + 1 }));
  const finalFile=put('data/rlcareermode/overhaul-ranked-final.tsv', [token+'-'+rankedId+'-0',pid,Date.now(),4,2].join(' '));
  await waitFor(() => JSON.parse(fs.readFileSync(lastResult, 'utf8')).matchId === String(rankedId));
  const recovered=JSON.parse(fs.readFileSync(lastResult,'utf8'));
  assert.deepEqual([recovered.teamGoals,recovered.oppGoals],[4,2]);
  fs.unlinkSync(finalFile);
  put('data/rlcareermode/last_result.json',JSON.stringify({matchId:'8',seq:nativeSeq,teamGoals:2,oppGoals:1}));
  put('data/rlcareermode/overhaul-ranked-forfeit.tsv', [token,pid,rankedId,0,0].join('\t') + '\n');
  await waitFor(() => JSON.parse(fs.readFileSync(lastResult, 'utf8')).matchId === String(rankedId));
  const published = JSON.parse(fs.readFileSync(lastResult, 'utf8'));
  const relayed = JSON.parse(sessionFs.readFileSync(lastResult, 'utf8'));
  assert.ok(published.seq > nativeSeq + 1);
  assert.deepEqual([published.teamGoals,published.oppGoals], [0,0]);
  assert.deepEqual(relayed.rlcForfeit, { teamGoals:0, oppGoals:0 });
  assert.deepEqual([relayed.teamGoals,relayed.oppGoals,relayed.abandoned], [0,1,false]);
  put('data/rlcareermode/overhaul-ranked-forfeit.tsv',[token,pid,rankedId,6,1,'away'].join('\t')+'\n');
  const victory=JSON.parse(sessionFs.readFileSync(lastResult,'utf8'));
  assert.deepEqual(victory.rlcForfeit,{teamGoals:6,oppGoals:1,opponent:true});
  rankedCompleted = true;
  await rcon.send(['rcon_refresh_allowed','unreal_command "exit"']);
  assert.match(fs.readFileSync(resultFile,'utf8'), /\n1\t1345\t1337\t/);

  pid = 456;
  serverRunning = false;
  assert.match((await play(event, ['unmanaged'])).error,/Start Rocket League/);
  assert.match((await drill(event,{kind:'rings'})).error,/Start Rocket League/);
  assert.equal(serverStarts, completedStarts);
  assert.deepEqual(status, []);
});

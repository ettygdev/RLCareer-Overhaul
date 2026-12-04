'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { installCareerSession } = require('./src/career-session.cjs');

test('playing a different fixture after warmup and simulation starts RLBot and retains Rocket League', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'overhaul-session-'));
  const desktop = new EventEmitter();
  t.after(() => {
    desktop.emit('closed');
    fs.rmSync(root, { force: true, recursive: true });
  });
  const put = (file, content = '') => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    return target;
  };
  put('cfg/plugins.cfg');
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
  let lockerPrepared = 0;
  const launch = {
    startGameVerbatim() {},
    launchSteamToMenu() {
      assert.equal(fs.readFileSync(path.join(root,'Game/TAGame/CookedPCConsole/mods/rlcareer-drills/RLCareer_Rings_01_P.upk'),'utf8'),'ring map');
      assert.equal(fs.readFileSync(path.join(root,'Game/TAGame/CookedPCConsole/mods/rlcareer-drills/RLCareerDrillAssets.upk'),'utf8'),'shared assets');
    },
    async startMatch(input) {
      match = JSON.parse(fs.readFileSync(input.spec, 'utf8'));
      assert.equal(serverRunning, true);
      assert.equal(lockerPrepared, serverStarts);
      return { ok: true };
    }
  };
  const handlers = new Map();
  const status = [];
  let endDrill;
  let stops = 0;
  let returns = 0;
  const childOptions = [];
  handlers.set('play-match', async (_event, lineup) => {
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
    dialog: { showMessageBox() { assert.fail('Unexpected server error'); } }
  };
  desktop.webContents = {};
  desktop.isDestroyed = () => false;
  desktop.show = desktop.focus = () => {};
  const league = { setDayNote() {} };
  const rcon = {
    async send(commands) { if (commands.includes('unreal_command "disconnect"')) returns++; },
    readConfig(file) {
      assert.equal(file, path.join(root, 'cfg', 'config.cfg'));
      return { port: 9002 };
    },
    async rlcPrepareLocker(config) {
      assert.equal(config.port, 9002);
      await new Promise(resolve => setImmediate(resolve));
      lockerPrepared++;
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
  installCareerSession(electron, desktop, Object.create(fs), path, cp, launch, rcon, league, '', '', '',
    null, { bakkesModDir: () => root }, null);

  const state = { fixtures: [{ id: 8, played: false }, { id: 9, played: false }], pendingMatch: null };
  const request = data => league.setDayNote(state, 'rlc-session/v1', JSON.stringify(data));
  const warmup = request({ type: 'prepare', saveId: 'test', fixtureId: 8 });
  launch.launchSteamToMenu({ exe:gameExe });
  state.pendingMatch = warmup.fixtureId;
  fs.writeFileSync(spec, JSON.stringify({ serverPath: server, launcher: 'NoLaunch', cars: ['PEX'] }));
  await rcon.send([]);
  assert.deepEqual(await launch.startMatch(options), { ok: false });
  assert.equal(request({ type: 'finish', id: warmup.warmupId }).warmupReady, true);
  assert.equal(state.pendingMatch, null);
  assert.equal(serverStarts, 0);
  assert.equal(lockerPrepared, 0);

  state.fixtures[0].played = true;
  const play = handlers.get('play-match');
  const event = { sender: desktop.webContents };
  assert.deepEqual(await play(event, ['VIT']), { ok: true });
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
  const completedStarts = serverStarts;

  pid = 456;
  serverRunning = false;
  assert.deepEqual(await play(event, ['unmanaged']), { ok: false });
  assert.equal(serverStarts, completedStarts);
  assert.deepEqual(status, ['normal mode']);
});

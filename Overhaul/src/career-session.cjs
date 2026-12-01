'use strict';

function installCareerSession(electron, window, fs, path, cp, launch, rcon, league, pluginData, titleProbeData, nativeTitlesData, boards, discover, curtain) {
  if (window.__rlcCareerSession || typeof launch?.startGameVerbatim !== 'function' || !rcon?.send || !league?.setDayNote) return;
  const root = discover?.bakkesModDir?.();
  if (!root || typeof launch.startMatch !== 'function') return;
  window.__rlcCareerSession = true;
  const folder = path.join(root, 'data', 'rlcareermode');
  const active = path.join(folder, 'overhaul-session.tsv');
  const request = path.join(folder, 'overhaul-session-request.tsv');
  const token = process.env.RLC_INVENTORY_LAUNCH_TOKEN;
  const header = () => [token, message.replace(/[\t\r\n]/g, ' '), process.pid, sessionPid].join('\t') + '\n';
  let lastSnapshot;
  const options = { windowsHide: true, timeout: 7000 };
  const run = (command, args) => new Promise((resolve, reject) =>
    cp.execFile(command, args, options, (error, output) => error ? reject(error) : resolve(output.trim())));
  const ps = script => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  const selectProcess = name => "$p = Get-Process | Where-Object ProcessName -eq '" +
    name + "' | Select-Object -First 1";
  const processId = async name => Number(await ps(selectProcess(name) +
    '; if ($p) { $p.Id }; exit 0'));
  const rlPid = () => processId('RocketLeague');
  const focus = async () => {
    const result = await ps(selectProcess('RocketLeague') +
      '; if ($p -and (New-Object -ComObject WScript.Shell).AppActivate($p.Id)) { "focused" }; exit 0');
    return result === 'focused';
  };
  const log = message => {
    try { fs.appendFileSync(path.join(electron.app.getPath('userData'), 'overhaul-session.log'), message + '\n'); }
    catch {}
  };
  const write = (file, data) => {
    fs.mkdirSync(folder, { recursive: true });
    const temp = file + '.' + token + '.tmp';
    fs.writeFileSync(temp, data, 'utf8');
    fs.renameSync(temp, file);
  };
  try { fs.rmSync(active, { force: true }); } catch {}
  let sessionPid = 0;
  let warmup = null;
  let sessionRuntime = null;
  let preparingMatch = false;
  let closingUntil = 0;
  let busy = false;
  let lastCommand = '';
  let message = '';
  let seenAt = 0;

  if (typeof boards?.prepareForMatch === 'function') {
    const prepareBoards = boards.prepareForMatch;
    boards.prepareForMatch = function sessionBoards(...args) {
      // Swapping arena packages triggers a mandatory full game restart.
      if (sessionPid || warmup?.phase === 'running') return { changed: false, slug: null, rcon: [] };
      return prepareBoards.apply(this, args);
    };
  }
  function matchSpec(options) {
    try {
      return JSON.parse(fs.readFileSync(options.spec, 'utf8'));
    } catch { return null; }
  }

  function rememberRuntime(options, pid) {
    const server = matchSpec(options)?.serverPath;
    if ([options?.python, options?.script, server].every(file =>
        typeof file === 'string' && path.isAbsolute(file) && fs.existsSync(file)) &&
        /^RLBotServer[.]exe$/i.test(path.win32.basename(server))) {
      sessionRuntime = { pid, python: options.python, script: options.script, server, env: options.env };
    } else sessionRuntime = null;
  }

  async function prepareBotServer(runtime) {
    const code = [
      'import runpy, sys',
      'from pathlib import Path',
      'start = runpy.run_path(sys.argv[1])["start_server_ourselves"]',
      'start(Path(sys.argv[2]))'
    ].join('\n');
    // Use the native launcher's server-only path. It handles port selection
    // and readiness without sending a match configuration to Rocket League.
    await new Promise((resolve, reject) => {
      const child = cp.spawn(runtime.python, ['-c', code, runtime.script, runtime.server], {
        env: launch.gameEnv?.(runtime.env) ?? runtime.env,
        cwd: path.dirname(runtime.script), windowsHide: true, stdio: 'ignore'
      });
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error('RLBotServer did not become ready in time.'));
      }, 20000);
      child.once('error', error => { clearTimeout(timeout); reject(error); });
      child.once('exit', status => {
        clearTimeout(timeout);
        if (status === 0) resolve();
        else reject(new Error('The RLBot server could not start (exit ' + status + ').'));
      });
    });
  }

  const handlers = electron.ipcMain?._invokeHandlers;
  const nativePlay = handlers?.get?.('play-match');
  if (typeof nativePlay === 'function') {
    handlers.set('play-match', async function playInCareerSession(event, ...args) {
      if (event.sender !== window.webContents || warmup?.phase === 'running' ||
          !sessionRuntime || sessionRuntime.pid !== sessionPid)
        return nativePlay.call(this, event, ...args);
      if (preparingMatch) return { ok: false };
      preparingMatch = true;
      const runtime = sessionRuntime;
      try {
        if (await rlPid() !== runtime.pid) return nativePlay.call(this, event, ...args);
        await prepareBotServer(runtime);
        log('RLBot server ready for retained Rocket League PID ' + runtime.pid);
        return nativePlay.call(this, event, ...args);
      } catch (error) {
        log('Match server preparation: ' + error.message);
        if (!window.isDestroyed()) void electron.dialog.showMessageBox(window, {
          message: 'Rocket League est toujours ouvert. Le serveur RLBot n’a pas pu démarrer.',
          detail: error.message
        });
        return { ok: false };
      } finally { preparingMatch = false; }
    });
  }

  const execFileSync = cp.execFileSync;
  cp.execFileSync = function retainCareerProcess(file, args, ...rest) {
    if (Date.now() < closingUntil && /^(?:taskkill)(?:\.exe)?$/i.test(path.win32.basename(String(file))) &&
        Array.isArray(args)) {
      if (args.join(' ').toLowerCase() === '/f /t /im rlbotserver.exe') return '';
      if (args.join(' ').toLowerCase() === '/f /im rocketleague.exe') return '';
    }
    return execFileSync.call(this, file, args, ...rest);
  };

  rcon.rlcSessionClose = async (sendMenu) => {
    if (!sessionPid || await rlPid().catch(() => 0) !== sessionPid) return false;
    if (await sendMenu() === false) return false;
    closingUntil = Date.now() + 35000;
    window.show();
    window.focus();
    log('Series ended; requested return to menu for PID ' + sessionPid);
    return true;
  };
  const send = rcon.send;
  rcon.send = async function sessionMatchArm(commands, ...rest) {
    const job = warmup?.phase === 'running' ? warmup : null;
    if (sessionPid && commands?.length === 1 && commands[0] === 'rlcareer_disarm' &&
        await rlPid().catch(() => 0) === sessionPid) {
      closingUntil = Date.now() + 35000;
      try {
        return await send.call(this, ['rlcareer_disarm', 'rcon_refresh_allowed', 'unreal_command "disconnect"'], ...rest);
      } catch (error) {
        log('Cancel Match: ' + error.message);
        throw error;
      }
    }
    if (Array.isArray(commands) && commands.some(command => typeof command === 'string' && /^rlcareer_arm /.test(command))) {
      closingUntil = 0;
      if (sessionPid) void focus().catch(() => {});
    }
    const result = await send.call(this, commands, ...rest);
    if (job && Array.isArray(commands) && commands.length === 0 && result !== false) {
      job.menuPid = await rlPid().catch(() => 0);
      job.rconOptions = rest[0];
    }
    return result;
  };

  function installGarage() {
    const plugin = path.join(root, 'plugins', 'rlccareersession.dll');
    const probe = path.join(root, 'plugins', 'rlctitleprobe.dll');
    const nativeTitles = path.join(root, 'plugins', 'rlcnativetitles.dll');
    const cfg = path.join(root, 'cfg', 'plugins.cfg');
    const data = Buffer.from(pluginData, 'base64');
    if (!fs.existsSync(plugin) || !fs.readFileSync(plugin).equals(data)) fs.writeFileSync(plugin, data);
    if (!fs.existsSync(probe)) fs.writeFileSync(probe, Buffer.from(titleProbeData, 'base64'));
    const titlesDll = Buffer.from(nativeTitlesData, 'base64');
    if (!fs.existsSync(nativeTitles) || !fs.readFileSync(nativeTitles).equals(titlesDll)) {
      fs.writeFileSync(nativeTitles, titlesDll);
    }
    if (!/^\s*plugin load rlccareersession\s*$/im.test(fs.readFileSync(cfg, 'utf8'))) {
      fs.appendFileSync(cfg, '\r\nplugin load rlccareersession\r\n', 'utf8');
    }
    if (!/^\s*plugin load rlcnativetitles\s*$/im.test(fs.readFileSync(cfg, 'utf8'))) {
      fs.appendFileSync(cfg, '\r\nplugin load rlcnativetitles\r\n', 'utf8');
    }
  }

  try { installGarage(); }
  catch (error) { log('Career Garage installation: ' + error.message); }

  function restoreLaunchState(job) {
    if (job.restored) return;
    for (const key of Object.keys(job.state)) {
      if (!Object.hasOwn(job.baseline, key)) delete job.state[key];
    }
    Object.assign(job.state, job.baseline);
    job.restored = true;
    try { curtain?.lower?.(path.join(folder, 'curtain')); } catch {}
  }

  for (const method of ['startMatch', 'startMatchWithEpicLogRecovery']) {
    const start = launch[method];
    if (typeof start !== 'function') continue;
    launch[method] = async function retainNativeMatch(...args) {
      const job = warmup?.phase === 'running' && warmup.state.pendingMatch === warmup.fixtureId ? warmup : null;
      if (job) {
        try {
          if (!job.menuPid || await rlPid() !== job.menuPid) {
            throw new Error('Le Hub n’a pas confirmé BakkesMod au menu. Aucun match n’a été lancé.');
          }
          sessionPid = job.menuPid;
          rememberRuntime(args[0], sessionPid);
          if (typeof nativePlay !== 'function' && sessionRuntime) await prepareBotServer(sessionRuntime);
          write(active, header());
          try {
            await send.call(rcon, ['plugin load rlccareersession', 'plugin load rlcnativetitles'], job.rconOptions);
          } catch (error) {
            log('Career Garage activation: ' + error.message);
          }
          job.ready = true;
          log('Native menu retained before arena load, Rocket League PID ' + sessionPid);
        } catch (error) {
          sessionRuntime = null;
          sessionPid = 0;
          job.error = error.message;
          log('Native menu handoff: ' + job.error);
        } finally {
          restoreLaunchState(job);
          job.phase = 'finished';
        }
        // The native flow checks pendingMatch after this boundary. Clearing it
        // makes it return before arming tracking or preparing an arena.
        return { ok: false };
      }
      const options = args[0];
      const spec = matchSpec(options);
      const retained = sessionPid && sessionRuntime?.pid === sessionPid &&
        await rlPid().catch(() => 0) === sessionPid;
      if (spec && (retained || spec.launcher === 'NoLaunch') && rcon.rlcPrepareLocker && rcon.readConfig) {
        try {
          const config = rcon.readConfig(path.join(root, 'cfg', 'config.cfg'));
          if (await rcon.rlcPrepareLocker({ ...config, timeoutMs: 3000 })) {
            log('Career Locker sent before the RLBot arena loads');
          }
        } catch (error) {
          log('Career Locker before arena: ' + (error.code || error.message));
        }
      }
      let tempSpec;
      let result;
      try {
        if (retained && spec && spec.launcher !== 'NoLaunch') {
          // Keep the new fixture and roster from the Hub, but attach its
          // match to the game this Hub has already launched.
          tempSpec = options.spec + '.' + process.getBuiltinModule('crypto').randomUUID() + '.json';
          fs.writeFileSync(tempSpec, JSON.stringify({ ...spec, launcher: 'NoLaunch' }), { flag: 'wx' });
          args[0] = { ...options, spec: tempSpec };
        }
        result = await start.apply(this, args);
      } finally {
        if (tempSpec) fs.rmSync(tempSpec, { force: true });
      }
      if (result?.ok) {
        const pid = await rlPid().catch(() => 0);
        if (pid) {
          sessionPid = pid;
          rememberRuntime(options, pid);
          log('Adopted Hub-launched offline match, Rocket League PID ' + pid);
        }
      }
      return result;
    };
  }

  async function switchToGame() {
    const existing = await rlPid();
    if (!existing || existing !== sessionPid) {
      throw new Error('Utilise Start RL pour lancer une première série via le Hub. Switch to RL réutilisera cette session.');
    }
    closingUntil = 0;
    if (!await focus()) throw new Error('Passe sur Rocket League avec Alt+Tab.');
  }

  const originalNote = league.setDayNote;
  const saves = path.join(electron.app.getPath('userData'), 'saves');
  const noSave = data => ({ ok: false, ...data });
  const writeFileSync = fs.writeFileSync;
  const renameSync = fs.renameSync;
  const copyFileSync = fs.copyFileSync;
  fs.writeFileSync = function holdCareerSave(file, text, ...args) {
    if (warmup?.phase === 'running' && file === warmup.file + '.tmp' && typeof text === 'string') {
      warmup.suppressed = true;
      return;
    }
    return writeFileSync.call(this, file, text, ...args);
  };
  fs.renameSync = function holdCareerRename(from, to, ...args) {
    if (warmup?.suppressed && from === warmup.file + '.tmp' && to === warmup.file) return;
    return renameSync.call(this, from, to, ...args);
  };
  fs.copyFileSync = function holdCareerBackup(from, to, ...args) {
    if (warmup?.suppressed && from === warmup.file && to === warmup.file + '.bak') return;
    return copyFileSync.call(this, from, to, ...args);
  };
  league.setDayNote = function sessionNote(state, day, text) {
    if (day !== 'rlc-session/v1') return originalNote.apply(this, arguments);
    if (text === 'switch') {
      if (!busy && state && state.pendingMatch == null) startSwitch();
      return noSave({});
    }
    let request;
    try { request = JSON.parse(text); } catch { return noSave({}); }
    if (request.type === 'prepare') {
      if (warmup || !state || state.pendingMatch != null || sessionPid ||
          !/^[a-z0-9_-]{1,100}$/i.test(request.saveId || '') ||
          !Number.isSafeInteger(request.fixtureId)) return noSave({ warmupError: 'The career is not ready for startup.' });
      try {
        const file = path.join(saves, request.saveId + '.json');
        if (!fs.existsSync(file)) return noSave({ warmupError: 'Save the current career first.' });
        const template = state.fixtures.find(fixture => fixture.id === request.fixtureId && !fixture.played);
        if (!template) return noSave({ warmupError: 'No playable fixture is available to prepare RLBot.' });
        const baseline = JSON.parse(JSON.stringify(state));
        const fixtureId = Math.max(0, ...state.fixtures.map(fixture => Number(fixture.id) || 0)) + 1;
        const id = process.getBuiltinModule('crypto').randomUUID();
        warmup = { id, file, fixtureId, state, baseline, phase: 'running', menuPid: 0, ready: false };
        state.fixtures.push({ ...structuredClone(template), id: fixtureId, bestOf: 1, games: [], played: false });
        return noSave({ warmupId: id, fixtureId });
      } catch (error) {
        if (warmup) restoreLaunchState(warmup);
        warmup = null;
        return noSave({ warmupError: error.message });
      }
    }
    if (!warmup || request.id !== warmup.id) return noSave({});
    if (request.type === 'status') return noSave({ warmupFinished: warmup.phase === 'finished' });
    if (request.type === 'finish') {
      const job = warmup;
      restoreLaunchState(job);
      warmup = null;
      return noSave({ warmupReady: job.ready,
        warmupError: job.ready ? '' : job.error || 'Le Hub n’a pas atteint le lancement RLBot.' });
    }
    return noSave({});
  };
  Object.assign(league.setDayNote, originalNote);
  function startSwitch() {
    busy = true;
    void switchToGame().then(() => { message = ''; }, error => {
      message = error.message;
      log(message);
    }).finally(() => {
      busy = false;
      if (message && !window.isDestroyed()) void electron.dialog.showMessageBox(window, { message });
    });
  }

  let nextSessionCheck = 0;
  let lastRunning;
  let catalogueStamp = '';
  const timer = setInterval(async () => {
    if (window.isDestroyed() || seenAt) return;
    seenAt = Date.now();
    try {
      if (sessionPid && seenAt >= nextSessionCheck) {
        nextSessionCheck = seenAt + 2400;
        const current = await rlPid().catch(() => null);
        if (current !== null && current !== sessionPid) {
          sessionPid = 0;
          sessionRuntime = null;
          lastSnapshot = undefined;
          fs.rmSync(active, { force: true });
        }
      }
      if (lastRunning !== !!sessionPid) {
        await window.webContents.executeJavaScript('window.__rlcSetRocketLeagueRunning?.(' + !!sessionPid + ')');
        lastRunning = !!sessionPid;
      }
      if (!sessionPid) return;
      const catalogues = ['overhaul-tournament-titles.tsv', 'overhaul-case-catalog.tsv', 'overhaul-case-loot.tsv'];
      const currentStamp = catalogues.map(file => fs.statSync(path.join(folder, file),
        { throwIfNoEntry: false })?.mtimeMs || 0).join(':');
      if (catalogueStamp !== currentStamp) {
        const refreshed = await window.webContents.executeJavaScript('window.__rlcRefreshCareerInventory?.()');
        if (refreshed) catalogueStamp = currentStamp;
      }
      const stat = fs.statSync(request, { throwIfNoEntry: false });
      if (stat?.size > 0 && stat.size < 256) {
        const raw = fs.readFileSync(request, 'utf8').trim();
        if (raw !== lastCommand) {
          lastCommand = raw;
          const [owner, id, action, index, favorite] = raw.split('\t');
          if (owner === token && /^\d+$/.test(id)) {
            if (action === 'hub') {
              if (window.isMinimized()) window.restore();
              window.show();
              window.moveTop();
              window.focus();
              if (!window.isFocused()) {
                const result = await ps('(New-Object -ComObject WScript.Shell).AppActivate(' + process.pid + ')');
                if (result !== 'True') log('Switch to Hub: Windows did not grant focus.');
              }
            }
            else if (['title','equip','case','open-container','open-container-native','preset','receipt','equip-receipt','favorite'].includes(action) && /^\d+$/.test(index || '')) {
              const argument = action.startsWith('open-container') ? Number(favorite) : favorite === '1';
              const payload = JSON.stringify([action, Number(index), argument]);
              const result = await window.webContents.executeJavaScript('window.__rlcCareerGarage?.dispatch(...' + payload + ')');
              message = result || '';
              if (action === 'open-container-native')
                log(message ? 'Open Drop rejected: ' + message : 'Open Drop accepted by the career inventory');
            }
          }
        }
      }
      const snapshot = await window.webContents.executeJavaScript('window.__rlcCareerGarage?.snapshot() ?? []');
      const lines = JSON.stringify([sessionPid, message, snapshot]);
      if (lines !== lastSnapshot || !fs.existsSync(active)) {
        const line = row => row.map(value => String(value ?? '').replace(/[\t\r\n]/g, ' ')).join('\t');
        write(active, header() + snapshot.map(line).join('\n') + '\n');
        lastSnapshot = lines;
      }
    } catch (error) {
      if (!window.isDestroyed()) log(String(error.message));
    } finally { seenAt = 0; }
  }, 700);
  timer.unref();
  window.once('closed', () => {
    clearInterval(timer);
    for (const file of [active, request]) { try { fs.rmSync(file, { force: true }); } catch {} }
  });
}

module.exports = { installCareerSession };

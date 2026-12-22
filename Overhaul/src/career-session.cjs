'use strict';

function installCareerSession(electron, window, fs, path, cp, launch, rcon, league, pluginData, titleProbeData, nativeTitlesData, boards, discover, curtain, nativeRankedData, dressBots, portraitOverrides = {}) {
  if (window.__rlcCareerSession || typeof launch?.startGameVerbatim !== 'function' || !rcon?.send || !league?.setDayNote) return;
  const root = discover?.bakkesModDir?.();
  if (!root || typeof launch.startMatch !== 'function') return;
  window.__rlcCareerSession = true;
  portraitOverrides = Object.assign(Object.create(null),portraitOverrides);
  const folder = path.join(root, 'data', 'rlcareermode');
  const active = path.join(folder, 'overhaul-session.tsv');
  const request = path.join(folder, 'overhaul-session-request.tsv');
  const rankedStatus = path.join(folder, 'overhaul-ranked-queue.tsv');
  const rankedRatings = path.join(folder, 'overhaul-ranked-ratings.tsv');
  const rankedResult = path.join(folder, 'overhaul-ranked-result.tsv');
  const rankedArm = path.join(folder, 'overhaul-ranked-arm.tsv');
  const rankedForfeit = path.join(folder, 'overhaul-ranked-forfeit.tsv');
  const seriesArm = path.join(folder, 'overhaul-series-arm.tsv');
  const travel = path.join(folder, 'overhaul-focus-travel.tsv');
  const menuReady = path.join(folder, 'overhaul-ready-menu.tsv');
  const photoFolder = path.join(folder,'photos');
  const photoKey = name => name.toLowerCase().replace(/[^a-z0-9]/g,'');
  let photoSources;
  const photoJobs = new Map();
  const readyPhotos = new Set();
  const photoOverrideSources = new Map();
  const photoOverridePngs = new Map();
  function writeOverridePhoto(key,data) {
    const file=path.join(photoFolder,key+'.png');
    const temporary=file+'.'+token+'.tmp';
    if (fs.existsSync(file) && fs.readFileSync(file).equals(data)) return;
    fs.mkdirSync(photoFolder,{recursive:true});
    try {
      fs.writeFileSync(temporary,data);
      fs.renameSync(temporary,file);
    } finally { fs.rmSync(temporary,{force:true}); }
  }
  function prepareFriendPhoto(key,id) {
    const override=portraitOverrides['id-'+String(id ?? '')] || portraitOverrides[key];
    if (photoJobs.has(key) && (!override || photoOverrideSources.get(key)===override)) return photoJobs.get(key);
    photoJobs.set(key,null);
    const file = path.join(photoFolder,key + '.png');
    if (!override && fs.existsSync(file)) {
      readyPhotos.add(key);
      return;
    }
    if (override) photoOverrideSources.set(key,override);
    if (!photoSources) {
      try {
        photoSources = new Map(fs.readdirSync(path.join(electron.app.getAppPath(),'renderer','players'))
          .filter(name => /\.(avif|webp|jpe?g|png)$/i.test(name))
          .map(name => [photoKey(path.parse(name).name),name]));
      } catch { photoSources = new Map(); }
    }
    const source = photoSources.get(key);
    if (!source && !override) return;
    const url = override || 'players/' + encodeURIComponent(source);
    const job = window.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(url)};
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 160;
      const size = Math.min(img.naturalWidth,img.naturalHeight);
      canvas.getContext('2d').drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,160,160);
      return canvas.toDataURL('image/png').split(',')[1];
    })()`).then(data => {
      if (typeof data !== 'string' || !data || data.length > 200000) return;
      if (override !== photoOverrideSources.get(key)) return;
      const bytes=Buffer.from(data,'base64');
      writeOverridePhoto(key,bytes);
      if (override) photoOverridePngs.set(key,bytes);
      readyPhotos.add(key);
    }).catch(error => log('Career portrait ' + key + ': ' + error.message));
    photoJobs.set(key,job);
    return job;
  }
  const token = process.env.RLC_INVENTORY_LAUNCH_TOKEN;
  const header = () => [token, message.replace(/[\t\r\n]/g, ' '), process.pid, sessionPid].join('\t') + '\n';
  let lastSnapshot;
  let garageRevision = 0, garageRows = [];
  let equippedTitleColors = [-1,-1];
  const options = { windowsHide: true, timeout: 7000 };
  const run = (command, args) => new Promise((resolve, reject) =>
    cp.execFile(command, args, options, (error, output) => error ? reject(error) : resolve(output.trim())));
  const ps = script => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  const selectProcess = name => "$p = Get-Process | Where-Object ProcessName -eq '" +
    name + "' | Select-Object -First 1";
  const processId = async name => Number(await ps(selectProcess(name) +
    '; if ($p) { $p.Id }; exit 0'));
  const rlPid = async () => {
    try { return await processId('RocketLeague'); }
    catch (error) {
      // Some Windows installations block PowerShell even for process queries.
      const list=await run('tasklist.exe',['/FI','IMAGENAME eq RocketLeague.exe','/FO','CSV','/NH']);
      const row=list.match(/^"RocketLeague\.exe","(\d+)"/im);
      if(!row)throw error;
      return Number(row[1]);
    }
  };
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
  try { fs.rmSync(rankedStatus, { force: true }); } catch {}
  try { fs.rmSync(rankedRatings, { force: true }); } catch {}
  try { fs.rmSync(rankedResult, { force: true }); } catch {}
  try { fs.rmSync(rankedArm, { force: true }); } catch {}
  try { fs.rmSync(rankedForfeit, { force: true }); } catch {}
  try { fs.rmSync(travel, { force:true }); } catch {}
  try { fs.rmSync(menuReady, { force:true }); } catch {}
  let sessionPid = 0;
  let warmup = null;
  if (typeof window.webContents.send === 'function') {
    const sendStatus = window.webContents.send;
    window.webContents.send = function (channel, status, ...args) {
      if (warmup && channel === 'play-status' && (status?.pending == null || status.pending === warmup.fixtureId)) {
        if(warmup.phase==='running'&&status?.error&&status.pending===warmup.fixtureId){
          warmup.statusError=String(status.error);
          log('Start RL status: '+warmup.statusError);
        }
        return;
      }
      return sendStatus.call(this,channel,status,...args);
    };
  }
  if (typeof curtain?.raise === 'function' && typeof curtain.render === 'function') {
    const raise = curtain.raise;
    const render = curtain.render;
    const warmupCard = -2;
    curtain.raise = function (options,...args) {
      if (warmup && String(options?.matchId) === String(warmup.fixtureId)) return warmupCard;
      return raise.call(this,options,...args);
    };
    curtain.render = function (options,...args) {
      return options?.at === warmupCard ? Promise.resolve({ ready:false }) : render.call(this,options,...args);
    };
  }
  function showHub() {
    if (window.isDestroyed()) return;
    if (window.isMinimized?.()) window.restore?.();
    window.show();
    window.moveTop?.();
    window.focus();
  }
  function releaseStartupFocus(job) {
    if (!window.isDestroyed() && job?.heldFocus) {
      window.setAlwaysOnTop?.(job.wasOnTop,'screen-saver');
      showHub();
      job.heldFocus = false;
    }
  }
  function focusOnTravel(pid) {
    write(travel, [token,pid,Date.now()+45000].join('\t')+'\n');
  }
  async function waitForMenu(job) {
    let nextActivation = 0;
    let activationError;
    const deadline = Date.now() + 50000;
    while (Date.now() < deadline && warmup === job && !window.isDestroyed()) {
      try {
        if (fs.readFileSync(menuReady,'utf8').trim() === token + '\t' + job.menuPid) return;
      } catch {}
      // The game can have a PID and a window before BakkesMod starts listening.
      if (Date.now() >= nextActivation) {
        nextActivation = Date.now() + 5000;
        try {
          if (await rlPid() !== job.menuPid) break;
          const commands = careerPlugins.map(name => 'plugin load ' + name);
          if (league.sideLineup?.rlcInstallCamera) commands.push('plugin load rlcareercameras');
          const config = job.rconOptions || rcon.readConfig?.(path.join(root,'cfg','config.cfg'));
          if (!config) throw new Error('BakkesMod RCON configuration is unavailable.');
          if(await send.call(rcon, commands, { ...config, timeoutMs:2400 })===false)throw new Error('BakkesMod RCON refused plugin activation.');
          job.pluginConnection = true;
          activationError = '';
        } catch (error) {
          if (activationError !== error.message) log('Career plugin activation: ' + error.message);
          activationError = error.message;
        }
      }
      await new Promise(resolve => setTimeout(resolve,200));
    }
    throw new Error('The BakkesMod career plugin did not confirm that Rocket League reached its main menu.' +
      (activationError ? '\n' + activationError : ''));
  }
  let sessionRuntime = null;
  let preparingMatch = false;
  let closingUntil = 0;
  let rankedPid = 0, rankedSince = 0;
  const rankedFinal = path.join(folder, 'overhaul-ranked-final.tsv');
  let nativeQueue = null;
  function rankedPhase(phase) {
    write(rankedStatus, [token, sessionPid, phase].join('\t') + '\n');
  }
  let scoreBugSuppressed = false;
  let busy = false;
  let lastCommand = '';
  let message = '';
  let seenAt = 0;
  let retainedDrill = null;
  let verifyRetainedDrill;
  const drillFolder = typeof electron.app.getAppPath === 'function'
    ? path.join(path.dirname(electron.app.getAppPath()), 'rlbot', 'drills') : null;
  const stagedDrillMaps = new Set();

  function prepareDrillMaps(executable) {
    if (!drillFolder || typeof executable !== 'string' || !path.isAbsolute(executable) ||
        !/^RocketLeague[.]exe$/i.test(path.basename(executable)) || stagedDrillMaps.has(executable)) return;
    const source = path.join(drillFolder,'map');
    if (!fs.existsSync(source)) return;
    const output = path.resolve(path.dirname(executable),'..','..','TAGame','CookedPCConsole','mods','rlcareer-drills');
    fs.mkdirSync(output,{ recursive:true });
    for (const entry of fs.readdirSync(source,{ withFileTypes:true })) {
      if (!entry.isFile() || !/[.](udk|upk)$/i.test(entry.name)) continue;
      const from = path.join(source,entry.name);
      const to = path.join(output,entry.name.replace(/[.]udk$/i,'.upk'));
      if (fs.existsSync(to) && fs.statSync(from).size === fs.statSync(to).size &&
          fs.readFileSync(from).equals(fs.readFileSync(to))) continue;
      fs.copyFileSync(from,to);
    }
    stagedDrillMaps.add(executable);
  }
  for (const [method, key] of [['launchSteamToMenu','exe'], ['launchEpicToMenu','expectedExe'], ['startGameVerbatim',null]]) {
    const original = launch[method];
    if (typeof original !== 'function') continue;
    launch[method] = function stageNativeDrills(options, ...args) {
      try { prepareDrillMaps(key ? options?.[key] : options); }
      catch (error) { log('Training maps before startup: ' + error.message); }
      return original.call(this,options,...args);
    };
  }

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
  const needsLaunch = () => ({ok:false,error:'Use Start Rocket League in the Hub before playing a match or training.'});
  const nativePlay = handlers?.get?.('play-match');
  if (typeof nativePlay === 'function') {
    handlers.set('play-match', async function playInCareerSession(event, ...args) {
      if (event.sender !== window.webContents) return needsLaunch();
      if (warmup?.phase === 'running') {
        // beta.38 preload wraps playMatch(id, basic) in a single IPC payload.
        const fixtureId = args[0]?.fixtureId ?? args[0];
        if(fixtureId!==warmup.fixtureId)return needsLaunch();
        const job=warmup;
        const result=await nativePlay.call(this,event,...args);
        // A rejected launch can resolve normally, without reaching startMatch.
        if(warmup===job&&job.phase==='running'&&(result===false||result?.ok===false||result?.error)){
          job.error=String(result?.error||result?.message||'Hub launch cancelled before the Rocket League menu was ready.');
          job.phase='finished';
          log('Start RL refused: '+job.error);
        }
        return result;
      }
      if (!sessionPid || !sessionRuntime || sessionRuntime.pid !== sessionPid) return needsLaunch();
      if (retainedDrill) return { ok:false, error:'Finish the current training session first.' };
      if (preparingMatch) return { ok: false };
      preparingMatch = true;
      const runtime = sessionRuntime;
      const queue = nativeQueue;
      try {
        if (await rlPid() !== runtime.pid)
          return queue ? { ok:false, cancelled:true } : needsLaunch();
        if (queue?.cancelled) return { ok:false, cancelled:true };
        await prepareBotServer(runtime);
        if (queue?.cancelled) return { ok:false, cancelled:true };
        log('RLBot server ready for retained Rocket League PID ' + runtime.pid);
        return nativePlay.call(this, event, ...args);
      } catch (error) {
        log('Match server preparation: ' + error.message);
        if (!window.isDestroyed()) void electron.dialog.showMessageBox(window, {
          message: 'Rocket League is still open. The RLBot server could not start.',
          detail: error.message,
          type: 'error'
        });
        return { ok: false };
      } finally { preparingMatch = false; }
    });
  }

  const execFileSync = cp.execFileSync;
  cp.execFileSync = function retainCareerProcess(file, args, ...rest) {
    if ((sessionPid || Date.now() < closingUntil) && /^(?:taskkill)(?:\.exe)?$/i.test(path.win32.basename(String(file))) &&
        Array.isArray(args)) {
      if (Date.now() < closingUntil && args.join(' ').toLowerCase() === '/f /t /im rlbotserver.exe') return '';
      if (args.join(' ').toLowerCase() === '/f /im rocketleague.exe') return '';
    }
    return execFileSync.call(this, file, args, ...rest);
  };

  rcon.rlcSessionClose = async (sendMenu) => {
    if (!sessionPid || await rlPid().catch(() => 0) !== sessionPid) return false;
    if (await sendMenu() === false) return false;
    closingUntil = Date.now() + 35000;
    showHub();
    log('Series ended; requested return to menu for PID ' + sessionPid);
    return true;
  };
  const send = rcon.send;
  const nativeDrill = handlers?.get?.('start-drill');
  const nativeStopDrill = handlers?.get?.('stop-drill');
  if (typeof nativeDrill==='function') handlers.set('start-drill',async function(event,...args) {
    if (event.sender!==window.webContents || !sessionPid || sessionRuntime?.pid!==sessionPid ||
        await rlPid().catch(()=>0)!==sessionPid) return needsLaunch();
    return nativeDrill.call(this,event,...args);
  });
  if (typeof nativeDrill === 'function' && typeof nativeStopDrill === 'function' &&
      cp.ChildProcess?.prototype?.spawn && drillFolder) {
    const { AsyncLocalStorage } = process.getBuiltinModule('async_hooks');
    const context = new AsyncLocalStorage();

    async function returnFromDrill(drill) {
      if (await rlPid().catch(() => 0) !== drill.pid || sessionPid !== drill.pid) return false;
      const setup = rcon.readConfig?.(path.join(root,'cfg','config.cfg'));
      if (!setup || await send.call(rcon,['rcon_refresh_allowed','unreal_command "disconnect"'],setup) === false)
        return false;
      log('Training returned to menu for Rocket League PID ' + drill.pid);
      return true;
    }
    verifyRetainedDrill = async () => {
      const drill = retainedDrill;
      if (!drill?.acceptedAt || drill.finishing || Date.now() - drill.acceptedAt < 3000) return;
      const running = await window.webContents.executeJavaScript('window.__rlcCareerGarage?.drillRunning()');
      if (running !== false || drill !== retainedDrill || drill.finishing) return;
      drill.finishing = true;
      try { await returnFromDrill(drill); }
      finally {
        if (drill === retainedDrill) retainedDrill = null;
        showHub();
      }
    };

    const spawn = cp.ChildProcess.prototype.spawn;
    cp.ChildProcess.prototype.spawn = function retainTrainingGame(options) {
      const drill = context.getStore();
      if (!drill || !Array.isArray(options?.args))
        return spawn.call(this,options);
      const args = options.args;
      const script = path.join(drillFolder,'start_drill.py');
      const rlTraining = args[1] && path.normalize(args[1]).toLowerCase() === path.normalize(script).toLowerCase();
      const launcher = args.indexOf('--launcher');
      if (rlTraining && drill === retainedDrill && drill.pid === sessionPid &&
          launcher > 1 && /^(Steam|Epic)$/.test(args[launcher + 1])) {
        const attached = args.slice();
        attached[launcher + 1] = 'NoLaunch';
        drill.started = true;
        focusOnTravel(drill.pid);
        return spawn.call(this,{ ...options, args:attached, windowsHide:true });
      }
      const executable = path.win32.basename(String(options.file));
      const isGameClose = /^taskkill(?:[.]exe)?$/i.test(executable) &&
        /^\/(?:f \/)?im rocketleague[.]exe$/i.test(args.slice(1).join(' '));
      if (!drill.started || !isGameClose) return spawn.call(this,options);
      if (!drill.finishing) {
        drill.finishing = true;
        void returnFromDrill(drill).catch(error => log('Training return: ' + error.message)).then(async () => {
          if (retainedDrill !== drill) return;
          try { await nativeStopDrill.call(drill.receiver,drill.event); }
          catch (error) { log('Training results: ' + error.message); }
          finally {
            if (retainedDrill === drill) retainedDrill = null;
            showHub();
          }
        });
      }
      const query = 'tasklist.exe';
      return spawn.call(this,{ ...options, file:query,
        args:[query,'/FI','IMAGENAME eq RocketLeague.exe','/NH'], windowsHide:true });
    };

    handlers.set('start-drill', async function startRetainedDrill(event,...args) {
      const runtime = sessionRuntime;
      if (event.sender !== window.webContents || !runtime || runtime.pid !== sessionPid ||
          await rlPid().catch(() => 0) !== runtime.pid) return needsLaunch();
      if (retainedDrill || preparingMatch) return { ok:false, error:'A session is already starting.' };
      const drill = { pid:runtime.pid, receiver:this, event, started:false, finishing:false };
      retainedDrill = drill;
      let accepted = false;
      try {
        await prepareBotServer(runtime);
        if (drill.cancelled) return { ok:false, error:'Training launch was cancelled.' };
        const result = await context.run(drill,() => nativeDrill.call(this,event,...args));
        accepted = result?.ok === true && drill.started && !drill.cancelled;
        if (accepted) {
          drill.acceptedAt = Date.now();
          log('Native drill attached to retained Rocket League PID ' + drill.pid);
        }
        return result;
      } catch (error) {
        log('Training launch: ' + error.message);
        return { ok:false, error:error.message };
      } finally {
        if (!accepted && retainedDrill === drill) retainedDrill = null;
      }
    });
    handlers.set('stop-drill', async function stopRetainedDrill(event,...args) {
      const drill = retainedDrill;
      if (event.sender !== window.webContents || !drill) return nativeStopDrill.call(this,event,...args);
      try {
        const result = await nativeStopDrill.call(this,event,...args);
        if (drill.started) await returnFromDrill(drill).catch(error => log('Training return: ' + error.message));
        return result;
      } finally {
        if (retainedDrill === drill) retainedDrill = null;
      }
    });
    const cancelDrill = event => {
      const drill = retainedDrill;
      if (event.sender !== window.webContents || !drill || drill.cancelled) return;
      drill.cancelled = true;
      if (drill.started) {
        void returnFromDrill(drill).catch(error => log('Training cancel: ' + error.message)).finally(() => {
          if (retainedDrill === drill) retainedDrill = null;
        });
      }
    };
    electron.ipcMain.on?.('drill-cancel',cancelDrill);
    window.once('closed',() => electron.ipcMain.removeListener?.('drill-cancel',cancelDrill));
  }
  let armedRankedId, publishedRanked;
  function publishRanked(result,pid){
    if(!result||!pid||publishedRanked&&result.fixtureId===publishedRanked.fixtureId||result.fixtureId!=null&&result.fixtureId!==armedRankedId)return;
    const clean=value=>String(value??'').replace(/[\r\n\t]/g,' ');
    const rows=result.players.map(p=>[Number(p.local),p.rating,p.previous,p.tier,p.oldTier,p.division||0,clean(p.title),clean(p.name)].join('\t'));
    const header=[token,pid,result.mode,Date.now()+90000,...equippedTitleColors,result.players[0].oldDivision||0];
    try{
      write(rankedResult,[header.join('\t'),...rows].join('\n')+'\n');
      publishedRanked=result;
      log('Native ranked result ready for '+armedRankedId);
    }catch(error){log('Native ranked result: '+error.message)}
  }
  league.rlcPublishRanked=result=>publishRanked(result,rankedPid||sessionPid);
  rcon.send = async function sessionMatchArm(commands, ...rest) {
    const job = warmup?.phase === 'running' ? warmup : null;
    const ending = commands?.length === 2 && commands[0] === 'rcon_refresh_allowed' &&
      commands[1] === 'unreal_command "exit"';
    if (ending && (league.setDayNote.rlcRankedCompleted?.() ||
        armedRankedId && (publishedRanked?.fixtureId===armedRankedId || readForfeit({id:armedRankedId})))) {
      closingUntil = Date.now() + 35000;
      const pid = await rlPid().catch(() => 0);
      if (pid && pid === (rankedPid || sessionPid)) {
        sessionPid = pid;
        publishRanked(league.setDayNote.rlcRankedResult?.(),pid);
        log('Ranked ended; retained native post-match screen in Rocket League PID ' + pid);
      }
      return true;
    }
    // End-of-match cleanup must never quit the game, even during PID discovery.
    if (ending) {
      closingUntil = Date.now() + 35000;
      showHub();
      const current = await rlPid().catch(() => 0);
      if (!current || (sessionPid && current !== sessionPid)) {
        log('Skipped match cleanup: Rocket League PID missing or changed');
        return false;
      }
      return send.call(this, ['rcon_refresh_allowed','unreal_command "disconnect"'], ...rest);
    }
    if (sessionPid && commands?.length === 1 && commands[0] === 'rlcareer_disarm' &&
        await rlPid().catch(() => 0) === sessionPid) {
      closingUntil = Date.now() + 35000;
      fs.rmSync(seriesArm, { force:true });
      try {
        return await send.call(this, ['rlcareer_disarm', 'rcon_refresh_allowed', 'unreal_command "disconnect"'], ...rest);
      } catch (error) {
        log('Cancel Match: ' + error.message);
        throw error;
      }
    }
    const arm = commands?.find?.(command => typeof command === 'string' && /^rlcareer_arm /.test(command));
    if (arm) {
      for (const file of [rankedResult, rankedArm, rankedForfeit, rankedFinal, seriesArm]) {
        try { fs.rmSync(file, { force: true }); } catch {}
      }
      closingUntil = 0;
      const fixtureId = Number(arm.split(' ')[1]);
      const ranked = fixtureId === league.setDayNote.rlcRankedPresentation?.()?.id;
      armedRankedId=ranked?fixtureId:null;
      publishedRanked=null;
      if (ranked) {
        // The Hub may have exported titles before pendingMatch was set. Reconcile only the local row.
        try{
          const expected=league.rlcRankedSslLine?.(fixtureId);
          if(expected){
            const file=path.join(folder,'titles.txt');
            const lines=fs.existsSync(file)?fs.readFileSync(file,'utf8').split(/\r?\n/):[];
            const local=lines.filter(line=>line.startsWith('@you\t'));
            const repair=local.length!==1||local[0]!==expected;
            if(repair)write(file,[...lines.filter(line=>line&&!line.startsWith('@you\t')),expected,''].join('\n'));
            log('Ranked SSL '+fixtureId+' '+(repair?'restored ':'verified ')+expected.split('\t')[1]);
          }
        }catch(error){log('Ranked SSL export: '+error.message)}
        rankedSince = Date.now();
        rankedPid = await rlPid().catch(() => 0);
        if (rankedPid) {
          try { write(rankedArm, [token, rankedPid, fixtureId, Date.now() + 7200000].join('\t') + '\n'); }
          catch (error) { log('Native ranked arm: ' + error.message); }
        }
        commands = [...commands,'rlcareer_scorebug 0'];
        scoreBugSuppressed = true;
      } else {
        if (!job && Number.isSafeInteger(fixtureId) && fixtureId > 0) {
          const pid = sessionPid || await rlPid().catch(() => 0);
          try { if (pid) write(seriesArm, [token, pid, fixtureId, Date.now() + 7200000].join('\t') + '\n'); }
          catch (error) { log('Native series arm: ' + error.message); }
        }
        if (scoreBugSuppressed) {
          league.setDayNote.rlcRankedCompleted?.();
          commands = [...commands,'rlcareer_scorebug 1'];
          scoreBugSuppressed = false;
        }
      }
    }
    const result = await send.call(this, commands, ...rest);
    if (job && Array.isArray(commands) && commands.length === 0 && result !== false) {
      job.menuPid = await rlPid().catch(() => 0);
      job.rconOptions = rest[0];
      if(job.menuPid && !job.connectedAt){
        job.connectedAt=Date.now();
        log('Start RL: RCON ready after '+(job.connectedAt-job.startedAt)+' ms, PID '+job.menuPid);
      }
    }
    return result;
  };

  const careerPlugins = ['rlccareersession','rlcnativetitles', ...(nativeRankedData ? ['rlcnativeranked'] : [])];
  const pluginAssets = { rlccareersession:pluginData, rlcnativetitles:nativeTitlesData,
    rlcnativeranked:nativeRankedData, rlctitleprobe:titleProbeData };
  function installGarage() {
    const cfg = path.join(root,'cfg','plugins.cfg');
    let contents;
    try { contents = fs.readFileSync(cfg,'utf8'); }
    catch (error) { log('BakkesMod plugin configuration: ' + error.message); }
    for (const name of [...careerPlugins,'rlctitleprobe']) {
      try {
        const file = path.join(root,'plugins',name + '.dll');
        const bytes = Buffer.from(pluginAssets[name],'base64');
        const exists = fs.existsSync(file);
        if (!exists || (name !== 'rlctitleprobe' && !fs.readFileSync(file).equals(bytes))) fs.writeFileSync(file,bytes);
        if (name !== 'rlctitleprobe' && contents !== undefined &&
            !new RegExp('^\\s*plugin\\s+load\\s+' + name + '\\s*$','im').test(contents)) {
          fs.appendFileSync(cfg,'\r\nplugin load ' + name + '\r\n','utf8');
        }
      } catch (error) { log('BakkesMod plugin ' + name + ': ' + error.message); }
    }
    league.sideLineup?.rlcInstallCamera?.(folder);
  }
  installGarage();

  function restoreLaunchState(job) {
    if (job.restored) return;
    for (const key of Object.keys(job.state)) {
      if (!Object.hasOwn(job.baseline, key)) delete job.state[key];
    }
    Object.assign(job.state, job.baseline);
    job.restored = true;
  }

  for (const method of ['startMatch', 'startMatchWithEpicLogRecovery']) {
    const start = launch[method];
    if (typeof start !== 'function') continue;
    launch[method] = async function retainNativeMatch(...args) {
      const job = warmup?.phase === 'running' && warmup.state.pendingMatch === warmup.fixtureId ? warmup : null;
      if (job) {
        try {
          if(!job.menuPid){
            // Some launch paths skip the empty RCON probe. Verify it at handoff.
            const pid=await rlPid();
            const config=job.rconOptions||rcon.readConfig?.(path.join(root,'cfg','config.cfg'));
            if(pid&&config&&await send.call(rcon,[],{...config,timeoutMs:2400})!==false){
              job.menuPid=pid;job.rconOptions=config;
              log('Start RL: verified BakkesMod at menu handoff, PID '+pid);
            }
          }
          if (warmup!==job || !job.menuPid || await rlPid() !== job.menuPid) {
            throw new Error('The Hub did not confirm that BakkesMod was ready at the main menu. The match was not started.');
          }
          job.handoffAt=Date.now();
          sessionPid = job.menuPid;
          rememberRuntime(args[0], sessionPid);
          if(!sessionRuntime)throw new Error('RLBot runtime missing. Check the Hub Python, match script and RLBotServer installation, then retry Start Rocket League.');
          if (typeof nativePlay !== 'function' && sessionRuntime) await prepareBotServer(sessionRuntime);
          write(active, header());
          await waitForMenu(job);
          job.ready = true;
          log('Native menu retained before arena load, Rocket League PID ' + sessionPid);
        } catch (error) {
          const keepMenuSession = job.pluginConnection && sessionRuntime?.pid===job.menuPid && sessionPid === job.menuPid &&
            await rlPid().catch(() => 0) === job.menuPid;
          if (!keepMenuSession) {
            sessionRuntime = null;
            sessionPid = 0;
            try { fs.rmSync(active,{ force:true }); } catch {}
          } else {
            log('Kept the native menu session and its RLBot runtime after the startup confirmation timed out.');
          }
          job.error = error.message;
          log('Native menu handoff: ' + job.error);
        } finally {
          restoreLaunchState(job);
          job.phase = 'finished';
          releaseStartupFocus(job);
        }
        // The native flow checks pendingMatch after this boundary. Clearing it
        // makes it return before arming tracking or preparing an arena.
        return { ok: false };
      }
      const options = args[0];
      const spec = matchSpec(options);
      const retained = sessionPid && sessionRuntime?.pid === sessionPid &&
        await rlPid().catch(() => 0) === sessionPid;
      if (!retained || !spec) return needsLaunch();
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
      let tempSpec, tempScript;
      let result;
      const ranked = retained && league.setDayNote.rlcRankedPresentation?.();
      const match = league.setDayNote.rlcRankedMatch?.();
      const roster = [...(match?.home || []),...(match?.away || [])];
      try {
        if (ranked || nativeQueue) rankedPhase('idle');
        const localPhotos=[];
        if (spec?.cars && typeof electron.app.getAppPath === 'function') {
          let idsByName={};
          if (!ranked && Object.keys(portraitOverrides).some(id=>id.startsWith('id-'))) {
            idsByName=await window.webContents.executeJavaScript(
              '(typeof C==="function" ? Object.fromEntries((C()?.players||[]).map(p=>[p.name,p.id])) : {})').catch(()=>({}));
          }
          for (const car of spec.cars) {
            if (car?.type === 'human' || typeof car?.name !== 'string') continue;
            const key=photoKey(car.name);
            if (!key || key.length>64) continue;
            const id=roster.find(player=>player.name===car.name)?.id ?? car.id ?? idsByName[car.name];
            const override=portraitOverrides['id-'+String(id ?? '')] || portraitOverrides[key];
            if (override || ranked && !readyPhotos.has(key)) {
              const job=prepareFriendPhoto(key,id);
              if (override) localPhotos.push([key,job]);
            }
          }
        }
        if (nativeQueue && league.setDayNote.rlcRankedPresentation?.()) {
          const queue = nativeQueue;
          if (!retained || !spec || queue.cancelled) return { ok:false, cancelled:true };
          await new Promise(resolve => setTimeout(resolve, 4000));
          if (queue.cancelled || queue.pid !== sessionPid || await rlPid().catch(() => 0) !== queue.pid)
            return { ok:false, cancelled:true };
        }
        const dressed = spec ? dressBots?.(spec,roster,!!match) ?? spec : null;
        if (spec && ((retained && spec.launcher !== 'NoLaunch') || dressed !== spec)) {
          // Keep the new fixture and roster from the Hub, but attach its
          // match to the game this Hub has already launched.
          tempSpec = options.spec + '.' + process.getBuiltinModule('crypto').randomUUID() + '.json';
          fs.writeFileSync(tempSpec, JSON.stringify(retained ? { ...dressed,launcher:'NoLaunch' } : dressed), { flag: 'wx' });
          args[0] = { ...options, spec: tempSpec };
          // Hub's replay liveries clear every product after reading our spec.
          // Keep the original entry point and paths, restore only bot goals after dress().
          if (match && dressed !== spec && dressBots?.rankedWrapper && options.script && path.basename(options.script)==='start_match.py') {
            tempScript=tempSpec+'.py';
            const wrapper = dressBots.rankedWrapper(options.script);
            fs.writeFileSync(tempScript,wrapper,{flag:'wx'});
            args[0].script=tempScript;
          }
        }
        if (retained && spec) focusOnTravel(sessionPid);
        result = await start.apply(this, args);
        for (const [key,job] of localPhotos) {
          await job;
          try {
            const bytes=photoOverridePngs.get(key);
            if (bytes) writeOverridePhoto(key,bytes);
          } catch (error) { log('Career portrait ' + key + ': ' + error.message); }
        }
        if (!result?.ok && fs.existsSync(travel)) fs.rmSync(travel,{ force:true });
      } finally {
        if (ranked || nativeQueue) rankedPhase('idle');
        if (tempScript) fs.rmSync(tempScript, { force:true });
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
    if (warmup?.phase === 'running' || !existing) {
      throw new Error('Rocket League is not ready to switch to.');
    }
    closingUntil = 0;
    const script = [
      "Add-Type -Name CareerForeground -Namespace Overhaul -MemberDefinition @'",
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();',
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr hWnd, out uint pid);',
      '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();',
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool AttachThreadInput(uint first, uint second, bool attach);',
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hWnd);',
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr hWnd, int state);',
      '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr hWnd);',
      "'@",
      '$target = Get-Process -Id ' + existing + ' -ErrorAction SilentlyContinue',
      'if (!$target -or $target.ProcessName -ne "RocketLeague") { exit 0 }',
      '$shell = New-Object -ComObject WScript.Shell',
      '$until = [DateTime]::UtcNow.AddSeconds(3)',
      'do {',
      '  $target.Refresh(); if ($target.HasExited) { exit 0 }',
      '  $handle = $target.MainWindowHandle',
      '  if ($handle -ne [IntPtr]::Zero) {',
      '    if ([Overhaul.CareerForeground]::IsIconic($handle)) { [void][Overhaul.CareerForeground]::ShowWindowAsync($handle,9) }',
      '    [void]$shell.AppActivate($target.Id)',
      '    if ([Overhaul.CareerForeground]::GetForegroundWindow() -ne $handle) {',
      '      [uint32]$foregroundPid = 0',
      '      $foreground = [Overhaul.CareerForeground]::GetForegroundWindow()',
      '      $thread = [Overhaul.CareerForeground]::GetWindowThreadProcessId($foreground,[ref]$foregroundPid)',
      '      $caller = [Overhaul.CareerForeground]::GetCurrentThreadId()',
      '      $attached = $thread -ne 0 -and $thread -ne $caller -and [Overhaul.CareerForeground]::AttachThreadInput($caller,$thread,$true)',
      '      try { [void][Overhaul.CareerForeground]::SetForegroundWindow($handle) }',
      '      finally { if ($attached) { [void][Overhaul.CareerForeground]::AttachThreadInput($caller,$thread,$false) } }',
      '    }',
      '    if ([Overhaul.CareerForeground]::GetForegroundWindow() -eq $handle) { "focused"; exit 0 }',
      '  }',
      '  Start-Sleep -Milliseconds 150',
      '} while ([DateTime]::UtcNow -lt $until)',
      'exit 0'
    ].join('\n');
    if (await ps(script) !== 'focused') throw new Error('Switch to Rocket League using Alt+Tab.');
  }

  const originalNote = league.setDayNote;
  const saves = path.join(electron.app.getPath('userData'), 'saves');
  const noSave = data => ({ ok: false, ...data });
  const fileResult = path.join(folder, 'last_result.json');
  const fileMatch = path.join(folder, 'match_state.json');
  const readFileSync = fs.readFileSync;
  const readResultFile = file => {
    try { return JSON.parse(readFileSync.call(fs, file, 'utf8')); } catch { return null; }
  };
  const hasScore = report => [report?.teamGoals, report?.oppGoals]
    .every(value => Number.isSafeInteger(value) && value >= 0);
  function readForfeit(fixture) {
    if (!rankedPid || !fixture) return null;
    try {
      const [owner,pid,id,teamGoals,oppGoals,side] = readFileSync.call(fs, rankedForfeit, 'utf8').trim().split('\t');
      if (owner !== token || pid !== String(rankedPid) || id !== String(fixture.id)) return null;
      return /^\d+$/.test(teamGoals ?? '') && /^\d+$/.test(oppGoals ?? '')
        ? { teamGoals:Number(teamGoals), oppGoals:Number(oppGoals), ...(side==='away'&&Number(teamGoals)>Number(oppGoals)?{opponent:true}:{}) } : {};
    } catch { return null; }
  }
  function publishForfeitResult() {
    const fixture = league.setDayNote.rlcRankedMatch?.()?.fixture;
    if (!fixture || sessionPid !== rankedPid) return;
    const forfeit = readForfeit(fixture);
    let scores = forfeit;
    if (!forfeit) {
      try {
        const [owner,pid,stamp,home,away] = readFileSync.call(fs,rankedFinal,'utf8').trim().split(/\s+/);
        const age = Date.now()-Number(stamp);
        if (!rankedPid || !rankedSince || owner!==token+'-'+fixture.id+'-0' || pid!==String(rankedPid) ||
            !Number.isSafeInteger(Number(stamp)) || Number(stamp)<rankedSince || age<1800 || age>60000 ||
            !/^\d+$/.test(home) || !/^\d+$/.test(away) || Number(home)===Number(away)) return;
        scores = {teamGoals:Number(home),oppGoals:Number(away)};
      } catch { return; }
    }
    if (!hasScore(scores)) return;
    const current = readResultFile(fileResult);
    if (String(current?.matchId) === String(fixture.id) && !current.estimated && hasScore(current) &&
        (forfeit || (!current.abandoned && current.teamGoals!==current.oppGoals))) return;
    const match = readResultFile(fileMatch);
    const matchSeq = String(match?.matchId) === String(fixture.id) ? match.seq : 0;
    const seq = Math.max(Math.floor(Date.now() / 1000), ...[matchSeq, current?.seq]
      .filter(Number.isSafeInteger).map(value => value + 1));
    write(fileResult, JSON.stringify({ matchId:String(fixture.id), seq, ...scores, players:[], spectating:false }));
    log('Published confirmed native ranked '+(forfeit?'forfeit':'final')+' result for fixture ' + fixture.id);
  }
  // Legacy Start RL used a reserved ID and an eventless, empty BO1.
  function recoverStartup(file,data){
    if(warmup||typeof file!=='string'||path.dirname(file)!==saves||!file.endsWith('.json')||
       !(typeof data==='string'||Buffer.isBuffer(data))||!data.includes('6900000'))return data;
    try{
      const save=JSON.parse(data),s=save?.state;
      if(s?.mode!=='player'||s.rlcRanked?.active||!Array.isArray(s.fixtures)||!Array.isArray(s.teams))return data;
      const f=s.fixtures.at(-1);
      if(!f||!Number.isSafeInteger(f.id)||f.id<690000000||f.id>690000099||
         (s.pendingMatch!=null&&s.pendingMatch!==f.id)||f.date!==s.currentDate||f.homeId!==s.userTeamId||
         f.bestOf!==1||f.played!==false||f.spectating!==false||f.homeWins!==0||f.awayWins!==0||
         !Array.isArray(f.games)||f.games.length||s.fixtures.some(other=>other!==f&&other.id===f.id))return data;
      if(Object.keys(f).some(k=>!['id','date','homeId','awayId','bestOf','games','homeWins','awayWins','played','spectating','rlcStartup'].includes(k)))return data;
      const clubs=s.teams.filter(t=>t&&t.id!=null&&!t.national&&!t.nation&&t.playerIds?.length>=3);
      if(!clubs.some(t=>t.id===f.homeId)||clubs.find(t=>t.id!==f.homeId)?.id!==f.awayId)return data;
      if(s.liveGame&&(s.pendingMatch!==f.id||(s.liveGame.fixtureId??s.liveGame.matchId)!==f.id))return data;
      s.fixtures.pop();
      if(s.pendingMatch===f.id){s.pendingMatch=null;s.liveGame=null}
      const recovered=JSON.stringify(save);
      const backup=file+'.before-start-rl.bak';
      if(!fs.existsSync(backup))writeFileSync.call(fs,backup,data,{flag:'wx'});
      log('Recovered interrupted Start RL exhibition '+f.id+' on save load');
      return Buffer.isBuffer(data)?Buffer.from(recovered):recovered;
    }catch{return data}
  }
  fs.readFileSync = function rankedOutcome(file, ...args) {
    const output = recoverStartup(file,readFileSync.call(this,file,...args));
    const fixture = file === fileResult ? league.setDayNote.rlcRankedPresentation?.() : null;
    if (fixture) {
      try {
        const report = JSON.parse(output);
        if (!report.estimated && String(report.matchId) === String(fixture.id) &&
            hasScore(report)) {
          const forfeit = readForfeit(fixture);
          if (forfeit) {
            const { teamGoals, oppGoals } = hasScore(forfeit) ? forfeit : report;
            // Hub rejects draws before calling the career engine. Carry the real
            // score separately and pass its result watcher a non-tied score.
            const adjusted = JSON.stringify({ ...report, abandoned:false, teamGoals,
              oppGoals:teamGoals === oppGoals ? oppGoals + 1 : oppGoals,
              rlcForfeit:{ teamGoals, oppGoals, ...(forfeit.opponent?{opponent:true}:{}) } });
            return Buffer.isBuffer(output) ? Buffer.from(adjusted) : adjusted;
          }
        }
        if (report.abandoned === true) league.setDayNote.rlcRankedAbandon?.(report);
      } catch { /* Let the Hub handle malformed native results. */ }
    }
    return output;
  };
  const writeFileSync = fs.writeFileSync;
  const renameSync = fs.renameSync;
  const copyFileSync = fs.copyFileSync;
  fs.writeFileSync = function holdCareerSave(file, text, ...args) {
    if (warmup?.phase === 'running' && typeof file==='string' &&
        [warmup.file,warmup.file+'.tmp'].includes(path.resolve(file)) && (typeof text==='string'||Buffer.isBuffer(text))) {
      warmup.suppressed = true;
      return;
    }
    return writeFileSync.call(this, file, text, ...args);
  };
  fs.renameSync = function holdCareerRename(from, to, ...args) {
    if (warmup?.phase === 'running' && warmup.suppressed && from === warmup.file + '.tmp' && to === warmup.file) return;
    return renameSync.call(this, from, to, ...args);
  };
  fs.copyFileSync = function holdCareerBackup(from, to, ...args) {
    if (warmup?.phase === 'running' && warmup.suppressed && from === warmup.file && to === warmup.file + '.bak') return;
    return copyFileSync.call(this, from, to, ...args);
  };
  league.rlcSessionReady=()=>Boolean(sessionPid && sessionRuntime?.pid===sessionPid && !warmup);
  league.setDayNote = function sessionNote(state, day, text) {
    if (day==='rlc-ranked-queue/v1' && !league.rlcSessionReady())
      return noSave({rankedError:'launch'});
    if (day !== 'rlc-session/v1') return originalNote.apply(this, arguments);
    if (text === 'switch') {
      if (!busy && state) startSwitch();
      return noSave({});
    }
    let request;
    try { request = JSON.parse(text); } catch { return noSave({}); }
    if (request.type === 'prepare') {
      if(sessionPid&&!sessionRuntime&&!warmup&&!preparingMatch)sessionPid=0;
      if (warmup || !state || state.pendingMatch != null || sessionPid ||
          !/^[a-z0-9_-]{1,100}$/i.test(request.saveId || '')) return noSave({ warmupError: 'The career is not ready for startup.' });
      try {
        const file = path.join(saves, request.saveId + '.json');
        if (!fs.existsSync(file)) return noSave({ warmupError: 'Save the current career first.' });
        // A standalone exhibition needs no event, bracket or scheduled opponent.
        const clubs = (state.teams || []).filter(t => t && t.id != null && !t.national &&
          !t.nation && t.playerIds?.length >= 3);
        const home = clubs.find(t => t.id === state.userTeamId) || clubs[0];
        const away = clubs.find(t => t.id !== home.id);
        if (!away) return noSave({ warmupError: 'Two clubs with at least three players are required to start Rocket League.' });
        installGarage();
        const baseline = JSON.parse(JSON.stringify(state));
        let fixtureId = 690000000;
        while (state.fixtures?.some(fixture => fixture.id === fixtureId)) fixtureId++;
        const id = process.getBuiltinModule('crypto').randomUUID();
        warmup = { id, file, fixtureId, state, baseline, phase: 'running', menuPid: 0, ready: false, startedAt:Date.now() };
        log('Start RL: waiting for Rocket League and BakkesMod');
        warmup.wasOnTop = window.isAlwaysOnTop?.() ?? false;
        warmup.heldFocus = true;
        window.setAlwaysOnTop?.(true,'screen-saver');
        window.focus();
        // The baseline restores even an unemployed manager or an empty calendar.
        state.userTeamId = home.id;
        (state.fixtures ??= []).push({
          id: fixtureId, rlcStartup:true, date: state.currentDate, homeId: home.id, awayId: away.id,
          bestOf: 1, games: [], homeWins: 0, awayWins: 0, played: false, spectating: false
        });
        return noSave({ warmupId: id, fixtureId });
      } catch (error) {
        if (warmup) restoreLaunchState(warmup);
        releaseStartupFocus(warmup);
        warmup = null;
        return noSave({ warmupError: error.message });
      }
    }
    if (!warmup || request.id !== warmup.id) return noSave({});
    if (request.type === 'status') {
      // The game can spend over 90 seconds loading before RCON is available.
      // Give each confirmed milestone its own budget, including waitForMenu's 50s.
      const since=warmup.handoffAt || warmup.connectedAt || warmup.gameSeenAt || warmup.startedAt;
      const limit=warmup.handoffAt ? 65000 : warmup.connectedAt ? 90000 : warmup.gameSeenAt ? 120000 : 150000;
      if(warmup.phase==='running' && Date.now()-since>=limit){
        warmup.error=warmup.statusError || (warmup.handoffAt ? 'The career plugins did not confirm the Rocket League menu in time.' :
          warmup.connectedAt ? 'BakkesMod connected but the Hub did not finish starting the career session.' :
          visiblePid ? 'Rocket League opened but the Hub did not confirm BakkesMod RCON. Check injection and RCON in BakkesMod, then retry Start Rocket League.' :
          'No Rocket League process confirmed. Check Steam or Epic, the game path and BakkesMod, then retry Start Rocket League.');
        log('Start RL timeout: '+warmup.error);
        return noSave({warmupFinished:true,warmupError:warmup.error});
      }
      return noSave({ warmupFinished: warmup.phase === 'finished' });
    }
    if (request.type === 'finish') {
      const job = warmup;
      restoreLaunchState(job);
      releaseStartupFocus(job);
      warmup = null;
      return noSave({ warmupReady: job.ready, sessionRunning: league.rlcSessionReady(),
        warmupError: job.ready ? '' : job.error || 'The Hub did not reach RLBot startup.' });
    }
    return noSave({});
  };
  Object.assign(league.setDayNote, originalNote);
  // Hub locks day-note writes once the temporary match is pending.
  // Only service control messages for the exact startup job outside that lock.
  const dayNoteHandler = handlers?.get('set-day-note');
  const sessionControl = league.setDayNote;
  if (dayNoteHandler) handlers.set('set-day-note', function(event, note, ...args) {
    if (warmup && event.sender === window.webContents && note?.day === 'rlc-session/v1') {
      let request;
      try { request = JSON.parse(note.text); } catch { /* delegate invalid notes */ }
      if (request?.id === warmup.id && (request.type === 'status' || request.type === 'finish')) {
        const response = sessionControl(warmup.state, note.day, note.text);
        // Transport succeeded. The Start RL button handles any warmupError.
        return { ...response, ok:true };
      }
    }
    return dayNoteHandler.call(this,event,note,...args);
  });
  function startSwitch() {
    busy = true;
    void switchToGame().then(() => { message = ''; }, error => {
      message = error.message;
      log(message);
    }).finally(() => {
      busy = false;
      if (message && !window.isDestroyed()) {
        void window.webContents.executeJavaScript('typeof showToast==="function"&&showToast('+
          JSON.stringify(message)+',"error")').catch(()=>{});
      }
    });
  }

  let nextSessionCheck = 0;
  let lastRunning, missingProcessChecks = 0, visiblePid = 0;
  let catalogueStamp = '';
  let zenSnapshotStatus = '';
  let lastRankedRatings = '';
  function readNativeCommand() {
    const stat = fs.statSync(request, { throwIfNoEntry:false });
    return stat?.size > 0 && stat.size < 256 ? fs.readFileSync(request,'utf8').trim() : '';
  }
  // The native button must work even while Electron is awaiting a renderer reply.
  let lastFocusCommand = '';
  const focusTimer = setInterval(() => {
    if (!sessionPid || window.isDestroyed()) return;
    try {
      const raw = readNativeCommand();
      const [owner,id,action] = raw.split('\t');
      if (raw === lastFocusCommand || owner !== token || !/^\d+$/.test(id) || action !== 'hub') return;
      lastFocusCommand = raw;
      showHub();
      if (!window.isFocused()) {
        void ps('(New-Object -ComObject WScript.Shell).AppActivate(' + process.pid + ')')
          .then(result => { if (result !== 'True') log('Switch to Hub: Windows did not grant focus.'); })
          .catch(error => log('Switch to Hub: ' + error.message));
      }
    } catch (error) { log('Switch to Hub: ' + error.message); }
  }, 350);
  focusTimer.unref();
  const timer = setInterval(async () => {
    if (window.isDestroyed() || seenAt) return;
    seenAt = Date.now();
    try {
      if (seenAt >= nextSessionCheck) {
        nextSessionCheck = seenAt + (sessionPid || visiblePid ? 2400 : 5000);
        const current = await rlPid().catch(() => null);
        if (current !== null) visiblePid = current;
        if(current&&warmup?.phase==='running'&&!warmup.gameSeenAt){warmup.gameSeenAt=seenAt;log('Start RL: Rocket League detected after '+(seenAt-warmup.startedAt)+' ms, PID '+current)}
        if (!sessionPid || current === sessionPid) missingProcessChecks = 0;
        else if (current !== null) missingProcessChecks++;
        if (sessionPid && missingProcessChecks >= 2 && warmup?.phase !== 'running') {
          sessionPid = 0;
          missingProcessChecks = 0;
          sessionRuntime = null;
          retainedDrill = null;
          lastSnapshot = undefined;
          fs.rmSync(active, { force: true });
        }
      }
      const running = league.rlcSessionReady();
      if (lastRunning !== running) {
        const received = await window.webContents.executeJavaScript('window.__rlcSetRocketLeagueRunning?.(' + running + ')');
        if (received === running) lastRunning = running;
      }
      if (!sessionPid || warmup?.phase === 'running') return;
      publishForfeitResult();
      if(armedRankedId&&!publishedRanked){
        const result=league.setDayNote.rlcRankedResult?.();
        if(result?.fixtureId===armedRankedId)publishRanked(result,rankedPid||sessionPid);
      }
      await verifyRetainedDrill?.();
      const catalogues = ['overhaul-tournament-titles.tsv', 'overhaul-case-catalog.tsv', 'overhaul-case-loot.tsv'];
      const currentStamp = catalogues.map(file => fs.statSync(path.join(folder, file),
        { throwIfNoEntry: false })?.mtimeMs || 0).join(':');
      if (catalogueStamp !== currentStamp) {
        const refreshed = await window.webContents.executeJavaScript('window.__rlcRefreshCareerInventory?.()');
        if (refreshed) catalogueStamp = currentStamp;
      }
      const raw = readNativeCommand();
      if (raw) {
        if (raw !== lastCommand) {
          lastCommand = raw;
          const [owner, id, action, index, favorite] = raw.split('\t');
          if (owner === token && /^\d+$/.test(id)) {
            if (action === 'focus-travel') {
              if (!warmup || warmup.phase !== 'running') await focus().catch(() => false);
            }
            else if (action === 'ranked-cancel' && nativeQueue) {
              nativeQueue.cancelled = true;
              rankedPhase('idle');
              log('Native career ranked cancelled');
            }
            else if (action === 'ranked-simulate' && /^[123](?:0[1-9]|10)$/.test(index) && !nativeQueue) {
              const status=await window.webContents.executeJavaScript('window.__rlcNativeRankedSim?.('+
                Number(index[0])+','+Number(index.slice(1))+')')
                .catch(()=>false);
              fs.writeFileSync(path.join(folder,'overhaul-ranked-sim.txt'),token+'\t'+
                (/^\d+ W \/ \d+ L$/.test(status) ? status : 'Choose a playlist with room for your group.'));
            }
            else if (action === 'ranked-queue' && /^[123]$/.test(index) && !nativeQueue) {
              if (!sessionRuntime || sessionRuntime.pid !== sessionPid) {
                rankedPhase('idle');
                log('Native career ranked unavailable: RLBot runtime missing for PID ' + sessionPid);
              } else {
                const queue = nativeQueue = { pid:sessionPid, cancelled:false };
                rankedPhase('searching');
                log('Native career ranked queued ' + index + 'v' + index + ' on PID ' + sessionPid);
                void window.webContents.executeJavaScript('window.__rlcNativeRankedQueue?.(' + Number(index) + ')')
                  .then(started => { if (!started && !queue.cancelled) log('Native career ranked returned without a match'); })
                  .catch(error => log('Native career ranked: ' + error.message))
                  .finally(() => {
                    if (nativeQueue !== queue) return;
                    nativeQueue = null;
                    try { if (!window.isDestroyed()) rankedPhase('idle'); }
                    catch (error) { log('Native career ranked state: ' + error.message); }
                  });
              }
            }
            else if (['title','title-key','equip','unequip','case','open-container','open-container-native','open-purchased-drop','preset','receipt','receipt-number','receipt-crate','receipt-batch','equip-receipt','favorite','shop-credits','shop-buy','accept-friend','decline-friend','invite-recent','invite-party','remove-party','accept-party','decline-party'].includes(action) && /^\d+$/.test(index || '')) {
              const numbered = action.startsWith('open-container') || action === 'open-purchased-drop' || action.startsWith('shop-');
              const bulk = action === 'shop-buy' && /^(\d+):(\d{1,2})$/.exec(favorite || '');
              const socialRequest = ['accept-friend','decline-friend'].includes(action) &&
                /^(?:-?\d+|zen):(?:\d{4}-\d{2}-\d{2})?:\d+$/.test(favorite || '');
              const argument = bulk ? { revision: Number(bulk[1]), quantity: Number(bulk[2]) } :
                numbered ? Number(favorite) : action === 'title-key' || socialRequest ? favorite : favorite === '1';
              const payload = JSON.stringify([action, Number(index), argument]);
              const result = await window.webContents.executeJavaScript('window.__rlcCareerGarage?.dispatch(...' + payload + ')');
              message = result || '';
              if (action === 'open-container-native' || action === 'open-purchased-drop')
                log(message ? 'Open Drop rejected: ' + message : 'Open Drop accepted by the career inventory');
              if (action === 'shop-buy')
                log(message ? 'Career shop purchase rejected: ' + message : 'Career shop purchase saved');
            }
          }
        }
      }
      const seenPath=path.join(folder,'overhaul-friend-seen.tsv');
      if (fs.statSync(seenPath,{throwIfNoEntry:false})?.isFile()) {
        const [owner,index,key]=fs.readFileSync(seenPath,'utf8').trimEnd().split('\t');
        fs.rmSync(seenPath,{force:true});
        if(owner===token&&/^\d+$/.test(index||'')&&/^grant:\d+$/.test(key||'')){
          const args=JSON.stringify(['grant-seen',Number(index),key.slice(6)]);
          await window.webContents.executeJavaScript('window.__rlcCareerGarage?.dispatch(...'+args+')');
        }
        if (owner===token && /^\d+$/.test(index || '') && /^(?:-?\d+|zen):(?:\d{4}-\d{2}-\d{2})?:\d+$/.test(key || '')) {
          const args=JSON.stringify(['friend-seen',Number(index),key]);
          await window.webContents.executeJavaScript('window.__rlcCareerGarage?.dispatch(...'+args+')');
        }
      }
      const delta = await window.webContents.executeJavaScript('window.__rlcCareerGarage?.snapshot(' + garageRevision + ') ?? []');
      if (delta != null) {
        garageRows = Array.isArray(delta) ? delta : delta.rows;
        garageRevision = Array.isArray(delta) ? 0 : delta.revision;
      }
      // Avatar and party rows are local to this tick. Never mutate the acknowledged rows.
      const snapshot = garageRows.slice();
      const equipped = snapshot.find(row => row[0] === 'title' && row[2] === '1');
      if (equipped || snapshot.some(row => row[0] === 'title')) {
        equippedTitleColors = [equipped?.[4],equipped?.[5]].map(value =>
          /^[a-f\d]{6}$/i.test(value || '') ? Number.parseInt(value,16) : -1);
      }
      const zenRequest = snapshot.find(row => row[0] === 'friend-request' && row[2] === 'zen');
      const zenFriend = snapshot.some(row => row[0] === 'career-friend' && row[2] === 'zen');
      const recentRows=snapshot.filter(row=>row[0]==='career-recent');
      const recentCount=recentRows.length;
      for (const [,name,id] of recentRows) {
        const key=photoKey(name);
        if (key && key.length<=64 && (portraitOverrides[key] || portraitOverrides['id-'+String(id)]))
          prepareFriendPhoto(key,id);
      }
      const pro=snapshot.find(row=>row[0]==='career-pro');
      if(pro){
        const key=photoKey(pro[1]);
        if(key && key.length<=64){
          if(!readyPhotos.has(key))prepareFriendPhoto(key,pro[2]);
          if(readyPhotos.has(key))snapshot[snapshot.indexOf(pro)]=[...pro,key];
        }
      }
      const friendRows = snapshot.filter(row => row[0] === 'career-friend');
      for (const [,name,,code,rankedId,member] of friendRows) {
        const key = photoKey(name);
        if (key && key.length <= 64 && typeof electron.app.getAppPath === 'function') {
          if (!readyPhotos.has(key) || portraitOverrides[key] || portraitOverrides['id-'+String(rankedId)])
            prepareFriendPhoto(key,rankedId);
          if (readyPhotos.has(key)) snapshot.push(['career-avatar',name,code,key]);
        }
        if (member !== 1) continue;
        const products = dressBots?.partyProducts?.(name);
        if (products?.length) snapshot.push(['career-party-preset',name,code,
          products.map(([id,paint]) => id + ':' + paint).join(','),
          ...(dressBots?.partyFinishes?.(name) ?? [0,0])]);
      }
      const zenStatus = (zenRequest ? 'pending revision ' + zenRequest[3] : zenFriend ? 'accepted' : 'absent') +
        ', recent players ' + recentCount + ', friends ' + friendRows.length +
        ', group members ' + friendRows.filter(row => row[5] === 1).length;
      const lines = JSON.stringify([sessionPid, message, snapshot]);
      if (lines !== lastSnapshot || !fs.existsSync(active)) {
        const line = row => row.map(value => String(value ?? '').replace(/[\t\r\n]/g, ' ')).join('\t');
        write(active, header() + snapshot.map(line).join('\n') + '\n');
        lastSnapshot = lines;
      }
      if (zenStatus !== zenSnapshotStatus) {
        log('Career social snapshot: Zen ' + zenStatus);
        zenSnapshotStatus = zenStatus;
      }
      if (nativeRankedData) {
        try {
          const rows = await window.webContents.executeJavaScript('window.__rlcNativeRankedSnapshot?.() ?? []');
          const data = [token + '\t' + sessionPid, ...rows.map(row => row.join('\t'))].join('\n') + '\n';
          if (data !== lastRankedRatings || !fs.existsSync(rankedRatings)) {
            write(rankedRatings, data);
            lastRankedRatings = data;
          }
        } catch (error) { log('Native career ranked ratings: ' + error.message); }
      }
    } catch (error) {
      if (!window.isDestroyed()) log(String(error.message));
    } finally { seenAt = 0; }
  }, 700);
  timer.unref();
  window.once('closed', () => {
    clearInterval(timer);
    clearInterval(focusTimer);
    releaseStartupFocus(warmup);
    if (nativeQueue) nativeQueue.cancelled = true;
    for (const file of [active, request, rankedStatus, rankedRatings, rankedResult, rankedArm, rankedForfeit, rankedFinal, seriesArm, travel, menuReady]) {
      try { fs.rmSync(file, { force: true }); } catch {}
    }
  });
}

module.exports = { installCareerSession };

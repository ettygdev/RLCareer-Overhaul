'use strict';
async function rasterizeHudLogo(name) {
  const image = new Image();
  const modifier = name.startsWith('btier:');
  const tournamentLogo = modifier ? (window.__rlcTournamentLogoSrc?.(name) ||
    (window.__btierLogos && typeof logoSrc === 'function' ? logoSrc(name) : '')) : '';
  if (modifier && !tournamentLogo) return '';
  image.src = tournamentLogo || (/^data:image\/(?:png|jpeg|webp);base64,/.test(name) ? name :
    name.startsWith('custom:') ? 'rlcart://art/' + name.slice(7) + '.png' :
    'logos/' + encodeURIComponent(name));
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const scale = 128 / Math.max(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  canvas.getContext('2d').drawImage(image, (128 - width) / 2, (128 - height) / 2, width, height);
  return canvas.toDataURL('image/png').split(',')[1];
}
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { randomUUID, randomInt } = require('node:crypto');
const { getAsset } = require('node:sea');

const version = '1.0.0';
/* INVENTORY_HOOKS */
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function evaluate(socket, expression) {
  return new Promise((resolve, reject) => {
    const id = randomInt(1, 1000000000);
    const timer = setTimeout(() => finish(new Error('Inspector response timed out.')), 5000);
    function finish(error, result) {
      clearTimeout(timer);
      socket.removeEventListener('message', receive);
      if (error) reject(error); else resolve(result);
    }
    function receive(event) {
      const reply = JSON.parse(event.data);
      if (reply.id !== id) return;
      if (reply.error || reply.result.exceptionDetails) {
        finish(new Error('Evaluation failed in the Hub.'));
      } else finish(null, reply.result.result.value);
    }
    socket.addEventListener('message', receive);
    try {
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
        expression, awaitPromise: true, returnByValue: true
      }}));
    } catch (error) { finish(error); }
  });
}

async function connect(port) {
  const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
    signal: AbortSignal.timeout(1000), redirect: 'error'
  });
  if (!response.ok) throw new Error('Inspector unavailable.');
  const targets = await response.json();
  if (!Array.isArray(targets) || targets.length !== 1) throw new Error('Ambiguous Inspector target.');
  const url = new URL(targets[0].webSocketDebuggerUrl);
  if (url.protocol !== 'ws:' || url.hostname !== '127.0.0.1' || Number(url.port) !== port ||
      url.username || url.password) throw new Error('Adresse Inspector inattendue.');
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Inspector connection timed out.'));
    }, 1500);
    socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('Inspector connection refused.'));
    }, { once: true });
  });
  return socket;
}

function installBundledBots(directory, restore = false) {
  const rlbot = path.join(directory, 'resources', 'rlbot');
  const python = path.join(directory, 'resources', 'python', 'python.exe');
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'rlcoverhaul-bots-'));
  try {
    fs.mkdirSync(path.join(staging, 'src'));
    for (const [key, file] of [
      ['botStyleInstaller', 'install-bot-style.py'],
      ['quickChatInstaller', 'install-quick-chat.py'],
      ['botStyle', 'src/rlc_bot_style.py'],
      ['advancedMoves', 'src/rlc_advanced_moves.py'],
      ['quickChat', 'src/rlc_quick_chat.py']
    ]) fs.writeFileSync(path.join(staging, file), Buffer.from(getAsset(key)));
    const { spawnSync } = require('node:child_process');
    let ok = true;
    for (const script of ['install-bot-style.py', 'install-quick-chat.py']) {
      const result = spawnSync(python, [path.join(staging, script), rlbot, ...(restore ? ['--restore'] : [])],
        { windowsHide: true, encoding: 'utf8', timeout: 10000 });
      if (result.status === 0 && result.stderr?.trim()) console.warn(result.stderr.trim());
      if (result.status !== 0) {
        ok = false;
        const detail = (result.stderr || result.error?.message || result.stdout || 'Unknown error').trim();
        console.warn('RLCareer Overhaul bot integration: ' + detail);
        fs.appendFileSync(path.join(os.tmpdir(), 'RLCareer-Overhaul.log'),
          new Date().toISOString() + ' ' + script + ': ' + detail + '\n');
      }
    }
    return ok;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--readme') || args.includes('--changelog')) {
    process.stdout.write(Buffer.from(getAsset(args.includes('--readme') ? 'releaseReadme' : 'releaseNotes')));
    return;
  }
  if (args.includes('--license')) {
    process.stdout.write(Buffer.from(getAsset('overhaulLicense')));
    return;
  }
  if (args.includes('--notices')) {
    process.stdout.write(Buffer.from(getAsset('thirdPartyNotices')));
    return;
  }
  if (args.includes('--credits')) {
    process.stdout.write(Buffer.from(getAsset('contributors')));
    process.stdout.write(Buffer.from(getAsset('filstaCredits')));
    return;
  }
  const sessionTest = !args.includes('--no-rl-session');
  const homePreview = !args.includes('--no-home-preview');
  if (args.includes('--steam-input-proxy')) return runSteamInputProxy();
  if (args.includes('--version')) {
    console.log('RLCareer Overhaul ' + version + ' · automatic detection');
    return;
  }
  const directory = path.dirname(process.execPath);
  if (args.includes('--init-assets')) {
    console.log(initializeExternalAssets(directory,fs,path,getAsset).root);
    return;
  }
  if (args.includes('--install-bot-hooks') || args.includes('--restore-bot-hooks')) {
    const restore = args.includes('--restore-bot-hooks');
    if (!installBundledBots(directory, restore)) process.exitCode = 1;
    else console.log('RLCareer Overhaul RLBot hooks ' + (restore ? 'restored.' : 'installed.'));
    return;
  }
  const hub = path.join(directory, 'RL Career Hub.exe');
  const modifier = path.join(directory, 'RL.Career.Hub.-.Modifier.exe');
  const compatible = !args.includes('--standalone') &&
    (fs.statSync(modifier, { throwIfNoEntry: false })?.isFile() ?? false);
  const executable = compatible ? modifier : hub;
  const tournamentModules = compatible ? null : getAsset('filstaTournaments','utf8');
  const filstaRenderer = tournamentModules ? getAsset('filstaRenderer','utf8') : '';
  const tournamentSize = args.includes('--32-teams') ? 32 : 64;
  let modifierVersion = null;
  if (compatible) {
    try {
      if (fs.statSync(modifier).size <= 128 * 1024 * 1024) {
        modifierVersion = modifierFileVersion(fs.readFileSync(modifier), require('node:zlib').inflateRawSync);
      }
    } catch { /* The compatibility dialog handles an unknown version. */ }
  }
  const port = randomInt(30000, 60000);
  if (!fs.statSync(hub, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('File not found: ' + hub + '. Put this launcher next to RL Career Hub.exe.');
  }
  try { installBundledBots(directory); }
  catch (error) { console.warn('RLCareer Overhaul bot integration: ' + error.message); }
  const external = initializeExternalAssets(directory,fs,path,getAsset);
  const portraitOverrides = indexExternalPortraits(external.root,fs,path);
  const externalJson = key => {
    try { return JSON.stringify(JSON.parse(external.read(key,'utf8'))); }
    catch (error) {
      console.warn('Career assets ('+key+'): '+error.message);
      return getAsset(key,'utf8');
    }
  };
  const nonce = randomUUID();
  if (process.env.APPDATA) {
    const data = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data');
    const tracks = [['timeoutMusic', 'inventory-timeout.wav']];
    if (process.env.RLC_DISABLE_BROADCAST !== '1') tracks.push(['intermissionMusic','inventory-rl-music.wav']);
    if (fs.existsSync(data)) for (const [asset,file] of tracks) {
      const target = path.join(data, 'rlcareermode', file);
      const temporary = target + '.' + nonce + '.tmp';
      try {
        const track = external.read(asset);
        if (!fs.existsSync(target) || !fs.readFileSync(target).equals(track)) {
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(temporary, track);
          fs.renameSync(temporary, target);
        }
      } catch (error) {
        console.warn('Track unavailable (' + file + ') : ' + error.message);
      } finally {
        try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch {}
      }
    }
  }
  const badge = JSON.stringify('(' + installModBadge.toString() + ')(' + JSON.stringify(version) + ',' + JSON.stringify(compatible) + ',' + JSON.stringify(modifierVersion) + ')');
  const renderer = JSON.stringify('(' + installInventoryUi.toString() + ')(' + JSON.stringify(sessionTest) + ')' );
  const inventory = '(' + installInventoryEngine.toString() + ')';
  const titleCatalog = getAsset('inventoryTitles', 'utf8');
  const careerShopDefaults = getAsset('careerShopDefaults', 'utf8');
  const cameraBridge = '(' + installCameraBridge.toString() + ')';
  const cameraLookup = '(' + createLiquipediaCameraLookup.toString() + ')';
  const cameraProfiles = getAsset('cameraProfiles', 'utf8');
  const hudArt = externalJson('hudArt');
  const hudGlyphs = externalJson('hudGlyphs');
  const cameraPlugin = Buffer.from(getAsset('cameraPlugin')).toString('base64');
  const thumbnails = '(' + createThumbnailLoader.toString() + ')';
  const intermissionEnabled = process.env.RLC_DISABLE_BROADCAST !== '1';
  const careerExtras = '(' + installCareerExtras.toString() + ')';
  const officialsRules = '(' + matchOfficialsRules.toString() + ')';
  const officialsEngine = '(' + installMatchOfficials.toString() + ')';
  const officialsUi = JSON.stringify('(' + installMatchOfficialsUi.toString() + ')(' + officialsRules + ')');
  const recruitmentRulesSource = '(' + recruitmentRules.toString() + ')';
  const recruitment = '(' + installRecruitment.toString() + ')';
  const recruitmentUi = JSON.stringify('(' + installRecruitmentUi.toString() + ')(' + recruitmentRulesSource + ')');
  const gearCatalog = JSON.stringify(setupGearCatalog());
  const setupGear = '(' + installSetupGear.toString() + ')';
  const setupGearUi = JSON.stringify('(' + installSetupGearUi.toString() + ')(' + gearCatalog + ',' +
    externalJson('gearBrandLogos') + ')');
  const ratingDials = JSON.stringify('(' + installRatingDials.toString() + ')()');
  const worldAttributes = '(' + installWorldAttributes.toString() + ')';
  const worldAttributeUi = JSON.stringify('(' + installWorldAttributeUi.toString() + ')(' + recruitmentRulesSource + ',');
  const attributeResearch = getAsset('playerAttributes', 'utf8');
  const composure = '(' + installComposure.toString() + ')';
  for (const profile of external.coachCatalog.profiles || []) {
    const src=portraitOverrides['id-'+String(profile.id)] ||
      portraitOverrides[String(profile.name || '').toLowerCase().replace(/[^a-z0-9]/g,'')];
    if (src) profile.portrait=src;
  }
  const coachCatalog = JSON.stringify(external.coachCatalog);
  const coaches = '(' + installCoaches.toString() + ')';
  const coachesUi = JSON.stringify('(' + installCoachesUi.toString() + ')(');
  const worldStaff = '(' + installWorldStaff.toString() + ')';
  const worldStaffUi = JSON.stringify('(' + installWorldStaffUi.toString() + ')()');
  const coachSocial = '(' + installCoachSocial.toString() + ')';
  const socialHelpers = '(' + coachAudience.toString() + '),(' + coachArchiveKey.toString() + '),(' + staffArchiveIndex.toString() + ')';
  const coachUiHelpers = JSON.stringify(',' + socialHelpers + ')');
  const composureUi = JSON.stringify('(' + installComposureUi.toString() + ')()');
  const matchStats = '(' + installMatchStats.toString() + ')';
  const playerViews = JSON.stringify('(' + installPlayerViewLayouts.toString() + ')()');
  const mixedSeries = '(' + installMixedSeries.toString() + ')';
  const mixedSeriesUi = JSON.stringify('(' + installMixedSeriesUi.toString() + ')()');
  const matchStatsUi = JSON.stringify('(' + installMatchStatsUi.toString() + ')(' + compatible + ' || Boolean(window.__uxAwardsUI));(' + installCareerStoryUi.toString() + ')()');
  const agencyUi = JSON.stringify('(' + installAgencyUi.toString() + ')(' + getAsset('sponsorBrands','utf8') + ')');
  const tenacityUi = JSON.stringify('(' + installTenacityVisuals.toString() + ')(' +
    JSON.stringify(portraitOverrides.tenacitytv || 'data:image/jpeg;base64,' + external.read('tenacityAvatar').toString('base64')) +
    ',' + JSON.stringify('data:image/svg+xml;base64,'+external.read('tenacityBanner').toString('base64')) + ');('+
    installTenacityVisuals.toString()+')('+JSON.stringify(portraitOverrides.retals ||
      'data:image/jpeg;base64,'+external.read('retalsAvatar').toString('base64'))+',null,"retals")');
  const steamRequest = '(' + steamInputRequestFile.toString() + ')';
  const steamProxy = '(' + requestSteamProxy.toString() + ')';
  const releaseCheck = '(' + latestCareerRelease.toString() + ')';
  const notice = '(' + showVersionNotice.toString() + ')';
  const notices = '(' + versionNotices.toString() + ')';
  const update = '(' + installCareerUpdate.toString() + ')';
  const compare = '(' + compareVersions.toString() + ')';
  const tracks=[];
  const musicRoot=path.join(external.root,'music');
  const playlist=path.join(musicRoot,'Rocket League');
  // Exclude the three files previously seeded by Overhaul, even after an upgrade.
  const excludedMusic=new Set(['rlcs timeout.mp3','rocket league.mp3','tony romera - heat wave.mp3']);
  const seenMusic=new Set();
  const scan=dir=>{
    try{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const key=entry.name.toLowerCase();
      if(excludedMusic.has(key)||seenMusic.has(key))continue;
      seenMusic.add(key);
      if(entry.isFile() && /\.(mp3|wav|ogg|flac|m4a|opus|aac|webm)$/i.test(entry.name))
        tracks.push({title:path.parse(entry.name).name,url:require('node:url').pathToFileURL(path.join(dir,entry.name)).href});
    }}catch{}
  };
  try{fs.mkdirSync(playlist,{recursive:true})}catch{}
  scan(playlist);
  scan(path.join(require('node:os').homedir(),'Music','RL Career Hub Modifier','Rocket League'));
  // Read only full-length streams referenced by the installed game's OST banks.
  const decoder=path.join(directory,'audio-r2168');
  const streams=[];
  try {
    const roots=['C','D','E','F'].flatMap(d=>['Epic Games/rocketleague','Program Files/Epic Games/rocketleague','SteamLibrary/steamapps/common/rocketleague','Program Files (x86)/Steam/steamapps/common/rocketleague'].map(p=>d+':/'+p+'/TAGame/CookedPCConsole'));
    const game=roots.find(p=>fs.existsSync(p));
    if(game){
      fs.mkdirSync(decoder,{recursive:true});
      for(const name of ["avcodec-vgmstream-63.dll", "avformat-vgmstream-63.dll", "avutil-vgmstream-61.dll", "COPYING", "libcelt-0061.dll", "libcelt-0110.dll", "libmpg123-0.dll", "libspeex-1.dll", "libvorbis.dll", "README.md", "swresample-vgmstream-7.dll", "USAGE.md", "vgmstream-cli.exe"]){
        const dest=path.join(decoder,name), bytes=Buffer.from(getAsset('vgm/'+name));
        if(!fs.existsSync(dest))fs.writeFileSync(dest,bytes,{flag:'wx'});
        if(!fs.readFileSync(dest).equals(bytes))throw Error('Unexpected decoder file '+name);
      }
      const names=fs.readdirSync(game), ids=new Set(names.filter(n=>/^\d+\.wem$/i.test(n)).map(n=>Number(n.slice(0,-4))));
      for(const bank of names.filter(n=>/^MX_OST_.*\.bnk$/i.test(n))){
        const buf=fs.readFileSync(path.join(game,bank));
        let count=0;
        for(let i=0;i+4<=buf.length;i++){
          const id=buf.readUInt32LE(i);
          if(!ids.delete(id))continue;
          const file=path.join(game,id+'.wem');
          if(fs.statSync(file).size<1500000)continue;
          tracks.push({title:bank.slice(7,-4).replaceAll('_',' ')+' · '+(++count),stream:streams.push(file)-1});
        }
      }
    }
  }catch(error){console.warn('Rocket League OST',error.message)}
  tracks.sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}));
  const careerSetup = JSON.stringify('(' + installCareerSetup.toString() + ')(' +
    JSON.stringify(process.execPath) + ',' + JSON.stringify(version) + ',' + JSON.stringify(homePreview) +
    ',(' + installHubAudio.toString() + '),' + JSON.stringify(tracks) + ')');
  const yChat='('+installYChat.toString()+')(league,'+createDmRelationships.toString()+',()=>('+careerRankedRules.toString()+')(rankedImports,rankedCoaches,rankedCommunity,rankedObserved));';
  const yChatUi=JSON.stringify('('+installYChatUi.toString()+')()');
  const inbox = '(' + installCareerInbox.toString() + ')';
  const inboxUi = JSON.stringify('(' + installCareerInboxUi.toString() + ')()');
  const wikiData = '(' + careerWikiData.toString() + ')()';
  const wikiEngine = '(' + installCareerWiki.toString() + ')';
  const rankedRules = '(' + careerRankedRules.toString() + ')';
  const playerObservations = JSON.parse(getAsset('rankedPlayerMmr','utf8'));
  const worldRanked = '(' + installWorldRanked.toString() + ')';
  const worldPlayerLayouts = JSON.stringify('(' + installWorldPlayerLayouts.toString() + ')()');
  const rankCustomization = JSON.stringify('(' + installRankedCustomizationUi.toString() + ')(' + rankedRules + '())');
  const community = '(' + rankedCommunityData.toString() + ')';
  const rankedEngine = '(' + installCareerRanked.toString() + ')';
  const rankedUi = JSON.stringify('(' + installCareerRankedUi.toString() + ')(' + rankedRules + '(');
  const wikiUi = JSON.stringify('(' + installCareerWikiUi.toString() + ')(' + wikiData + ',' + rankedRules + '(');
  const hubQol = JSON.stringify('(' + installHubQol.toString() + ')()');
  const homeStyle = homePreview ? JSON.stringify('(' + installHubVisuals.toString() + ')(' +
    JSON.stringify('data:image/jpeg;base64,' + external.read('homeArena').toString('base64')) +
    ');(' + installCareerLayouts.toString() + ')();(' + installManagerMenus.toString() + ')();(' + installHomePreview.toString() + ')()') : null;
  const menuOverhaul = [matchStatsUi,playerViews,agencyUi,tenacityUi,homeStyle].filter(Boolean)
    .map(source=>'await window.webContents.executeJavaScript('+source+');').join('');
  const broadcast = '(' + installBroadcastResult.toString() + ')';
  const postmatchFrame = '(' + installPostmatchFrame.toString() + ')';
  const hudLogoRenderer = JSON.stringify('(' + rasterizeHudLogo.toString() + ')(');
  const broadcastRenderer = JSON.stringify('(' + showBroadcastResult.toString() + ')(');
  const portraitData = JSON.stringify(portraitOverrides);
  const portraitUi = JSON.stringify('(' + installExternalPortraits.toString() + ')(' + portraitData + ')');
  const teamLogoUi = JSON.stringify('(' + installExternalTeamLogos.toString() + ')(' +
    'window.__rlcTeamLogoStage,(' + findExternalTeamLogo.toString() + '));delete window.__rlcTeamLogoStage;');
  const quickChat = '(' + installQuickChat.toString() + ')';
  const quickChatUi = JSON.stringify('(' + installQuickChatUi.toString() + ')(' + JSON.stringify(quickChatCatalog) + ')');
  const readyStates = ['installed', 'already-installed'];
  const identity = '({pid: process.pid, exe: process.execPath, token: process.env.RLC_INVENTORY_LAUNCH_TOKEN})';
  const injection = '(async () => {' +
    'const electron = process.mainModule?.require("electron");' +
    'if (!electron?.BrowserWindow) return "waiting-electron";' +
    '(' + installHubErrors.toString() + ')(electron,' + notice + ');' +
    'const window = electron.BrowserWindow.getAllWindows().find(w => ' +
      '/^file:.*\\/resources\\/app\\.asar\\/renderer\\/index\\.html(?:[?#]|$)/i.test(w.webContents.getURL()));' +
    'if (!window) return "waiting-window";' +
    'electron.dialog?.showErrorBox?.rlcHubErrors?.(window);' +
    'if (!window.__rlcHubAlerts) {' +
      'await window.webContents.executeJavaScript(' + JSON.stringify('(' + installHubAlerts.toString() + ')(' + notice + ')') + ');' +
      'window.__rlcHubAlerts = true;' +
    '}' +
    'if (!window.__rlcVersionLookup) {' +
      'window.__rlcVersionLookup = true;' +
      'const present = item => window.isDestroyed() ? Promise.resolve(false) : ' +
        'window.webContents.executeJavaScript(' + JSON.stringify(notice + '(') + '+JSON.stringify(item)+")");' +
      'const collect = remote => ' + notices + '(' + JSON.stringify(version) + ',remote,electron.app.getVersion(),' +
        compatible + ',' + JSON.stringify(modifierVersion) + ',' + compare + ');' +
      'for (const item of collect(null)) void present(item).catch(()=>{});' +
      'void ' + releaseCheck + '(fetch,()=>new Promise((resolve,reject)=>{' +
        'process.getBuiltinModule("child_process").execFile("gh",["release","view","--repo","ettygdev/RLCareer-Overhaul","--json","tagName"],' +
        '{windowsHide:true,timeout:4500,maxBuffer:32768},(error,output)=>{' +
          'if(error){reject(error);return;}try{resolve(JSON.parse(output).tagName);}catch(e){reject(e);}' +
        '});' +
      '})).then(async remote=>{' +
        'const item = collect(remote).find(entry=>entry.type==="update");' +
        'if(item && await present(item) && !window.isDestroyed()) await ' +
          update + '(remote,electron,window,message=>present({type:"error",message}));' +
      '}).catch(()=>{});' +
    '}' +
    (compatible ? 'if (!(await window.webContents.executeJavaScript("Boolean(window.__btierUI || document.querySelector(\'.mod-version-label\'))"))) return "waiting-filsta";' : '') +
    'await window.webContents.executeJavaScript(' + badge + ');' +
    'const modules = process.getBuiltinModule("module")._cache;' +
    'const find = file => Object.values(modules).find(module => module.filename?.split(String.fromCharCode(92)).join("/").endsWith("/app.asar/" + file))?.exports;' +
    'try { (' + installCareerRegions.toString() + ')(process.getBuiltinModule("module"),process.getBuiltinModule("fs"),process.mainModule,(' + patchCareerRegionSource.toString() + '),'+!compatible+'); } catch(error) { console.warn("Career engineering:",error.message); }' +
    'const loadThumbnails = ' + thumbnails + '((id,image,paints) => window.webContents.executeJavaScript("window.__rlcInventoryThumbnail?.(" + JSON.stringify(id) + "," + JSON.stringify(image) + "," + JSON.stringify(paints) + ")"));' +
    'const engine = ' + inventory + '(find("engine/league.js"),find("setup/locker.js"),find("engine/titles.js"),find("setup/rcon.js"),process.getBuiltinModule("fs"),process.getBuiltinModule("path"),loadThumbnails,' + titleCatalog + ',' + careerShopDefaults + ');' +
    'if (engine === "waiting-engine") return engine;' +
    'const fs = process.getBuiltinModule("fs"); const path = process.getBuiltinModule("path");' +
    '(' + installDesktopShortcut.toString() + ')(electron,window,path,' + JSON.stringify(process.execPath) + ',' + JSON.stringify(streams) + ',' + JSON.stringify(decoder) + ');' +
    'const teamLogos=window.__rlcExternalTeamLogos ??= (' + indexExternalPortraits.toString() + ')(' +
      JSON.stringify(external.root) + ',fs,path,"teams");' +
    'let officials; const league=find("engine/league.js"); const talk=find("engine/team-talk.js");' +
    'const lookup = ' + cameraLookup + '(path.join(electron.app.getPath("userData"),"rlc-camera-cache.json"),fs);' +
    'const rasterizeLogo = name => window.webContents.executeJavaScript(' +
      hudLogoRenderer + ' + JSON.stringify(name) + ")");' +
    'const postmatchFrame = ' + (intermissionEnabled ?
      postmatchFrame + '(electron.BrowserWindow,fs,path,' + broadcastRenderer + ',find("setup/curtain.js"),window);' : 'null;') +
    'const cameras = ' + cameraBridge + '(find("engine/league.js"),fs,path,' +
      cameraProfiles + ',' + JSON.stringify(cameraPlugin) + ',lookup,' + intermissionEnabled + ',find("setup/rcon.js"),path.join(electron.app.getAppPath(),"renderer","logos"),rasterizeLogo,' + hudGlyphs + ',' + hudArt + ',find("setup/scorebug.js")?.headerOf,true,(dir,mute,party)=>league.setDayNote.rlcQuickChat?.(dir,mute,party),postmatchFrame,(state,fixture,dir,entry)=>league.setDayNote.rlcOfficials?.prepare(state,fixture,dir,entry),(state,fixture)=>league.setDayNote.rlcOfficials?.allowsRequest(state,fixture),()=>window.webContents.executeJavaScript(' + JSON.stringify("localStorage.getItem('rlc-match-overlay')") + '),team=>(' + findExternalTeamLogo.toString() + ')(teamLogos,team));' +
    'if (cameras === "waiting-engine") return cameras;' +
    (!intermissionEnabled ? '' :
      'const intermission = ' + broadcast + '(find("engine/league.js"),find("setup/curtain.js"),' +
        'find("setup/injector.js"),find("setup/rcon.js"),' + broadcastRenderer + ',18000,(dir,id,game)=>{' +
          'try {const token=(process.env.RLC_INVENTORY_LAUNCH_TOKEN||String(process.pid))+"-"+id+"-"+game;' +
          'const [record,seconds]=fs.readFileSync(path.join(dir,"..","inventory-overtime-result.txt"),"utf8").trim().split(/\\s+/);' +
          'const value=Number(seconds);if(record===token&&Number.isSafeInteger(value)&&value>=0&&value<7200)return value;}catch{}' +
        '},{write:(dir,file,value)=>fs.writeFileSync(path.join(path.dirname(dir),file),value),read:(dir,file)=>fs.readFileSync(path.join(path.dirname(dir),file),"utf8")},window,24320,(id,game)=>league.setDayNote.rlcOfficials?.skipScoreboard(id,game));' +
      'if (intermission === "waiting-engine") return intermission;') +
    'const steamInputRequestFile = ' + steamRequest + ';' +
    'const staffCatalog = ' + coachCatalog + ';' +
    worldStaff + '(find("engine/world.js"),find("engine/league.js"),staffCatalog);' +
    'const worldCommunity=(' + worldCommunityPlayers.toString() + ')(' + community + '(league.creatorList?.() || []));' +
    worldAttributes + '(find("engine/world.js"),league,worldCommunity,{coaches:staffCatalog.profiles,scouts:' + recruitmentRulesSource + '().market});' +
    worldRanked + '(find("engine/world.js"),league);' +
    'const staff = ' + coaches + '(find("engine/league.js"),staffCatalog);' +
    'const composure = ' + composure + '(find("engine/league.js"),find("engine/team-talk.js"),staff);' +
    coachSocial + '(find("engine/league.js"),staffCatalog,' + socialHelpers + ');' +
    'const careerExtras = ' + careerExtras + '(find("engine/league.js"),find("setup/game-launch.js"),find("setup/curtain.js"),find("setup/scorebug.js"),' +
      '()=>window.webContents.executeJavaScript("localStorage.getItem(\u0027rlc-epic-steam-shortcut\u0027)||\u0027\u0027"),uri=>electron.shell.openExternal(uri),' + steamProxy + ',composure);' +
    'if (careerExtras === "waiting-engine") return careerExtras;' +
    'officials=' + officialsEngine + '(league,talk,' + officialsRules + ',{read:(dir,file)=>fs.readFileSync(path.join(dir,file),"utf8"),write:(dir,file,value)=>fs.writeFileSync(path.join(dir,file),value),remove:(dir,file)=>fs.rmSync(path.join(dir,file),{force:true})},find("engine/sim-model.js"));' +
    'const cp=process.getBuiltinModule("child_process");' +
    'if(!cp.ChildProcess.prototype.spawn.rlcSilent){const spawn=cp.ChildProcess.prototype.spawn;function quiet(options){' +
      'const name=process.getBuiltinModule("path").win32.basename(String(options?.file||"")).toLowerCase();' +
      'if(["cmd","cmd.exe","python","python.exe","rlbotserver.exe","powershell.exe"].includes(name))options={...options,windowsHide:true};' +
      'return spawn.call(this,options);}quiet.rlcSilent=true;cp.ChildProcess.prototype.spawn=quiet;}' +
    'officials?.holdNextGame(cp);' +
    (sessionTest ? '(' + installCareerSession.toString() + ')(electron,window,fs,path,cp,find("setup/game-launch.js"),find("setup/rcon.js"),league,' +
      JSON.stringify(Buffer.from(getAsset('careerSessionPlugin')).toString('base64')) + ',' +
      JSON.stringify(Buffer.from(getAsset('careerTitleProbe')).toString('base64')) + ',' +
      JSON.stringify(Buffer.from(getAsset('nativeTitlesPlugin')).toString('base64')) + ',' +
      'find("boards/index.js"),find("setup/discover.js"),find("setup/curtain.js"),' +
      JSON.stringify(Buffer.from(getAsset('nativeRankedPlugin')).toString('base64')) + ',(' +
      installBotPresets.toString() + ')(find("setup/presets.js")),' + portraitData + ');' : '') +
    recruitment + '(league,' + recruitmentRulesSource + ',' + attributeResearch + ',find("setup/player-bots.js"));' +
    setupGear + '(league,' + gearCatalog + ');' +
    matchStats + '(league);' +
    'await window.webContents.executeJavaScript(' + careerSetup + ');' +
    'const status = await window.webContents.executeJavaScript(' + renderer + ');' +
    'await ' + quickChat + '(find("engine/league.js"),find("setup/curtain.js"),fs,path,' +
        '()=>window.webContents.executeJavaScript("JSON.parse(localStorage.getItem(\u0027rlc-quick-chat\u0027)||\u0027{}\u0027)"),' + JSON.stringify(quickChatCatalog) + ',' +
        JSON.stringify(path.join(external.root,'strategies')) + ',electron.dialog,window,electron.ipcMain._invokeHandlers);' +
    'await window.webContents.executeJavaScript(' + quickChatUi + ');' +
    'await window.webContents.executeJavaScript(' + portraitUi + ');' +
    'await window.webContents.executeJavaScript(' + composureUi + ');' +
    'if (staff) await window.webContents.executeJavaScript(' + coachesUi + '+JSON.stringify(staffCatalog)+' + coachUiHelpers + ');' +
    'await window.webContents.executeJavaScript(' + worldStaffUi + ');' +
    'await window.webContents.executeJavaScript(' + officialsUi + ');' +
    'await window.webContents.executeJavaScript(' + recruitmentUi + ');' +
    'await window.webContents.executeJavaScript(' + setupGearUi + ');' +
    'await window.webContents.executeJavaScript(' + ratingDials + ');' +
    'const worldProfiles=window.__rlcWorldProfiles ??= (' + worldPlayerDefaults.toString() + ')(league,year=>{' +
      'try{return JSON.parse(fs.readFileSync(path.join(electron.app.getAppPath(),"data",year===2027?"rlcs-2027.json":"rlcs.json"),"utf8"));}catch{return null;}});' +
    'await window.webContents.executeJavaScript(' + worldAttributeUi + '+JSON.stringify(worldProfiles)+","+JSON.stringify(staffCatalog.profiles.map(p=>p.name))+","+JSON.stringify(worldCommunity)+")");' +
    'await window.webContents.executeJavaScript(' + worldPlayerLayouts + ');' +
    'await window.webContents.executeJavaScript(' + rankCustomization + ');' +
    (compatible ? menuOverhaul : '') +
    mixedSeries + '(league);' +
    'await window.webContents.executeJavaScript(' + mixedSeriesUi + ');' +
    '(' + installLocalAI.toString() + ')(electron,window,fs,path,cp,'+JSON.stringify(path.join(external.root,'ai-b13331'))+');' +
    'await window.webContents.executeJavaScript(' + JSON.stringify('('+installLocalAIUi.toString()+')()') + ');' +
    yChat + 'await window.webContents.executeJavaScript(' + yChatUi + ');' +
    inbox + '(league);' +
    'await window.webContents.executeJavaScript(' + inboxUi + ');' +
    'await window.webContents.executeJavaScript(' + hubQol + ');' +
    'let rankedImports=[];try{const file=path.join(electron.app.getPath("userData"),"ranked-mmr.json");' +
      'if(fs.existsSync(file)&&fs.statSync(file).size<=1048576){const rows=JSON.parse(fs.readFileSync(file,"utf8"));if(Array.isArray(rows))rankedImports=rows;}}catch(error){console.warn("[overhaul] Ranked MMR import:",error.message);}' +
    '(' + installTenacityCreator.toString() + ')(league);' +
    'const rankedCommunity = ' + community + '(league.creatorList?.() || []);' +
    'const rankedCoaches = staffCatalog.profiles.map(({name})=>({name}));' +
    'const rankedObserved = ' + JSON.stringify(playerObservations) + ';' +
    'const rankedArgs = JSON.stringify(rankedImports)+","+JSON.stringify(rankedCoaches)+","+JSON.stringify(rankedCommunity)+","+JSON.stringify(rankedObserved);' +
    'if(league.setDayNote.rlcRanked||' + rankedEngine + '(league,' + rankedRules + '(rankedImports,rankedCoaches,rankedCommunity,rankedObserved),find("setup/scorebug.js"),find("setup/curtain.js")))' +
      'await window.webContents.executeJavaScript(' + rankedUi + '+rankedArgs+"))");' +
    '(' + installDynamics.toString() + ')(league);' +
    'await window.webContents.executeJavaScript(' + JSON.stringify('(' + installDynamicsUi.toString() + ')()') + ');' +
    wikiEngine + '(league,' + wikiData + ',' + rankedRules + '(rankedImports,rankedCoaches,rankedCommunity,rankedObserved));' +
    'await window.webContents.executeJavaScript(' + wikiUi + '+rankedArgs+"),"+JSON.stringify(staffCatalog)+","+' + JSON.stringify(cameraProfiles) + '+","+' + JSON.stringify(gearCatalog) + '+")");' +
    (tournamentModules ? 'try{const bases={};for(const [year,file] of [[2026,"rlcs.json"],[2027,"rlcs-2027.json"]]){' +
      'try{bases[year]=JSON.parse(fs.readFileSync(path.join(electron.app.getAppPath(),"data",file),"utf8"));}catch{}}' +
      'let portraits=[];try{portraits=fs.readdirSync(path.join(electron.app.getAppPath(),"renderer","players"));}catch{}' +
      'let brands;try{brands=JSON.parse(fs.readFileSync(path.join(electron.app.getAppPath(),"data","media-brands.json"),"utf8"))}catch{}' +
      'const presentation=(' + installTournamentFormats.toString() + ')(league,find("engine/events.js"),path,' +
      tournamentModules + ',' + tournamentSize + ',electron.ipcMain,window,find("engine/world.js"),bases,portraits,('+installModifierSystems.toString()+'),{brands,sim:find("engine/sim-model.js")});' +
      'if(presentation)await window.webContents.executeJavaScript(' +
      JSON.stringify('(' + installTournamentPresentation.toString() + ')(') + '+JSON.stringify(presentation)+",true);window.__uxPrize="+JSON.stringify(presentation.prize)+";"+' +
      JSON.stringify('(()=>{if(window.__rlcFilstaMenus)return;window.__rlcFilstaMenus=true;const originalPicker=preClubHtml;' +
        'preClubHtml=undefined;try{\n' + filstaRenderer + '\n}finally{preClubHtml=originalPicker;}})();') + '+' +
      JSON.stringify('(' + installTournamentFormatsUi.toString() + ')(' + tournamentSize + ')') +
      ');if(presentation){'+
      'await window.webContents.executeJavaScript("window.__ctCalendar="+JSON.stringify(presentation.calendar||{})+";"+'+
      JSON.stringify('(()=>{if(window.__rlcModifier50)return;window.__rlcModifier50=true;\n'+getAsset('modifierUi','utf8')+'\n('+installModifierSettings.toString()+')();})();')+
      ');}}catch(error){console.warn("Local tournament formats:",error.stack);}' : '') +
    'await window.webContents.executeJavaScript("window.rlcBindCoachSearch?.();window.rlcBindStaffProfiles?.();void 0;");' +
    (!compatible ? menuOverhaul : '') +
    'if(Object.keys(teamLogos).length&&!await window.webContents.executeJavaScript("Boolean(typeof crest===\u0027function\u0027&&crest.rlcTeamLogos)")){' +
      'await window.webContents.executeJavaScript("window.__rlcTeamLogoStage=Object.create(null);void 0;");' +
      'let batch=Object.create(null),size=0;' +
      'const flush=async()=>{if(size){await window.webContents.executeJavaScript("Object.assign(window.__rlcTeamLogoStage,"+JSON.stringify(batch)+");void 0;");batch=Object.create(null);size=0;}};' +
      'for(const [key,src] of Object.entries(teamLogos)){if(size+src.length>524288)await flush();batch[key]=src;size+=src.length;}' +
      'await flush();await window.webContents.executeJavaScript(' + teamLogoUi + ');' +
    '}' +
    '(' + installCareerAddons.toString() + ')(electron,window,league,find);' +
    'await window.webContents.executeJavaScript(' + JSON.stringify('(' + installCareerAddonsUi.toString() + ')()') + ');' +
    'await window.webContents.executeJavaScript(' + JSON.stringify('(' + installMatchPages.toString() + ')()') + ');' +
    'electron.dialog?.showErrorBox?.rlcHubErrors?.(window,true);' +
    'return status;' +
    '})()';
  const deadline = Date.now() + 120000;
  const statusDir = compatible ? fs.mkdtempSync(path.join(os.tmpdir(), 'rlc-inventory-')) : null;
  const statusFile = statusDir ? path.join(statusDir, 'result.json') : null;
  const scheduled = '(() => {' +
    'const fs = process.getBuiltinModule("fs");' +
    'const until = ' + deadline + ';' +
    'const file = ' + JSON.stringify(statusFile) + ';' +
    'const check = async () => {' +
      'let result; try { result = await ' + injection + '; } catch(error) { result = "integration-error:" + String(error?.message || error).slice(0, 240); }' +
      'if ((' + JSON.stringify(readyStates) + '.includes(result)) || Date.now() >= until) {' +
        'try { fs.writeFileSync(file, JSON.stringify(result), { flag: "wx" }); } catch {}' +
      '} else setTimeout(check, 250).unref();' +
    '}; setTimeout(check, 0).unref(); return "armed";' +
    '})()';
  const child = spawn(executable, compatible ? [hub] : ['--inspect=127.0.0.1:' + port], {
    cwd: path.dirname(executable), env: { ...process.env, RLC_SESSION_TEST: sessionTest ? '1' : '0', RLC_INVENTORY_LAUNCH_TOKEN: nonce, ...(compatible ? { BTIER_PORT: String(port) } : {}) },
    stdio: 'ignore', detached: true, windowsHide: true
  });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  child.unref();
  console.log(compatible ? 'FilstaNet launched. Waiting for the Hub and the FilstaNet signal.' : 'Hub launched. Waiting for its window.');
  let status = 'Inspector unreachable';
  try {
  while (Date.now() < deadline) {
    let socket;
    try {
      socket = await connect(port);
      const target = await evaluate(socket, identity);
      if (target?.token !== nonce || path.resolve(target.exe).toLowerCase() !== hub.toLowerCase() ||
          (!compatible && target.pid !== child.pid)) {
        throw new Error('This Hub instance was started by a different launcher.');
      }
      status = await evaluate(socket, compatible ? scheduled : injection);
      if (status === 'armed') {
        socket.close();
        socket = undefined;
        while (Date.now() <= deadline + 1000) {
          if (fs.existsSync(statusFile)) {
            status = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
            break;
          }
          await sleep(250);
        }
        if (!readyStates.includes(status)) break;
      }
      if (readyStates.includes(status)) {
        console.log('RLCareer Overhaul loaded. The version badge is visible in the Hub.');
        return;
      }
    } catch (error) {
      status = error.message;
    } finally {
      socket?.close();
    }
    await sleep(compatible ? 35 : 350);
  }
  throw new Error('Inventory load was not confirmed. Last status: ' + status);
  } finally {
    if (statusFile && fs.existsSync(statusFile)) fs.unlinkSync(statusFile);
    if (statusDir) fs.rmdirSync(statusDir);
  }
}

main().catch(error => {
  const log = path.join(os.tmpdir(), 'RLCareer-Overhaul.log');
  const message = new Date().toISOString() + ' RLCareer Overhaul ' + version + ' — ' + error.message;
  console.error(message);
  try { fs.appendFileSync(log, message + '\\n'); } catch {}
  console.error('Log: ' + log);
  process.exitCode = 1;
  if (process.platform==='win32' && !process.argv.includes('--license')) {
    const french=Intl.DateTimeFormat().resolvedOptions().locale.startsWith('fr');
    const help=french ? 'Impossible de démarrer Overhaul. Vérifie que le mod se trouve à côté du Hub et que le Hub est fermé avant de réessayer.'
      : 'Overhaul could not start. Check that the mod is next to the Hub and close the Hub before trying again.';
    const popup=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      'Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($env:RLC_STARTUP_ERROR,"RLCareer Overhaul","OK","Error")'],
      {windowsHide:true,stdio:'ignore',env:{...process.env,RLC_STARTUP_ERROR:[help,error.message,log].join('\n\n')}});
    popup.on('error',()=>{});
  }
  if (process.stdin.isTTY) {
    console.error('Press Enter to close.');
    process.stdin.resume();
    process.stdin.once('data', () => process.stdin.pause());
  }
});

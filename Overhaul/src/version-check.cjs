'use strict';

function compareVersions(a, b) {
  const parse = value => {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/i.exec(value || '');
    return match && [...match.slice(1,4).map(Number),match[4] === undefined ? Infinity : Number(match[4])];
  };
  const left = parse(a), right = parse(b);
  if (!left || !right) return null;
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  return 0;
}

async function latestCareerRelease(fetcher = fetch, readPrivateRelease) {
  const endpoint = 'https://api.github.com/repos/ettygdev/RLCareer-Overhaul/releases/latest';
  try {
    const response = await fetcher(endpoint, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RLCareer-Overhaul' },
      signal: AbortSignal.timeout(3500)
    });
    if (response.ok) {
      const tag = (await response.json()).tag_name;
      if (/^v?\d+\.\d+\.\d+$/.test(tag)) return tag.replace(/^v/, '');
    }
  } catch { /* A private repository or unavailable network may require GitHub CLI. */ }
  try {
    const tag = await readPrivateRelease?.();
    if (/^v?\d+\.\d+\.\d+$/.test(tag)) return tag.replace(/^v/, '');
  } catch { /* Offline launch remains available. */ }
  return null;
}

async function installCareerUpdate(remote, electron, window, reportError) {
  const repo = 'ettygdev/RLCareer-Overhaul';
  const name = 'RLCareer-Overhaul.exe';
  const fs = process.getBuiltinModule('fs');
  const path = process.getBuiltinModule('path');
  const destination = path.join(path.dirname(process.execPath), name);
  const crypto = process.getBuiltinModule('crypto');
  let temporary;
  try {
    const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': name },
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error('GitHub release unavailable.');
    const release = await response.json();
    const tag = release.tag_name;
    if (window.isDestroyed()) return;
    if (!/^v?\d+\.\d+\.\d+$/.test(tag) || tag.replace(/^v/, '') !== remote ||
        release.draft || release.prerelease) throw new Error('The published release has changed.');
    if (!fs.existsSync(destination)) throw new Error('The local Overhaul launcher was not found.');
    const asset = release.assets?.find(item => item.name === name);
    const url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + name;
    if (asset?.browser_download_url !== url || !/^sha256:[a-f0-9]{64}$/i.test(asset.digest || '') ||
        !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 300 * 1024 * 1024) {
      throw new Error('The release is missing a verifiable Windows executable.');
    }
    const download = await fetch(url, { signal: AbortSignal.timeout(300000) });
    if (!download.ok || !download.body) throw new Error('Download unavailable.');
    const hash = crypto.createHash('sha256');
    temporary = destination + '.' + crypto.randomUUID() + '.download';
    const file = await fs.promises.open(temporary, 'wx');
    let bytes = 0;
    try {
      for await (const chunk of download.body) {
        bytes += chunk.length;
        if (bytes > asset.size) throw new Error('Unexpected download size.');
        hash.update(chunk);
        await file.writeFile(chunk);
      }
    } finally { await file.close(); }
    if (bytes !== asset.size || 'sha256:' + hash.digest('hex') !== asset.digest.toLowerCase()) {
      throw new Error('Download checksum mismatch.');
    }
    if (window.isDestroyed()) return;
    const backup = temporary + '.bak';
    await fs.promises.rename(destination, backup);
    try {
      await fs.promises.rename(temporary, destination);
    } catch (error) {
      try { await fs.promises.rename(backup, destination); }
      catch { throw new Error('Could not restore the previous launcher. Its backup is at ' + backup); }
      throw error;
    }
    temporary = undefined;
    await fs.promises.unlink(backup).catch(() => {});
    electron.app.relaunch({ execPath: destination, args: [] });
    electron.app.quit();
  } catch (error) {
    const blocked = ['EPERM', 'EACCES', 'EBUSY'].includes(error.code);
    if (!window.isDestroyed()) await reportError(blocked
      ? 'Windows could not replace the Overhaul launcher. Close any other copy of the launcher and check that you can write to the Hub folder.'
      : error.message);
  } finally {
    if (temporary) await fs.promises.unlink(temporary).catch(() => {});
  }
}

function modifierFileVersion(bytes, inflate) {
  const end = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  if (end < 0 || end + 22 > bytes.length) return null;
  const central = end - bytes.readUInt32LE(end + 12);
  const base = central - bytes.readUInt32LE(end + 16);
  if (central < 0 || base < 0) return null;
  for (let entry = central; entry + 46 <= end && bytes.readUInt32LE(entry) === 0x02014b50;) {
    const length = bytes.readUInt16LE(entry + 28);
    const name = bytes.toString('utf8', entry + 46, entry + 46 + length);
    if (name === 'version.json') {
      const offset = base + bytes.readUInt32LE(entry + 42);
      const size = bytes.readUInt32LE(entry + 20);
      const lengthAfterInflation = bytes.readUInt32LE(entry + 24);
      if (size > 4096 || lengthAfterInflation > 4096 || offset + 30 > central ||
          bytes.readUInt32LE(offset) !== 0x04034b50) return null;
      const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
      if (start + size > central) return null;
      const buffer = bytes.subarray(start, start + size);
      try {
        const format = bytes.readUInt16LE(entry + 10);
        const json = format === 8 ? inflate(buffer, { maxOutputLength: 4096 }) : format === 0 ? buffer : null;
        const version = json && JSON.parse(json.toString('utf8')).version;
        return /^\d+\.\d+\.\d+$/.test(version || '') ? version : null;
      } catch { return null; }
    }
    entry += 46 + length + bytes.readUInt16LE(entry + 30) + bytes.readUInt16LE(entry + 32);
  }
  return null;
}

function versionNotices(version, remote, hub, hasModifier, modifier, comparison = compareVersions) {
  const supported = '0.14.0';
  const testedHub = '0.2.0-beta.38';
  const notices = [];
  if (remote && comparison(version, remote) === -1) {
    notices.push({type:'update',current:version,available:remote});
  }
  if (hasModifier && ![supported,'0.11.5','0.11.4','0.10.0','0.8.0'].includes(modifier)) {
    notices.push({type:'modifier',current:modifier,tested:supported});
  }
  if (comparison(hub,testedHub) === 1) notices.push({type:'hub',current:hub,tested:testedHub});
  return notices;
}

function showVersionNotice(notice) {
  const fr = /^fr\b/i.test(document.documentElement.lang);
  if (notice.type==='error') {
    const t=(en,frText)=>fr?frText:en;
    const raw=String(notice.message||'').trim();
    if (notice.channel==='play-match') {
      window.__rlcLaunchFailure=Date.now();
      if (typeof setStatus==='function') setStatus(null,'');
    }
    const open=document.getElementById('rlc-error');
    if (open) {
      const log=open.querySelector('pre');
      if (raw && !log.textContent.includes(raw)) log.textContent+='\n'+raw;
      return;
    }
    const cases=[
      [/Use Start Rocket League|Démarrer Rocket League/i,t('Rocket League is not ready','Rocket League n’est pas prêt'),t('Start Rocket League from the Hub. Wait for the game menu, then try again. If the game was started separately, close it first.','Clique sur « Démarrer Rocket League » dans le Hub. Attends le menu du jeu, puis réessaie. Si tu as lancé le jeu séparément, ferme-le d’abord.')],
      [/RLBot|BakkesMod|bot server|plugin connection/i,t('Game connection failed','Connexion au jeu impossible'),t('Check that BakkesMod is running and Rocket League has reached its main menu. Retry from the Hub.','Vérifie que BakkesMod est actif et que Rocket League est au menu principal. Réessaie depuis le Hub.')],
      [/ENOSPC|disk full/i,t('Disk full','Disque plein'),t('Free some disk space and retry saving.','Libère de l’espace disque, puis relance la sauvegarde.')],
      [/EPERM|EACCES|EBUSY|access denied/i,t('File unavailable','Fichier inaccessible'),t('Close applications using this file and check write permissions.','Ferme les applications qui utilisent ce fichier et vérifie les droits d’écriture.')],
      [/ECONN|ENOTFOUND|fetch failed|network error|ETIMEDOUT/i,t('Connection failed','Connexion impossible'),t('Check the connection and retry in a moment.','Vérifie la connexion et réessaie dans un instant.')],
      [/ENOENT|file not found/i,t('Missing file','Fichier introuvable'),t('Check the path in the details below and restore the missing file.','Vérifie le chemin dans les détails et restaure le fichier manquant.')],
      [/party-size|room for your group/i,t('Party too large','Groupe trop grand'),t('Choose a playlist with room for everyone.','Choisis un mode avec assez de places pour tout le groupe.')],
      [/training session first|session is already/i,t('Session in progress','Session en cours'),t('Finish your current session before starting another.','Termine la session en cours avant d’en démarrer une autre.')]
    ];
    const match=cases.find(([re])=>re.test(raw));
    const titles={'cancel-play':t('Match cancellation failed','Impossible d’annuler le match'),'play-match':t('Match could not start','Impossible de lancer le match'),'start-drill':t('Training could not start','Impossible de lancer l’entraînement')};
    const title=match?.[1] || titles[notice.channel] || (notice.title && notice.title!=='Rocket League Career Hub'?notice.title:t('Action failed','Action impossible'));
    const message=match?.[2] || (raw && raw.length<220 && !/Error:|\n|^\w+-\w+$/.test(raw)?raw:
      t('Try the action again. If it keeps failing, keep the details below for troubleshooting.','Réessaie cette action. Si elle échoue encore, conserve les détails ci-dessous pour le diagnostic.'));
    const dialog=document.createElement('dialog');
    dialog.id='rlc-error';
    dialog.setAttribute('role','alertdialog');
    dialog.setAttribute('aria-labelledby','rlc-error-title');
    dialog.setAttribute('aria-describedby','rlc-error-message');
    dialog.innerHTML=`<style>
      #rlc-error::backdrop{background:#07101ec9;backdrop-filter:blur(5px)}
      #rlc-error{margin:auto;padding:26px;width:min(460px,85vw);max-height:85vh;overflow:auto;background:linear-gradient(155deg,var(--panel-2,#2b3c51),var(--panel,#233144) 64%);color:#ecf5ff;border:1px solid #536a81;border-top:3px solid #ff8e96;border-radius:9px;box-shadow:0 24px 80px #040912a8;font-family:inherit;font-size:16px;line-height:1.5;overflow-wrap:anywhere}
      #rlc-error strong{color:#ffabb2;letter-spacing:2px;font-size:12px}
      #rlc-error h2{font-size:24px;font-weight:800;font-style:italic;text-transform:uppercase;line-height:1.25;margin:10px 0}
      #rlc-error p{margin:8px 0 20px;color:#dae7f4}
      #rlc-error summary{cursor:pointer;color:#9bd3f4;font-size:14px}
      #rlc-error pre{white-space:pre-wrap;max-height:20vh;overflow:auto;background:#112030;padding:12px;font-size:13px;user-select:text}
      #rlc-error button{display:block;margin:20px 0 0 auto;padding:10px 30px;background:var(--accent,#92c8ed);color:var(--rlc-ink,#10212f);border:0;border-radius:6px;cursor:pointer;font-weight:800}
    </style><strong>! &nbsp; ${t('ERROR','ERREUR')} · OVERHAUL</strong><h2 id="rlc-error-title"></h2><p id="rlc-error-message"></p><details><summary>${t('Technical details','Détails techniques')}</summary><pre></pre></details><button autofocus>OK</button>`;
    dialog.querySelector('h2').textContent=title;
    dialog.querySelector('p').textContent=message;
    dialog.querySelector('pre').textContent=[notice.channel,raw].filter(Boolean).join('\n');
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{dialog.remove();window.__rlcLaunchFailure=0;};
    document.body.append(dialog);
    dialog.showModal();
    try {
      const ctx=new AudioContext(),gain=ctx.createGain(),tone=ctx.createOscillator(),now=ctx.currentTime;
      tone.frequency.setValueAtTime(520,now); tone.frequency.exponentialRampToValueAtTime(290,now+.19);
      gain.gain.setValueAtTime(0,now); gain.gain.linearRampToValueAtTime(.055,now+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.23);
      tone.connect(gain).connect(ctx.destination); tone.start(); tone.stop(now+.24);
      setTimeout(()=>ctx.close().catch(()=>{}),650);
    } catch {}
    return;
  }
  const v = value => 'v' + String(value).replace(/^v/i,'');
  const copy = {
    update: fr ? ['Mise à jour Overhaul', v(notice.available) + ' est disponible. Version installée ' + v(notice.current) + '. Le Hub redémarrera après l’installation.']
      : ['Overhaul update', v(notice.available) + ' is available. Installed version ' + v(notice.current) + '. The Hub restarts after installation.'],
    modifier: fr ? ['Version du Modifier différente', 'FilstaNet ' + (notice.current ? v(notice.current) : 'de version inconnue') + '. Version de référence ' + v(notice.tested) + '.']
      : ['Modifier version differs', 'FilstaNet ' + (notice.current ? v(notice.current) : 'version unknown') + '. Reference version ' + v(notice.tested) + '.'],
    hub: fr ? ['Version du Hub non testée', 'RL Career Hub ' + v(notice.current) + ' dépasse la dernière version testée avec Overhaul (' + v(notice.tested) + ').']
      : ['Untested Hub version', 'RL Career Hub ' + v(notice.current) + ' is newer than the last version tested with Overhaul (' + v(notice.tested) + ').'],
    error: [notice.title || 'Update failed', notice.message]
  }[notice.type];
  if (!copy) return false;
  let stack = document.getElementById('rlc-version-notices');
  if (!stack) {
    stack = document.createElement('aside');
    stack.id = 'rlc-version-notices';
    stack.setAttribute('aria-live','polite');
    const style = document.createElement('style');
    style.textContent = `
      #rlc-version-notices{position:fixed;inset:clamp(74px,10vh,125px) 20px auto auto;z-index:150;
        width:min(430px,calc(100vw - 40px));max-height:70vh;overflow:auto;display:grid;gap:8px}
      #rlc-version-notices:empty{display:none}
      #rlc-version-notices section{padding:14px 16px;background:var(--panel,#233144);color:var(--text,#edf3f8);
        border:1px solid var(--rule,#415268);border-inline-start:3px solid var(--gold,#efc37a);border-radius:6px;box-shadow:0 10px 24px #0005}
      #rlc-version-notices [data-version-type="update"]{border-inline-start-color:var(--accent,#92c8ed)}
      #rlc-version-notices [data-version-type="error"]{border-inline-start-color:var(--red,#ff99a7)}
      #rlc-version-notices h2{font-size:1rem;margin:0 0 5px}
      #rlc-version-notices p{font-size:.87rem;line-height:1.45;margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
      #rlc-version-notices .btnrow{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}
    `;
    document.head.append(style);
    document.body.append(stack);
  }
  if ([...stack.children].some(card => card.dataset.versionType === notice.type &&
      (notice.type !== 'error' || (card.firstElementChild.textContent === copy[0] &&
        card.children[1].textContent === copy[1])))) return false;
  const card = document.createElement('section');
  card.dataset.versionType = notice.type;
  if (notice.type === 'error') card.setAttribute('role','alert');
  const title = document.createElement('h2');
  const message = document.createElement('p');
  const actions = document.createElement('div');
  title.textContent = copy[0];
  message.textContent = copy[1];
  actions.className = 'btnrow';
  card.append(title,message,actions);
  stack.append(card);
  return new Promise(resolve => {
    const add = (label,accept) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn sm ' + (accept ? 'primary' : 'ghost');
      button.textContent = label;
      button.addEventListener('click',() => {
        card.remove();
        resolve(accept);
      },{once:true});
      actions.append(button);
    };
    if (notice.type === 'update') add(fr ? 'Installer et redémarrer' : 'Install and restart',true);
    add(notice.type === 'update' ? (fr ? 'Plus tard' : 'Later') : (fr ? 'Fermer' : 'Dismiss'),false);
  });
}

function installHubErrors(electron, showNotice) {
  const dialog = electron.dialog;
  if (!dialog || dialog.showErrorBox?.rlcHubErrors) return;
  let hub;
  let pending = [];
  function flush() {
    if (!hub || hub.isDestroyed() || hub.webContents.isLoadingMainFrame?.()) return;
    return Promise.all(pending.splice(0).map(notice =>
      hub.webContents.executeJavaScript(`void (${showNotice.toString()})(${JSON.stringify(notice)})`)
        .catch(error => console.warn('Hub error display:', error.message, notice.message))));
  }
  function report(title, message, detail, channel) {
    const body = [message,detail].filter(Boolean).join('\n\n');
    if (!body) return;
    pending.push({ type:'error',title:title || 'Rocket League Career Hub',message:body,channel });
    return flush();
  }
  for (const method of ['showMessageBox','showMessageBoxSync']) {
    const original = dialog[method];
    if (typeof original !== 'function') continue;
    dialog[method] = function (...args) {
      const options = args.length > 1 ? args[1] : args[0];
      const error = options?.type === 'error' || ((!options?.type || options.type === 'none') &&
        /\b(error|failed|failure|erreur)\b/i.test(options?.title || ''));
      if (!error || options.buttons?.length > 1 || options.checkboxLabel)
        return original.apply(this,args);
      report(options.title,options.message,options.detail);
      return method === 'showMessageBoxSync' ? 0 : Promise.resolve({ response:0,checkboxChecked:false });
    };
  }
  dialog.showErrorBox = Object.assign((title,message) => report(title,message), {
    rlcHubErrors(window,watch) {
      if (hub !== window) {
        hub = window;
        hub.webContents.on('dom-ready',flush);
      }
      if (watch) {
        const handlers=electron.ipcMain?._invokeHandlers;
        for (const [channel,original] of handlers||[]) {
          if (original.rlcErrorWatch || channel.startsWith('ELECTRON_')) continue;
          handlers.set(channel,Object.assign(async function(event,...args) {
            if (event.sender!==hub.webContents) return original.call(this,event,...args);
            try {
              const result=await original.call(this,event,...args);
              if (!result?.cancelled && !result?.canceled && (result?.ok===false || result?.error && !result.ok)) {
                const error=result.error||result.warmupError||result.rankedError||result.reason||result.message;
                if (error) await report(null,error.message||String(error),
                  channel==='cancel-play'?[result.detail,'Hub '+electron.app?.getVersion?.()].filter(Boolean).join('\n'):result.detail,channel);
              }
              return result;
            } catch(error) {
              const diagnostic=['cancel-play','play-match'].includes(channel)?
                'Hub '+electron.app?.getVersion?.()+' · '+String(error.stack||'').split('\n').slice(1,5).join('\n').slice(0,750):null;
              if(diagnostic)console.warn('[Overhaul]',channel,diagnostic);
              await report(null,error.message||String(error),diagnostic,channel);
              throw error;
            }
          },original,{rlcErrorWatch:true}));
        }
      }
      flush();
      return report;
    }
  });
}

function installHubAlerts(showNotice) {
  if (window.__rlcHubError) return;
  window.__rlcHubError = (message,title = 'Rocket League Career Hub') =>
    void showNotice({ type:'error',title,message:String(message) });
  window.alert = message => window.__rlcHubError(message);
  if (typeof setStatus==='function') {
    const status=setStatus;
    setStatus=Object.assign(function(phase,message,...args) {
      if (phase==='launching' && Date.now()-window.__rlcLaunchFailure<1800) {
        window.__rlcLaunchFailure=0;
        return status.call(this,null,'');
      }
      if (phase==='error' && message) {
        status.call(this,null,'');
        return window.__rlcHubError(message);
      }
      return status.call(this,phase,message,...args);
    },status);
  }
  window.addEventListener('unhandledrejection',e=>{
    if (e.reason?.name!=='AbortError') window.__rlcHubError(e.reason?.message||e.reason);
  });
  window.addEventListener('error',e=>{if(e.error && e.message) window.__rlcHubError(e.message);});
}

module.exports = { installCareerUpdate, compareVersions, latestCareerRelease, modifierFileVersion, versionNotices, showVersionNotice, installHubErrors, installHubAlerts };

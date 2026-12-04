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
    const data = Buffer.from(JSON.stringify({ temporary, destination, pid: process.pid })).toString('base64');
    const script = [
      "$ErrorActionPreference = 'Stop'",
      "$u = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + data + "')) | ConvertFrom-Json",
      "Wait-Process -Id $u.pid -Timeout 90 -ErrorAction SilentlyContinue",
      "if (Get-Process -Id $u.pid -ErrorAction SilentlyContinue) { exit 1 }",
      "$backup = $u.temporary + '.bak'",
      "for ($i = 0; $i -lt 30; $i++) {",
      "  try { [IO.File]::Replace($u.temporary, $u.destination, $backup); break }",
      "  catch { if ($i -eq 29) { Start-Process -FilePath $u.destination -WindowStyle Hidden; throw }; Start-Sleep -Milliseconds 500 }",
      "}",
      "Start-Process -FilePath $u.destination -WorkingDirectory ([IO.Path]::GetDirectoryName($u.destination)) -WindowStyle Hidden",
      "Remove-Item -LiteralPath $backup -ErrorAction SilentlyContinue"
    ].join('\n');
    const worker = process.getBuiltinModule('child_process').spawn('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { detached: true, windowsHide: true, stdio: 'ignore' });
    await new Promise((resolve, reject) => {
      worker.once('spawn', resolve);
      worker.once('error', reject);
    });
    worker.unref();
    temporary = undefined;
    electron.app.quit();
  } catch (error) {
    if (!window.isDestroyed()) await reportError(error.message);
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
  const testedHub = '0.2.0-beta.36';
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
  const v = value => 'v' + String(value).replace(/^v/i,'');
  const copy = {
    update: fr ? ['Mise à jour Overhaul', v(notice.available) + ' est disponible. Version installée ' + v(notice.current) + '. Le Hub redémarrera après l’installation.']
      : ['Overhaul update', v(notice.available) + ' is available. Installed version ' + v(notice.current) + '. The Hub restarts after installation.'],
    modifier: fr ? ['Version du Modifier différente', 'FilstaNet ' + (notice.current ? v(notice.current) : 'de version inconnue') + '. Version de référence ' + v(notice.tested) + '.']
      : ['Modifier version differs', 'FilstaNet ' + (notice.current ? v(notice.current) : 'version unknown') + '. Reference version ' + v(notice.tested) + '.'],
    hub: fr ? ['Version du Hub non testée', 'RL Career Hub ' + v(notice.current) + ' dépasse la dernière version testée avec Overhaul (' + v(notice.tested) + ').']
      : ['Untested Hub version', 'RL Career Hub ' + v(notice.current) + ' is newer than the last version tested with Overhaul (' + v(notice.tested) + ').'],
    error: [fr ? 'Échec de la mise à jour' : 'Update failed', notice.message]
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
      #rlc-version-notices h2{font-size:1rem;margin:0 0 5px}
      #rlc-version-notices p{font-size:.87rem;line-height:1.45;margin:0}
      #rlc-version-notices .btnrow{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}
    `;
    document.head.append(style);
    document.body.append(stack);
  }
  if ([...stack.children].some(card => card.dataset.versionType === notice.type)) return false;
  const card = document.createElement('section');
  card.dataset.versionType = notice.type;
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

module.exports = { installCareerUpdate, compareVersions, latestCareerRelease, modifierFileVersion, versionNotices, showVersionNotice };

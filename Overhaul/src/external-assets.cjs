'use strict';

function initializeExternalAssets(directory, fs, path, getAsset) {
  const root = path.join(directory,'assets');
  const media = {
    aiLicense:'ai-b13331/LICENSE',
    aiServer:'ai-b13331/llama-server.exe',
    aiServerImpl:'ai-b13331/llama-server-impl.dll',
    aiMtmd:'ai-b13331/mtmd.dll',

    timeoutMusic:'music/timeout.wav',
    intermissionMusic:'music/intermission.wav',
    homeArena:'images/ui/home-arena.jpg',
    modIcon:'images/ui/mod-icon.png',
    tenacityAvatar:'images/players/tenacitytv.jpg',
    retalsAvatar:'images/players/retals.jpg',
    tenacityBanner:'images/banners/tenacitytv.svg',
    gearBrandLogos:'images/ui/gear-brand-logos.json',
    hudArt:'images/hud/hud-art.json',
    hudGlyphs:'images/hud/hud-glyphs.json'
  };
  function seed(relative, data) {
    const file=path.join(root,relative);
    if (!data || fs.existsSync(file)) return;
    try {
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,Buffer.from(data),{flag:'wx'});
    } catch (error) {
      if (error.code!=='EEXIST') throw error;
    }
  }
  function read(key, encoding) {
    const relative=media[key];
    if (relative) {
      try {
        const file=path.join(root,relative), info=fs.statSync(file);
        if (info.isFile() && info.size > 0 && info.size <= 96*1024*1024)
          return fs.readFileSync(file,encoding);
      } catch {}
    }
    const value=getAsset(key,encoding);
    return encoding ? value : Buffer.from(value);
  }
  const coachCatalog=JSON.parse(getAsset('coachCatalog','utf8'));
  try {
    for (const dir of ['music','images/ui','images/hud','images/players','images/teams','images/banners','strategies'])
      fs.mkdirSync(path.join(root,dir),{recursive:true});
    for (const [key,relative] of Object.entries(media)) {
      let bytes;
      try { bytes=getAsset(key); } catch { continue; }
      seed(relative,bytes);
    }
    for (const profile of coachCatalog.profiles || []) {
      const match=/^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(profile.portrait || '');
      const key=String(profile.name || profile.id).toLowerCase().replace(/[^a-z0-9]/g,'');
      if (key && match) seed('images/players/'+key+'.'+(match[1]==='jpeg'?'jpg':match[1]),Buffer.from(match[2],'base64'));
    }
    const teamLogoFile = file => /^[\p{L}\p{N} _'-]+\.(?:png|jpe?g|webp)$/iu.test(file);
    let retiredTeamLogos = {};
    try { retiredTeamLogos = JSON.parse(getAsset('retiredTeamLogos','utf8')); } catch {}
    for (const [file,sha256] of Object.entries(retiredTeamLogos)) {
      if (!teamLogoFile(file)) continue;
      const target = path.join(root,'images','teams',file);
      try {
        const info = fs.lstatSync(target,{throwIfNoEntry:false});
        if (!info?.isFile() || info.size > 2*1024*1024) continue;
        const hash = process.getBuiltinModule('crypto').createHash('sha256').update(fs.readFileSync(target)).digest('hex');
        if (hash === sha256) fs.unlinkSync(target);
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn('Career team logo: '+error.message);
      }
    }
    let teams = {};
    try { teams = JSON.parse(getAsset('teamLogos','utf8')); } catch {}
    const teamKey = file => file.replace(/\.[^.]+$/,'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
    const existing = new Set(fs.readdirSync(path.join(root,'images','teams'),{withFileTypes:true})
      .filter(entry=>entry.isFile() && /\.(?:png|jpe?g|webp)$/i.test(entry.name)).map(entry=>teamKey(entry.name)));
    for (const [file,base64] of Object.entries(teams)) {
      if (!teamLogoFile(file) || existing.has(teamKey(file))) continue;
      seed('images/teams/'+file,Buffer.from(base64,'base64'));
      existing.add(teamKey(file));
    }
    seed('images/teams/README.txt',Buffer.from(
      'Use <team name>.png or id-<Hub team ID>.jpg. PNG, JPEG and WebP are supported.\r\n'+
      'ID files take precedence. Restart the Hub to apply changes.\r\n','utf8'));
    seed('README.txt',Buffer.from([
      'RLCareer Overhaul assets',
      '',
      'music: replace timeout.wav or intermission.wav with a WAV file.',
      'images/players: add or replace a portrait with <nickname>.png or id-<Hub player ID>.jpg.',
      'Supported portrait formats: PNG, JPEG and WebP. IDs take precedence over nicknames.',
      'For example: Joyo.png, rise..webp, id-1234.jpg. Case, spaces and punctuation in names are ignored.',
      'images/ui: Hub background, mod icon artwork and gear logos.',
      'images/hud: HUD artwork and glyph catalogs.',
      'images/banners: custom profile banners bundled with the mod.',
      'strategies: custom plans exported from the Strategies tab.',
      'Restart the Hub through the Overhaul launcher to apply media edits.'
    ].join('\r\n')+'\r\n','utf8'));
  } catch (error) {
    console.warn('Career assets: '+error.message);
  }
  return {root,read,coachCatalog};
}

function indexExternalPortraits(root, fs, path, category = 'players') {
  const portraits=Object.create(null);
  const folder=path.join(root,'images',category);
  const format={'.png':'png','.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp'};
  const priority={'.png':0,'.webp':1,'.jpg':2,'.jpeg':2};
  let used=0;
  let files;
  try { files=fs.readdirSync(folder,{withFileTypes:true}); } catch { return portraits; }
  files=files.filter(entry=>entry.isFile() && Object.hasOwn(format,path.extname(entry.name).toLowerCase()));
  files.sort((a,b)=>priority[path.extname(a.name).toLowerCase()]-priority[path.extname(b.name).toLowerCase()] ||
    a.name.localeCompare(b.name));
  for (const file of files) {
    const ext=path.extname(file.name), stem=file.name.slice(0,-ext.length), mime=format[ext.toLowerCase()];
    const id=/^id-(\d+)$/i.exec(stem)?.[1];
    const name=category==='teams' ? stem.normalize('NFD') : stem;
    const key=id ? 'id-'+id : name.toLowerCase().replace(/[^a-z0-9]/g,'');
    if (!key || key.length>80 || Object.hasOwn(portraits,key)) continue;
    try {
      const full=path.join(folder,file.name), size=fs.statSync(full).size;
      if (!size || size>2*1024*1024 || used+size>32*1024*1024) continue;
      const bytes=fs.readFileSync(full);
      const valid=mime==='png' ? bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' :
        mime==='jpeg' ? bytes.subarray(0,3).toString('hex')==='ffd8ff' :
        bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP';
      if (!valid) continue;
      portraits[key]='data:image/'+mime+';base64,'+bytes.toString('base64');
      used+=size;
    } catch {}
  }
  return portraits;
}

function findExternalTeamLogo(images,team) {
  const key=value=>String(value ?? '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const file=String(team?.logo || '').replace(/^btier:/,'').replace(/\.[a-z0-9]+$/i,'');
  return images['id-'+String(team?.id ?? '')] || images[key(team?.name)] || images[key(file)] || '';
}

function installExternalTeamLogos(images, lookup) {
  if (typeof crest!=='function' || typeof logoSrc!=='function' || crest.rlcTeamLogos) return;
  images=Object.assign(Object.create(null),images);
  const nativeSrc=logoSrc;
  logoSrc=function(logo,...args) {
    if (typeof logo==='string' && /^data:image\/(?:png|jpeg|webp);base64,/.test(logo)) return logo;
    return lookup(images,{logo}) || nativeSrc.call(this,logo,...args);
  };
  const nativeCrest=crest;
  crest=function(team,...args) {
    const src=team && !team.national && !team.nation && lookup(images,team);
    if (!src) return nativeCrest.call(this,team,...args);
    return nativeCrest.call(this,{...team,logo:src},...args);
  };
  crest.rlcTeamLogos=true;
  if (typeof wCrest==='function') {
    const nativeWorldCrest=wCrest;
    wCrest=function(team,...args) {
      const src=team && lookup(images,team);
      return nativeWorldCrest.call(this,src?{...team,logo:src}:team,...args);
    };
  }
  if (typeof render==='function') render();
}

function installExternalPortraits(images) {
  if (typeof photoOf!=='function' || photoOf.rlcAssets) return;
  images=Object.assign(Object.create(null),images);
  const key=name=>String(name ?? '').toLowerCase().replace(/[^a-z0-9]/g,'');
  const lookup=(name,id,photo)=>images['id-'+String(id ?? '')] || images[key(name)] ||
    images[key(String(photo?.file || '').replace(/\.[^.]+$/,''))];
  const nativePhoto=photoOf;
  let faceName;
  photoOf=function(id,...args) {
    const original=nativePhoto.call(this,id,...args);
    const player=id!=null && !faceName && typeof C==='function' && C()?.players && typeof playerById==='function' ? playerById(id) : null;
    const src=lookup(faceName || player?.name,id,original);
    return src ? {...original,src,x:50,y:50} : original;
  };
  photoOf.rlcAssets=true;
  if (typeof faceHtml==='function') {
    const nativeFace=faceHtml;
    faceHtml=function(name,...args) {
      const previous=faceName;
      faceName=name;
      try { return nativeFace.call(this,name,...args); }
      finally { faceName=previous; }
    };
  }
  if (typeof wFaceHtml==='function') {
    const nativeWorldFace=wFaceHtml;
    wFaceHtml=function(player,...args) {
      const src=lookup(player?.name,player?.id);
      return nativeWorldFace.call(this,src?{...player,face:src,x:50,y:50}:player,...args);
    };
  }
  if (typeof accountFaceHtml==='function') {
    const nativeAccount=accountFaceHtml;
    accountFaceHtml=function(account,classes,...args) {
      const src=account?.kind!=='club' && (lookup(account?.name,account?.id) || lookup(account?.handle));
      if (src) {
        const safe=String(classes || '').replace(/[^\w -]/g,'');
        return '<img class="x-avatar-img '+safe+'" style="object-fit:cover" src="'+src+'" alt="">';
      }
      return nativeAccount.call(this,account,classes,...args);
    };
  }
}
module.exports={initializeExternalAssets,indexExternalPortraits,installExternalPortraits,findExternalTeamLogo,installExternalTeamLogos};

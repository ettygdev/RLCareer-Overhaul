'use strict';

function installHubAudio(tracks=[]) {
  document.addEventListener('click',async e=>{
    if(!e.target.closest?.('[data-rlc-playlist]'))return;
    try{
      const reply=await window.hub.setDayNote({day:'rlc-music-playlist/v1',text:''});
      if(!reply?.ok)throw Error(reply?.error||'Spotify unavailable');
    }catch(error){(window.__rlcHubError||window.alert)(error.message)}
  });
  const catalog=t=>'<section class="doc-platform"><div class="doc-platform-k">Rocket League × Monstercat</div><div class="rlc-music-controls"><p class="doc-intro">'+t('Spotify playback and volume are controlled in Spotify.','Lecture et volume gérés dans Spotify.')+'</p><button type="button" class="btn sm" data-rlc-playlist>'+t('Open playlist','Ouvrir la playlist')+'</button></div></section>';
  if(!tracks.length)window.rlcMusicPanel=t=>catalog(t)+'<section class="doc-platform"><div class="doc-platform-k">'+t('Local music','Musique locale')+'</div><p class="doc-intro">'+t('No local tracks. Add music in assets/music/Rocket League and restart the Hub.','Aucune piste locale. Ajoute tes morceaux dans assets/music/Rocket League puis redémarre le Hub.')+'</p></section>';
  if(tracks.length && typeof window.Audio==='function' && !window.rlcMusicPanel){
    const player=new window.Audio(), key='rlc-menu-music-v2';
    let index=0,enabled=false,volume=6;
    try{
      const data=JSON.parse(localStorage.getItem(key)||'{}');
      enabled=data.userEnabled===true;
      if(Number.isFinite(data.volume))volume=Math.max(0,Math.min(100,data.volume));
      if(Number.isInteger(data.index)&&tracks[data.index])index=data.index;
    }catch{}
    const persist=()=>{try{localStorage.setItem(key,JSON.stringify({userEnabled:enabled,volume,index}))}catch{}};

    let context,gain,source,generation=0;
    async function playGame(track,serial){
      try{
        context??=new AudioContext();
        if(!gain){gain=context.createGain();gain.connect(context.destination)}
        gain.gain.value=volume/100;
        context.resume().catch(()=>{});
        const data=await window.hub.setDayNote({day:'rlc-ost/v1',text:String(track.stream)});
        if(serial!==generation)return;
        if(!data?.byteLength)throw Error('No audio');
        const buffer=await context.decodeAudioData(data.buffer);
        if(serial!==generation)return;
        source=context.createBufferSource();source.buffer=buffer;source.connect(gain);
        source.onended=()=>{if(serial===generation)choose((index+1)%tracks.length)};
        source.start();failures=0;
      }catch(err){
        if(serial===generation && ++failures<Math.min(5,tracks.length))choose((index+1)%tracks.length);
      }
    }
    const sync=()=>{
      if(tracks[index].stream!=null){
        if(!enabled)context?.suspend();
        else if(context)context.resume().catch(()=>{});
        else playGame(tracks[index],generation);
        return;
      }
      if(!enabled){player.pause();return}
      if(player.paused)player.play().catch(()=>{});
    };
    function choose(i){
      generation++;source?.stop();source=null;player.pause();
      index=i;player.volume=volume/100;
      if(tracks[i].stream==null)player.src=tracks[i].url;
      else if(enabled)playGame(tracks[i],generation);
      const picker=document.getElementById('rlc-track');
      if(picker)picker.value=String(index);
      persist();if(tracks[index].stream==null)sync();
    }
    player.addEventListener('ended',()=>choose((index+1)%tracks.length));
    let failures=0;
    player.addEventListener('playing',()=>{failures=0});
    player.addEventListener('error',()=>{if(enabled && ++failures<tracks.length)choose((index+1)%tracks.length)});
    document.addEventListener('pointerdown',sync,{once:true});
    document.addEventListener('keydown',sync,{once:true});
    document.addEventListener('change',e=>{
      if(e.target.id==='rlc-track')choose(Number(e.target.value));
      if(e.target.id==='rlc-music-on'){enabled=e.target.checked;persist();if(enabled&&tracks[index].stream!=null&&!source)choose(index);else sync()}
    });
    document.addEventListener('input',e=>{
      if(e.target.id!=='rlc-music-volume')return;
      volume=Number(e.target.value);player.volume=volume/100;if(gain)gain.gain.value=volume/100;persist();
      e.target.nextElementSibling.textContent=volume+'%';
    });
    choose(index);
    window.rlcMusicPanel=t=>{
      const select=document.createElement('select');select.id='rlc-track';
      select.setAttribute('aria-label',t('Track','Piste'));
      tracks.forEach(({title},i)=>select.add(new Option(title,String(i),i===index,i===index)));
      return catalog(t)+'<section class="doc-platform"><div class="doc-platform-k">'+t('Menu music','Musique des menus')+'</div><div class="rlc-music-controls"><label><input id="rlc-music-on" type="checkbox" '+(enabled?'checked':'')+'> '+t('Play music','Activer la musique')+'</label>'+select.outerHTML+
        '<label>Volume <input type="range" min="0" max="100" id="rlc-music-volume" value="'+volume+'"> <output>'+volume+'%</output></label></div><p class="doc-intro">'+t('Add tracks in assets/music/Rocket League and restart the Hub.','Ajoute tes pistes dans assets/music/Rocket League puis redémarre le Hub.')+'</p></section>';
    };
  }
  const key = 'rlc-hub-audio';
  const options = { enabled:true, volume:25 };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    if (typeof saved.enabled === 'boolean') options.enabled = saved.enabled;
    if (Number.isFinite(saved.volume)) options.volume = Math.min(100, Math.max(0, Math.round(saved.volume)));
  } catch { /* Use defaults if the preference is unreadable. */ }

  const Audio = window.AudioContext || window.webkitAudioContext;
  const sounds = {
    click: [[545, 385, 0, .046, .14]],
    tab: [[390, 510, 0, .07, .15], [595, 650, .043, .075, .11]],
    hover: [[560, 500, 0, .04, .055]],
    notice: [[520, 545, 0, .12, .17], [695, 740, .083, .18, .16]],
  };
  const cooldown = { click:45, tab:85, hover:200, notice:650 };
  const last = {};
  let context, master, resuming;

  function setLevel() {
    if (master) master.gain.setTargetAtTime(options.enabled ? options.volume / 100 : 0, context.currentTime, .008);
  }

  function unlock() {
    if (!Audio || !options.enabled || !options.volume) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = options.volume / 100;
        master.connect(context.destination);
      }
      if (context.state !== 'running' && !resuming) {
        resuming = context.resume().catch(() => {}).finally(() => { resuming = null; });
      }
    } catch { /* Audio availability never blocks Hub input. */ }
    return resuming;
  }

  function play(kind) {
    if (!options.enabled || !options.volume || context?.state !== 'running' || document.hidden) return;
    const now = performance.now();
    if (now - (last[kind] ?? -Infinity) < cooldown[kind]) return;
    last[kind] = now;
    for (const [from, to, delay, duration, level] of sounds[kind]) {
      const start = context.currentTime + delay;
      const end = start + duration;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, end);
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(level, start + .008);
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(start);
      oscillator.stop(end);
    }
  }

  function gestureSound(kind) {
    const pending = unlock();
    if (pending) void pending.then(() => play(kind));
    else play(kind);
  }

  function onSettings(event) {
    const input = event.target;
    if (input.id === 'rlc-hub-audio-enabled') options.enabled = input.checked;
    else if (input.id === 'rlc-hub-audio-volume') {
      options.volume = input.valueAsNumber;
      input.parentElement.querySelector('output').value = options.volume + '%';
    } else return;
    setLevel();
    try { localStorage.setItem(key, JSON.stringify(options)); } catch {}
  }
  document.addEventListener('change', onSettings);
  document.addEventListener('input', event => {
    if (event.target.id === 'rlc-hub-audio-volume') onSettings(event);
  });

  const navigation = '[role="tab"],.ptab,[data-action="tab"],[data-action="office-tab"],[data-action="see-all"],[data-rlc-settings],[data-ranked="mode"],[data-rlc-wiki-tab]';
  const action = 'button,a[href],[role="button"],[role="tab"],[data-action],select,summary';
  const mainControl = '#app :is(.pm-tile,' + navigation + '), #office-root :is(' + action + ')';
  const clickControl = ':is(#app,#office-root,#toast-root) :is(' + action + '), #rlc-hub-audio-test';
  document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const control = event.target.closest(mainControl);
    if (control && !control.matches(':disabled,[aria-disabled="true"]') &&
        !control.contains(event.relatedTarget) && performance.now() - (last.click ?? -Infinity) >= 160 &&
        performance.now() - (last.tab ?? -Infinity) >= 160) play('hover');
  });
  document.addEventListener('click', event => {
    const control = event.target.closest(clickControl);
    if (control?.matches(':disabled,[aria-disabled="true"],select')) return;
    if (control?.id === 'rlc-hub-audio-test') { gestureSound('notice'); return; }
    if (!control || control.closest('#rlc-hub-audio')) { unlock(); return; }
    const isTab = control.matches(navigation);
    gestureSound(isTab ? 'tab' : 'click');
  }, true);

  document.addEventListener('change', event => {
    if (event.target.matches('#office-root select, #app select')) gestureSound('tab');
  }, true);

  const app = document.getElementById('app');
  const toasts = document.getElementById('toast-root');
  let saveId, unread = new Set();
  function syncInbox() {
    const snapshot = typeof S === 'undefined' ? null : S;
    const id = snapshot?.career ? snapshot.saveId ?? snapshot.career : null;
    const next = new Set((snapshot?.career?.inbox || []).filter(mail => mail.unread)
      .map(mail => mail.id ?? JSON.stringify([mail.date, mail.type, mail.title])));
    const received = id !== null && id === saveId && Array.from(next).some(mail => !unread.has(mail));
    saveId = id;
    unread = next;
    return received;
  }
  syncInbox();
  const observer = new MutationObserver(records => {
    const newToast = records.some(record => record.target === toasts &&
      Array.from(record.addedNodes).some(node => node.nodeType === 1 && node.matches('.toast')));
    const received = syncInbox();
    if ((received || newToast) && document.hasFocus()) play('notice');
  });
  if (app) observer.observe(app, { childList:true });
  if (toasts) observer.observe(toasts, { childList:true });

  const style = document.createElement('style');
  style.textContent = `
    #rlc-hub-audio .rlc-audio-options { display:flex; flex-wrap:wrap; align-items:center; gap:10px 20px; margin-top:10px }
    #rlc-hub-audio label { display:inline-flex; flex-wrap:wrap; align-items:center; gap:8px }
    #rlc-hub-audio input { accent-color:var(--accent,var(--teal)) }
    #rlc-hub-audio input[type="range"] { width:clamp(110px,22vw,220px) }
    #rlc-hub-audio output { min-width:4ch; font-variant-numeric:tabular-nums }
  `;
  document.head.append(style);

  return tr => `<section class="doc-platform" id="rlc-hub-audio">
    <div class="doc-platform-k">${tr('Hub sounds','Sons du Hub')}</div>
    <div class="rlc-audio-options">
      <label><input id="rlc-hub-audio-enabled" type="checkbox" ${options.enabled ? 'checked' : ''}>
        ${tr('Enable sounds','Activer les sons')}</label>
      <label>${tr('Volume','Volume')} <input id="rlc-hub-audio-volume" type="range" min="0" max="100" step="1" value="${options.volume}">
        <output for="rlc-hub-audio-volume">${options.volume}%</output></label>
      <button id="rlc-hub-audio-test" type="button" class="btn sm ghost">${tr('Test sound','Tester le son')}</button>
    </div>
  </section>`;
}

module.exports = { installHubAudio };

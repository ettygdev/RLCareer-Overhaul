'use strict';

function installTournamentFormatsUi(initialSize) {
  if (typeof preClubHtml !== 'function' || typeof window.hub?.placeBet !== 'function' ||
      document.getElementById('rlc-tournament-formats')) return;
  const style = document.createElement('style');
  style.id = 'rlc-tournament-formats';
  style.textContent = `
    .pick-left:has(> .rlc-format-picker){position:relative}
    .rlc-format-picker{position:absolute;inset-inline-start:0;bottom:calc(100% + 6px);z-index:1;
      display:flex;align-items:center;gap:5px 8px;flex-wrap:wrap;width:min(560px,80vw)}
    .rlc-format-picker > .rlc-format-note{flex-basis:100%}
    .rlc-format-rank{position:absolute;top:7px;inset-inline-end:9px;font-size:.73em;line-height:1;
      pointer-events:none;white-space:nowrap;max-width:85%;overflow:hidden;text-overflow:ellipsis}
    .rlc-format-tabs{display:flex;flex-wrap:wrap;gap:5px}
    .rlc-format-tabs button{font:inherit;padding:5px 9px;border:1px solid var(--line,#516b83);border-radius:4px;
      color:inherit;background:var(--raise,#263b4e);cursor:pointer}
    .rlc-format-tabs button[aria-pressed=true]{color:#102431;background:#9bd1f1;border-color:#9bd1f1}
    .rlc-format-note{font-size:.85em;line-height:1.35;opacity:.8}
  `;
  document.head.appendChild(style);
  const tr = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const buttons = (action, choices, selected, disabled=false) =>
    '<div class="rlc-format-tabs">' + choices.map(([value,label]) =>
      '<button type="button" data-action="' + action + '" data-value="' + value + '" aria-pressed="' +
      (value === selected) + '"' + (disabled ? ' disabled' : '') + '>' + esc(label) + '</button>').join('') + '</div>';
  let size = initialSize, tier = 'A', half = 0, pending = false;
  const isB = region => String(region?.id || region).endsWith('_b');
  const currentRegions = () => (preRegions || []).map((r,i) => isB(r) === (tier === 'B') ? i : -1).filter(i=>i >= 0);
  const currentClubs = () => preRegionNow()?.clubs || [];
  function alignClub() {
    const available = currentRegions();
    if (available.length && !available.includes(preRegion)) preRegion = available[0];
    const clubs = currentClubs();
    const first = size === 64 && clubs.length > 32 ? half*32 : 0;
    const end = size === 64 && clubs.length > 32 ? Math.min(first+32,clubs.length) : clubs.length;
    if (preClub < first || preClub >= end) preClub = first;
    return [first,end];
  }
  // Keep the club browser preset separate from the first split's entries.
  let fields={}, levels={1:'',2:'',3:''}, legacy=false, cheats=false, submitting=false, replay=null;
  const regions=()=>[...new Set((preRegions||[]).map(r=>r.id.replace(/_b$/,'')).filter(id=>/^[a-z0-9_-]+$/i.test(id)))];
  style.textContent+=`
    .pre-start-screen .rlc-create{grid-column:1/-1;min-width:0;margin:0;padding:12px;border:1px solid var(--rule);border-radius:8px}
    .rlc-create legend{padding:0 7px;font-weight:750;color:var(--text)}
    .rlc-create-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:10px}
    .rlc-create-grid label{display:grid;gap:5px;color:var(--text-dim);min-width:0}
    .rlc-create select{width:100%;min-width:0;background:var(--panel-2);color:var(--text);border:1px solid var(--rule);padding:7px;border-radius:5px;font:inherit}
    .rlc-create small{display:block;color:var(--text-dim);margin-top:8px}
    .rlc-create:has([data-legacy-tier]:checked) .rlc-create-grid{display:none}
    .pre.pre-start-screen:has(.rlc-create){overflow-y:auto;justify-content:safe center}
  `;
  if(typeof preDoorHtml==='function'){
    const door=preDoorHtml;
    preDoorHtml=function(...args){
      fields={};levels={1:'',2:'',3:''};legacy=false;cheats=false;
      return door.apply(this,args);
    };
  }
  function creationSummary(){
    const club=typeof preClubNow==='function'?preClubNow()?.name:'';
    const difficulty=id=>S.difficulties?.find(d=>d.id===id)?.name;
    const base=typeof preDiff==='undefined'?'':difficulty(preDiff);
    const bots=typeof preBots==='undefined'?'':S.botSystems?.find(b=>b.id===preBots)?.name;
    const modes=[1,2,3].map(n=>n+'v'+n+' '+(difficulty(levels[n])||base||tr('General','Générale')));
    const entries=legacy?tr('Tier A / B with promotion','Divisions A / B avec promotions'):
      regions().map(id=>id.toUpperCase()+' '+(fields[id]??size)).join(' · ');
    return [[club,bots].filter(Boolean).join(' · '),modes.join(' · '),entries].filter(Boolean).join('\n');
  }
  if(typeof preStartHtml==='function'){
    const start=preStartHtml;
    preStartHtml=function(...args){
      const html=start.apply(this,args);
      const view=document.createElement('template');
      view.innerHTML=html;
      const button=view.content.querySelector('[data-action="pre-start"]');
      if(!button)return html;
      const option=(id,label,current)=>`<option value="${esc(String(id))}"${id===current?' selected':''}>${esc(label)}</option>`;
      const regional=regions().map(id=>`<label>${id.toUpperCase()}<select data-create-region="${id}">${[16,32,64].map(n=>option(n,String(n),fields[id]??size)).join('')}</select></label>`).join('');
      const modes=[1,2,3].map(n=>`<label>${n}v${n}<select data-create-mode="${n}">${option('',tr('Use general difficulty','Difficulté générale'),levels[n])}${(S.difficulties||[]).map(d=>option(d.id,d.name,levels[n])).join('')}</select></label>`).join('');
      button.insertAdjacentHTML('beforebegin',`
        ${regional?`<fieldset class="rlc-create"><legend>${tr('Regional Open entries','Équipes par Open régional')}</legend>
        ${size===32?`<label><input type="checkbox" data-legacy-tier ${legacy?'checked':''}> ${tr('Keep Tier A / B and promotion','Conserver les divisions A / B et les promotions')}</label>`:''}
        <div class="rlc-create-grid">${regional}</div>
        <small>${tr('From split 1 · 16 direct · 32 Swiss · 64 Play-In + Swiss','Dès le split 1 · 16 accès direct · 32 Swiss · 64 Play-In + Swiss')}</small></fieldset>`:''}
        <fieldset class="rlc-create"><legend>${tr('Bot difficulty by mode','Difficulté des bots par mode')}</legend>
        <div class="rlc-create-grid">${modes}</div></fieldset>
        <fieldset class="rlc-create"><legend>${tr('Career summary','Récapitulatif de carrière')}</legend>
        <label><input type="checkbox" data-enable-cheats ${cheats?'checked':''}> ${tr('Enable cheats for this save (Settings → Career & matches)','Activer les cheats pour cette sauvegarde (Paramètres → Carrière et matchs)')}</label>
        <div data-create-summary style="white-space:pre-line;line-height:1.6">${esc(creationSummary())}</div></fieldset>`);
      return view.innerHTML;
    };
    document.addEventListener('change',e=>{
      const el=e.target;
      if(el.dataset.createRegion)fields[el.dataset.createRegion]=Number(el.value);
      if(el.dataset.createMode)levels[el.dataset.createMode]=el.value;
      if(el.hasAttribute('data-enable-cheats'))cheats=el.checked;
      if(el.hasAttribute('data-legacy-tier'))legacy=el.checked;
      const summary=document.querySelector('[data-create-summary]');
      if(summary)summary.textContent=creationSummary();
    },true);
    // Wait for the main process before letting the Hub and Play as Pro
    // receive their normal start click. A rejected setup cannot launch a save.
    window.addEventListener('click',async e=>{
      const b=e.target.closest?.('[data-action="pre-start"]');
      if(!b || b===replay || b.disabled)return;
      if(typeof preMissing==='function' && preMissing().length)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(submitting)return;
      submitting=true;
      const ids=regions();
      const sizes=!ids.length||legacy?null:Object.fromEntries(ids.map(id=>[id,fields[id]??size]));
      try{
        const result=await window.hub.placeBet({kind:'rlc-creation/v1',sizes,...(cheats?{cheats:true}:{}),difficulty:{...levels}});
        if(!result?.ok)throw Error('creation');
        if(!b.isConnected)return;
        replay=b;
        b.click();
      }catch{
        showToast(tr('Could not apply career settings.','Impossible d’appliquer les réglages de carrière.'),'error');
      }finally{replay=null;submitting=false;}
    },true);
  }
  const previousClub = preClubHtml;
  preClubHtml = function (...args) {
    alignClub();
    const club = preClubNow();
    const modes = buttons('rlc-competition-size',[[16,'16 clubs'],[32,'32 clubs'],[64,'64 clubs']],size,pending);
    const tiers = (preRegions || []).some(isB)
      ? buttons('rlc-competition-tier',[['A','Tier A'],['B','Tier B']],tier,pending) : '';
    const halves = size === 64 && currentClubs().length > 32
      ? buttons('rlc-competition-half',[[0,'1–32'],[1,'33–64']],half,pending) : '';
    const labels = {
      16:tr('Classic regional format','Format régional classique'),
      32:tr('Tier A Swiss · Tier B Cups and promotion','Swiss Tier A · Coupes et promotion Tier B'),
      64:tr('Unified region · Play-In and Swiss','Région unifiée · Play-In et Swiss')
    };
    let html = previousClub.apply(this,args).replace('<div class="pick-left">',
      '<div class="pick-left"><div class="rlc-format-picker">' + modes + tiers + halves +
      '<small class="rlc-format-note">' + esc(labels[size]) + '</small></div>');
    if (club?.orgless) html = html.replace(/(<div class="pick-mid"[^>]*>)/,
      '$1<p class="rlc-format-note">' + esc(tr('An independent roster. Reach the Open Top 32 twice to unlock organisation offers.',
        'Un roster indépendant. Atteins deux fois le Top 32 d’un Open pour recevoir des offres de structures.')) + '</p>');
    if (!club?.u64Rank) return html;
    return html.replace(/<div class="pick-club"[^>]*>/,opening =>
      opening + '<small class="rlc-format-rank">#' + club.u64Rank +
      (club.orgless ? ' · ' + tr('Unaffiliated','Sans structure') : '') + '</small>');
  };

  document.addEventListener('click',async event=>{
    const control = event.target.closest?.('[data-action]');
    if (!control) return;
    const {action,value,step} = control.dataset;
    const pickerNav = preStep==='club' && (action==='pre-region' || action==='pre-club') &&
      ((preRegions || []).some(isB) || size===64 || pending);
    if (!action?.startsWith('rlc-competition-') && !pickerNav) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (pending) return;
    if (action==='rlc-competition-size' && Number(value)!==size) {
      const region = String(preRegionNow()?.id || '').replace(/_b$/,'');
      pending = true;
      render();
      try {
        const response = await window.hub.placeBet({kind:'rlc-tournament-format/v1',size:Number(value)});
        if (!response?.ok) throw new Error('Tournament format unavailable.');
        size = Number(value);
        fields={};legacy=false;
        tier = 'A';
        half = preRegion = preClub = 0;
        preRegions = null;
        await loadPreClubs();
        preRegion = (preRegions || []).findIndex(entry=>entry.id===region);
        if (preRegion < 0) preRegion = 0;
      } catch {
        showToast(tr('Could not load the competition format.','Impossible de charger le format.'),'error');
      } finally { pending = false; }
    } else if (action==='rlc-competition-tier') {
      const region = String(preRegionNow()?.id || '').replace(/_b$/,'');
      tier = value;
      const indices = currentRegions();
      preRegion = indices.find(i=>preRegions[i].id.replace(/_b$/,'')===region) ?? indices[0] ?? 0;
      preClub = 0;
    } else if (action==='rlc-competition-half') {
      half = Number(value);
      preClub = half*32;
    } else if (action==='pre-region') {
      const indices = currentRegions();
      if (indices.length) preRegion = indices[(indices.indexOf(preRegion)+indices.length+(Number(step) || 1))%indices.length];
      preClub = half*32;
    } else if (action==='pre-club') {
      const [start,end] = alignClub(), count=end-start;
      if (count) preClub = start+(preClub-start+count+(Number(step) || 1))%count;
    }
    render();
  },true);
}

module.exports = { installTournamentFormatsUi };

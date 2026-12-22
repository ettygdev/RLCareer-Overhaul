'use strict';
function installModifierSettings(){
  if(window.rlcModifierPanel)return;
  const t=(en,fr)=>/^fr/i.test(document.documentElement.lang)?fr:en;
  const style=document.createElement('style');
  style.textContent=`
html[data-rlc-layout] .overlay .modal.bc-modal {--bc-bg:var(--rlc-low);--bc-panel:var(--panel);--bc-line:var(--rule);--bc-text:var(--text);--bc-dim:var(--text-dim);--bc-acc:var(--accent);--bc-soft:color-mix(in srgb,var(--accent) 12%,transparent);border-top-color:var(--accent)}
    .rlc-mod-options .card-b {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:10px 24px}
    .rlc-mod-options .card-b>label,.rlc-mod-options .card-b>button {display:flex;align-items:center;text-align:left;justify-content:space-between;gap:14px;padding:12px 0;border:none;border-bottom:1px solid var(--rule);background:none;color:var(--text);font:inherit;cursor:pointer}
    .rlc-mod-options small {display:block;color:var(--text-dim);margin-top:5px;font-weight:400}
    .rlc-mod-options input {accent-color:var(--accent);width:18px;height:18px;flex:none}
    .rlc-mod-options button b {color:var(--accent)}
    .rlc-mod-options button:hover strong {color:var(--accent)}
    .rlc-mod-options select {background:var(--rlc-low);color:var(--text);padding:8px;border:1px solid var(--rule)}
    html[data-rlc-layout] :is(.ux-cs,.ux-club-page,.bc-main,.or-panel,.ux-ddl,.ux-club-box,.bc-head,.bc-panel,.bc-card,.or-card,.org-card,.ct-card,.ux-sec) {--plate:var(--panel-2);--plate-ink:var(--text);--bc-lime:var(--accent);--bc-teal:var(--accent);border-color:var(--rule);font-family:inherit;color:var(--text)}
    html[data-rlc-layout] :is(.ux-cs,.bc-card,.or-card,.ct-card,.or-panel,.ux-ddl){background:var(--panel)}
    html[data-rlc-layout] :is(.ux-cs,.or-panel,.bc-card,.ct-card) :is(input:not([type=checkbox]),select,textarea){background:var(--rlc-low);color:var(--text);border-color:var(--rule)}
    html[data-rlc-layout] :is(.ux-cs,.bc-head,.or-panel,.ct-card) :is(h2,h3,h4){color:var(--accent);letter-spacing:.025em}
  `;
  document.head.append(style);
  window.rlcModifierPanel=()=>{
    const s=S?.career;
    const desc=(name,detail)=>'<span><strong>'+name+'</strong><small>'+detail+'</small></span>';
    const option=(id,on,name,detail)=>'<label>'+desc(name,detail)+'<input type="checkbox" data-rlc-mod-option="'+id+'" '+(on?'checked':'')+'></label>';
    const local=(id,on,name,detail)=>'<button type="button" data-action="'+id+'" aria-pressed="'+on+'">'+desc(name,detail)+'<b>'+(on?t('On','Oui'):t('Off','Non'))+'</b></button>';
    const card=(title,rows)=>'<section class="doc-card rlc-mod-options"><div class="card-h">'+title+'</div><div class="card-b">'+rows+'</div></section>';
    return card(t('Presentation','Présentation'),
      local('ux-animations',localStorage.getItem('btier-recap-still')!=='1',t('Animations','Animations'),t('Ceremonies and season reviews','Cérémonies et bilans de saison'))+
      local('ux-fastsim',localStorage.getItem('uxFastSim')==='1',t('Fast simulation','Simulation rapide'),t('Simulate the full series at once','Simuler toute la série en une fois')))+
      (s?card(t('Career options','Options de carrière'),
      (s.u64?option('market',s.u64.market!==false,t('Organisation market','Marché des structures'),t('Allow changes of ownership','Autoriser les changements de propriétaire')):'')+
      (s.mode!=='player'?option('deals',!s.uxDeals?.off,t('Sponsor contracts','Contrats de sponsoring'),t('Receive new proposals','Recevoir des propositions')):'')+
      option('betting',!s.uxOff?.betting,t('Betting','Paris'),t('Allow new wagers','Autoriser les nouveaux paris'))+
      option('compact',s.rlcCompactHistory,t('Compact archives','Alléger les archives'),t('Permanently remove other clubs’ per-game details beyond two seasons on advance.','À l’avancement, supprime définitivement le détail par manche des autres clubs au-delà de deux saisons.'))+
      (s.late?.unlocked?'<label>'+desc(t('Hosting difficulty','Difficulté des événements'),t('Locked after selection','Choix définitif'))+'<select data-rlc-mod-option="mode" '+(s.late.modeChosen?'disabled':'')+'><option value="" disabled '+(!s.late.modeChosen?'selected':'')+'>'+t('Choose','Choisir')+'</option>'+['relaxed','standard','ruthless'].map((m,i)=>'<option value="'+m+'" '+(s.late.modeChosen&&s.late.mode===m?'selected':'')+'>'+t(['Relaxed','Standard','Ruthless'][i],['Détente','Standard','Impitoyable'][i])+'</option>').join('')+'</select></label>':'')):'');
  };
  document.addEventListener('change',async e=>{
    const el=e.target,id=el.dataset?.rlcModOption;
    if(!id)return;
    const save=S.saveId,value=el.type==='checkbox'?el.checked:el.value;
    if(id==='compact' && value && !confirm(t('Remove old per-game details permanently when advancing?','Supprimer définitivement les anciens détails par manche lors de l’avancement ?'))){el.checked=false;return}
    el.disabled=true;
    try{
      const result=await window.hub.setDayNote({day:'rlc-modifier-settings/v1',text:JSON.stringify({id,value})});
      if(S.saveId!==save)return;
      if(!result?.ok)throw Error(result?.error||t('Could not save setting','Réglage non enregistré'));
      S={...S,...result};
    }catch(error){alert(error.message)}
    finally{if(S.saveId===save)render()}
  });
}
module.exports={installModifierSettings};

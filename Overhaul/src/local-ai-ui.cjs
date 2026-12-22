'use strict';
async function installLocalAIUi(){
  if(window.rlcLocalAiPanel || !window.hub?.setDayNote)return;
  const call=(op,args={})=>window.hub.setDayNote({day:'rlc-local-ai/v1',text:JSON.stringify({op,...args})});
  let state=await call('status').catch(()=>null);
  if(!state||typeof state.installed!=='boolean'){
    try{state=await call('status')}catch{}
    if(!state||typeof state.installed!=='boolean')return;
  }
  let tier=state.tier||'light';
  const levels={light:'Light · Qwen3 0.6B · 640 MB',balanced:'Balanced · Qwen3 1.7B · 1.83 GB',high:'High · Qwen3 4B · 2.50 GB'};
  const key='rlc-y-toxicity';
  let language=typeof S!=='undefined'&&S?.lang?.startsWith('fr')?'fr':'en';
  try{const saved=localStorage.getItem('rlc-y-language');if(['fr','en'].includes(saved))language=saved}catch{}
  window.rlcDmLanguage=()=>language;
  let tone='high';
  try{const saved=localStorage.getItem(key);if(['low','normal','high'].includes(saved))tone=saved}catch{}
  window.rlcDmTone=()=>tone;
  document.addEventListener('change',event=>{
    if(event.target.id==='rlc-y-language'&&['en','fr'].includes(event.target.value)){
      language=event.target.value;
      try{localStorage.setItem('rlc-y-language',language)}catch{}
      return;
    }
    if(event.target.id==='rlc-ai-tier'){tier=event.target.value;refresh();return}
    if(event.target.id!=='rlc-y-toxicity'||!['low','normal','high'].includes(event.target.value))return;
    tone=event.target.value;
    try{localStorage.setItem(key,tone)}catch{}
  });
  let translate,waiting=false;
  window.rlcLocalAiPanel=tr=>{
    translate=tr;
    const button=(op,label,primary=false)=>'<button type="button" class="btn sm '+(primary?'primary':'ghost')+'" data-ai-op="'+op+'">'+label+'</button>';
    const controls=waiting||state.busy ?
      '<progress max="100" value="'+(state.progress||0)+'"></progress> '+(state.progress||0)+'% '+button('cancel',tr('Cancel','Annuler')) :
      state.installed&&tier!==state.tier?button('install',tr('Replace and enable','Remplacer et activer'),true):
      state.installed ? button(state.enabled?'off':'on',state.enabled?tr('Disable','Désactiver'):tr('Enable','Activer'),true)+
        button('repair',tr('Repair download','Réparer le téléchargement'))+button('remove',tr('Uninstall','Désinstaller')) : button('install',tr('Install and enable','Installer et activer'),true);
    const status=waiting||state.busy?tr('Installing','Installation en cours'):!state.installed?tr('Not installed','Non installé'):
      state.enabled?tr('Enabled','Activé'):tr('Disabled','Désactivé');
    const problem=state.problem==='timeout'?tr('Model timed out. Try a smaller model.','Délai dépassé. Essaie un modèle plus léger.'):state.problem==='runtime'?tr('The CPU test failed. Standard replies remain available.','Échec du test CPU. Les réponses classiques restent disponibles.'):
      state.problem?tr('Check your connection and free space, then retry.','Vérifie ta connexion et ton espace disponible, puis réessaie.'):'';
    const info={
      light:tr('Fast replies · lower CPU load','Réponses rapides · CPU peu sollicité'),
      balanced:tr('Balance speed and nuance','Compromis entre vitesse et nuances'),
      high:tr('More nuance · slower on modest CPUs','Plus de nuances · plus lent sur les petits CPU')
    };
    const select=(id,label,options,selected,disabled=false)=>
      `<label><strong>${label}</strong><select id="${id}" ${disabled?'disabled':''}>${Object.entries(options).map(([v,name])=>
        '<option value="'+v+'" '+(v===selected?'selected':'')+'>'+name+'</option>').join('')}</select></label>`;
    return `<section class="doc-card" id="rlc-local-ai">
      <style>
      #rlc-local-ai .ai-block{display:grid;gap:14px;padding:18px;border-bottom:1px solid var(--rule)}
      #rlc-local-ai label,#rlc-local-ai .ai-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
      #rlc-local-ai select{max-width:100%;padding:8px;border-radius:8px}
      #rlc-local-ai small{color:var(--text-dim);line-height:1.55;font-size:13px}
      #rlc-local-ai .ai-chip{color:var(--accent);border:1px solid currentColor;border-radius:20px;padding:4px 10px;font-size:12px}
      </style>
      <div class="ai-block"><div class="ai-row"><strong>${tr('Local AI · Y','IA locale · Y')}</strong>
      <span class="ai-chip" role="status">${status} ${state.installed?levels[state.tier||'light'].split(' · ')[0]:''}</span></div>
      <small>${tr('Private replies run offline on your CPU. One model for all saves.','Les réponses privées sont générées hors ligne sur ton CPU. Un modèle pour toutes les sauvegardes.')}</small>
      ${select('rlc-ai-tier',tr('Model','Modèle'),levels,tier,waiting||state.busy)}
      <small>${info[tier]} · ${tr('Free space required','Espace libre requis')} ${({light:'750 MB',balanced:'2 GB',high:'2.7 GB'})[tier]}</small>
      <div class="ai-row">${controls}</div>
      ${problem?'<div role="alert">'+problem+'</div>':''}
      <small>${tr('Replacing or removing a model keeps your chats.','Remplacer ou désinstaller le modèle conserve tes discussions.')}</small></div>
      <div class="ai-block"><strong>Y · ${tr('Conversations','Conversations')}</strong>
      ${select('rlc-y-language',tr('Reply language','Langue des réponses'),{en:'English',fr:'Français'},language)}
      ${select('rlc-y-toxicity',tr('Language in arguments','Ton des disputes'),{low:tr('Mild','Modéré'),normal:'Standard',high:tr('Explicit','Explicite')},tone)}
      <small>${tr('Explicit allows strong insults. Trust penalties remain unchanged, even with AI off.','Le mode explicite autorise les insultes fortes. Les pénalités de confiance restent identiques, même sans IA.')}</small></div></section>`;
  };
  function refresh(){const panel=document.getElementById('rlc-local-ai');if(panel)panel.outerHTML=window.rlcLocalAiPanel(translate)}
  document.addEventListener('click',async event=>{
    const op=event.target.closest?.('#rlc-local-ai [data-ai-op]')?.dataset.aiOp;
    if(!op)return;
    if(op==='cancel'){await call(op).catch(()=>{});return}
    if(waiting)return;
    event.target.closest('[data-ai-op]').disabled=true;
    let timer;
    if(op==='install'||op==='repair'){
      waiting=true;refresh();
      timer=setInterval(async()=>{try{const next=await call('status');if(waiting&&next.busy){state=next;refresh()}}catch{}},700);
    }
    try{state=await call(op==='repair'?'install':op,{tier,repair:op==='repair'})}catch{state.problem='disk'}finally{clearInterval(timer);waiting=false;refresh()}
  });
  // Resume polling after a renderer reload during a model download.
  if(state.busy){
    const poll=async()=>{
      if(waiting)return;
      try{
        const next=await call('status');
        if(!waiting&&typeof next?.installed==='boolean'){state=next;if(!state.busy)tier=state.tier;refresh()}
      }catch{}
      if(!waiting&&state.busy)setTimeout(poll,1200);
    };
    setTimeout(poll,1000);
  }
  window.rlcRewriteDm=async args=>{
    if(!state.enabled||state.busy||waiting)return;
    if(S?.career?.pendingMatch!=null||S?.drills?.running)return;
    const result=await call('reply',args);
    if(result?.problem){
      if(['timeout','runtime'].includes(result.problem)){state.problem=result.problem;refresh()}
      throw Error(result.problem);
    }
    if(result?.text&&state.problem){state.problem='';refresh()}
    return result?.text;
  };
  window.rlcSleepDm=()=>call('sleep').catch(()=>{});
  window.rlcAiEnabled=()=>state.enabled&&!state.busy&&!waiting;
}
module.exports={installLocalAIUi};

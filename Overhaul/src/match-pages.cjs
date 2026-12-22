'use strict';

function installMatchPages() {
  if(typeof BIG_LISTS!=='object'||document.getElementById('rlc-match-pages')) return;
  const t=(en,fr)=>/^fr\b/i.test(document.documentElement.lang)?fr:en;
  const safe=v=>esc(String(v??''));
  const season=()=>t('Season','Saison')+' '+safe(C().season);
  function next() {
    const f=nextFixture();
    if(!f) return '<div class="mp43-empty"><small>'+season()+'</small><h2>'+t('No match scheduled','Aucun match programmé')+'</h2><p>'+
      t('Your next opponent will appear here when the draw is confirmed.','Le prochain adversaire apparaîtra ici après le tirage.')+'</p></div>';
    const competition=typeof compOf==='function'?compOf(f):null;
    const me=typeof sideOf==='function'?sideOf(f):C().userTeamId;
    const a=me===f.awayId?f.awayId:f.homeId,b=a===f.homeId?f.awayId:f.homeId;
    const games=(C().fixtures||[]).filter(g=>g.played&&!g.rlcRanked).sort((x,y)=>String(y.date).localeCompare(String(x.date)));
    const score=(g,id)=>g.homeId===id?(g.homeWins??g.homeGoals):(g.awayWins??g.awayGoals);
    function side(id) {
      const team=id==null?null:teamById(id);
      const recent=team?games.filter(g=>g.homeId===id||g.awayId===id).slice(0,5):[];
      return '<section>'+ (team?crest(team,'big'):'<strong>?</strong>')+'<h2>'+safe(team?.name||t('To be decided','À déterminer'))+
        '</h2><div class="mp43-form">'+(recent.map(g=>{
          const other=id===g.homeId?g.awayId:g.homeId;
          const win=score(g,id)>score(g,other);
          return '<span class="'+(win?'win':'loss')+'" title="'+safe(fmtDate(g.date)+' · '+(teamById(other)?.name||'')+' '+score(g,id)+'–'+score(g,other))+'">'+(win?t('W','V'):t('L','D'))+'</span>';
        }).join('')||'—')+'</div></section>';
    }
    const meetings=games.filter(g=>a!=null&&b!=null&&((g.homeId===a&&g.awayId===b)||(g.homeId===b&&g.awayId===a))).slice(0,5);
    return '<div class="mp43-duel"><header><small>'+season()+' · '+safe(fmtDate(f.date))+'</small><h2>'+
      safe(competition?.name||t('Next match','Prochain match'))+'</h2><p>'+[f.stage,f.bestOf?'BO'+f.bestOf:''].filter(Boolean).map(safe).join(' · ')+'</p></header>'+
      '<div class="mp43-pair">'+side(a)+'<b>VS</b>'+side(b)+'</div><p>'+t('Recent form · Most recent first','Forme récente · Du plus récent au plus ancien')+'</p></div>'+
      '<section class="mp43-meets"><h3>'+t('Head to head','Confrontations directes')+'</h3>'+
      (meetings.map(g=>'<div><time>'+safe(fmtDate(g.date))+'</time><span>'+safe(teamById(a)?.name)+'</span><b>'+safe(score(g,a))+' – '+safe(score(g,b))+'</b><span>'+safe(teamById(b)?.name)+'</span></div>').join('')||
      '<p>'+t('No previous meeting recorded this season.','Aucune confrontation enregistrée cette saison.')+'</p>')+'</section>';
  }
  for(const key of ['nextmatch','honours','story','rlc-career-story']) {
    const page=BIG_LISTS[key];
    if(!page?.render) continue;
    const render=page.render;
    page.render=function(...args) {
      const kind=key==='rlc-career-story'?'story':key;
      const title={honours:t('Honours','Palmarès'),story:t('Career story','Parcours de carrière')};
      let content;
      if(kind==='nextmatch') {
        try { content=next(); }
        catch(error) { console.warn('Match preview',error); content=render.apply(this,args); }
      } else content=render.apply(this,args);
      return '<div class="mp43 mp43-'+kind+'">'+(title[kind]?'<header class="mp43-title"><small>RLCS &nbsp; / &nbsp; '+season()+'</small><h2>'+title[kind]+'</h2></header>':'')+content+'</div>';
    };
  }
  if(typeof trainingTileHtml==='function') {
    const original=trainingTileHtml;
    trainingTileHtml=Object.assign(function(...args){
      const template=document.createElement('template');
      template.innerHTML=original.apply(this,args);
      for(const tile of template.content.querySelectorAll('[data-key="training"]')) {
        tile.classList.add('mp43-training');
        const icon=tile.querySelector('.tile-icon');
        if(icon) icon.innerHTML=(typeof FT!=='undefined' && FT?.cone) ||
          '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M13 3h6l2 7H11zm-3 10h12l3 10H7zM3 25h26v4H3z"/></svg>';
        const desc=tile.querySelector('.tile-desc');
        if(desc&&!desc.children.length) {
          const parts=desc.textContent.split(/\s+·\s+/);
          desc.innerHTML=parts.map(part=>'<span>'+safe(part)+'</span>').join('');
        }
      }
      return template.innerHTML;
    },original);
  }
  const style=document.createElement('style');
  style.id='rlc-match-pages';
  style.textContent=`

    html[data-rlc-layout] :is(.tile.mp43-training[data-key="training"],.grid-home .rlc-library) {
      display:flex;align-items:center;gap:18px;padding:16px 20px;min-height:108px;height:auto;
      border:1px solid var(--rule);border-radius:8px;background:var(--panel);text-align:left;
      color:var(--text);box-shadow:none
    }
    html[data-rlc-layout] :is(.tile.mp43-training[data-key="training"],.grid-home .rlc-library):is(:hover,:focus-visible) {
      background:var(--panel-2);border-color:var(--accent)
    }
    html[data-rlc-layout] :is(.tile.mp43-training .tile-icon,.grid-home .rlc-library>svg) {
      position:static;order:-1;flex:none;width:32px;height:32px;margin:0;color:var(--text);background:none
    }
    .mp43-training svg {width:100%;height:100%}
    html[data-rlc-layout] .mp43-training .tile-text {flex:1;min-width:0}
    html[data-rlc-layout] :is(.tile.mp43-training .tile-title,.tile.mp43-training .rlc-home-panel-title,.grid-home .rlc-library strong) {
      display:block;font:inherit;color:var(--text);font-size:clamp(18px,1.25vw,22px);font-weight:750;line-height:1.2;text-transform:none;letter-spacing:normal
    }
    html[data-rlc-layout] .tile.mp43-training .rlc-home-panel-title::after {content:none}
    html[data-rlc-layout] .tile.mp43-training .tile-desc {
      display:flex;flex-wrap:wrap;gap:5px 14px;white-space:normal;font-size:var(--f-small);line-height:1.3;color:var(--text-dim);margin-top:7px
    }
    .mp43-training .tile-desc span:first-child {flex-basis:100%;color:var(--accent);font-size:var(--f-body);font-weight:650}
    @media(max-width:1000px){
      html[data-rlc-layout] :is(.tile.mp43-training[data-key="training"],.grid-home .rlc-library){gap:10px;padding:12px}
    }
    .mp43 {max-width:1160px;margin:auto;padding:6px 6px 28px;color:var(--text);min-width:0;--mp-line:var(--rule);--mp-card:var(--panel)}
    .mp43 :is(.mp43-duel,.mp43-empty) {padding:24px;background:var(--mp-card);border:1px solid var(--rule);border-radius:9px;margin-bottom:16px}
    .mp43 .mp43-title {display:flex;align-items:center;gap:18px;margin:6px 0 16px}
    .mp43 .mp43-title h2 {order:-1;flex:1;margin:0}
    .mp43 :is(.mp43-title,.mp43-duel,.mp43-empty) small {font-weight:800;font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;color:var(--accent)}
    .mp43 :is(.mp43-duel,.mp43-empty) h2 {margin:6px 0 0;font-weight:800;font-style:italic;font-size:clamp(24px,2.1vw,34px);line-height:1.15;text-transform:uppercase}
    .mp43 .mp43-duel {text-align:center;padding:22px}
    .mp43-duel header {border-bottom:1px solid var(--rule);padding-bottom:10px}
    .mp43-duel p,.mp43-meets p {color:var(--text-dim);margin:8px 0}
    .mp43-pair {display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:18px;margin:26px 0 18px}
    .mp43-pair section {display:grid;justify-items:center;gap:14px;min-width:0}
    .mp43-pair .crest {width:clamp(72px,9vw,128px);height:clamp(72px,9vw,128px);filter:drop-shadow(0 8px 12px #080f1855)}
    .mp43-pair .crest img {width:100%;height:100%;object-fit:contain}
    .mp43 .mp43-pair h2 {font-size:clamp(18px,1.8vw,26px);overflow-wrap:anywhere}
    .mp43-pair>b {font-style:italic;font-weight:900;font-size:42px;color:var(--accent)}
    .mp43-form {display:flex;gap:5px;flex-wrap:wrap;justify-content:center}
    .mp43-form span {padding:5px 8px;border-radius:5px;font-weight:800}
    .mp43-form .win {color:var(--rlc-green);background:#19453f}
    .mp43-form .loss {color:var(--rlc-red);background:#543341}
    .mp43-meets>div {display:grid;grid-template-columns:18% 1fr auto 1fr;gap:14px;padding:12px;border-top:1px solid var(--mp-line);align-items:center}
    .mp43-meets span:first-of-type {text-align:right}
    .mp43-meets b {color:var(--accent);font-size:19px}
    .mp43 :is(.mp43-meets,.mx-card,.rlc-honours-board>section,.rlc-story section,.rlc-story details,.rlc-match-stats,.stats-group) {background:var(--mp-card);border:1px solid var(--mp-line);border-radius:9px;padding:20px;min-width:0}
    .mp43 :is(h3,.mx-h,.stats-head,.history-section-title) {color:var(--accent);font-style:normal;font-weight:700;font-size:20px;letter-spacing:.01em;margin:0 0 14px}
    .mp43 :is(.rlc-honours-totals,.mx-chips,.statchips,.rlc-story dl) {display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px}
    .mp43 :is(.rlc-honours-totals div,.mx-chip,.chip,.rlc-story dl>div) {padding:12px;background:var(--rlc-low);border-radius:8px;text-align:left;border:0}
    .mp43 :is(.rlc-honours-totals dd,.mx-chip .v,.chip .v,.rlc-story dd) {color:var(--accent);font-weight:750;font-size:25px;margin:4px 0 0}
    .mp43 :is(.rlc-honours-list,.rlc-story) {display:grid;gap:12px;padding:0;list-style:none}
    .mp43 :is(.rlc-honours-list li,.mx-hon,.honour-row) {padding:13px 15px;border-radius:7px;background:var(--panel-2);border-left:3px solid var(--rlc-gold);line-height:1.45}
    .mp43 .rlc-honours-list li[data-own-club] {background:var(--rlc-hover);border-color:var(--accent)}
    .mp43 .rlc-match-stats {background:none;border:0;border-top:1px solid var(--rule);border-radius:0;padding:20px 0}
    .mp43 .rlc-match-stats-controls {gap:12px;margin:12px 0 16px}
    .mp43 .rlc-match-stats-controls :is(select,input:not([type=checkbox])) {background:var(--rlc-low);min-height:36px;border:1px solid var(--rule);border-radius:4px}
    .mp43 .rlc-match-stats-scroll {max-height:56vh;scrollbar-width:thin}
    .mp43 .rlc-match-stats table {border-collapse:separate;border-spacing:0;font-size:15px}
    .mp43 .rlc-match-stats :is(th,td) {padding:10px 12px}
    .mp43 .rlc-match-stats thead th {position:sticky;top:0;z-index:1}
    .mp43 .rlc-match-stats thead th button {padding:0;text-transform:uppercase;letter-spacing:.07em;font-size:13px;font-weight:700}
    .mp43 .rlc-match-stats thead th[aria-sort] button {color:var(--accent)}
    .mp43 .rlc-match-stats tbody tr:hover {background:var(--rlc-hover)}
    .mp43 .rlc-match-stats tbody tr[data-you] {background:var(--rlc-hover);box-shadow:inset 3px 0 var(--accent)}
    .mp43 .rlc-match-stats details {margin-top:12px;font-size:14px;color:var(--text-dim)}
    .mp43 .rlc-match-stats details summary {cursor:pointer;width:fit-content}
    .mp43 .rlc-match-stats details summary:hover {color:var(--accent)}
    .mp43 .rlc-match-stats th button {color:inherit}
    .mp43 .rlc-match-stats tbody tr:nth-child(even) {background:var(--panel-2)}
    .mp43-highlights {display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px}
    .mp43-highlights strong {color:var(--text);padding:3px 14px 3px 0;border-right:1px solid var(--rule);color:var(--accent)}
    .mp43 .rlc-story summary small {float:right;font-size:14px;line-height:26px;font-weight:500}
    .mp43 .rlc-story details[open] summary {padding-bottom:12px;border-bottom:1px solid var(--rule)}
    .mp43 .rlc-story details[open] summary::marker {color:var(--accent)}
    .mp43 .rlc-story {margin:0 auto}
    .mp43 .rlc-story details {margin-left:0;border-left:3px solid #5b86a8}
    .mp43 .rlc-story details[open] {border-left-color:var(--accent);background:var(--mp-card)}
    .mp43 .rlc-story summary {font-size:20px;margin:0;color:var(--text)}
    .mp43 .rlc-story-clubs {margin:15px 0}
    .mp43 .rlc-story-club {background:var(--rlc-low);padding:7px 12px;border-radius:4px;gap:9px}
    .mp43 .rlc-story details p {color:var(--rlc-gold);font-weight:700}
    /* The Hub repaints .ow-screen directly on filter changes. Keep its flex chain intact. */
    .office-window.ow-history .ow-screen {min-height:0;overflow:auto}
    .ow-history .history-page {height:100%;min-height:0;display:flex;flex-direction:column;max-width:none;gap:12px}
    .ow-history .history-body {flex:1 1 auto;min-height:min(160px,30vh);overflow:auto}
    .mp43 .mp43-title,.ow-history .history-header {padding:0 0 14px;border-bottom:1px solid var(--rule)}
    html[data-rlc-layout] :is(.mp43-title,.ow-history .history-header) h2 {font-size:clamp(24px,2vw,32px);font-weight:750;line-height:1.15;font-style:normal;letter-spacing:.01em;color:var(--text);text-transform:none}
    :is(.mp43 .rlc-match-stats,.ow-history .history-body) thead th {background:var(--rlc-low);color:var(--text-dim);border-bottom:1px solid var(--rule)}
    :is(.mp43 .rlc-match-stats,.ow-history .history-body) tbody th {background:transparent;color:inherit;font-weight:650}
    @media(max-height:600px){.ow-history .history-page {height:auto}.ow-history .history-body {flex:none}}
    .ow-history .history-filters {display:flex;flex-wrap:wrap;gap:12px;padding:8px 0}
    .ow-history .history-filter select {background:var(--rlc-low);border:1px solid var(--rule);color:var(--text);padding:8px 12px;border-radius:7px}
    .ow-history .history-page .tabstrip-tab.on {color:#a6dcff;border:0;box-shadow:inset 0 -3px var(--accent);background:var(--rlc-hover)}
    .ow-history :is(.history-group,.history-match,.history-event-head) {background:var(--panel-2);border:1px solid var(--rule);border-radius:4px;padding:14px;margin:8px 0}
    .ow-history .history-match[open] {border-color:var(--accent)}
    .ow-history .history-match summary {cursor:pointer;font-size:16px}
    .ow-history .history-body {padding:14px 0;scrollbar-width:thin;scrollbar-color:#567a9b var(--rlc-low)}
    .ow-history .history-body table {border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
    .ow-history .history-body :is(td,th) {padding:9px 12px;border-bottom:1px solid var(--rule)}
    .ow-history .history-body tbody tr:nth-child(even) {background:var(--panel-2)}
    .ow-history .history-body tbody tr:hover {background:var(--rlc-hover)}
    .ow-history .history-event-head {font-weight:700;font-size:19px;color:var(--accent)}
    .ow-history .history-groups {gap:16px}
    .ow-history .history-scoreline {color:var(--accent);font-weight:800}
    .ow-history .history-count {padding:3px 9px;border-radius:4px;background:var(--rlc-low);color:var(--text-dim)}
    @media(max-width:800px){.mp43 .rlc-honours-board{grid-template-columns:1fr}.mp43-pair{gap:6px}.mp43-meets>div{grid-template-columns:1fr auto 1fr}.mp43-meets time{grid-column:1/-1;text-align:center}}
  `;
  document.head.append(style);
  if(typeof tab!=='undefined' && ['home','squad'].includes(tab) && typeof render==='function') render();
}
module.exports={installMatchPages};

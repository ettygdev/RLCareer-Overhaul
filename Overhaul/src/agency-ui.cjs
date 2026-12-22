'use strict';

function installAgencyUi(brands={}) {
  if (typeof agencyHtml !== 'function' || typeof fifaPanelHtml !== 'function' ||
      document.getElementById('rlc-agency-details')) return;
  // Both the preview and the full Media window resolve offers through this helper.
  if(typeof mediaOffers==='function'){
    const allOffers=mediaOffers;
    mediaOffers=function(...args){
      const offers=allOffers.apply(this,args), career=S?.career;
      return career?.mode==='player' ? offers.filter(o=>o.pid!=null && String(o.pid)===String(career.userPlayerId)) : offers;
    };
  }
  const style = document.createElement('style');
  style.id = 'rlc-agency-details';
  style.textContent = `
    .agency-page>.panel:has(.rlc-agency-body) { border-top:2px solid var(--accent); min-width:0 }
    .agency-page>.panel:has(.rlc-agency-locked) { border-top-color:var(--rule) }
    .rlc-agency-body { display:grid;align-content:start;gap:10px;width:100%;min-height:0;overflow:auto;padding:2px }
    .rlc-agency-summary { display:flex;gap:12px;align-items:baseline;color:var(--text-dim) }
    .rlc-agency-summary strong { color:var(--text);font-size:clamp(18px,2.1vw,32px);line-height:1 }
    .rlc-agency-entries { display:grid;gap:4px }
    .rlc-agency-row { display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 9px;
      align-items:center;background:var(--panel-2);border:1px solid var(--rule);border-radius:5px;padding:6px 9px }
    .rlc-agency-row b { overflow-wrap:anywhere }
    .rlc-agency-row small { color:var(--text-dim);grid-row:2 }
    .rlc-agency-row > span { grid-column:2;grid-row:1/span 2;display:flex;align-items:center;gap:6px;color:var(--accent) }
    .rlc-agency-row[aria-current=true] { border-inline-start:3px solid var(--accent) }
    .rlc-agency-row[data-locked] > span { color:var(--text-dim) }
    .rlc-agency-facts { margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));gap:5px }
    .rlc-agency-facts div { min-width:0;background:var(--panel-2);border-radius:4px;padding:6px 8px }
    .rlc-agency-facts dt,.rlc-agency-body p { color:var(--text-dim);margin:0 }
    .rlc-agency-facts dd { margin:2px 0 0;font-weight:700;overflow-wrap:anywhere }
    .rlc-agency-body progress { width:100%;accent-color:var(--accent) }
    .agency-page .clip-inbox .msg { padding:8px 10px;border-inline-start:2px solid var(--rule);
      border-bottom:1px solid var(--rule);margin-bottom:4px }
    .agency-page .clip-inbox .msg-date { color:var(--accent);font-variant-numeric:tabular-nums }
    html[data-rlc-layout] .agency-page > .panel > .panel-head { background:var(--navy-2,var(--panel-2)); }
    html[data-rlc-layout] .agency-page :is(.agy2-row,.agy2-boxes>div) {
      background:var(--panel-2);border:1px solid var(--rule);border-radius:5px }
    html[data-rlc-layout] .agency-page .agy2-row.on { border-inline-start:3px solid var(--accent) }
  `;
  document.head.append(style);
  const fr=()=>/^fr/i.test(document.documentElement.lang);
  const local=(en,f)=>fr()?f:en;
  const logo=o=>{
    const b=brands[o.brandId];
    return b?.logo?'<img class="brand53" alt="'+esc(b.name)+'" src="'+b.logo+'">':'';
  };
  const makeView=html=>{const t=document.createElement('template');t.innerHTML=html;return t};
  if(typeof brandMarkHtml==='function'){
    const originalMark=brandMarkHtml;
    brandMarkHtml=function(o,...args){return logo(o||{})||originalMark.call(this,o,...args)};
  }
  if(typeof mediaWindowHtml==='function'){
    const native=mediaWindowHtml;
    mediaWindowHtml=function(...args){
      const view=makeView(native.apply(this,args)),root=view.content.querySelector('.media-screen');
      if(!root)return view.innerHTML;
      root.classList.add('sponsor53');
      const offers=mediaOffers(),byId=new Map(offers.map(o=>[String(o.id),o]));
      const active=offers.filter(o=>o.accepted).length;
      const title=root.querySelector('.tb-title');
      if(title)title.innerHTML='Sponsors <small>'+active+' '+local('signed','signés')+' · '+(offers.length-active)+' '+local('available','disponibles')+'</small>';
      for(const row of root.querySelectorAll('.mo-card')){
        const o=byId.get(row.dataset.id),b=brands[o?.brandId];
        if(!b)continue;
        row.querySelector('.mo-card-text')?.insertAdjacentHTML('afterbegin','<strong>'+esc(b.name)+'</strong>');
        const art=row.querySelector('.mo-card-art');
        if(art){art.innerHTML=logo(o);row.prepend(art)}
        if(row.classList.contains('on')){
          const name=root.querySelector('.mo-from-brand');
          if(name)name.textContent=b.name;
          const mail=root.querySelector('.mo-mail');
          const alias=o.brand||o.brandName;
          if(mail && typeof alias==='string' && alias.length>1){
            const walk=document.createTreeWalker(mail,NodeFilter.SHOW_TEXT);
            for(let n=walk.nextNode();n;n=walk.nextNode())n.data=n.data.split(alias).join(b.name);
          }
        }
      }
      return view.innerHTML;
    };
  }
  const clubCoach=()=>{
    const team=C().freeAgency||C().sacked?null:C().teams?.find(t=>t.id===C().userTeamId);
    const coach=team?.rlcMentalCoach;
    const metric=(title,value,percent)=>'<div><span>'+title+'</span><b>'+esc(String(value))+'</b><meter min="0" max="100" value="'+Math.max(0,Math.min(100,percent))+'"></meter></div>';
    return '<div class="clubCoach53"><header>'+(coach?window.rlcStaffFace?.(coach.id)||'':'')+'<div><small>'+esc(team?.name||'')+'</small><strong>'+esc(coach?.name||local('Vacant','Poste vacant'))+'</strong></div></header>'+
      (coach?metric(local('Composure','Sang-froid'),coach.composure,coach.composure)+
      metric(local('Training','Entraînement'),'+'+coach.training+'%',coach.training*5)+
      '<footer>'+local('Training XP','XP d’entraînement')+' <b>+'+Math.round(coach.training+coach.composure/10)+'%</b></footer>':'')+'</div>';
  };
  if(typeof coachesWindowHtml==='function'){
    const original=coachesWindowHtml;
    coachesWindowHtml=function(...args){
      if(C()?.mode!=='player')return original.apply(this,args);
      const view=makeView(original.apply(this,args)),close=view.content.querySelector('.ow-close');
      return '<div class="two-blocks">'+(close?.outerHTML||'')+clubCoach()+'</div>';
    };
  }
  if(typeof newsWindowHtml==='function' && typeof newsAll==='function'){
    const originalDesk=newsWindowHtml,originalAll=newsAll,originalPanel=newsPanelHtml;
    let query='',only='all',save,seen,saved;
    function loadNews(){
      if(save===S.saveId && seen)return;
      save=S.saveId;only='all';query='';
      let data={};try{data=JSON.parse(localStorage.getItem('news53-'+save)||'{}')||{}}catch{}
      seen=new Set(data.read||[]);saved=new Set(data.saved||[]);
    }
    function persist(){try{localStorage.setItem('news53-'+save,JSON.stringify({read:[...seen].slice(-1500),saved:[...saved]}))}catch{}}
    let cachedNews;
    newsAll=function(...args){
      if(cachedNews&&!args.length)return cachedNews;

      const ids=new Set();
      const ordered=originalAll.apply(this,args).filter(({item,kind})=>{
        if(item.id==null)return true;
        const key=kind+'-'+item.id;
        if(ids.has(key))return false;
        ids.add(key);return true;
      }).sort((a,b)=>Number(!!b.item.pinned)-Number(!!a.item.pinned)||String(b.item.date||'').localeCompare(String(a.item.date||'')));
      if(!args.length){
        cachedNews=ordered;
        queueMicrotask(()=>{cachedNews=null});
      }
      return ordered;
    };
    const keyOf=row=>(row.dataset.kind||row.dataset.nkind||'news')+'-'+row.dataset.nid;
    function filter(root){
      let count=0;
      for(const row of root.querySelectorAll('.nd-row')){
        const key=keyOf(row);
        row.hidden=(!row.textContent.toLowerCase().includes(query.toLowerCase())||(only==='saved'&&!saved.has(key))||(only==='new'&&seen.has(key)));
        if(!row.hidden)count++;
        row.classList.toggle('read53',seen.has(key));
      }
      const result=root.querySelector('.news-count53');
      if(result)result.textContent=count+' '+local('stories','articles');
    }
    newsWindowHtml=function(...args){
      loadNews();
      const v=makeView(originalDesk.apply(this,args)),root=v.content.querySelector('.news-desk');
      if(!root)return v.innerHTML;
      const reader=root.querySelector('.nd-read');
      if(reader?.querySelector('.art-head')){
        reader.querySelector('.nd-card')?.remove();
        const credit=reader.querySelector('.art-photo-credit');
        if(/stock image|illustration|image de stock/i.test(credit?.textContent||''))credit.closest('.art-photo')?.remove();
        if(/new manager|nouveau manager|nouvel entraîneur/i.test(reader.querySelector('.art-head').textContent)){
          for(const p of reader.querySelectorAll('.art-body p')){
            if(/prospect|competitive game|goals and|buts et|match officiel/i.test(p.textContent))p.remove();
          }
        }
      }
      root.querySelector('.nd-list')?.insertAdjacentHTML('afterbegin','<div class="news-tools53"><input type="search" placeholder="'+local('Search headlines','Rechercher un titre')+'" value="'+esc(query)+'"><select aria-label="Filter">'+[['all',local('All','Tous')],['new',local('Unread','Non lus')],['saved',local('Saved','Favoris')]].map(([k,l])=>'<option value="'+k+'" '+(only===k?'selected':'')+'>'+l+'</option>').join('')+'</select><small class="news-count53"></small></div>');
      const active=root.querySelector('.nd-row.on');
      if(active){
        const id=keyOf(active);
        root.querySelector('.nd-read')?.insertAdjacentHTML('afterbegin','<button class="btn sm ghost bookmark53" data-story="'+esc(id)+'">'+(saved.has(id)?local('Saved','Enregistré'):local('Save article','Enregistrer'))+'</button>');
      }
      filter(root);return v.innerHTML;
    };
    newsPanelHtml=function(...args){
      loadNews();
      const v=makeView(originalPanel.apply(this,args)),panel=v.content.querySelector('.news-panel');
      if(panel)panel.classList.add('news54');
      return v.innerHTML;
    };
    document.addEventListener('input',e=>{
      const root=e.target.closest?.('.news-tools53');if(!root)return;
      if(e.target.matches('input'))query=e.target.value;else only=e.target.value;
      filter(root.closest('.news-desk'));
    });
    document.addEventListener('click',e=>{
      const row=e.target.closest?.('[data-action="open-article"]'),button=e.target.closest?.('.bookmark53');
      if(!row&&!button)return;
      loadNews();
      if(row)seen.add(keyOf(row));
      if(button){
        const id=button.dataset.story;
        if(saved.has(id))saved.delete(id);else saved.add(id);
        button.textContent=saved.has(id)?local('Saved','Enregistré'):local('Save article','Enregistrer');
        filter(button.closest('.news-desk'));
      }
      persist();
    },true);
  }
  const deskStyle=document.createElement('style');
  deskStyle.textContent=`
    html body .news-desk .nd-split{display:grid;grid-template-columns:minmax(260px,32%) 1fr;gap:18px;background:transparent;padding:12px 0}
    .news-desk .nd-list,.news-desk .nd-read{background:var(--panel);border:1px solid var(--rule);border-radius:12px;padding:14px}
    .news-tools53{display:grid;grid-template-columns:1fr auto;gap:8px;position:sticky;top:-14px;background:var(--panel);padding:10px 0;z-index:2}
    .news-tools53 :is(input,select){min-width:0;background:var(--panel-2);color:var(--text);border:1px solid var(--rule);border-radius:5px;padding:9px}
    .news-tools53 small{color:var(--accent);grid-column:1/-1}
    .news-desk .nd-row[hidden]{display:none!important}
    html body .news-desk .nd-row{padding:14px 10px;border-bottom:1px solid var(--rule);border-radius:0}
    html body .news-desk .nd-row.on{background:var(--raise);color:var(--text);box-shadow:inset 3px 0 var(--accent)}
    html body .news-desk .nd-row-date{color:var(--text-dim)}
    .news-desk .nd-row.read53:not(.on){opacity:.7}
    .news-desk .nd-read .art-photo{max-height:230px;overflow:hidden;border-radius:8px}
    .news-desk .nd-read .art-head{line-height:1.13;text-wrap:balance;margin:10px 0}
    .news-desk .nd-read .bookmark53{display:block;margin:0 0 12px auto}
    .news-desk .nd-card{max-width:850px;margin:12px auto;line-height:1.55}
    .news-desk .nd-headline{text-align:left;font-size:clamp(23px,2.1vw,36px);line-height:1.12}
    .news-desk .nd-card-top{border-bottom:1px solid var(--rule);padding-bottom:18px}
    html body .news-panel.news54 .hero-line{display:block;width:100%;box-sizing:border-box;padding:12px 16px;font-size:17px}
    html body .news-panel.news54 .hero-line .hero-sub{margin:5px 0 0;font-size:14px;color:var(--text-dim)}
    html body .news-panel.news54 .hero{min-height:0;flex:1;overflow:hidden}
    html body .news-panel.news54 .hero :is(.hero-title,.hero-desc,.hero-h,.hero-sub){display:block;line-height:1.26}
    html body .xs-search:focus-within{border-color:var(--accent)!important;box-shadow:0 0 0 1px var(--accent)!important}
    html body .xs-search input:is([type],:focus,:focus-visible){background:transparent!important;outline:none!important;box-shadow:none!important;border:none!important;padding:0!important;min-width:0;flex:1}
    html body .two-blocks:is(.search-screen,.agents-screen,.media-screen,.sponsor53,.coaches-screen,.agent-screen){
      margin:auto!important;align-self:center;justify-self:center;box-sizing:border-box;min-width:0;
      width:min(94vw,1320px)!important;height:min(84vh,820px)!important;max-height:90vh;
      display:grid;grid-template-columns:minmax(0,45fr) minmax(0,55fr);gap:0;overflow:hidden;border:1px solid var(--rule);border-radius:12px}
    html body .two-blocks:is(.search-screen,.agents-screen,.media-screen) :is(.tb-light,.tb-dark,.tb-col){min-width:0;min-height:0;box-sizing:border-box}
    html body .two-blocks:is(.search-screen,.agents-screen) :is(.tb-light,.tb-dark){padding:20px;overflow:auto}
    html body .two-blocks:is(.search-screen,.agents-screen) :is(.sr-cards,.ag-cards){
      display:grid;grid-template-columns:minmax(0,1fr);align-content:start;grid-auto-rows:max-content;gap:6px;overflow:auto;padding:4px}
    html body .two-blocks:is(.search-screen,.agents-screen) :is(.ag-card,.sr-card){display:grid;grid-template-columns:78px minmax(0,1fr);align-items:center;border:1px solid var(--rule);border-radius:6px;min-height:96px;height:auto;padding:8px 12px;background:var(--panel);color:var(--text)}
    html body .two-blocks:is(.search-screen,.agents-screen) :is(.ag-card,.sr-card):is(.on,:hover,:focus-visible){background:var(--raise);box-shadow:inset 3px 0 var(--accent)}
    html body .two-blocks :is(.ag-card,.sr-card) .sr-card-art{grid-column:1;grid-row:1;align-self:center;height:68px;width:68px;position:relative}
    html body .two-blocks :is(.ag-card,.sr-card) .sr-card-text{grid-column:2;grid-row:1;display:grid;gap:3px;padding:4px;min-width:0}
    html body .two-blocks .sr-card .sr-card-name{font-size:19px;color:var(--text);line-height:1.15}
    html body .two-blocks .sr-card :is(.sr-card-sub,.sr-card-rating){font-size:14px;color:var(--accent)}
    html body .two-blocks .sr-card-art .sr-face{max-width:66px;max-height:66px}
    .brand53{display:block;width:46px;height:46px;object-fit:contain;flex:none}
    html body .two-blocks.media-screen.sponsor53{display:grid;grid-template-columns:minmax(300px,36%) minmax(0,1fr);gap:0;max-width:1380px;width:94vw;height:min(84vh,900px);border:1px solid var(--rule);border-radius:16px;overflow:hidden}
    html body .sponsor53.media-screen .tb-light,html body .sponsor53.media-screen .tb-dark{border:0;border-radius:0;padding:20px;min-height:0}
    html body .sponsor53.media-screen .tb-light{background:var(--navy-1)}
    .sponsor53 .tb-title small{display:block;font-weight:500;line-height:2;color:var(--accent);font-size:14px}
    html body .sponsor53.two-blocks .mo-cards{display:flex;flex-direction:column;gap:7px;overflow:auto}
    html body .sponsor53.two-blocks .mo-card{flex:none;display:flex;align-items:center;padding:12px;gap:14px}
    html body .sponsor53 .mo-card :is(.mo-card-art,.mo-card-text){position:static;display:block;padding:0;width:auto;height:auto}
    .sponsor53 .mo-card-text strong{font-size:18px}
    html body .sponsor53.two-blocks .mo-card-title{font-size:14px;color:var(--text-dim)}
    html body .sponsor53.two-blocks .mo-mail{line-height:1.55;padding:22px;background:transparent;max-width:76ch;margin:auto}
    .sponsor53 .mo-read{max-width:820px;margin:auto}
    .clubCoach53,.partners53{display:grid;gap:10px;padding:14px;min-height:0;overflow:auto}
    .clubCoach53 strong{font-size:1.6em}.clubCoach53 b,.clubCoach53 small,.partners53 b{color:var(--accent)}
    .partners53>div{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--rule);cursor:pointer}
    .partners53 small{display:block;color:var(--text-dim)}.partners53 .brand53{width:34px;height:34px}
    html body .clubCoach53{display:flex;flex-direction:column;justify-content:center;gap:clamp(8px,1.5vh,20px);padding:12px 20px;height:100%;box-sizing:border-box}
    .clubCoach53 header,.clubCoach53 footer{display:flex;align-items:center;gap:16px}
    .clubCoach53 header strong{display:block}
    .clubCoach53 header .rlc-staff-face{width:clamp(48px,7vh,84px);height:clamp(48px,7vh,84px)}
    .clubCoach53>div{display:grid;grid-template-columns:1fr auto;gap:5px}
    .clubCoach53 meter{grid-column:1/-1;width:100%;height:10px}
    .clubCoach53 meter::-webkit-meter-bar{background:var(--raise);border:none}
    .clubCoach53 meter::-webkit-meter-optimum-value{background:var(--accent)}
    .clubCoach53 footer{border-top:1px solid var(--rule);padding-top:10px;justify-content:space-between}
    .clubCoach53 footer b{font-size:1.5em}
    html body .sponsor53.two-blocks .tb-dark{overflow:auto;padding:32px}
    html body .sponsor53.two-blocks .mo-read{height:auto;min-height:100%;gap:16px;max-width:none}
    html body .sponsor53.two-blocks .mo-head{flex:none;height:auto;min-height:0;grid-template-rows:auto auto;align-content:start;gap:16px;padding:18px}
    html body .sponsor53.two-blocks .mo-mail{flex:1;height:auto;min-height:max-content;margin:0;padding:14px}
    html body .sponsor53.two-blocks .mo-accept{padding:14px 22px;align-items:center;align-self:center;width:calc(100% - 48px);margin:4px auto 24px;gap:12px;border-radius:6px;min-height:48px;height:auto;flex:none}
    html body .sponsor53.two-blocks .mo-accept :is(.mo-accept-word,.mo-accept-fee){font-size:20px}
    html body .sponsor53.two-blocks .mo-cards{grid-auto-rows:max-content;grid-template-rows:none;overflow:auto}
    html body .sponsor53.two-blocks .mo-card{min-height:88px;height:auto;padding:10px}
    html[data-rlc-layout] body .two-blocks:is(.search-screen,.agents-screen,.media-screen){
      align-items:stretch;grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,45fr) minmax(0,55fr);gap:0;aspect-ratio:auto}
    html[data-rlc-layout] body .two-blocks.sponsor53.media-screen{grid-template-columns:minmax(0,36fr) minmax(0,64fr)}
    html[data-rlc-layout] body .two-blocks:is(.search-screen,.agents-screen,.media-screen)>:is(.tb-light,.tb-dark){height:100%;max-height:100%;border-radius:0;clip-path:none;overflow:auto}
    html body .ow-screen:has(>.two-blocks:is(.search-screen,.agents-screen,.media-screen)){display:grid;place-items:center}
    @media(max-width:850px){
      html[data-rlc-layout] body .two-blocks:is(.search-screen,.agents-screen,.media-screen,.sponsor53){grid-template-columns:minmax(0,1fr);grid-template-rows:40% 60%}
    }
    @media(max-width:820px){html body .two-blocks.media-screen.sponsor53{grid-template-columns:1fr;grid-template-rows:35% 65%}}
  `;
  document.head.append(deskStyle);

  const label = (name,vars) => esc(tl(name,vars));
  const txt = value => esc(String(value ?? ''));
  const summary = (value,caption) => '<div class="rlc-agency-summary"><strong>'+value+'</strong><span>'+caption+'</span></div>';
  const money = value => txt(fmtFullMoney(value ?? 0));
  const shortMoney = value => txt(fmtMoney(value ?? 0));
  const pct = value => Math.round((Number(value) || 0)*100)+'%';
  const panel = (title,action,body) => {
    const attrs = action==='contract' ? ' data-action="contract-open"' : action ? ' data-action="see-all" data-key="'+action+'"' : '';
    return fifaPanelHtml({ title:tl(title), cls:'agency-panel'+(title==='Coach'?' agy-coach-panel':'')+(action?' clickable':''),
      attrs:attrs+(action?' role="button" tabindex="0"':''),
      body:'<div class="rlc-agency-body">'+body+'</div>' });
  };
  const row = (name,detail,badge,selection) => '<div class="rlc-agency-row"'+
    (selection?.current?' aria-current="true"':'')+(selection?.locked?' data-locked':'')+
    (selection?.kind?' data-rlc-agency-'+selection.kind+'="'+txt(selection.id)+'"':'')+
    '><b>'+name+'</b><small>'+detail+'</small><span>'+badge+'</span></div>';
  const list = rows => '<div class="rlc-agency-entries">'+rows.join('')+'</div>';
  const facts = fields => '<dl class="rlc-agency-facts">'+fields.map(([name,value])=>
    '<div><dt>'+label(name)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
  const locked = (title,current,need,caption,detail='') => panel(title,null,
    '<div class="rlc-agency-locked">'+summary(caption,label('Locked'))+
    '<progress aria-label="'+caption+'" max="'+Math.max(1,Number(need)||0)+'" value="'+Math.max(0,Number(current)||0)+'"></progress>'+
    '<p>'+detail+'</p></div>');

  if (!window.__agency && typeof agencyAgentsPanelHtml === 'function') agencyAgentsPanelHtml = function () {
    const {agent,agents=[]} = S.careerChat || {};
    const ordered = [...agents].sort((a,b)=>Number(!!b.current)-Number(!!a.current) || Number(!!b.willTake)-Number(!!a.willTake));
    return panel('Agents','agents',summary(agent ? txt(agent.name || pct(agent.cut)) : ordered.filter(a=>a.willTake).length,
      label(agent?'Your agent':'Will take you'))+list(ordered.map(a=>row(txt(a.name),
      txt(a.current || a.willTake ? a.agency : agentNeedText(a)),pct(a.cut),
      {kind:'agent',id:a.tier,current:a.current,locked:!a.current&&!a.willTake}))));
  };
  if (typeof agencyCoachPanelHtml === 'function') agencyCoachPanelHtml = function () {
    return panel('Coach',null,clubCoach());
  };
  if (!window.__agency && typeof agencyContractPanelHtml === 'function') agencyContractPanelHtml = function () {
    const c = S.player?.contract;
    if (c?.clubId == null) return panel('Contract',null,summary(label('No club'),
      label('{n} club offers are waiting.',{n:S.player?.freeAgency?.offers?.length || 0})));
    const earned = c.earned || {};
    const bonus = (name,key) => [name,c.clauses?.[key] ? money(c.clauses[key]) :
      c.bonusOpen?.[key] && !c.bonusOpen[key].open ? label('Rating {n}',{n:c.bonusOpen[key].at}) : label('None')];
    const standing = S.player?.standing?.level;
    const talks = c.talks;
    const detail = talks?.status==='sent' ? label('{club} will answer by {date}.',{club:c.club,date:fmtDateShort(talks.replyOn)})
      : talks?.status==='countered' ? label('{club} made a counter offer. It stands until {date}.',{club:c.club,date:fmtDateShort(talks.expires)})
        : c.block ? txt(c.block) : c.invited ? label('Now is the time to ask - you are playing well.') : '';
    return panel('Contract','contract',summary(money(c.wage),label('Weekly wage')+' · '+txt(c.club))+
      facts([bonus('Goal bonus','goal'),bonus('Assist bonus','assist'),bonus('MVP bonus','mvp'),
        ['Contract Length',label('{n} seasons left',{n:c.seasons})],...(c.signed?[['Signed',txt(fmtDateShort(c.signed))]]:[]),
        ...(standing&&standing!=='free'&&typeof standingWords==='function'?[['Club standing',txt(standingWords()[standing])]]:[]),
        ['Bonuses paid',money(earned.paid)],['Prize money',money(earned.prize)]])+
      (detail?'<p>'+detail+'</p>':'')+'<b>'+label(talks?.status==='countered'?'Answer the offer':'View full terms')+'</b>');
  };
  if (typeof agencySponsorsPanelHtml === 'function') agencySponsorsPanelHtml = function () {
    const sp = S.player?.sponsors || {need:50000,followers:0};
    if (!sp.open) {
      const link = '<button type="button" class="btn ghost sm" data-action="tab" data-tab="socials">Y</button>';
      return locked('Sponsors',sp.followers,sp.need,label('{n} followers needed',{n:fmtFollowers(sp.need)}),
        txt(fmtFollowers(sp.followers || 0))+' / '+txt(fmtFollowers(sp.need))+' '+link);
    }
    const offers = mediaOffers();
    return panel('Sponsors','media','<div class="partners53">'+(offers.length?offers.map(o=>
      '<div data-rlc-agency-media="'+Number(o.id)+'">'+logo(o)+'<span>'+txt(brands[o.brandId]?.name||o.brand||o.short)+'<small>'+label(o.short)+'</small></span><b>'+
      (o.accepted?txt(mediaLeftText(o)):shortMoney(o.fee))+'</b></div>').join(''):'<p>'+label('No offers on the board.')+'</p>')+'</div>');
  };
  document.addEventListener('click',event=>{
    const target = event.target.closest?.('[data-rlc-agency-agent],[data-rlc-agency-coach],[data-rlc-agency-media]');
    if (!target) return;
    const {rlcAgencyAgent,rlcAgencyCoach,rlcAgencyMedia} = target.dataset;
    if (rlcAgencyAgent && typeof agentPick!=='undefined') agentPick = rlcAgencyAgent;
    if (rlcAgencyCoach && typeof coachPick!=='undefined') coachPick = rlcAgencyCoach;
    if (rlcAgencyMedia && typeof mediaPick!=='undefined') mediaPick = Number(rlcAgencyMedia);
  },true);
}

module.exports = { installAgencyUi };

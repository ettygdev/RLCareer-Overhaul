'use strict';

function installSetupGearUi(catalog,logos={}) {
  if (typeof tabInnerHtml!=='function' || document.__rlcGearUi || tabInnerHtml.rlcSetupGear) return;
  const target='rlc-equipment';
  const tr=(en,fr)=>/^fr\b/i.test(S?.lang || document.documentElement.lang)?fr:en;
  const label=()=>tr('Equipment','Équipement');
  let playerId=null, brandFilter=null, category=catalog[0][0], busy=false, error='';
  const oldHeader=topbarHtml;
  topbarHtml=function(...args) {
    return oldHeader.apply(this,args).replace(/<button\b[^>]*data-action="tab"[^>]*data-tab="inbox"/,match=>
      '<button type="button" class="'+(tab===target?'active':'')+'" data-action="tab" data-tab="'+target+'">'+esc(label())+'</button>'+match);
  };
  const original=tabInnerHtml;
  tabInnerHtml=Object.assign(function(...args) {
    if (tab!==target) return original.apply(this,args);
    const setup=S?.facilities?.rlcSetup;
    if (!setup) return '<div class="panel"><div class="panel-body">'+esc(tr('Club equipment is available in manager careers.',
      'Le matériel du club est disponible en carrière manager.'))+'</div></div>';
    const player=setup.players.find(p=>p.id===playerId) || setup.players[0];
    if (!player) return '';
    playerId=player.id;
    const button=(key,value,name,on)=>'<button type="button" class="ptab'+(on?' active':'')+'" data-rlc-gear="'+key+
      '" data-value="'+esc(String(value))+'">'+esc(name)+'</button>';
    const players=setup.players.map(p=>button('player',p.id,p.name,p===player)).join('');
    const tabs=catalog.map(row=>button('category',row[0],tr(row[1],row[2]),row[0]===category)).join('');
    const options=catalog.find(row=>row[0]===category)[3];
    const brands=[...new Set(options.map(model=>model[0]))].sort((a,b)=>a.localeCompare(b));
    if (!brands.includes(brandFilter)) brandFilter='*';
    const brandTabs=button('brand','*',tr('All','Toutes'),brandFilter==='*')+brands.map(brand=>button('brand',brand,brand,brand===brandFilter)).join('');
    const cards=options.map((model,index)=>({model,index})).filter(({model})=>brandFilter==='*'||model[0]===brandFilter)
      .sort((a,b)=>b.model[2]-a.model[2] || a.index-b.index).map(({model:[brand,model,quality,price],index})=>{
      const current=player.choices[category]===index;
      const purchased=player.owned?.[category]?.includes(index);
      const cost=purchased?0:price;
      const icon=logos[brand];
      const mark=typeof icon==='string' && /^[A-Za-z0-9+/=]+$/.test(icon) ?
        '<img alt="" src="data:image/svg+xml;base64,'+icon+'">' : '<span aria-hidden="true"></span>';
      return '<div class="sr-card rlc-gear-product'+(current?' fitted53':'')+'"><div class="sr-card-sub rlc-gear-brand">'+mark+esc(brand)+
        '</div><div class="sr-card-name rlc-gear-model">'+esc(model)+'</div><div class="sr-row"><span>'+esc(tr('Equipment rating','Note du matériel'))+
        '</span><b>'+quality+'</b></div><div class="sr-row"><span>'+esc(tr('Price per player','Prix par joueur'))+
        '</span><b>'+esc(purchased?tr('Owned','Possédé'):fmtMoney(price))+'</b></div><div class="sf-actions inline rlc-gear-action">'+
        (current?'<span class="sr-pending">'+esc(tr('Equipped','Équipé'))+'</span>':
          '<button type="button" class="sf-btn go" data-rlc-gear="buy" data-value="'+index+'"'+
          (busy||!setup.editable||cost>setup.budget?' disabled':'')+'>'+esc(cost?tr('Buy and equip','Acheter et équiper'):
            tr('Equip','Équiper'))+'</button>')+'</div></div>';
    }).join('');
    const impact=(player.impact>0?'+':'')+player.impact;
    return '<div class="panel shop53"><header><strong>'+esc(label())+'</strong><span>'+esc(tr('Budget','Budget'))+' <b>'+esc(fmtMoney(setup.budget))+'</b></span></header>'+
      '<div class="shop-body53"><aside><small>'+tr('Roster','Effectif')+'</small>'+players+'<small>'+tr('Equipment','Équipement')+'</small>'+tabs+'</aside>'+
      '<section><div class="shop-summary53"><strong>'+esc(player.name)+'</strong><span>'+tr('Match impact','Impact en match')+' <b>'+impact+'</b></span></div>'+
      '<div class="ptabs rlc-gear-tabs">'+brandTabs+'</div>'+(error?'<p role="status">'+esc(error)+'</p>':'')+'<div class="rlc-gear-grid">'+cards+'</div></section></div></div>';
  },original,{rlcSetupGear:true});
  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-rlc-gear]');
    if (!button || busy) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const action=button.dataset.rlcGear,value=button.dataset.value;
    if (action==='player') playerId=Number(value);
    if (action==='category') {category=value;brandFilter=null;}
    if (action==='brand') brandFilter=value;
    if (action!=='buy') {error='';render();return;}
    const save=S.saveId;
    busy=true;
    button.disabled=true;
    try {
      const result=await window.hub.setDayNote({day:'rlc-equipment/v2',text:[playerId,category,value].join(':')});
      if (S.saveId!==save) return;
      if (result?.ok && result.career) { S={...S,...result};error=''; }
      else error=result?.error || 'Equipment unavailable';
    } catch {error='Purchase unavailable';}
    finally {busy=false;if (S.saveId===save && tab===target) render();}
  },true);
  const style=document.createElement('style');
  style.textContent=`
    .shop53,.club53{display:flex;flex-direction:column;min-height:0;max-height:100%;overflow:hidden}
    .shop53 header,.club-head53,.shop-summary53{display:flex;align-items:center;gap:22px;padding:17px 22px;background:var(--panel-2);border-bottom:1px solid var(--rule)}
    .shop53 strong,.club-head53 strong{margin-right:auto;font-size:1.5em}
    .shop53 b,.club-head53 b{color:var(--accent);font-variant-numeric:tabular-nums}
    .shop-body53,.club53>.card-b{display:grid!important;grid-template-columns:clamp(150px,17vw,248px) minmax(0,1fr);gap:18px;padding:16px;min-height:0;flex:1}
    .shop-body53 aside,.club53>.card-b>.ux-cp-tabs{display:flex!important;flex-direction:column;align-items:stretch;gap:5px;flex-wrap:nowrap;overflow:auto;background:var(--navy-1);padding:10px;border-radius:8px}
    .shop-body53 aside small{padding:10px;color:var(--accent);text-transform:uppercase;letter-spacing:.1em}
    .shop-body53 aside .ptab,.club53>.card-b>.ux-cp-tabs .ptab{flex:none;text-align:left;padding:12px;border-radius:5px}
    .shop-body53 aside .active,.club53>.card-b>.ux-cp-tabs .active{box-shadow:inset 3px 0 var(--accent);background:var(--raise)}
    .shop-body53 section,.club53 .ux-club-page{overflow:auto;min-width:0;min-height:0;padding:0 6px 16px}
    .shop53 .rlc-gear-grid .rlc-gear-product{background:var(--panel-2);border-radius:9px;border:1px solid var(--rule);gap:8px}
    .shop53 .rlc-gear-grid .fitted53{border-color:var(--accent);background:var(--raise)}
    .shop53 .rlc-gear-brand img{width:28px;height:28px}
    .club53 .ux-club-page{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start}
    .club53 .ux-col{display:grid;align-content:start;gap:14px;min-width:0}
    .club53 .ux-col>div{border:1px solid var(--rule);border-radius:10px;padding:16px;background:var(--panel-2);margin:0}
    .club53 :is(.ux-how-h,.ux-fin-h,.ux-cl){color:var(--accent);font-size:1.08em}
    @media(max-width:1100px){.club53 .ux-club-page{grid-template-columns:1fr}}
    html body .card.club53{height:100%;min-height:0;overflow:hidden;box-sizing:border-box}
    html body .club53>.card-b{grid-template-columns:clamp(155px,14vw,214px) minmax(0,1fr);grid-template-rows:minmax(0,1fr);padding:16px;gap:16px;overflow:hidden}
    html body .club53 .ptabs.ux-cp-tabs{margin:0!important;box-sizing:border-box;width:100%;min-width:0}
    html body .club53 .ux-col .ux-cp-tabs{display:flex!important;flex-flow:row wrap;gap:6px;padding:0 0 12px;background:none}
    html body .club53 .ux-col .ux-cp-tabs .ptab{flex:1 1 150px;text-align:center;padding:9px}
    html body .club53 .ux-club-page{align-content:start;height:100%;box-sizing:border-box;overflow:auto;padding:0 4px 14px}
    .club53 .ux-col:empty{display:none}
    .club53 .ux-col:only-child,.club53 .ux-col:first-child:has(+.ux-col:empty){grid-column:1/-1;width:min(100%,960px);justify-self:center}
    .club53 .ux-col>div{box-sizing:border-box;min-width:0}
    .club53 .ux-col :is(input,select){max-width:100%;min-width:0}
    @media(max-width:1300px){html body .club53 .ux-club-page{grid-template-columns:minmax(0,1fr)}}
    html body .club53 .ux-cb:not(.danger),html body .shop53 .sf-btn.go{background:var(--accent)!important;color:var(--accent-ink,#102134)!important;border-color:var(--accent)!important}
    html body .shop53 :is(.rlc-gear-model,.sr-row,.sr-row b,.rlc-gear-brand){color:var(--text)!important}
    html body .shop53 :is(.sr-pending,.fitted53 .rlc-gear-model){color:var(--accent)!important}
    .rlc-gear-tabs{flex-wrap:wrap;margin-block:12px}
    .rlc-gear-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));column-gap:12px}
    .rlc-gear-grid .rlc-gear-product{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;
      padding:14px 16px;margin-bottom:12px;cursor:default}
    .rlc-gear-brand{display:flex;align-items:center;gap:7px;margin:0}
    .rlc-gear-brand>img,.rlc-gear-brand>span{width:16px;height:16px;flex:none}
    .rlc-gear-brand>img{object-fit:contain;filter:invert(.85)}
    .rlc-gear-grid .rlc-gear-model{display:block;margin:3px 0 6px}
    .rlc-gear-grid .rlc-gear-action{display:flex;align-items:center;justify-content:flex-end;
      min-height:42px;margin:3px 0 0}
    @supports (grid-template-rows:subgrid) {
      .rlc-gear-grid .rlc-gear-product{grid-row:span 5;grid-template-rows:subgrid}
    }
  `;
  document.head.append(style);
  document.__rlcGearUi = true;
}

module.exports={installSetupGearUi};

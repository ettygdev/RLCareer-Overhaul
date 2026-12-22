'use strict';
// Run career-wide systems once, outside Overhaul's 16/32/64 dispatch.
function installModifierSystems(engine,events,world,ipcMain,files,loadBase,unified,presentation,bases,log,runtime={}) {
  if(engine.rlcModifierSystems || !files) return;
  const modules=new Map();
  function load(id){
    const key=id.replace(/^\.\//,'').replace(/\.js$/,'');
    if(modules.has(key))return modules.get(key).exports;
    if(key==='btier-cups'||key==='ux-awards')return loadBase(key+'.js');
    if(key==='media-brands')return runtime.brands||{};
    const source=files[key];
    if(!source)throw Error('Missing Modifier dependency '+key);
    if(key.endsWith('.json'))return JSON.parse(source);
    const module={exports:{}};
    modules.set(key,module);
    new Function('module','exports','require',source+'\n//# sourceURL=modifier/'+key+'.js')(module,module.exports,load);
    return module.exports;
  }
  load.cache=runtime.sim?{'engine/sim-model.js':{exports:runtime.sim}}:{};
  const failures=[];
  function use(name,run){
    try{return run(load(name))}
    catch(error){failures.push(name);log(name+' failed: '+error.stack)}
  }
  const opts={log};
  const saved=new Map(Object.entries(engine).filter(([,v])=>typeof v==='function'));
  use('ux-club',m=>m.install(engine,events,opts));
  use('ux-scrims',m=>m.install(engine,events,opts));
  use('late-core',m=>{
    const late=m.install(engine,opts);
    // Keep the sporting unlock. No construction, upkeep, museum or studio bonus.
    late.build={level:(_,id)=>id==='arena'?3:0,effect:()=>0};
  });
  for(const name of ['late-host','late-bids','late-legacy','late-manager'])use(name,m=>m.install(engine,opts));
  use('academy',m=>m.wrap(engine,log));
  use('ux-bets',m=>m.wrap(engine,opts));
  const book={placeBet:engine.placeBet,betBook:engine.betBook};
  use('player-extras',m=>m.install(engine,()=>book,log));
  use('player-talk',m=>{m.install(engine);engine.rlcTalk=m;});
  use('player-bonds',m=>m.install(engine,log));
  if(world)use('ct-format',m=>m.wrapWorld(world,opts));
  use('ct-engine',m=>{
    m.install(engine,events,opts);
    presentation.calendar={};
    for(const [year,base] of Object.entries(bases))Object.assign(presentation.calendar,m.officialCalendar(engine,base,[Number(year)]));
  });
  use('ux-social',m=>m.wrap(engine,{log,brandsFile:'media-brands'}));
  for(const name of ['ux-deals','ux-compact','ux-almanac','ux-gala','ux-overview'])use(name,m=>m.install(engine,opts));
  for(const [key,old] of saved)if(typeof engine[key]==='function'&&engine[key]!==old)
    for(const prop of Object.keys(old))if(!(prop in engine[key]))engine[key][prop]=old[prop];
  if(engine.openToPlayer)for(const channel of load('player-extras').CHANNELS){
    const handlers=ipcMain?._invokeHandlers,fn=handlers?.get(channel);
    if(fn)handlers.set(channel,engine.openToPlayer(fn));
  }
  const note=engine.setDayNote;
  engine.setDayNote=Object.assign(function(s,day,text){
    if(day!=='rlc-modifier-settings/v1')return note.apply(this,arguments);
    const {id,value}=JSON.parse(text);
    if(id==='compact'){s.rlcCompactHistory=value===true;return {ok:true}}
    if(id==='mode')return engine.placeBet(s,'uxl:'+JSON.stringify({a:'mode',mode:value}));
    if(!['market','deals','betting'].includes(id))return {ok:false};
    return engine.placeBet(s,'uxo:'+JSON.stringify({a:'set',id,on:value===true}));
  },note);
  engine.rlcModifierSystems={failures};
  log('Modifier systems loaded, failures: '+(failures.join(', ')||'none'));
}
module.exports={installModifierSystems};

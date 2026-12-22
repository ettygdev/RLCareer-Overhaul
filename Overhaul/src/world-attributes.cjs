'use strict';

function installWorldAttributes(worldRules,engine,community = [],staffDb = {}) {
  if (!worldRules?.checkWorld || worldRules.checkWorld.rlcAttributes) return;
  const valid=values=>Array.isArray(values) && values.length===8 &&
    values.every(value=>Number.isInteger(value)&&value>=0&&value<=100);
  const average=values=>values.reduce((sum,value)=>sum+value,0)/8;
  const cleanRatings=input=>Object.fromEntries(Object.entries(input || {}).filter(([name,rating])=>
    name.length && name.length<=80 && Number.isInteger(rating) && rating>=40 && rating<=99).slice(0,10000));
  const cleanClubs=input=>Array.isArray(input) ? input.filter(club=>club && /^[a-z]{2,5}$/.test(club.region) &&
    typeof club.name==='string' && club.name.trim().length && club.name.length<=32 &&
    /^[a-z0-9]{2,4}$/i.test(club.abbrev)).slice(0,64).map(club=>{
    const text=(value,length)=>typeof value==='string'?value.trim().slice(0,length):'';
    const money=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max ? value : undefined;
    return {region:club.region,tier:club.tier==='B' ? 'B' : 'A',name:text(club.name,32),abbrev:club.abbrev.toUpperCase(),
      budget:money(club.budget,1000000000), wageBudget:money(club.wageBudget,1000000),
      colors:[0,1].map(i=>/^#[0-9a-f]{6}$/i.test(club.colors?.[i])?club.colors[i]:i?'#86b8d4':'#253c52'),
      logo:/^[0-9a-f]{20}$/i.test(club.logo || '')?club.logo:undefined,
      manager:text(club.manager,32),coach:text(club.coach,32),scout:text(club.scout,32),
      strength:money(club.strength,99)>=40?club.strength:60,
      roster:[0,1,2].map(i=>text(club.roster?.[i],28)),
      rosterRefs:[...new Set((Array.isArray(club.rosterRefs) ? club.rosterRefs : [])
        .filter(ref=>typeof ref==='string' && /^[rcf]:[^\x00-\x1f]{1,158}$/.test(ref)))].slice(0,7)};
  }) : [];
  const cleanPlayers=input=>Object.fromEntries(Object.entries(input || {}).filter(([key,row])=>
    /^[a-z0-9]{1,80}$/.test(key) && row && typeof row==='object').slice(0,10000).map(([key,row])=>{
    const bounded=(value,min,max)=>Number.isInteger(value) && value>=min && value<=max ? value : undefined;
    return [key,{age:bounded(row.age,13,65),potential:bounded(row.potential,40,100),
      nation:typeof row.nation==='string' && /^[\p{L} .’\x27-]{2,40}$/u.test(row.nation) ? row.nation : undefined,
      composure:bounded(row.composure,0,100),skills:valid(row.skills) ? row.skills : undefined,
      mmr:Array.isArray(row.mmr) ? [0,1,2].map(i=>bounded(row.mmr[i],0,4000) ?? null) : undefined}];
  }));
  const availableMarket=(base,market)=>{
    if (!community.length) return market;
    const listed=market?.players || [];
    const key=name=>worldRules.nameKey(name).replace(/^mel0nguyz$/,'melonguyz');
    const seen=new Set([...listed.map(player=>key(player.handle)),
      ...(base?.regions || []).flatMap(region=>region.teams.flatMap(team=>team.players.map(player=>key(player.name))))]);
    const added=community.filter(row=>!seen.has(key(row.handle)));
    return added.length ? {...market,players:[...listed,...added]} : market;
  };
  const checked=worldRules.checkWorld;
  worldRules.checkWorld=Object.assign(function(input,context,...args) {
    const base=context?.bases?.[input?.rosterYear] || context?.base;
    const result=checked.call(this,input,context && {...context,market:availableMarket(base,context.market)},...args);
    if (result.world) {
      result.world.rlcOfficialRatings=cleanRatings(input?.rlcOfficialRatings);
      result.world.rlcOfficialPlayers=cleanPlayers(input?.rlcOfficialPlayers);
      result.world.rlcClubs=cleanClubs(input?.rlcClubs);
      for (const {logo} of result.world.rlcClubs) {
        const art=input?.art?.[logo];
        if (logo && typeof art==='string' && art.length<=worldRules.LIMITS.artChars && worldRules.PNG_URL.test(art))
          (result.world.art ??= {})[logo]=art;
      }
    }
    for (const player of result.world?.players||[]) {
      const values=input?.players?.find(source=>source.id===player.id)?.rlcAttributes;
      if (!valid(values)) continue;
      const overall=average(values);
      if (overall<40 || overall>99) {
        result.errors.push(player.name+' — Overall must be between 40 and 99.');
        continue;
      }
      player.rating=overall;
      player.rlcAttributes=[...values];
    }
    return result;
  },checked,{rlcAttributes:true});
  const applied=worldRules.applyWorld;
  worldRules.applyWorld=function(base,world,market,...args) {
    market=availableMarket(base,market);
    const regions=(base?.regions || []).map(region=>({...region,teams:[...region.teams]}));
    const names=new Set(regions.flatMap(region=>region.teams.map(team=>worldRules.nameKey(team.name))));
    const drafts=Object.create(null);
    const rosters=Object.assign(Object.create(null),world?.rosters);
    const used=new Set(Object.values(rosters).flat());
    const index=worldRules.baseIndex(base,market);
    const customIds=new Set((world?.players||[]).map(player=>player.id));
    const known=ref=>ref.startsWith('c:') ? customIds.has(ref.slice(2)) :
      ref.startsWith('f:') ? index.freeAgents.has(ref.slice(2)) : index.players.has(ref.slice(2));
    for (const club of cleanClubs(world?.rlcClubs)) {
      const region=regions.find(row=>row.id===(club.tier==='B' ? club.region+'_b' : club.region));
      const key=worldRules.nameKey(club.name);
      if (!region || names.has(key)) continue;
      names.add(key);
      drafts[key]=club;
      const refs=club.rosterRefs.filter(ref=>known(ref) && !used.has(ref));
      for (const ref of refs) used.add(ref);
      const team={name:club.name,abbrev:club.abbrev,custom:true,worldEdited:true,
        seed:region.teams.length+1,colors:club.colors,
        logo:club.logo && world.art?.[club.logo] ? 'custom:'+club.logo : undefined,
        strength:club.strength,players:[]};
      if (club.tier==='B') region.teams.unshift(team);
      else region.teams.push(team);
      if (refs.length) rosters[club.name]=refs;
    }
    const result=applied.call(this,{...base,regions},world && {...world,rosters},market,...args);
    result.rlcOfficialRatings=cleanRatings(world?.rlcOfficialRatings);
    result.rlcOfficialPlayers=cleanPlayers(world?.rlcOfficialPlayers);
    if (world) for (const region of result.regions) for (const team of region.teams) for (const player of team.players) {
      const match=community.find(row=>row.handle===player.marketSource?.handle);
      if (!match) continue;
      const key=worldRules.nameKey(match.handle);
      const edit=result.rlcOfficialPlayers[key] ??= {};
      if (!edit.mmr?.some(value=>value!=null)) edit.mmr=match.mmr;
      result.rlcOfficialRatings[key] ??= match.rating;
    }

    result.rlcCreatedClubs=drafts;
    for (const region of result.regions) for (const team of region.teams) {
      const club=drafts[worldRules.nameKey(team.name)];
      if (!club) continue;
      while (team.players.length<3) {
        const i=team.players.length;
        team.players.push({name:club.roster[i] || club.name+' '+(i+1),age:19,
          rating:club.strength,potential:Math.max(70,club.strength)});
      }
    }
    result.rlcWorldAttributes=Object.fromEntries((world?.players||[]).filter(p=>valid(p.rlcAttributes))
      .map(p=>[worldRules.nameKey(p.name),p.rlcAttributes]));
    return result;
  };
  function applyClubSettings(state,real) {
    if (!real?.rlcCreatedClubs) return;
    for (const team of state.teams || []) {
      const club=real.rlcCreatedClubs[worldRules.nameKey(team.name)];
      if (!club || team.national) continue;
      if (club.budget!=null) {
        team.budget=club.budget;
        if (state.userTeamId===team.id && state.seasonStart) state.seasonStart.budget=club.budget;
      }
      if (club.wageBudget!=null) team.wageBudget=club.wageBudget;
      if (club.manager) {
        const manager=team.manager || engine.clubManager?.(state,team);
        if (manager) manager.name=club.manager;
        else {
          state.managerSeq ??= 1;
          team.manager={id:state.managerSeq++,name:club.manager,style:'balanced',since:state.currentDate,pressure:0,favs:null};
        }
      }
      if (club.coach) {
        const known=staffDb.coaches?.find(profile=>worldRules.nameKey(profile.name)===worldRules.nameKey(club.coach));
        const data=state.rlcCoaches ??= {moves:[]};
        const id='world-club-'+team.id;
        const profiles=data.customProfiles ??= [];
        if (!profiles.some(profile=>profile.id===id)) profiles.push({id,name:club.coach,nation:known?.nation,mental:known?.mental ?? 70,
          training:known?.training ?? 10,portrait:known?.portrait});
        (data.clubs ??= {})[team.id]=id;
      }
      if (club.scout) {
        team.rlcScoutName=club.scout;
        if (state.userTeamId===team.id) {
          const staff=state.staff?.find(person=>person.role==='scout');
          if (staff) {
            staff.name=club.scout;
            const source=staffDb.scouts?.find(row=>worldRules.nameKey(row[1])===worldRules.nameKey(club.scout));
            if (source) staff.rlcScout={level:source[2],speed:source[3],youth:source[4]};
          }
        }
      }
    }
  }
  function applyPlayerSettings(state,real) {
    const traits=real?.rlcWorldAttributes;
    const ratings=real?.rlcOfficialRatings;
    const edits=real?.rlcOfficialPlayers;
    if (!traits && !ratings && !edits) return state;
    for (const player of state.players||[]) {
      if (player.isUser) continue;
      const key=worldRules.nameKey(player.name);
      const edit=edits?.[key];
      if (edit) {
        for (const field of ['age','nation','potential']) if (edit[field]!=null) player[field]=edit[field];
        if (edit.composure!=null) player.rlcWorldComposure=edit.composure;
        if (edit.mmr?.some(value=>value!=null)) player.rlcWorldMmr=edit.mmr.slice();
      }
      const values=edit?.skills ?? traits?.[key];
      if (!valid(values) && Object.hasOwn(ratings || {},key)) {
        player.rating=player.ratingExact=ratings[key];
        continue;
      }
      if (!valid(values)) continue;
      const rating=average(values);
      player.rating=rating;
      player.ratingExact=rating;
      player.rlcAttributes={rating,values:[...values],offsets:values.map(value=>value-rating)};
    }
  }
  function applyWorldSettings(state,real) {
    if (!state) return;
    applyClubSettings(state,real);
    applyPlayerSettings(state,real);
  }
  const generate=engine.generateLeague;
  engine.generateLeague=Object.assign(function(options,...args) {
    const state=generate.call(this,options,...args);
    applyWorldSettings(state,options?.real);
    return state;
  },generate,{rlcApplyWorldSettings:applyWorldSettings});
}

function worldCommunityPlayers(profiles) {
  return profiles.filter(profile=>profile.role==='player' || profile.role==='creator').map(profile=>{
    const level=Math.max(0,...(profile.mmr || []).map((value,index)=>value/[1345,1860,1855][index]));
    const rating=profile.rating ?? Math.min(95,Math.round(45+38*(level || profile.level || .9)));
    return {handle:profile.name,rating,age:22,mmr:profile.mmr,region:profile.region||'na'};
  });
}

function worldPlayerDefaults(league, readRoster) {
  const profiles = {};
  if (!league?.makeRand || !league.generateLeague) return profiles;
  for (const year of [2026, 2027]) {
    const real = readRoster(year);
    const teamName = real?.regions?.[0]?.teams?.[0]?.name;
    if (!teamName) continue;
    const state = league.generateLeague({mode:'manager',teamName,real,rosterYear:year,
      calendar:'rlcs',startDate:'2026-10-25'},league.makeRand(year));
    league.ensureClubManagers?.({...state,mode:'player'});
    profiles.staff ??= {};
    profiles.staff[year]={
      manager:state.teams.filter(team=>!team.national).map(team=>team.manager?.name).filter(Boolean),
      scout:(state.staff || []).filter(person=>person.role==='scout').map(person=>person.name)
    };
    profiles[year] = Object.fromEntries(state.players.filter(player=>player.real && !player.isUser).map(player=>[
      player.name.trim().toLowerCase(), {rating:player.rating,age:player.age,potential:player.potential,
        nation:player.nation,composure:player.rlcComposure?.base,skills:player.rlcAttributes?.values}
    ]));
  }
  return profiles;
}

function installWorldAttributeUi(makeRules, defaults, coaches, community = []) {
  if (typeof wPlayerFormHtml!=='function' || wPlayerFormHtml.rlcAttributes) return;
  // Some Hub builds expose the form without the full roster editor.
  if(typeof wBaseTeam!=='function'||typeof wRoster!=='function'||typeof wSetRoster!=='function'||
     typeof wPlacement!=='function'||typeof wLeftHtml!=='function'||typeof wTeamPanelHtml!=='function'){
    console.warn('Overhaul: incomplete Hub world editor. Keeping native editor.');
    return;
  }
  const R=makeRules();
  const tr=(en,fr)=>/^fr\b/i.test(S?.lang || document.documentElement.lang)?fr:en;
  const average = values => values.reduce((sum,value)=>sum+value,0)/values.length;
  const scaleSkills = (values, rating) => {
    const previous = average(values);
    return R.stats(rating,values.map(value=>previous ? value*rating/previous-rating : 0));
  };
  const editPlayer=ref=>{
    const player=wBasePlayer(ref);
    if (!player) return;
    const key=wNameKey(player.name), prior=wEd.world.rlcOfficialPlayers?.[key] || {};
    const defaultsForYear=defaults?.[wEd.world.rosterYear];
    const profile=defaultsForYear?.[player.name.trim().toLowerCase()] || player;
    const rating=prior.skills ? average(prior.skills) : wEd.world.rlcOfficialRatings?.[key] ?? profile.rating ?? 60;
    const skills=prior.skills || (profile.skills ? scaleSkills(profile.skills,rating) : R.stats(rating,Array(8).fill(0)));
    const age=prior.age??profile.age, potential=prior.potential??profile.potential, composure=prior.composure??profile.composure;
    const nation=prior.nation??profile.nation??'';
    const dialog=document.createElement('dialog');
    const input=(key,label,value,min,max)=>'<label class="wed-field"><span>'+esc(label)+
      '</span><input type="number" step="'+(key==='rating' ? 0.125 : 1)+'" name="'+key+'" min="'+min+'" max="'+max+'" value="'+esc(value??'')+'"></label>';
    dialog.className='rlc-we-player-dialog';
    dialog.innerHTML='<form class="wed-panel"><div class="wed-club">'+wFaceHtml(wPlayerView(ref),'big')+
      '<h2>'+esc(player.name)+'</h2></div><section class="rlc-we-section"><h3>'+tr('Player profile','Profil joueur')+'</h3><div class="wed-row3">'+input('rating',tr('Overall','Note générale'),rating,40,99)+
      input('age',tr('Age','Âge'),age,13,65)+input('potential',tr('Potential','Potentiel'),potential,40,100)+
      '<label class="wed-field"><span>'+tr('Nationality','Nationalité')+'</span><input name="nation" maxlength="40" value="'+esc(nation)+'"></label>'+
      input('composure',tr('Composure','Sang-froid'),composure,0,100)+'</div></section>'+
      '<section class="rlc-we-section"><h3>'+tr('Competitive rating','Classement')+'</h3><div class="wed-row3">'+
      [0,1,2].map(i=>input('mmr'+i,(i+1)+'v'+(i+1)+' MMR',prior.mmr?.[i] ?? player.mmr?.[i],0,4000)).join('')+'</div></section>'+
      '<section class="rlc-we-section"><h3>'+tr('Attributes','Attributs')+'</h3><div class="wed-row3">'+
      R.attributes.map((attr,i)=>input('skill'+i,tr(attr[1],attr[2]),skills[i],0,100)).join('')+
      '</div></section><div class="btnrow"><button class="btn primary">'+tr('Save','Enregistrer')+'</button>'+
      '<button class="btn ghost" type="button" data-cancel>'+tr('Cancel','Annuler')+'</button></div></form>';
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    const form=dialog.querySelector('form');
    const overallInput=form.elements.rating;
    const skillInputs=R.attributes.map((_,i)=>form.elements['skill'+i]);
    const readSkills=()=>skillInputs.map(control=>control.valueAsNumber);
    let skillProfile=[...skills];
    overallInput.addEventListener('change',()=>{
      if (!overallInput.value || !overallInput.validity.valid) return;
      scaleSkills(skillProfile,overallInput.valueAsNumber).forEach((value,i)=>skillInputs[i].value=value);
    });
    for (const control of skillInputs) control.addEventListener('input',()=>{
      const values=readSkills();
      if (!skillInputs.every(field=>field.value && field.validity.valid)) return;
      skillProfile=values;
      overallInput.value=average(values);
    });
    dialog.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      const number=key=>fields.get(key)==='' ? undefined : Number(fields.get(key));
      const nextSkills=readSkills();
      const editedSkills=nextSkills.some((value,i)=>value!==skills[i]);
      if (editedSkills && (!nextSkills.every(Number.isInteger) || nextSkills.reduce((sum,value)=>sum+value,0)/8<40 ||
          nextSkills.reduce((sum,value)=>sum+value,0)/8>99)) {
        wStatus(tr('Overall must be between 40 and 99.','La note générale doit être comprise entre 40 et 99.'));
        return;
      }
      if (editedSkills) (wEd.world.rlcOfficialRatings ??= {})[key]=Math.round(average(nextSkills));
      (wEd.world.rlcOfficialPlayers ??= {})[key]={
        age:number('age')===age ? prior.age : number('age'),
        potential:number('potential')===potential ? prior.potential : number('potential'),
        nation:fields.get('nation')===nation ? prior.nation : fields.get('nation'),
        composure:number('composure')===composure ? prior.composure : number('composure'),
        mmr:[0,1,2].map(i=>number('mmr'+i)),skills:editedSkills ? nextSkills : prior.skills
      };
      wSaveSoon();
      dialog.close();
      wRefresh();
    };
    document.body.append(dialog);
    dialog.showModal();
  };
  if (typeof openWorld==='function') {
    const nativeOpen=openWorld;
    openWorld=async function(...args) {
      const result=await nativeOpen.apply(this,args);
      if (!wEd?.world || wEd.id!==args[0]) return result;
      const key=name=>wNameKey(name).replace(/^mel0nguyz$/,'melonguyz');
      const known=new Set([...(wEd.freeAgents || []).map(player=>key(player.name)),
        ...wEd.base.flatMap(region=>region.teams.flatMap(team=>team.players.map(player=>key(player.name))))]);
      wEd.freeAgents=[...(wEd.freeAgents || []),...community.filter(row=>!known.has(key(row.handle))).map(row=>({
        ref:'f:'+row.handle,name:row.handle,rating:row.rating,age:row.age,mmr:row.mmr,freeAgent:true
      }))];
      render();
      return result;
    };
  }
  if (typeof worldEdHtml==='function') {
    const nativeEditor=worldEdHtml;
    worldEdHtml=Object.assign(function (...args) {
      const html=nativeEditor.apply(this,args);
      if (wTab!=='clubs' || !wEd?.base?.length) return html;
      const view=document.createElement('template');
      view.innerHTML=html;
      view.content.querySelector('.wed-tabs')?.insertAdjacentHTML('beforeend',
        '<button type="button" class="btn primary sm" data-rlc-create-club>'+tr('Create a club','Créer une structure')+'</button>');
      return view.innerHTML;
    },nativeEditor);
  }
  const allClubs=()=>wEd?.world?.rlcClubs || [];
  const clubFor=name=>allClubs().find(club=>club.name===name);
  const knownBaseTeam=wBaseTeam, nativeRoster=wRoster, nativeSetRoster=wSetRoster;
  const nativePlacement=wPlacement, nativeDrop=typeof wDrop==='function'?wDrop:null, nativeLeft=wLeftHtml;
  const cluster=club=>{
    const regions=wEd.base;
    const id=club.tier==='B' && regions.some(region=>region.id===club.region+'_b') ? club.region+'_b' : club.region;
    return regions.findIndex(region=>region.id===id);
  };
  const draftRoster=club=>{
    if (Array.isArray(club.rosterRefs) && (club.rosterRefs.length || !club.roster?.some(Boolean))) return club.rosterRefs;
    const candidates=[...wEd.base.flatMap(region=>region.teams.flatMap(team=>team.players||[])),
      ...(wEd.freeAgents||[]), ...wEd.world.players.map(player=>({...player,ref:'c:'+player.id}))];
    return (club.roster || []).map(name=>candidates.find(player=>wNameKey(player.name)===wNameKey(name))?.ref)
      .filter(Boolean);
  };
  wBaseTeam=function(name) {
    const base=knownBaseTeam.apply(this,arguments), club=clubFor(name);
    return base || (club && {...club,players:[],logo:club.logo?'custom:'+club.logo:null});
  };
  wRoster=function(name) {
    const club=clubFor(name);
    return club ? draftRoster(club).slice() : nativeRoster.apply(this,arguments);
  };
  wSetRoster=function(name,refs) {
    const club=clubFor(name);
    if (!club) return nativeSetRoster.apply(this,arguments);
    club.rosterRefs=refs.slice();
    delete club.roster;
  };
  wPlacement=function() {
    const positions=nativePlacement.apply(this,arguments);
    for (const club of allClubs()) wRoster(club.name).forEach((ref,slot)=>positions.set(ref,{team:club.name,slot}));
    return positions;
  };
  if(nativeDrop)wDrop=function(name,slot) {
    const club=clubFor(name);
    if (!club) return nativeDrop.apply(this,arguments);
    const refs=wRoster(name);
    if (slot<0 || slot>=refs.length) return false;
    refs.splice(slot,1);
    wSetRoster(name,refs);
    return true;
  };
  wLeftHtml=function() {
    const html=nativeLeft.apply(this,arguments);
    if (wTab!=='clubs' || !wEd?.base?.length) return html;
    const rows=allClubs().filter(club=>cluster(club)===wRegion).map(club=>
      '<button class="wed-team'+(wTeam===club.name?' on':'')+'" data-action="w-team" data-team="'+esc(club.name)+'">'+
      wCrest(wTeamView(club.name),'small')+'<span class="wed-team-name">'+esc(club.name)+'</span>'+
      '<span class="wed-mark">Tier '+(club.tier==='B'?'B':'A')+'</span></button>').join('');
    return html.replace(/(<div class="wed-list">)/,'$1'+rows);
  };
  const teamPanel=wTeamPanelHtml;
  wTeamPanelHtml=function(...args) {
    const html=teamPanel.apply(this,args);
    const rows=html.replace(/(<button[^>]*data-action="w-slot" data-slot="(\d+)"[^>]*>)/g,(match,button,index)=>{
      const ref=wRoster(wTeam)[Number(index)];
      return ref && !ref.startsWith('c:') ? '<button type="button" class="btn ghost sm" data-rlc-edit-pro="'+esc(ref)+'">'+tr('Edit','Modifier')+'</button>'+button : match;
    });
    const club=clubFor(wTeam);
    if (!club) return rows;
    const view=document.createElement('template');
    view.innerHTML=rows;
    const controls=view.content.querySelector('.wed-replace');
    if (controls) controls.outerHTML='<div class="wed-acts"><button type="button" class="btn ghost sm" data-rlc-edit-club>'+
      tr('Club settings','Paramètres du club')+'</button></div>';
    const sub=view.content.querySelector('.wed-club-sub');
    const region=wEd.base.find(entry=>entry.id===club.region);
    if (sub) sub.textContent=(region?.name || club.region)+' · Tier '+(club.tier==='B'?'B':'A');
    for (const button of view.content.querySelectorAll('[data-action="w-slot"]')) {
      const row=button.parentElement;
      if (!row.querySelector('[data-action="w-drop"]')) button.insertAdjacentHTML('afterend',
        '<button class="btn ghost sm" data-action="w-drop" data-slot="'+button.dataset.slot+'">'+tr('Remove','Retirer')+'</button>');
    }
    return view.innerHTML;
  };
  function clubSheet(current) {
    const world=wEd.world, clubs=world.rlcClubs ??= [];
    const creating=!current, club=current || {};
    const dialog=document.createElement('dialog');
    dialog.className='rlc-we-player-dialog rlc-we-club-dialog';
    const options=wEd.base.filter(region=>!region.id.endsWith('_b')).map(region=>'<option value="'+esc(region.id)+'"'+
      (region.id===(club.region || wEd.base[wRegion]?.id.replace(/_b$/,''))?' selected':'')+'>'+esc(region.name)+'</option>').join('');
    const field=(key,label,type='text',settings='')=>'<label class="wed-field"><span>'+esc(label)+
      '</span><input name="'+key+'" type="'+type+'" '+settings+' value="'+esc(club[key] ?? '')+'"></label>';
    const staff=defaults?.staff?.[world.rosterYear] || {};
    const names={
      manager:staff.manager || [],
      coach:[...(coaches || []),...(world.rlcStaff?.coaches || []).map(profile=>profile.name)],
      scout:[...(staff.scout || []),...R.market.map(row=>row[1])]
    };
    const staffField=(key,label)=>'<div>'+field(key,label,'text','maxlength="32" autocomplete="off" data-staff')+
      '<div data-staff-options aria-label="'+esc(label)+'"></div></div>';
    dialog.innerHTML='<form class="wed-panel"><h2>'+esc(club.name || tr('Create a club','Créer une structure'))+'</h2>'+
      '<section class="rlc-we-section"><div class="wed-row2">'+
      field('name',tr('Club name','Nom du club'),'text','required maxlength="32"')+field('abbrev','Tag','text','required pattern="[A-Za-z0-9]{2,4}" maxlength="4"')+
      '<label class="wed-field"><span>'+tr('Region','Région')+'</span><select name="region">'+options+'</select></label>'+
      '<label class="wed-field"><span>Tier</span><select name="tier"><option value="A">Tier A</option>'+
      '<option value="B"'+(club.tier==='B'?' selected':'')+'>Tier B</option></select></label></div></section>'+
      (creating?'':'<section class="rlc-we-section"><h3>'+tr('Club appearance','Apparence du club')+'</h3><div class="wed-row3">'+
      [0,1].map(i=>'<label class="wed-field"><span>'+tr('Colour','Couleur')+' '+(i+1)+
        '</span><input type="color" name="color'+i+'" value="'+esc(club.colors?.[i] || (i?'#86b8d4':'#253c52'))+'"></label>').join('')+
      '<div class="wed-field"><span>'+tr('Club logo','Logo du club')+'</span><button type="button" class="btn" data-logo>'+
        tr('Choose an image','Choisir une image')+'</button><output data-logo-state>'+ (club.logo?tr('Image selected','Image sélectionnée'):'')+'</output></div></div></section>'+
      '<section class="rlc-we-section"><h3>'+tr('Finances and staff','Finances et personnel')+'</h3><div class="wed-row3">'+
      field('budget',tr('Transfer budget','Budget transferts'),'number','min="0" max="1000000000"')+
      field('wageBudget',tr('Weekly wage budget','Budget salaires par semaine'),'number','min="0" max="1000000"')+
      staffField('manager','Manager')+staffField('coach',tr('Head coach','Entraîneur'))+
      staffField('scout',tr('Scout','Recruteur'))+'</div></section>')+
      '<p role="status"></p><div class="btnrow"><button class="btn primary">'+tr('Save','Enregistrer')+'</button>'+
      '<button class="btn ghost" type="button" data-cancel>'+tr('Cancel','Annuler')+'</button>'+
      (creating?'':'<button class="btn ghost" type="button" data-remove>'+tr('Remove club','Retirer la structure')+'</button>')+
      '</div></form>';
    for (const input of dialog.querySelectorAll('input[data-staff]')) {
      const results=input.closest('label').nextElementSibling;
      const candidates=[...new Set(names[input.name].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
      const suggest=()=>{
        const query=wNameKey(input.value);
        const matches=candidates.filter(name=>!query || wNameKey(name).includes(query)).slice(0,8);
        results.replaceChildren(...matches.map(name=>{
          const button=document.createElement('button');
          button.type='button';
          button.className='btn ghost sm';
          button.textContent=name;
          button.onclick=()=>{input.value=name;results.replaceChildren();};
          return button;
        }));
      };
      input.addEventListener('focus',suggest);
      input.addEventListener('input',suggest);
      input.addEventListener('compositionend',suggest);
      input.addEventListener('keydown',event=>{
        if (event.key==='ArrowDown' && results.firstElementChild) {
          event.preventDefault();
          results.firstElementChild.focus();
        }
      });
      input.parentElement.parentElement.addEventListener('focusout',event=>{
        if (!event.currentTarget.contains(event.relatedTarget)) results.replaceChildren();
      });
    }
    let logo=club.logo, pendingArt;
    const status=dialog.querySelector('[role=status]');
    const logoButton=dialog.querySelector('[data-logo]');
    if (logoButton) logoButton.onclick=async()=>{
      const picked=await window.hub.pickProfileImage();
      if (!picked?.ok || !dialog.open) return;
      const fit=await fitArt(picked.dataUrl,'logo');
      if (!fit || !dialog.open) return;
      pendingArt=fit.dataUrl;
      dialog.querySelector('[data-logo-state]').textContent=tr('Image selected','Image sélectionnée');
    };
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
    const remove=dialog.querySelector('[data-remove]');
    if (remove) remove.onclick=()=>{
      clubs.splice(clubs.indexOf(current),1);
      wTeam=null;
      dialog.close();
      render();
      wSaveSoon();
    };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const f=new FormData(event.currentTarget);
      const name=f.get('name').trim(), abbrev=f.get('abbrev').trim().toUpperCase();
      if (!name || creating && clubs.length>=64 ||
          [...clubs.filter(entry=>entry!==current),...wEd.base.flatMap(region=>region.teams)].some(team=>wNameKey(team.name)===wNameKey(name))) {
        status.textContent=tr('Choose a unique club name.','Choisis un nom de structure unique.');
        return;
      }
      const submit=event.submitter;
      if (submit) submit.disabled=true;
      try {
        if (pendingArt) {
          await wSaveNow();
          const result=await window.hub.worldAddArt(wEd.id,pendingArt);
          if (!result?.ok || !dialog.open || wEd?.world!==world) {
            status.textContent=tr('The image could not be saved.','Le logo n’a pas pu être enregistré.');
            return;
          }
          logo=result.key;
          (world.art ??= {})[logo]=pendingArt;
        }
        const num=key=>f.get(key)===''?undefined:Number(f.get(key));
        const values={name,abbrev,region:f.get('region'),tier:f.get('tier')};
        if (!creating) Object.assign(values,{logo,budget:num('budget'),wageBudget:num('wageBudget'),
          colors:[f.get('color0'),f.get('color1')],manager:f.get('manager'),coach:f.get('coach'),scout:f.get('scout')});
        Object.assign(club,values);
        if (creating) clubs.push(club);
        const region=cluster(club);
        if (region>=0) wRegion=region;
        wTeam=club.name;
        wPick=null;
        dialog.close();
        render();
        wSaveSoon();
      } finally { if (submit) submit.disabled=false; }
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  document.addEventListener('click',event=>{
    const edit=event.target.closest?.('[data-rlc-edit-pro]');
    if (edit && wEd) { editPlayer(edit.dataset.rlcEditPro); return; }
    const button=event.target.closest?.('[data-rlc-create-club],[data-rlc-edit-club]');
    if (button && wEd) clubSheet(button.hasAttribute('data-rlc-edit-club') ? clubFor(wTeam) : undefined);
  },true);
  const form=wPlayerFormHtml;
  wPlayerFormHtml=Object.assign(function(...args) {
    const html=form.apply(this,args), player=wPlayer && wMade(wPlayer);
    if (!player) return html;
    const fragment=document.createElement('template');
    fragment.innerHTML=html;
    const fields=fragment.content.querySelector('#w-p-rating')?.closest('.wed-field');
    if (!fields) return html;
    const values=player.rlcAttributes || R.stats(player.rating,Array(8).fill(0));
    fields.innerHTML='<span>'+tr('Overall','Note générale')+'</span><input type="number" min="40" max="99" step=".125" data-rlc-world-overall value="'+player.rating+'">';
    const label=R.attributes.map((attr,i)=>'<label class="wed-field"><span>'+esc(tr(attr[1],attr[2]))+
      '</span><input type="number" min="0" max="100" step="1" data-rlc-world-attr="'+i+'" value="'+
      Math.round(values[i])+'"></label>').join('');
    fields.closest('.wed-row3')?.insertAdjacentHTML('afterend','<div class="wed-row3 rlc-world-attributes">'+label+'</div>');
    return fragment.innerHTML;
  },form,{rlcAttributes:true});
  document.addEventListener('input',event=>{
    const control=event.target.closest?.('[data-rlc-world-attr]');
    if (!control || !wPlayer || control.value==='') return;
    const item=wMade(wPlayer);
    if (!item) return;
    const values=item.rlcAttributes ||= R.stats(item.rating,Array(8).fill(0)).map(Math.round);
    values[Number(control.dataset.rlcWorldAttr)]=R.cap(Math.round(Number(control.value)),0,100);
    item.rating=values.reduce((sum,value)=>sum+value,0)/8;
    const output=document.querySelector('[data-rlc-world-overall]');
    if (output) output.value=String(item.rating);
    wSaveSoon();
  },true);
  document.addEventListener('change',event=>{
    const control=event.target.closest?.('[data-rlc-world-overall]');
    if (!control || !wPlayer || !control.value || !control.validity.valid) return;
    const player=wMade(wPlayer);
    if (!player) return;
    const rating=control.valueAsNumber;
    const skills=player.rlcAttributes || R.stats(player.rating,Array(8).fill(0));
    player.rlcAttributes=scaleSkills(skills,rating);
    player.rating=rating;
    const form=control.closest('.wed-panel') || document;
    form.querySelectorAll('[data-rlc-world-attr]').forEach((input,i)=>input.value=player.rlcAttributes[i]);
    wSaveSoon();
  },true);
}

module.exports={installWorldAttributes,installWorldAttributeUi,worldPlayerDefaults,worldCommunityPlayers};

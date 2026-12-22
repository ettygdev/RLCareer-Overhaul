'use strict';

function installCareerRankedUi(rules) {
  if (typeof homeHtml !== 'function' || typeof BIG_LISTS === 'undefined' ||
      typeof window.hub?.setDayNote !== 'function' || document.getElementById('rlc-ranked-style')) return;
  const t = (en, fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const modes = [1,2,3];
  const title = () => t('Career Ranked', 'Classé de carrière')+' · S'+(C()?.rlcSeason?.number||25);
  function standing(mmr,size){
    const games=C().rlcSeason?.placements?.[size]||0;
    return games<10?t('Placement ','Placement ')+games+'/10':rankName(mmr,size);
  }
  let pressQuestion;
  const pressKey=p=>JSON.stringify([S.saveId,C().userPlayerId,p.club,p.id,p.us,p.them,p.opponent,t('en','fr')]);
  let questionRun=0;
  async function askReporter(p,key){
    const token=++questionRun;
    if(!window.rlcAiEnabled?.()||p.choice||pressQuestion?.key===key)return;
    const field=screen.querySelector('[data-press-question]');
    if(!field)return;
    const fallback=field.textContent;
    const controls=[...screen.querySelectorAll('button:not([data-press-choice="skip"])')];
    field.textContent=t('The reporter is preparing a question…','Le journaliste prépare sa question…');
    field.setAttribute('aria-busy','true');
    controls.forEach(b=>b.disabled=true);
    let timer;
    try{
      const answer=await Promise.race([window.rlcRewriteDm({publicTopic:'interview',lang:t('en','fr'),character:{register:'professional'},
        message:p.priorAnswer||fallback,background:[p.kind||'series',p.opponent,p.us!=null?p.us+'–'+p.them:'',p.priorQuestion||''].join(' · '),
        followup:!!p.priorAnswer}),new Promise(resolve=>{timer=setTimeout(resolve,15000)})]);
      if(token!==questionRun||onAir!==key||!pressDue()||pressKey(C().rlcPress)!==key)return;
      if(typeof answer==='string'&&answer.trim().endsWith('?')&&answer!==p.priorQuestion&&window.rlcAiEnabled?.())
        pressQuestion={key,text:answer.trim()};
    }catch{}finally{
      clearTimeout(timer);
      if(token===questionRun&&field.isConnected){
        field.textContent=pressQuestion?.key===key?pressQuestion.text:fallback;
        field.removeAttribute('aria-busy');
        controls.forEach(b=>b.disabled=false);
      }
    }
  }
  function interview(c){
    const p=c.rlcPress;
    if(!p||p.club!==c.userTeamId||p.choice==='skip')return '';
    const won=p.us>p.them;
    const ai=window.rlcAiEnabled?.();
    const topics={
      contract:[t('Why sign this contract?','Pourquoi avoir signé ce contrat ?'),t('Thank the team','Remercier le collectif'),t('Promise titles','Promettre des titres'),t('Let results speak','Laisser parler les résultats')],
      rumor:[t('How do you respond to the rumor?','Que répondez-vous à cette rumeur ?'),t('Back the team','Soutenir le collectif'),t('Keep options open','Rester ouvert aux offres'),t('Avoid speculation','Éviter les spéculations')],
      drama:[t('How do you see this dispute ending?','Comment sortir de ce conflit ?'),t('Talk in private','Proposer de discuter en privé'),t('Stand by your words','Maintenir ses propos'),t('Move on','Tourner la page')]
    }[p.kind];
    const question=ai&&pressQuestion?.key===pressKey(p)?pressQuestion.text:p.question?t(...p.question):topics?topics[0]:
      won?t('What made the difference today?','Qu’est-ce qui a fait la différence aujourd’hui ?'):t('Where did the series slip away?','Où avez-vous perdu le fil de la série ?');
    const choices=[
      ['team',won?t('Credit the team','Féliciter l’équipe'):t('Take responsibility','Assumer la défaite')],
      ['bold',won?t('Call out our rivals','Provoquer nos rivaux'):t('Blame the rotations','Critiquer les rotations')],
      ['quiet',t('Focus on practice','Parler du travail à venir')],
      ['skip',t('No comment','Sans commentaire')]
    ];
    if(topics)for(let i=0;i<3;i++)choices[i][1]=topics[i+1];
    if(p.priorAnswer)for(let i=0;i<3;i++)choices[i][1]=[t('Focus on the team','Revenir au collectif'),t('Stand by my answer','Maintenir ma position'),t('Let results speak','Laisser parler les résultats')][i];
    for(const [id,pair] of Object.entries(p.options||{}))choices.splice(-1,0,[id,t(...pair)+(id==='leak'?t(' (fine)',' (amende)'):id==='exit'?t(' (official request)',' (demande officielle)'):'')]);
    const who=c.players?.find(v=>v.id===c.userPlayerId)?.name||t('You','Toi');
    const subtitle=p.kind==='contract'?t('Signing day','Signature de contrat'):p.kind==='rumor'?t('Transfer window','Mercato'):p.kind==='drama'?t('Press conference','Conférence de presse'):t('Post-match','Après-match');
    const header='<div class="pr-banner"><div class="pr-mic"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="11" y="2" width="10" height="17" rx="5"/><path d="M6 13a10 10 0 0 0 20 0M16 23v6m-7 0h14"/></svg></div>'+
      '<div><small>'+esc(subtitle)+'</small><h2>'+esc(who)+'</h2><div>'+esc(p.opponent)+(topics?'':' · '+p.us+' – '+p.them)+'</div></div>'+
      '<span class="pr-live">'+(p.choice?t('PUBLISHED','PUBLIÉ'):t('ON AIR','EN DIRECT'))+'</span></div>';
    const impacts={quiet:t('Measured response','Réponse mesurée'),team:t('Team support','Soutien au collectif'),back:t('Teammate defended','Coéquipier défendu'),coach:t('Coach criticised','Critique du coach'),club:t('Management criticised','Critique de la direction'),taunt:t('Rival challenged','Provocation du rival'),bold:t('Bold statement','Déclaration tranchée'),promise:t('Victory promised','Promesse de victoire'),exit:t('Desire to leave','Envie de départ'),sorry:t('Public apology','Excuses publiques')};
    const answer=([id,line])=>'<button data-press-choice="'+id+'">'+esc(line)+'</button>';
    const extra=choices.slice(3,-1);
    if(p.choice)return header+'<div class="pr-body"><small>'+t('YOUR STATEMENT','TA DÉCLARATION')+'</small><blockquote>« '+esc(p.statement||'')+' »</blockquote><p>'+
      esc([impacts[p.interpretation]||'',p.gain?'+'+p.gain+t(' followers',' abonnés'):'',p.mood?t('Morale ','Moral ')+(p.mood>0?'+':'')+p.mood:'',p.clubTrust?t('Club trust ','Confiance du club ')+(p.clubTrust>0?'+':'')+p.clubTrust:'',p.fine?'−'+p.fine+' $':''].filter(Boolean).join(' · '))+'</p>'+
      '<button class="pr-main" data-press-end>'+t('Finish interview','Terminer l’interview')+'</button></div>';
    return header+'<div class="pr-body"><div class="pr-top"><small>'+t('REPORTER','JOURNALISTE')+'</small>'+
      '<small>'+(p.followup?t('Final question','Dernière question'):'1 / 2')+'</small></div>'+
      (p.priorAnswer?'<p class="pr-note">« '+esc(p.priorAnswer)+' »</p>':'')+
      '<blockquote aria-live="polite" data-press-question>'+esc(question)+'</blockquote>'+
      '<div class="pr-top"><small>'+t('YOUR ANSWER','TA RÉPONSE')+'</small><button class="pr-link" data-press-write>'+t('Write my answer','Écrire ma réponse')+'</button></div>'+
      '<div class="pr-choices">'+choices.slice(0,3).map(answer).join('')+(extra.length?'<details><summary>'+t('Other statements','Autres prises de position')+'</summary><div class="pr-extra">'+extra.map(answer).join('')+'</div></details>':'')+'</div>'+
      '<div class="pr-free" hidden><textarea maxlength="240" rows="3" aria-label="'+t('Your statement','Ta déclaration')+'" placeholder="'+t('Your own words…','Ta réponse sera publiée telle quelle…')+'"></textarea>'+
      '<div class="pr-note" role="status" data-impact-status>'+(ai?t('Local AI interprets your words. Your answer is published verbatim.','L’IA locale interprète tes propos. Ta réponse sera publiée telle quelle.'):t('Local AI is off. Your response will be treated as neutral.','IA locale désactivée. Ta réponse sera considérée comme neutre.'))+'</div>'+
      '<button class="pr-main" data-press-choice="written">'+t('Publish answer','Publier ma réponse')+'</button></div>'+
      '<button class="pr-link" data-press-choice="skip">'+t('No comment','Sans commentaire')+'</button></div>';
  }
  const screen=document.createElement('dialog');
  screen.className='rlc-studio';screen.setAttribute('aria-label','Interview');
  const cssPress=document.createElement('style');
  cssPress.textContent=`
    dialog.rlc-studio{position:fixed;inset:0;margin:auto;transform:none;width:min(790px,94vw);height:fit-content;max-height:90dvh;max-width:94vw;overflow:auto;overscroll-behavior:contain;padding:0;border:0;border-radius:4px;background:var(--panel,#3f2054);color:var(--text,#fff);font:inherit;box-shadow:0 24px 90px #13081f99;overflow-wrap:anywhere}
    .rlc-studio::backdrop{background:rgba(20,7,32,.76);backdrop-filter:blur(5px)}
    .rlc-studio .pr-banner{display:flex;align-items:center;gap:18px;padding:clamp(16px,3vw,26px) 5%;background-color:var(--navy-1,#331a45);background-image:var(--stripes);border-bottom:4px solid var(--accent,#d81356);position:relative;isolation:isolate;overflow:hidden}
    .rlc-studio .pr-banner:before{content:'';position:absolute;inset:0 -4% 0 auto;width:32%;background:var(--panel-2,#4b2764);transform:skewX(-28deg);z-index:-1}
    .rlc-studio .pr-mic{background:var(--accent,#d81356);color:var(--accent-ink,#fff);display:grid;place-items:center;width:56px;height:62px;flex-shrink:0;transform:skewX(-10deg)}
    .rlc-studio .pr-mic svg{width:32px;height:32px;transform:skewX(10deg)}
    .rlc-studio h2{color:inherit;font:inherit;font-size:clamp(23px,3vw,34px);line-height:1.1;font-weight:800;letter-spacing:-.02em;margin:4px 0}
    .rlc-studio .pr-live{margin-left:auto;white-space:nowrap;align-self:start;display:flex;gap:7px;align-items:center;font-size:12px;font-weight:700;letter-spacing:.08em}
    .rlc-studio .pr-live:before{content:'';height:8px;width:8px;border-radius:50%;background:var(--head,#ff8d95)}
    .rlc-studio .pr-body{padding:clamp(14px,3vw,26px) 5% 16px}
    .rlc-studio .pr-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .rlc-studio small{color:var(--head,#ff8d95);font-size:12px;letter-spacing:.09em;font-weight:700;text-transform:uppercase}
    .rlc-studio blockquote{margin:6px 0 18px;font-size:clamp(19px,2.4vw,25px);line-height:1.26;font-weight:600;user-select:text}
    .rlc-studio .pr-choices:not([hidden]),.rlc-studio .pr-extra{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr));gap:7px}
    .rlc-studio details{grid-column:1/-1}
    .rlc-studio summary{cursor:pointer;color:var(--text-dim,#c3b0d4);padding:9px 0}
    .rlc-studio :is(button,textarea){background:var(--panel-2,#4b2764);color:inherit;border:0;border-radius:3px;padding:13px;font:inherit;font-weight:600;white-space:normal;text-align:left;cursor:pointer;line-height:1.3}
    .rlc-studio button:hover,.rlc-studio button:focus-visible{background:var(--raise,#57327a);box-shadow:inset 4px 0 var(--head,#ff8d95)}
    .rlc-studio button:disabled{opacity:.6;cursor:progress}
    .rlc-studio .pr-link{background:none;color:var(--teal-deep,#7fe3ea);padding:9px 8px}
    .rlc-studio .pr-main{display:block;width:100%;margin-top:12px;background:var(--accent,#d81356);color:var(--accent-ink,#fff);text-align:center}
    .rlc-studio .pr-main:hover{background:var(--accent-deep,#ca121e)}
    .rlc-studio textarea{display:block;cursor:text;width:100%;box-sizing:border-box;resize:vertical;margin:0 0 10px;user-select:text;font-weight:400;background:var(--navy-1,#331a45);outline-color:var(--teal,#2ec9d3)}
    .rlc-studio textarea::placeholder,.rlc-studio .pr-note{color:var(--text-dim,#c3b0d4);font-size:14px}
    .rlc-studio .pr-body p{margin-bottom:14px}
    @media(max-width:520px){.rlc-studio .pr-mic{display:none}.rlc-studio .pr-banner{gap:6px}.rlc-studio .pr-live{font-size:10px}}
  `;
  document.head.appendChild(cssPress);
  let onAir='',pressBusy=false,finished=false;
  function showPress(){
    const c=S?.career,p=c?.rlcPress;
    if(!c||!p||c.mode!=='player'||c.freeAgency||c.liveGame||c.pendingMatch!=null||p.club!==c.userTeamId||
        p.choice&&(!finished||onAir!==pressKey(p))){
      if(screen.open)screen.close();onAir='';finished=false;return;
    }
    const key=pressKey(p);
    if(key===onAir&&screen.open)return;
    if(!document.body)return;
    if(!screen.isConnected)document.body.appendChild(screen);
    onAir=key;screen.innerHTML=interview(c);
    if(!screen.open)screen.showModal();
    screen.scrollTop=0;
    if(!p.choice)void askReporter(p,key);
  }
  screen.addEventListener('cancel',e=>{e.preventDefault();if(finished){finished=false;showPress()}});
  screen.addEventListener('keydown',e=>e.stopPropagation());
  const pressDue=()=>{const c=S?.career,p=c?.rlcPress;return p&&!p.choice&&c.mode==='player'&&!c.freeAgency&&p.club===c.userTeamId&&!c.liveGame&&c.pendingMatch==null};
  if(typeof render==='function'){
    const originalRender=render;
    render=function(...args){const result=originalRender.apply(this,args);queueMicrotask(showPress);return result};
  }
  if(typeof advanceStep==='function'){
    const step=advanceStep;
    advanceStep=async function(...args){
      if(pressDue()){stopAutoAdvance();showPress();return}
      const result=await step.apply(this,args);
      if(pressDue()){stopAutoAdvance();showPress()}
      return result;
    };
  }
  window.rlcPressDue=pressDue;
  window.rlcShowPress=showPress;
  if(typeof renderWindows==='function'){
    const priorWindows=renderWindows;
    renderWindows=function(...args){const result=priorWindows.apply(this,args);queueMicrotask(showPress);return result};
  }
  queueMicrotask(showPress);
  screen.addEventListener('click',async event=>{
    const button=event.target.closest?.('button');
    if(!button||button.disabled||pressBusy||!C()?.rlcPress)return;
    if(button.hasAttribute('data-press-end')){finished=false;showPress();return}
    if(button.hasAttribute('data-press-write')){
      const field=screen.querySelector('.pr-free');
      field.hidden=!field.hidden;screen.querySelector('.pr-choices').hidden=!field.hidden;
      button.textContent=field.hidden?t('Write my answer','Écrire ma réponse'):t('Suggested answers','Réponses proposées');
      if(!field.hidden)field.querySelector('textarea').focus();
      return;
    }
    const choice=button.dataset.pressChoice;
    if(!choice)return;
    const save=S.saveId,p=C().rlcPress;
    if(pressKey(p)!==onAir)return;
    let text=p.id+'/'+choice+t('','/fr');
    if(choice==='written'){
      const input=screen.querySelector('textarea'),statement=input.value.trim();
      if(!statement||/[<>]/.test(statement)){input.setCustomValidity(t('Enter a response without angle brackets.','Écris une réponse sans chevrons.'));input.reportValidity();input.oninput=()=>input.setCustomValidity('');return}
      pressBusy=true;
      const status=screen.querySelector('[data-impact-status]');
      const controls=[...screen.querySelectorAll('button:not(:disabled),textarea')];
      const key=onAir;
      let impact='neutral';
      if(window.rlcAiEnabled?.()){
        status.textContent=t('Interpreting your answer…','Analyse de ta déclaration…');
        controls.forEach(v=>v.disabled=true);
        try{
          impact=await window.rlcRewriteDm({publicTopic:'interview-impact',lang:t('en','fr'),message:statement,
            background:screen.querySelector('[data-press-question]').textContent,
            teammate:C().players?.find(v=>v.id===p.mate)?.name||''});
          if(!impact)throw Error();
        }catch{
          if(onAir===key)status.textContent=t('Analysis unavailable. Your draft is saved here. Try again.','Analyse indisponible. Ta réponse est conservée ici. Réessaie.');
          pressBusy=false;return;
        }finally{controls.forEach(v=>v.disabled=false)}
        if(save!==S.saveId||onAir!==key||!pressDue()||pressKey(C().rlcPress)!==key){pressBusy=false;return}
        status.textContent=t('Publishing…','Publication…');
      }
      text=JSON.stringify({id:p.id,statement,impact,fr:t(false,true)});
    }
    pressBusy=true;
    try{
      const question=screen.querySelector('[data-press-question]')?.textContent;
      const reply=await window.hub.setDayNote({day:'rlc-interview/v1',text:JSON.stringify({live:true,question,answer:text})});
      if(save!==S.saveId)return;
      if(!reply?.ok)throw Error();
      S={...S,...reply};
      finished=!!C().rlcPress?.choice&&choice!=='skip';
      if(finished){screen.innerHTML=interview(C());screen.scrollTop=0}
      render();showPress();
    }catch{showToast(t('Interview unavailable','Interview indisponible'),'error')}
    finally{pressBusy=false}
  });
  const label = mode => `${mode}v${mode}`;
  const signed = value => value > 0 ? '+' + value : String(value);
  let mode = 2, busy = false, message = '', search = '', page = 0, currentSave;

  function resetView() {
    if (currentSave === S.saveId) return;
    currentSave = S.saveId;
    mode = 2;
    message = search = '';
    page = 0;
  }
  function ownPlayer() {
    const career = C();
    return career.players?.find(player => player.id === career.userPlayerId && !player.retired);
  }
  function rankName(mmr, size) {
    const {title,division} = rules.rankDetails(mmr,size);
    const rank = ({'Grand Champion I':'GC1','Grand Champion II':'GC2','Grand Champion III':'GC3','Supersonic Legend':'SSL'})[title] || title;
    return rank + (division ? ' Division ' + division : '');
  }

  const original = homeHtml;
  homeHtml = function (...args) {
    const html = original.apply(this, args);
    if (!S?.career || !ownPlayer()) return html;
    const view = document.createElement('template');
    view.innerHTML = html;
    const column = view.content.querySelector('.home-left');
    if (!column) return html;
    const seed = modes.map(size => {
      const { mmr } = rules.rating(C(),ownPlayer(),size);
      return '<span><b>' + label(size) + '</b><strong>' + esc(standing(mmr,size)) + '</strong><em>' + mmr + ' MMR</em></span>';
    }).join('');
    const invites=(C().rlcInventory?.social?.requests||[]).filter(r=>r.status==='pending');
    const kit=C().rlcInventory?.lastKit;
    const season=C().rlcSeason;
    const award=C().rlcInventory?.rankedAwards?.at(-1);
    if(pressDue())queueMicrotask(showPress);
    column.insertAdjacentHTML('beforeend', `<section class="card rlc-ranked-home">
      <div class="card-h">${title()}
      <button type="button" class="btn sm ghost" data-action="see-all" data-key="rlcRanked">${t('Open ranked','Ouvrir le classé')}</button></div>
      <div class="rlc-ranked-summary">${seed}</div>
      ${invites.length?'<button type="button" class="btn sm ghost" data-action="see-all" data-key="rlcRanked">'+invites.length+' '+(invites.length===1?t('Friend request','Demande d’amitié'):t('Friend requests','Demandes d’amitié'))+'</button>':''}
      <div style="padding:8px 14px;font-size:12px;line-height:1.6">
      ${t('10 placements per playlist · 4 months per season','10 placements par file · 4 mois par saison')}
      ${season?.ends?'<br>'+t('Next reset','Prochain reset')+' · '+esc(season.ends):''}
      ${award?'<br>🏆 S'+award.number+' · '+esc([award.prize,...award.titles.map(v=>v.display)].join(' · ')):''}
      ${kit?'<br>🎁 '+esc([kit.club,'500 CR',...kit.names].join(' · ')):''}</div>
    </section>`);
    return view.innerHTML;
  };

  function histories(state) {
    const history = (state.rlcRanked?.history || []).filter(match => match.mode === mode).slice(0,8);
    if (!history.length) return '<p>' + t('No completed ranked games yet.','Aucun match classé terminé.') + '</p>';
    return '<ul class="rlc-ranked-results">' + history.map(match => `<li>
      <span class="rlc-ranked-${match.won ? 'won' : 'lost'}">${match.abandoned ? t('Left match','Abandon') : match.won ? t('Win','Victoire') : t('Loss','Défaite')}</span>
      <strong>${match.goals ?? '—'}–${match.against ?? '—'}</strong><span>${signed(match.delta)} MMR · ${match.mmr}</span>
      <small>${esc(fmtDate(match.date))} · ${esc(match.opponents.join(', '))}</small></li>`).join('') + '</ul>';
  }

  function table(state, player) {
    const roster = rules.leaderboard(state,mode);
    const query = search.trim().toLocaleLowerCase();
    const matches = roster.map((entry,index) => ({...entry, position:index+1}))
      .filter(entry => !query || entry.name.toLocaleLowerCase().includes(query));
    const size = 15;
    const pages = Math.max(1,Math.ceil(matches.length/size));
    page = Math.min(page,pages-1);
    const rows = matches.slice(page*size,(page+1)*size).map(entry => {
      const source = entry.role === 'generated' ? t('Fictional player','Joueur fictif')
        : entry.source === 'observed' ? t('Observed','Observé')
        : entry.source === 'estimated' ? t('Estimated','Estimé')
        : entry.source === 'custom' ? t('World editor','Éditeur de monde') : t('Career','Carrière');
      const reference = entry.observedOn ? ' · ' + entry.observedOn : '';
      const link = /^https:\/\//.test(entry.url || '')
        ? '<a href="' + esc(entry.url) + '" target="_blank" rel="noopener noreferrer">' + esc(source+reference) + '</a>'
        : esc(source+reference);
      const role = entry.role === 'coach' ? t('Coach','Coach') : entry.role === 'creator' ? t('Creator','Création de contenu') : '';
      return `<tr${entry.id===player.id ? ' class="me"' : ''}><td>${entry.position}</td><td>${esc(entry.name)}${role ? ' <small>· ' + esc(role) + '</small>' : ''}</td>
        <td>${esc(rankName(entry.mmr,mode))}</td><td>${entry.mmr}</td><td>${Math.round(entry.rating || 0) || '—'}</td><td>${link}</td></tr>`;
    }).join('');
    return `<form class="rlc-ranked-search" data-ranked-search>
      <label>${t('Find a player','Chercher un joueur')} <input name="name" type="search" value="${esc(search)}"></label>
      <button type="submit" class="btn sm">${t('Search','Chercher')}</button>
      <button type="button" class="btn sm ghost" data-ranked="me">${t('My position','Ma position')}</button>
    </form>
    <div class="rlc-ranked-table"><table class="tbl"><thead><tr><th scope="col">#</th>
      <th scope="col">${t('Player','Joueur')}</th><th scope="col">${t('Rank','Rang')}</th><th scope="col">MMR</th><th scope="col">OVR</th>
      <th scope="col">${t('Source','Source')}</th></tr></thead><tbody>${rows ||
      '<tr><td colspan="6">' + t('No matching players.','Aucun joueur trouvé.') + '</td></tr>'}</tbody></table></div>
    <nav class="rlc-ranked-search" aria-label="${t('Leaderboard pages','Pages du classement')}">
      <button type="button" class="btn sm" data-ranked="prev" ${page===0 ? 'disabled' : ''}>${t('Previous','Précédent')}</button>
      <span>${page+1} / ${pages}</span>
      <button type="button" class="btn sm" data-ranked="next" ${page+1===pages ? 'disabled' : ''}>${t('Next','Suivant')}</button>
    </nav>`;
  }

  BIG_LISTS.rlcRanked = { title, render() {
    resetView();
    const career = C(), player = ownPlayer();
    if (!player) return '<p>' + t('This save has no playable career player.','Cette sauvegarde ne contient pas de joueur de carrière jouable.') + '</p>';
    const { mmr } = rules.rating(career,player,mode);
    const record = career.rlcRanked?.queues?.[mode] || { wins:0,losses:0 };
    const social = career.rlcInventory?.social || {};
    const party = social.party || [];
    const locked = busy || career.pendingMatch != null || career.sacked || career.freeAgency || !S.botsInstalled || party.length >= mode;
    const explanation = !S.botsInstalled ? t('Install the community bots in Settings to queue.','Installe les bots communautaires dans les paramètres pour jouer.')
      : career.pendingMatch != null ? t('Finish the current match first.','Termine d’abord le match en cours.')
      : career.sacked || career.freeAgency ? 'This career cannot launch matches right now.'
      : party.length >= mode ? t('Choose a playlist with room for your group.','Choisis une file adaptée à la taille du groupe.') : '';
    const socialButton = (action,id,caption,disabled = false) =>
      `<button type="button" class="btn sm ghost" data-ranked="social" data-social="${action}"
        data-player="${esc(String(id))}" ${busy || disabled ? 'disabled' : ''}>${caption}</button>`;
    const friendRows = (social.friends || []).map(friend => {
      const id = friend.rankedId ?? friend.id;
      const member = party.includes(id);
      const incoming = social.partyRequests?.includes(id) && !member;
      return `<div class="rlc-ranked-banner"><div><strong>${esc(friend.name)}</strong>
        <span>${member ? t('In your group','Dans ton groupe') : incoming ? t('Wants to join','Veut rejoindre') : t('Online','En ligne')}</span></div>
        <div>${member ? socialButton('remove-party',id,t('Remove','Retirer')) :
          incoming ? socialButton('accept-party',id,t('Accept','Accepter'),party.length >= 2) +
            socialButton('decline-party',id,t('Decline','Refuser')) :
            socialButton('invite-party',id,t('Invite to group','Inviter'),party.length >= 2 || !Number.isSafeInteger(id))}</div></div>`;
    });
    const friendRequests = (social.requests || []).filter(entry => entry.status === 'pending').map(entry =>
      `<div class="rlc-ranked-banner"><div><strong>${esc(entry.name)}</strong><span>${t('Friend request','Demande d’amitié')}</span></div>
        <div>${socialButton('accept-friend',entry.id,t('Accept','Accepter'))}${socialButton('decline-friend',entry.id,t('Decline','Refuser'))}</div></div>`);
    const total=record.wins+record.losses;
    const percent=total?Math.round(record.wins*100/total):null;
    const recent=(career.rlcRanked?.history||[]).filter(game=>game.mode===mode).slice(0,8);
    const change=recent.reduce((n,g)=>n+(Number(g.delta)||0),0);
    return `<div class="rlc-ranked">
      <div class="rlc-ranked-queues" aria-label="${t('Playlist','File')}">${modes.map(size =>
        `<button type="button" class="btn sm ${mode===size ? 'primary' : 'ghost'}" data-ranked="mode"
          data-mode="${size}" aria-pressed="${mode===size}" ${busy ? 'disabled' : ''}><b>${label(size)}</b><span>${esc(standing(rules.rating(career,player,size).mmr,size))}</span><small>${rules.rating(career,player,size).mmr} MMR</small></button>`).join('')}</div>
      <div class="rlc-ranked-banner season-record"><div><small>${t('Record','Bilan')}</small><strong>${mmr} MMR</strong><span>${record.wins} W · ${record.losses} L</span></div>
        <div><small>${t('Win rate','Victoires')}</small><strong>${percent==null?'—':percent+'%'}</strong><meter min="0" max="100" value="${percent||0}"></meter></div>
        <div><small>${t('Recent form','Forme récente')}</small><strong>${recent.length?signed(change)+' MMR':'—'}</strong>
        <div class="rank-streak">${recent.slice().reverse().map(g=>'<i class="'+(g.won?'won':'lost')+'">'+(g.won?'W':'L')+'</i>').join('')}</div></div>
        <button type="button" class="btn primary" data-ranked="play" ${locked ? 'disabled' : ''}>${busy ?
          t('Preparing…','Préparation…') : t('Play ranked','Jouer en classé') + ' ' + label(mode)}</button></div>
      <small>${t('Offline against career bots. Each playlist has its own local MMR.',
        'Hors ligne contre les bots de carrière. Chaque file a son propre MMR local.')}</small>
      ${message || explanation ? '<p role="status">' + esc(message || explanation) + '</p>' : ''}
      ${friendRows.length || friendRequests.length ? `<h3>${t('Career group','Groupe de carrière')} · ${party.length + 1}/3</h3>${friendRows.join('')}${friendRequests.join('')}` : ''}
      <div class="rank-columns"><section><h3>${t('Recent games','Matchs récents')}</h3>${histories(career)}</section><section>
      <h3>${t('Leaderboard','Classement')}</h3>${table(career,player)}</section></div>
    </div>`;
  } };

  window.__rlcNativeRankedSnapshot = () => {
    if (typeof S === 'undefined' || !S?.career) return [];
    const career = S.career, player = career.players?.find(player => player.id === career.userPlayerId && !player.retired);
    if (!player) return [];
    return modes.map(size => {
      const { mmr } = rules.rating(career, player, size);
      return ['ranked-rating', [10, 11, 13][size - 1], rules.nativeTier(mmr, size),
        (rules.rankDetails(mmr, size).division ?? 1) - 1, mmr,career.rlcSeason?.placements?.[size]||0,
        career.rlcSeason?.level||0,career.rlcSeason?.wins||0];
    });
  };
  window.__rlcNativeRankedQueue = size => queue(size);
  window.__rlcNativeRankedSim = async (size,count=10) => {
    if (!S?.career || !rules.validMode(size) || !Number.isInteger(count) || count<1 || count>10 || busy) return false;
    const save=S.saveId;
    busy=true;
    try {
      const reply=await window.hub.setDayNote({day:'rlc-ranked-simulate/v1',text:size+':'+count});
      if (S.saveId!==save || !reply?.career || !reply.ok) return false;
      S={...S,...reply};
      const games=S.career.rlcRanked.history.slice(0,count).filter(game=>game.simulated && game.mode===size);
      message=games.filter(game=>game.won).length+' W / '+games.filter(game=>!game.won).length+' L';
      render();
      return message;
    } finally { busy=false; }
  };

  async function queue(size = mode) {
    if (!S?.career || !rules.validMode(size) || !ownPlayer() || busy ||
        C().pendingMatch != null || C().sacked || C().freeAgency || !S.botsInstalled) return false;
    busy = true;
    message = '';
    const save = S.saveId;
    renderWindows();
    try {
      const response = await window.hub.setDayNote({ day:'rlc-ranked-queue/v1',text:String(size) });
      if (S?.saveId !== save) return;
      const active = response?.career?.rlcRanked?.active;
      if (!response?.ok || !active) {
        message = response?.rankedError === 'launch' ? t('Use Start Rocket League before playing.','Utilise Démarrer Rocket League avant de jouer.')
          : response?.rankedError === 'roster' ? 'There are too few active players for this playlist.'
          : response?.rankedError === 'party-size' ? 'Choose a playlist with room for your group.' : 'The match could not be prepared.';
        return;
      }
      S = {...S,...response};
      bigList = null;
      render();
      const launch = await window.hub.playMatch(active.fixture.id);
      if (S?.saveId !== save) return;
      if (launch?.ok === false) {
        if (!launch.cancelled) {
          bigList = 'rlcRanked';
          message = launch.error || 'Rocket League could not start the match.';
        }
      }
      if (!S.career.rlcRanked.history.some(game => game.id === active.fixture.id)) {
        const snapshot = await window.hub.getState();
        if (S?.saveId === save && snapshot?.saveId === save) S = snapshot;
      }
      return launch?.ok !== false;
    } catch (error) {
      if (S?.saveId !== save) return;
      console.error('Career Ranked launch failed',error);
      bigList = 'rlcRanked';
      message = 'The match could not be started.';
    } finally {
      busy = false;
      if (S?.saveId === save) render();
    }
  }

  document.addEventListener('submit', event => {
    if (bigList !== 'rlcRanked' || !event.target.matches('[data-ranked-search]')) return;
    event.preventDefault();
    search = event.target.elements.name.value;
    page = 0;
    renderWindows();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-ranked]');
    if (!button || button.disabled || bigList !== 'rlcRanked') return;
    const action = button.dataset.ranked;
    if (action === 'play') { void queue(); return; }
    if (action === 'social') {
      const type = button.dataset.social;
      const value = button.dataset.player;
      const id = value === 'zen' ? value : Number(value);
      const save = S.saveId;
      const priorNotice = C().rlcInventory?.social?.nextNotice || 0;
      busy = true;
      renderWindows();
      void window.hub.setDayNote({ day:'rlc-inventory/v1', text:JSON.stringify({ type,id }) }).then(result => {
        if (S.saveId !== save) return;
        if (result?.ok) S = result;
        message = result?.ok ? '' : result?.error || 'The action could not be completed.';
        if (result?.ok && type === 'invite-party') {
          const social = result.career?.rlcInventory?.social;
          const notice = social?.notices?.find(row => row.id > priorNotice &&
            (row.kind === 'party-declined' || row.kind === 'party-joined'));
          if (notice) message = notice.name + (notice.kind === 'party-joined' ?
            t(' joined your group.',' a rejoint ton groupe.') :
            t(' declined the invitation.',' a décliné l’invitation.'));
        }
      }).catch(() => { message = 'The action could not be completed.'; }).finally(() => {
        busy = false;
        if (bigList === 'rlcRanked') renderWindows();
      });
      return;
    }
    if (action === 'mode') {
      mode = Number(button.dataset.mode);
      page = 0;
    } else if (action === 'prev') page--;
    else if (action === 'next') page++;
    else if (action === 'me') {
      const roster = rules.leaderboard(C(),mode);
      page = Math.max(0,Math.floor(roster.findIndex(entry => entry.id === C().userPlayerId)/15));
      search = '';
    }
    message = '';
    renderWindows();
  });

  window.hub.on?.('match-recorded', async event => {
    if (!S?.career || !event || C().rlcRanked?.active?.fixture.id !== event.fixtureId) return;
    const save = S.saveId;
    try {
      const snapshot = await window.hub.getState();
      if (S?.saveId !== save || snapshot?.saveId !== save ||
          !snapshot.career?.rlcRanked?.history.some(game => game.id === event.fixtureId)) return;
      S = snapshot;
      mode = snapshot.career.rlcRanked.active.mode;
      message = search = '';
      page = 0;
      officeOpen = false;
      standWindowOpen = false;
      bigList = 'rlcRanked';
      windowJustOpened = true;
      render();
    } catch (error) { console.error('Career Ranked result could not be displayed',error); }
  });

  const style = document.createElement('style');
  style.id = 'rlc-ranked-style';
  style.textContent = `
    .rlc-ranked {display:grid;gap:14px;min-width:0;container-type:inline-size;font-variant-numeric:tabular-nums}
    .rlc-ranked .rlc-ranked-queues{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .rlc-ranked-queues button.btn[data-mode]{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;padding:14px;text-align:left;height:auto;white-space:normal;background:var(--panel-2);color:var(--text);border:1px solid var(--rule);border-radius:8px}
    .rlc-ranked-queues button.btn[aria-pressed=true]{background:var(--raise);border-color:var(--accent);box-shadow:inset 0 -3px var(--accent)}
    .rlc-ranked-queues b{grid-row:span 2;align-self:center;font-size:1.55em;color:var(--accent)}
    .rlc-ranked .season-record{flex-wrap:wrap;background:linear-gradient(110deg,var(--panel-2),var(--navy-1));padding:20px}
    .rlc-ranked .season-record small,.rank-columns h3{text-transform:uppercase;letter-spacing:.07em;color:var(--accent)}
    .rank-streak{display:flex;gap:4px}.rank-streak i{padding:2px 4px;color:var(--green);font-weight:bold;font-style:normal}.rank-streak .lost{color:var(--red)}
    .rank-columns{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
    .rank-columns section{min-width:0;display:grid;gap:12px;align-content:start}
    .rank-columns h3{border-bottom:1px solid var(--rule);padding:10px 0}
    .rank-columns .rlc-ranked-results li{display:grid;grid-template-columns:1fr auto auto;gap:6px;padding:10px 12px;border-left:3px solid var(--green)}
    .rank-columns li:has(.rlc-ranked-lost){border-left-color:var(--red)}
    .rank-columns li small{grid-column:1/-1}
    .rank-columns .rlc-ranked-table td:nth-child(4){color:var(--accent);font-weight:700}
    .rlc-ranked .rlc-ranked-banner:not(.season-record) strong{font-size:1.05em}
    @container (min-width:1040px){.rank-columns{grid-template-columns:minmax(270px,30%) minmax(0,1fr)}}
    @container (max-width:660px){.rlc-ranked-queues button.btn[data-mode]{grid-template-columns:1fr;padding:9px;gap:5px}.rlc-ranked-queues b{grid-row:auto}}

    .rlc-ranked h3,.rlc-ranked p { margin:0; }
    .rlc-ranked-summary,.rlc-ranked-queues,.rlc-ranked-search { display:flex; flex-wrap:wrap; gap:8px;
      align-items:center; }
    .grid-home .rlc-ranked-home .card-h {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .grid-home .rlc-ranked-home .card-h .btn {margin-left:auto;font-style:normal;font-size:13px}
    .grid-home .rlc-ranked-summary {display:grid;gap:0;padding:0 16px 6px}
    .grid-home .rlc-ranked-summary span {display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:12px;padding:11px 0;font-size:var(--f-body);color:var(--text)}
    .rlc-ranked-summary span+span {border-top:1px solid var(--rule)}
    .rlc-ranked-summary b {color:var(--accent);letter-spacing:.04em}
    .rlc-ranked-summary em {font-style:normal;color:var(--text-dim);font-variant-numeric:tabular-nums;font-weight:650}
    .rlc-ranked-banner { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap;
      padding:14px; gap:12px; background:var(--panel-2); border:1px solid var(--line); border-radius:6px; }
    .rlc-ranked-banner strong,.rlc-ranked-banner span { display:block; }
    .rlc-ranked-banner strong { font-size:clamp(1.25rem,3vw,2rem); }
    .rlc-ranked-table { overflow:auto; }
    .rlc-ranked-table .tbl { table-layout:auto; }
    .rlc-ranked-table th,.rlc-ranked-table td { text-align:start; }
    .rlc-ranked-table .me td { background:var(--raise); font-weight:700; }
    .rlc-ranked-results { display:grid; list-style:none; gap:5px; padding:0; margin:0; }
    .rlc-ranked-results li { display:flex; flex-wrap:wrap; align-items:center; gap:10px;
      padding:8px; background:var(--panel-2); border-radius:4px; }
    .rlc-ranked-won { color:var(--green); }
    .rlc-ranked-lost { color:var(--red); }
    .rlc-ranked small { color:var(--text-dim); }
    .rlc-ranked-search input { font:inherit; background:var(--panel-2); color:var(--text);
      border:1px solid var(--line); border-radius:4px; padding:4px 6px; }
  `;
  document.head.append(style);
  if (S?.career && tab === 'home') render();
}

module.exports = { installCareerRankedUi };

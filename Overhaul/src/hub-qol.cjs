'use strict';

function installHubQol() {
  if (document.getElementById('rlc-hub-qol') || typeof preDoorHtml !== 'function') return;
  const fr = () => /^fr\b/i.test(document.documentElement.lang);
  const t = (en, french) => fr() ? french : en;
  const printDate = date => esc(date ? fmtDate(date) : '—');
  const originalDoor = preDoorHtml;
  let latest, automatic, plan, stepping = false, autoSteps = 0;

  preDoorHtml = function (...args) {
    const html = originalDoor.apply(this, args);
    const save = typeof preSaves !== 'undefined' && preSaves?.[0];
    const view = document.createElement('template');
    view.innerHTML = html;
    const tiles = view.content.querySelector('.pm-wrap .pm-tiles');
    if (!tiles) return html;
    tiles.closest('.pm-wrap').classList.add('rlc-main-menu');
    if (!save) return view.innerHTML;
    const logo = (name, image) => name && typeof crest === 'function'
      ? crest({ name, logo:image }, 'rlc-resume-crest') : '';
    const next = save.next;
    const body = `<section class="rlc-resume">
      <header class="rlc-resume-identity">
        ${logo(save.club,save.logo)}
        <div>
          <div class="rlc-qol-meta">${esc(save.club || '—')}</div>
          <h2>${esc(save.name || save.club || '')}</h2>
          <div class="rlc-qol-meta">${printDate(save.date)}</div>
        </div>
      </header>
      <div class="rlc-resume-next">
        <div>
          <div class="rlc-qol-meta">${next?.opponent ? t('Next match','Prochain match') : t('Coming up','À venir')}</div>
          <strong>${esc(next?.opponent || next?.event || t('Nothing scheduled','Aucun événement planifié'))}</strong>
          ${next?.date ? `<div class="rlc-qol-meta">${next.opponent && next.event ? esc(next.event)+' · ' : ''}${printDate(next.date)}</div>` : ''}
        </div>
        ${logo(next?.opponent,next?.opponentLogo)}
      </div>
      <div class="rlc-resume-actions">
        <button type="button" class="btn primary" data-action="pre-open" data-id="${esc(String(save.id))}">${t('Continue','Continuer')}</button>
      </div>
    </section>`;
    tiles.insertAdjacentHTML('beforebegin', body);
    return view.innerHTML;
  };

  if (typeof startSimTo !== 'function' || typeof simStep !== 'function' || typeof BIG_LISTS === 'undefined') return;

  function collect(run, career) {
    const decisions = new Set(decisionIds());
    for (const mail of career.inbox || []) {
      if (run.mailBefore.has(mail.id) && !decisions.has(mail.id)) continue;
      run.mail.set(mail.id, { id:mail.id, date:mail.date, title:mail.title, urgent:decisions.has(mail.id) });
    }
    for (const match of career.fixtures || []) {
      if (!match.played || run.played.has(match.id) || run.results.has(match.id)) continue;
      const side = sideOf(match);
      if (side !== match.homeId && side !== match.awayId) continue;
      const result = simResult(match);
      run.results.set(match.id, result);
    }
    const market = S.econ?.window?.open;
    if (typeof market === 'boolean' && typeof run.market === 'boolean' && run.market !== market) {
      run.changes.push({ date:career.currentDate, market });
    }
    run.market = market;
    run.to = career.currentDate;
  }

  function newRun(career, mode) {
    return { save:S.saveId, mode, from:career.currentDate, to:career.currentDate, reason:'',
      market:S.econ?.window?.open, changes:[], results:new Map(), mail:new Map(),
      played:new Set((career.fixtures || []).filter(match => match.played).map(match => match.id)),
      mailBefore:new Set((career.inbox || []).map(mail => mail.id)) };
  }

  function remember(run, reason) {
    if (S.saveId !== run.save) return;
    run.reason = reason;
    if (run.mode !== 'advance' || run.from !== run.to || run.results.size || run.mail.size || run.changes.length) latest = run;
  }

  const originalStart = startSimTo;
  startSimTo = function (date, ...args) {
    if(window.rlcPressDue?.()){window.rlcShowPress?.();return}
    if (stepping || autoSteps || simToRunning()) return;
    const before = simTo;
    const run = newRun(C(), plan || 'date');
    const result = originalStart.call(this, date, ...args);
    if (simTo && simTo !== before) {
      simTo.rlcRun = run;
      if (decisionIds().length||window.rlcPressDue?.()) {
        collect(run, C());
        stopSimTo('decision');
        render();
      }
    }
    return result;
  };

  const originalStop = stopSimTo;
  stopSimTo = function (why, ...args) {
    const run = simTo?.rlcRun;
    const stopped = originalStop.call(this, why, ...args);
    if (stopped && run) remember(run, why || 'stopped');
    return stopped;
  };

  simStep = async function () {
    simTimer = null;
    if (!simToRunning() || stepping) return;
    const job = simTo;
    const run = job.rlcRun ??= newRun(C(), 'date');
    let delay = 30;
    stepping = true;
    // Both native calls commit before returning. Keep their snapshot if Stop was pressed in flight.
    function accept(snapshot) {
      if (!snapshot?.career || S.saveId !== run.save || snapshot.saveId !== run.save) return false;
      S = snapshot;
      collect(run, C());
      if (job.done || simTo !== job) {
        remember(run, run.reason || 'stopped');
        render();
        return false;
      }
      return true;
    }
    try {
      if (decisionIds().length||window.rlcPressDue?.()) {
        collect(run, C());
        stopSimTo('decision');
        return;
      }
      const snapshot = await window.hub.advance('sim');
      if (!accept(snapshot)) return;
      const stage = snapshot.advance?.stopped || 'day';
      job.drill = stage === 'drill';
      if (decisionIds().length||window.rlcPressDue?.()) stopSimTo('decision');
      else if (job.drill) delay = SIM_DRILL_MS;
      else if (stage !== 'day' && stage !== 'matchday') stopSimTo(stage);
      else if (stage === 'matchday' && run.mode === 'match') stopSimTo('matchday');
      else if (C().currentDate >= job.target) {
        stopSimTo(run.mode === 'match' ? 'limit' :
          run.mode === 'market' && !S.econ?.window?.open ? 'market-changed' : 'arrived');
      }
      else if (stage === 'matchday') {
        const id = snapshot.advance.fixtureId;
        const result = await window.hub.simMyMatch(id, { chain:false, bench:true });
        if (!accept(result)) return;
        const fixture = C().fixtures.find(match => match.id === id);
        if (!fixture?.played) stopSimTo('error');
        else {
          job.results.push(simResult(fixture));
          if (decisionIds().length||window.rlcPressDue?.()) stopSimTo('decision');
          delay = SIM_MATCH_MS;
        }
      }
    } catch {
      if (simTo === job && S.saveId === run.save) stopSimTo('error');
    } finally {
      stepping = false;
      if (simTo === job && S.saveId === run.save) {
        calBigOffset = 0;
        calOffset = 0;
        render();
        if (simToRunning()) simTimer = setTimeout(simStep, delay);
      }
    }
  };

  if (typeof advDelay === 'function') advDelay = days => days < 2 ? 100 : 45;
  if (typeof advanceStep === 'function') {
    const originalAdvance = advanceStep;
    const stopAdvance = stopAutoAdvance;
    stopAutoAdvance = function (...args) {
      const wasRunning = stopAdvance.apply(this, args);
      if (wasRunning && automatic && S.saveId === automatic.save) {
        collect(automatic, C());
        const why = decisionIds().length ? 'decision' : S.advance?.stopped;
        remember(automatic, why && why !== 'day' ? why : 'stopped');
        automatic = null;
      }
      return wasRunning;
    };
    advanceStep = async function (...args) {
      const run = automatic ??= newRun(C(), 'advance');
      autoSteps++;
      try {
        return await originalAdvance.apply(this, args);
      } finally {
        autoSteps--;
        if (S.saveId === run.save && S.career) {
          collect(run, C());
          if (!autoAdvance) {
            remember(run, run.reason || 'stopped');
            if (automatic === run) automatic = null;
            render();
          }
        } else if (automatic === run) automatic = null;
      }
    };
  }

  function reason(run) {
    const reasons = {
      decision:t('A decision needs your attention','Une décision attend ta réponse'),
      matchday:t('Match day reached','Jour de match atteint'),
      arrived:run.mode === 'market' ? t('Transfer window open','Mercato ouvert') : t('Target date reached','Date atteinte'),
      'market-changed':t('Transfer window date changed','La date du mercato a changé'),
      limit:t('Search limit reached','Limite de recherche atteinte'),
      'season-end':t('Season over','Saison terminée'),
      'free-agent':t('Free agency','Agent libre'),
      sacked:t('Career ended','Carrière terminée'),
      error:'Simulation interrupted by an error',
      stopped:t('Simulation stopped','Simulation arrêtée'),
    };
    return reasons[run.reason] || reasons.stopped;
  }

  function recap(run) {
    const results = [...run.results.values()].reverse();
    const wins = results.filter(row=>row.us>row.them).length;
    const losses = results.filter(row=>row.us<row.them).length;
    const resultRows = results.map(row=>{
      const opponent = teamById(row.oppId);
      const outcome = row.us>row.them ? ['win',t('Won','Victoire')] :
        row.us<row.them ? ['loss',t('Lost','Défaite')] : ['draw',t('Draw','Nul')];
      return `<tr><td>${printDate(row.date)}</td><th scope="row"><button type="button" class="rlc-recap-club"
        data-rlc-qol="result" data-id="${esc(String(row.id))}">${opponent && typeof crest==='function' ? crest(opponent,'small') : ''}
        ${esc(opponent?.name || '—')}</button></th><td class="rlc-recap-score">${esc(String(row.us))}–${esc(String(row.them))}</td>
        <td><span class="rlc-recap-result" data-result="${outcome[0]}">${outcome[1]}</span></td></tr>`;
    });
    const mailRows = Array.from(run.mail.values()).reverse().sort((a,b) => Number(b.urgent) - Number(a.urgent));
    const urgent = mailRows.filter(mail=>mail.urgent).length;
    const visibleMail = mailRows.slice(0,20).map(mail => `<li><button type="button" class="rlc-recap-mail" data-rlc-qol="mail" data-id="${esc(String(mail.id))}">
      <span>${mail.urgent ? '<small class="rlc-recap-urgent">'+t('Action required','Réponse attendue')+'</small>' : ''}
      <strong>${esc(mail.title || t('Message','Message'))}</strong></span><time>${printDate(mail.date)}</time></button></li>`);
    const metrics = [[t('Series played','Séries jouées'),results.length],[t('Wins','Victoires'),wins],
      [t('Losses','Défaites'),losses],[t('Decisions','Décisions'),urgent]];
    return `<section class="rlc-qol-recap">
      <header class="rlc-recap-header"><div><div class="rlc-qol-meta">${printDate(run.from)} → ${printDate(run.to)}</div>
        <h3>${reason(run)}</h3></div><dl>${metrics.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></header>
      <div class="rlc-recap-columns"><section class="rlc-recap-panel">
        <h3>${t('Series results','Résultats des séries')}</h3>
        ${resultRows.length ? `<div class="rlc-recap-table"><table><thead><tr><th>${t('Date','Date')}</th>
          <th>${t('Opponent','Adversaire')}</th><th>${t('Score','Score')}</th><th>${t('Result','Résultat')}</th>
          </tr></thead><tbody>${resultRows.join('')}</tbody></table></div>` :
          `<p>${t('No series played during this period.','Aucune série jouée pendant cette période.')}</p>`}
      </section><div class="rlc-recap-side">
        <section class="rlc-recap-panel"><h3>${t('Inbox','Messages')} <small>${mailRows.length}</small></h3>
          ${visibleMail.length ? '<ul>'+visibleMail.join('')+'</ul>' : `<p>${t('No new messages.','Aucun nouveau message.')}</p>`}
          ${mailRows.length > visibleMail.length ? '<button class="btn sm ghost" data-rlc-qol="mail">'+t('Open inbox','Ouvrir les messages')+'</button>' : ''}</section>
        ${run.changes.length ? `<section class="rlc-recap-panel"><h3>${t('Transfer window','Mercato')}</h3><ul>${run.changes.map(change=>
          `<li><button type="button" class="rlc-recap-mail" data-rlc-qol="market"><strong>${change.market ?
            t('Window opened','Mercato ouvert') : t('Window closed','Mercato fermé')}</strong><time>${printDate(change.date)}</time></button></li>`).join('')}</ul></section>` : ''}
      </div></div>
    </section>`;
  }

  BIG_LISTS.rlcSimRecap = {
    title:() => t('Simulation recap','Récapitulatif de simulation'),
    render:() => latest && latest.save === S.saveId ? recap(latest) : '',
  };
  const originalPanel = simPanelHtml;
  simPanelHtml = function (...args) {
    if (!simTo?.done || !simTo.rlcRun) return originalPanel.apply(this, args);
    return `<div class="tb-head">${reason(simTo.rlcRun)}</div>
      <div class="cb-when">${printDate(simTo.rlcRun.to)}</div>
      <div class="day-acts">
        <button type="button" class="btn primary sm" data-action="see-all" data-key="rlcSimRecap">${t('View recap','Voir le récapitulatif')}</button>
        <button type="button" class="btn ghost sm" data-action="sim-close">${t('Done','Terminé')}</button>
      </div>`;
  };
  if (typeof leaderboardHtml==='function') {
    const nativeLeaderboard=leaderboardHtml;
    leaderboardHtml=function(...args) {
      return nativeLeaderboard.apply(this,args).replace(/(<table class="[^"]*\btbl\b[^"]*)"/,'$1 rlc-stat-leaders"');
    };
  }
  if (typeof seriesSimHtml==='function') {
    const nativeSeriesSim = seriesSimHtml;
    seriesSimHtml = function (...args) {
      const view=document.createElement('template');
      view.innerHTML=nativeSeriesSim.apply(this,args).replace('class="mp ss"','class="mp ss rlc-sim-match"');
      return view.innerHTML;
    };
  }

  BIG_LISTS.rlcSimPlanner = {
    title:() => t('Simulate until','Simuler jusqu’à'),
    narrow:true,
    render:planner,
  };
  function planner() {
    const day = C().currentDate;
    const tomorrow = addDaysIso(day, 1);
    const market = S.econ?.window;
    const nextWindow = market?.nextOpens || S.econ?.windows?.find(window => window.from > day)?.from;
    const busy = stepping || autoSteps || simToRunning();
    return `<section class="rlc-sim-planner">
      <div class="rlc-qol-option">
        <div><strong>${t('Next match','Prochain match')}</strong>
          <div class="rlc-qol-meta">${t('Stop before kickoff.','Arrêt avant le coup d’envoi.')}</div></div>
        <button type="button" class="btn sm ghost" data-rlc-qol="match" ${busy ? 'disabled' : ''}>${t('Go to match','Avancer au match')}</button>
      </div>
      <div class="rlc-qol-option">
        <div><strong>${t('Transfer window','Ouverture du mercato')}</strong>
          <div class="rlc-qol-meta">${nextWindow ? printDate(nextWindow) : t('No upcoming window scheduled','Aucune ouverture planifiée')}</div></div>
        <button type="button" class="btn sm ghost" data-rlc-qol="market-start" data-date="${esc(nextWindow || '')}"
          ${busy || !nextWindow ? 'disabled' : ''}>${t('Go to opening','Avancer à l’ouverture')}</button>
      </div>
      <form class="rlc-qol-option" data-rlc-qol-date>
        <label><strong>${t('Date','Date choisie')}</strong>
          <input type="date" name="date" min="${tomorrow}" value="${tomorrow}" required></label>
        <button type="submit" class="btn sm primary" ${busy ? 'disabled' : ''}>${t('Simulate','Simuler')}</button>
      </form>
      <p class="rlc-qol-meta">${t('Earlier matches are simulated for date and transfer targets. Stops for a decision.',
        'Les matchs intermédiaires sont simulés pour une date ou le mercato. Arrêt si une décision attend.')}</p>
    </section>`;
  }

  const originalHome = homeHtml;
  homeHtml = function (...args) {
    const html = originalHome.apply(this, args);
    if (!S.career || S.career.pendingMatch != null || S.career.sacked) return html;
    const view = document.createElement('template');
    view.innerHTML = html;
    const column = view.content.querySelector('.home-left');
    if (!column) return html;
    let advance = column.querySelector(':scope > .adv-card');
    if (matchToday()) {
      advance?.remove();
      advance = null;
    } else if (!S.seasonComplete) {
      if (advance?.dataset.action === 'advance-day') {
        const action = document.createElement('div');
        action.className = 'rlc-advance-day';
        action.dataset.action = advance.dataset.action;
        action.setAttribute('role','button');
        action.tabIndex = 0;
        action.append(...advance.childNodes);
        advance.removeAttribute('data-action');
        advance.removeAttribute('role');
        advance.removeAttribute('tabindex');
        advance.classList.remove('clickable');
        advance.append(action);
      }
      if (!advance) {
        advance = document.createElement('section');
        advance.className = 'card adv-card';
        advance.innerHTML = `<div class="card-h">${t('Advance','Avancer')}</div>`;
        column.firstElementChild?.after(advance);
      }
      const busy = stepping || autoSteps || simToRunning();
      advance.insertAdjacentHTML('beforeend', `<div class="rlc-qol-advance-footer">
        <button type="button" class="btn sm ghost" data-action="see-all" data-key="rlcSimPlanner" ${busy ? 'disabled' : ''}>
          ${t('Simulate until','Simuler jusqu’à')}</button></div>`);
    }
    if (latest?.save === S.saveId) {
      const title = t('Simulation recap','Récapitulatif de simulation');
      const urgent = Array.from(latest.mail.values()).filter(mail => mail.urgent).length;
      const start = advance || column.firstElementChild;
      start?.insertAdjacentHTML('afterend', `<section class="card rlc-qol-recap-tile">
        <div class="rlc-recap-tile-copy"><h3>${title}</h3>
          <strong>${reason(latest)}</strong><span>${printDate(latest.from)} → ${printDate(latest.to)}</span></div>
        <dl class="rlc-recap-tile-metrics">
          <div><dt>${t('Series','Séries')}</dt><dd>${latest.results.size}</dd></div>
          <div><dt>${t('Messages','Messages')}</dt><dd>${latest.mail.size}</dd></div>
          <div${urgent ? ' data-urgent' : ''}><dt>${t('Decisions','Décisions')}</dt><dd>${urgent}</dd></div>
        </dl>
        <button type="button" class="btn sm ghost" data-action="see-all" data-key="rlcSimRecap">${t('View recap','Voir le récapitulatif')}</button>
      </section>`);
    }
    return view.innerHTML;
  };

  function start(mode, requested) {
    if (stepping || autoSteps || simToRunning() || !S.career) return;
    const day = C().currentDate;
    const target = mode === 'match' ? addDaysIso(day, 200) : requested;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target || '') || target <= day) return;
    if (S.career.pendingMatch != null || S.seasonComplete || S.career.sacked) return;
    officeOpen = false;
    standWindowOpen = false;
    bigList = 'calendar';
    windowJustOpened = true;
    plan = mode;
    try { startSimTo(target); } finally { plan = null; }
  }

  document.addEventListener('submit', event => {
    if (!event.target.matches('[data-rlc-qol-date]')) return;
    event.preventDefault();
    if (event.target.reportValidity()) start('date', event.target.elements.date.value);
  });
  document.addEventListener('click', event => {
    if (!stepping || !event.target.closest('[data-action="advance-day"],[data-action="play-match"],[data-action="sim-match"],[data-action="sim-next-game"]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-rlc-qol]');
    if (!control || control.disabled) return;
    const action = control.dataset.rlcQol;
    if (action === 'match') start('match');
    else if (action === 'market-start' && control.dataset.date) start('market', control.dataset.date);
    else if (action === 'result') {
      const fixture = C().fixtures.find(match => String(match.id) === control.dataset.id);
      if (fixture) openFullTime(fixture.id);
    } else if (action === 'mail') {
      const mail = C().inbox.find(message => String(message.id) === control.dataset.id);
      bigList = null;
      officeOpen = true;
      officeTab = 'inbox';
      inboxOpenId = mail?.id ?? null;
      windowJustOpened = true;
      render();
    } else if (action === 'market') {
      bigList = null;
      tab = isPlayerMode() ? 'season' : 'transfers';
      render();
    }
  });

  const style = document.createElement('style');
  style.id = 'rlc-hub-qol';
  style.textContent = `
    .rlc-main-menu.pm-wrap { width:min(1500px,92vw); display:grid; gap:16px }
    .rlc-main-menu .pm-crumb,.rlc-main-menu .pm-foot { margin:0 }
    .rlc-main-menu .pm-tiles { gap:14px }
    .rlc-main-menu .pm-tile { aspect-ratio:1.55; min-height:175px }
    .rlc-main-menu .pm-text { width:52%; padding:6cqw 0 0 6cqw; gap:3cqw }
    .rlc-main-menu .pm-art { width:56%; height:100%; aspect-ratio:auto; background-size:contain; background-position:right center }
    .rlc-main-menu .pm-title { font-size:clamp(23px,7cqw,42px) }
    .rlc-main-menu .pm-desc { font-size:clamp(12px,3.2cqw,16px) }
    .pre.pre-start-screen .pre-form-two .pre-col {
      display:grid; gap:13px; align-content:start; height:100%; padding:16px;
      border:1px solid var(--rule); border-radius:8px; background:var(--panel-2);
    }
    .pre.pre-start-screen .pre-form-two :is(.pre-select,input:not([type=range])) {
      min-height:36px; border:1px solid var(--rule); border-radius:5px;
      background:var(--panel); color:var(--text); box-sizing:border-box;
    }
    .pre.pre-start-screen .pre-form-two .pre-range { accent-color:var(--accent); }
    .pre.pre-start-screen .pre-form-two .pre-rating-v { background:var(--accent); color:var(--accent-ink); border-radius:5px; }
    html[data-rlc-layout] :is(.kst-card,.ftr .kst-card,.kst-about,.ftr .kst-about) {
      color:var(--text); background:var(--panel); border:1px solid var(--rule); border-radius:8px;
    }
    html[data-rlc-layout] .kst-card.picked { background:var(--panel-2); box-shadow:inset 0 0 0 2px var(--accent) }
    html[data-rlc-layout] .kst-card.learned .kst-state { color:var(--green) }
    html[data-rlc-layout] .ko { --ko-slate:var(--panel); --ko-slate-2:var(--panel-2);
      --ko-gold:var(--accent); --pm-white:var(--panel); --pm-coral:var(--accent); --pm-ink:var(--accent-ink);
      --raise:var(--accent); --raise-ink:var(--accent-ink); color:var(--text) }
    html[data-rlc-layout] .ko :is(.ko-club,.ko-form,.ko-list,.ko-bench-list) {
      background:var(--panel); color:var(--text); border-color:var(--rule);
    }
    html[data-rlc-layout] .ko :is(.ko-btn.red,.ko-card.on .ko-crest-btn) {
      color:var(--accent-ink); background:var(--accent);
    }
    html[data-rlc-layout] .ko .ko-form-row input[type=range] { accent-color:var(--accent) }
    html[data-rlc-layout] .ko .ko-card.away .ko-who { color:var(--accent) }
    html[data-rlc-layout] :is(.ko-who,.ko-region,.ko-strip-vs,.ko-strip-score,.ko-tile-icon,.ko-tile-k,.ko-side-k.home) {
      color:var(--accent)
    }
    html[data-rlc-layout] :is(.ko-play-big,.ko-list-club:hover:not(:disabled),.ko-chip:hover) {
      background:var(--accent); color:var(--accent-ink)
    }
    html[data-rlc-layout] :is(.ko-window,.ko-tile,.ko-row.on,.ko-kit.on,.ko-set-row.on) {
      background:var(--panel-2); color:var(--text); border-color:var(--accent)
    }
    html[data-rlc-layout] .ow-preview .mp .kick-panel { display:none }
    dialog.rlc-we-player-dialog { position:fixed; inset:0; margin:auto!important; height:fit-content;
      color:var(--text); background:var(--panel); border:1px solid var(--raise-line); border-radius:12px;
      width:min(780px,92vw);max-height:90vh;padding:0;overflow:auto;box-shadow:0 24px 70px #0008 }
    .rlc-we-player-dialog::backdrop { background:#08111dc0 }
    .rlc-we-player-dialog .wed-panel { padding:clamp(16px,3vw,28px); background:var(--panel); display:grid; gap:14px }
    .rlc-we-player-dialog :is(h2,h3) { margin:0;color:var(--head) }
    .rlc-we-player-dialog .rlc-we-section { padding:12px 14px;border:1px solid var(--rule);border-radius:8px;background:var(--navy-1,var(--panel)) }
    .rlc-we-player-dialog .rlc-we-section h3 { margin-bottom:10px;font-size:var(--f-label);color:var(--accent) }
    .rlc-we-player-dialog .wed-field :is(input,select) { width:100%; min-width:0; min-height:36px;padding:7px 10px;
      border:1px solid var(--rule);border-radius:5px;background:var(--panel-2);color:var(--text);font:inherit }
    .rlc-we-player-dialog .btnrow { justify-content:flex-end;margin:0 }
    .rlc-we-club-actions { margin-block:0 12px;display:flex;flex-wrap:wrap;gap:8px }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) { --records:2.9rem 1.65rem 2.7rem 1.65rem 2.2rem }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) .gfx-cols { display:grid; grid-template-columns:var(--records); gap:0 }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) .gfx-cols i { margin:0; text-align:center }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) .gfx-row {
      display:grid; grid-template-columns:.6rem 1.45rem minmax(0,1fr) var(--records); gap:0; padding-inline:8px
    }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) .gfx-name { padding-inline:4px; min-width:0 }
    html[data-rlc-layout] .stand-event .gfx-group:has(.gfx-pts) :is(.gfx-rec,.gfx-pts,.gfx-diff,.gfx-gd,.gfx-seed) {
      width:auto; min-width:0; text-align:center
    }
    html[data-rlc-layout] .sb-groups .sb-group table { table-layout:fixed; width:100% }
    html[data-rlc-layout] .ow-standings .ow-panel { width:min(100%,calc(var(--app-max) * .94)); }
    html[data-rlc-layout] .ow-standings .stand-screen { width:100%; min-width:0 }
    html[data-rlc-layout] .ow-standings .sb-left { min-width:0; scrollbar-gutter:stable }
    html[data-rlc-layout] .ow-standings .sb-grouphead { outline:0 }
    html[data-rlc-layout] :is(.stand-card,.stand-screen) .tbl thead th {
      color:var(--accent-ink)!important;background:var(--accent)!important;white-space:nowrap;
      font-size:var(--f-micro);font-weight:800;letter-spacing:.14em;line-height:1.15;
      height:auto;min-height:0;padding:3px 8px!important;border:0;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen) :is(.clickrow,.tb-item,.ptab,.gfx-row) {
      transform:none!important; scale:none!important; animation:none!important;
      transition-property:background-color,color,border-color,box-shadow!important;
    }
    html[data-rlc-layout] .stand-screen .sb-groups + .sb-groups { margin-block-start:16px }
    html[data-rlc-layout] .rlc-world-editor .wed-tabs > [data-rlc-create-club] { margin-inline-start:auto }
    .rlc-we-club-dialog [data-staff-options] { display:grid; gap:4px; max-height:154px; overflow:auto }
    .rlc-we-club-dialog [data-staff-options]:empty { display:none }
    .rlc-we-club-dialog [data-staff-options] button { justify-content:start; text-align:start }
    html[data-rlc-layout] .stand-screen .sb-groups > .sb-group { overflow:visible }
    html[data-rlc-layout] .stand-screen .sb-groups .tbl { min-width:0 }
    html[data-rlc-layout] .sb-group table.tbl.roomy :is(th,td):nth-child(2) { width:43%;white-space:nowrap!important }
    html[data-rlc-layout] .sb-group table.tbl.roomy :is(th,td):first-child { width:2.2rem }
    html[data-rlc-layout] .sb-group table.tbl.roomy .tname { display:block;flex:1 1 0;min-width:0;white-space:nowrap!important;
      overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal!important;word-break:normal!important }
    html[data-rlc-layout] .sb-group table.tbl.roomy .teamcell { display:flex;min-width:0;white-space:nowrap;overflow:hidden }
    html[data-rlc-layout] :is(.stand-card,.stand-screen) .rlc-stat-leaders :is(th,td):nth-child(3) {
      text-align:start; padding-inline-start:8px!important;
    }
    html[data-rlc-layout] .dl {
      --dl-paper:var(--panel); --dl-ink:var(--text); --dl-dim:var(--text-dim); --dl-edge:var(--rule);
      --dl-rule:var(--rule); --dl-line:var(--accent); --dl-hi:var(--raise);
      --dl-good:var(--green); --dl-warn:var(--gold); --dl-bad:var(--red); color-scheme:var(--rlc-scheme,dark);
    }
    html[data-rlc-layout] .dl-book .dl-spine { background:var(--navy-1,var(--panel-2)); }
    html[data-rlc-layout] .dl-book .dl-pen { opacity:.64; filter:brightness(.66) drop-shadow(0 3px 5px #0007); }
    html[data-rlc-layout] .dl-book :is(.dl-card,.dl-card-body) { background:var(--panel-2); color:var(--text); }
    html[data-rlc-layout] .dl-book .dl-card-banner { background:var(--raise); color:var(--text); }
    html[data-rlc-layout] .dl-book .dl-field :is(input,select) {
      background:var(--navy-1,var(--panel)); color:var(--text); border:1px solid var(--rule);
      min-height:34px; border-radius:4px;
    }
    html[data-rlc-layout] .dl-book .dl-field :is(input,select):focus-visible {
      outline:2px solid var(--accent); outline-offset:1px;
    }
    html[data-rlc-layout] .dl-book .dl-field option { background:var(--panel); color:var(--text); }
    html[data-rlc-layout] .dl-book .dl-sign path { stroke:var(--text-dim); }
    html[data-rlc-layout] .dl-book :is(.dl-page,.dl-opts) { background:var(--panel);color:var(--text);border-color:var(--rule) }
    html[data-rlc-layout] .dl-book :is(.dl-head,.dl-note,.dl-field) { background:var(--panel-2);color:var(--text);border-color:var(--rule) }
    html[data-rlc-layout] .dl-book :is(.dl-head-k,.dl-opts-k,.dl-note-k) { color:var(--accent) }
    html[data-rlc-layout] .dl-book :is(.dl-submit,.dl-opt.on) { color:var(--accent-ink);background:var(--accent) }
    html[data-rlc-layout] [data-rlc-settings-panel="overhaul"]:not([hidden]) { display:grid;
      grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));align-items:start;gap:14px;min-width:0 }
    html[data-rlc-layout] [data-rlc-settings-panel="overhaul"] > :is(.doc-platform,.doc-card) {
      width:100%;min-width:0;box-sizing:border-box;margin:0;border:1px solid var(--rule);border-radius:8px }
    .rlc-resume { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) auto; align-items:center;
      gap:clamp(10px,1.5vw,22px); min-width:0; margin:0 0 12px; padding:clamp(10px,1.45vw,18px);
      border:1px solid var(--line); border-radius:6px; background:var(--panel-2); color:var(--text); }
    html[data-rlc-layout] .rlc-main-menu .rlc-resume { margin:0; border-inline-start:3px solid var(--accent);
      background:linear-gradient(110deg,var(--panel-2),var(--navy-1,var(--panel))); }
    .rlc-resume-identity,.rlc-resume-next,.rlc-resume-actions { display:flex; align-items:center; gap:12px; min-width:0; }
    .rlc-resume-identity h2 { font-size:clamp(20px,2.2vw,32px); line-height:1.08; margin:3px 0; color:var(--head);
      overflow-wrap:anywhere; }
    .rlc-resume-identity .crest.rlc-resume-crest { width:clamp(38px,5vw,62px); height:clamp(38px,5vw,62px); flex:none; }
    .rlc-resume-next { padding:8px 12px; justify-content:space-between;
      background:color-mix(in srgb,var(--panel) 80%,transparent); border:1px solid var(--rule); border-radius:6px; }
    .rlc-resume-next .crest.rlc-resume-crest { width:38px; height:38px; flex:none; }
    .rlc-resume-next strong { display:block; font-size:1.15em; margin:2px 0; overflow-wrap:anywhere; }
    .rlc-resume-actions { flex-wrap:wrap; }
    .rlc-qol-meta { color:var(--text-dim); line-height:1.4; }
    .rlc-qol-advance-footer { display:flex; justify-content:flex-end; padding:10px 14px; border-top:1px solid var(--rule); }
    .rlc-advance-day { cursor:pointer; }
    .rlc-advance-day:is(:hover,:focus-visible) { background:color-mix(in srgb,var(--accent) 8%,transparent); }
    .rlc-sim-planner { display:grid; gap:9px; }
    .rlc-qol-option { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; }
    .rlc-qol-option { padding:12px; background:var(--panel-2); border:1px solid var(--rule); border-radius:6px; }
    .rlc-qol-option label { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
    .rlc-qol-option input { font:inherit; background:var(--panel); color:var(--text); border:1px solid var(--line); border-radius:4px; padding:4px 6px; }
    .card.rlc-qol-recap-tile{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto;align-items:center;
      gap:14px;padding:13px 15px;border-inline-start:3px solid var(--accent);background:var(--panel)}
    .rlc-recap-tile-copy{display:grid;gap:4px}
    .rlc-recap-tile-copy h3{margin:0;color:var(--accent);font-size:.89em}
    .rlc-recap-tile-copy span,.rlc-recap-tile-metrics dt{color:var(--text-dim);font-size:.83em}
    .rlc-recap-tile-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:0;text-align:center}
    .rlc-recap-tile-metrics div{display:flex;flex-direction:column;gap:3px;min-width:0;padding:4px 5px;
      border-inline-start:1px solid var(--rule)}
    .rlc-recap-tile-metrics dt{overflow-wrap:anywhere}
    .rlc-recap-tile-metrics dd{order:-1;margin:0;font-size:clamp(17px,2vw,27px);line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
    .rlc-recap-tile-metrics [data-urgent] dd{color:var(--gold)}
    .rlc-qol-recap-tile>.btn{justify-self:end;white-space:nowrap}
    :is(.mp.ss.rlc-sim-match,.ow-preview .mp){width:min(1060px,96%);gap:10px;margin-inline:auto;max-height:100%;overflow:auto}
    :is(.rlc-sim-match,.ow-preview .mp)>.mp-title{width:100%;box-sizing:border-box;padding:12px 16px;text-align:start;
      color:var(--accent);background:var(--navy-1,var(--panel));border-inline-start:3px solid var(--accent);border-radius:7px}
    :is(.rlc-sim-match>.ft-board,.ow-preview .mp>.mp-board){width:100%;box-sizing:border-box;background:var(--panel);color:var(--text);border:1px solid var(--rule);
      border-radius:9px;padding:clamp(12px,2vw,24px)}
    .rlc-sim-match .ft-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,1.15fr) minmax(0,1fr);align-items:center;gap:12px}
    .rlc-sim-match .ft-club{min-width:0;gap:10px}
    .rlc-sim-match .ft-club-name{font-size:clamp(14px,2vw,27px);overflow-wrap:anywhere}
    .rlc-sim-match .ft-club-sub,.rlc-sim-match .ft-when{color:var(--text-dim)}
    .rlc-sim-match .ss-bug{display:inline-grid;grid-template-columns:3rem 5.25rem 3rem;gap:0;align-items:stretch;
      background:var(--navy-1,var(--ground));border-radius:9px;border:1px solid var(--rule);overflow:hidden;margin-block:8px}
    .rlc-sim-match .ss-n{font-variant-numeric:tabular-nums;color:var(--text);background:var(--panel-2)}
    .rlc-sim-match .ss-n.us{border-bottom:2px solid var(--accent)}
    .rlc-sim-match .ss-n.them{border-bottom:2px solid var(--gold)}
    .rlc-sim-match .ss-bug :is(.ss-n,.ss-clock) { display:flex;align-items:center;justify-content:center;
      height:54px;padding:0;margin:0;box-sizing:border-box;line-height:1;align-self:stretch }
    .rlc-sim-match .ss-bug .ss-n {font-size:30px}
    .rlc-sim-match .ss-clock{color:var(--accent);font-variant-numeric:tabular-nums;background:transparent;font-size:24px}
    .rlc-sim-match .ss-graphbox{margin-top:17px;padding:12px;background:var(--navy-1,var(--ground));
      border:1px solid var(--rule);border-radius:7px}
    .rlc-sim-match .ss-verb{min-height:1.4em;margin:8px 0 0;color:var(--text-dim)}
    .rlc-sim-match .ss-pills{margin-top:12px;gap:6px}
    .rlc-sim-match .ss-pill{border-radius:5px;border:1px solid var(--rule);background:var(--panel-2);color:var(--text-dim)}
    .rlc-sim-match .ss-pill.win{border-color:var(--green);color:var(--green)}
    .rlc-sim-match .ss-pill.loss{border-color:var(--red);color:var(--red)}
    .rlc-sim-match .ss-pill.live{border-color:var(--accent);color:var(--accent)}
    :is(.rlc-sim-match>.ft-actions,.ow-preview .mp>.mp-bar){width:100%;max-width:100%;box-sizing:border-box;display:flex;justify-content:stretch;
      margin:0;transform:none;left:auto;gap:0;border:1px solid var(--rule);background:var(--panel);padding:0;border-radius:8px;overflow:hidden}
    :is(.rlc-sim-match>.ft-actions,.ow-preview .mp>.mp-bar) .mp-tile{flex:1 1 0;min-width:0;min-height:84px;display:flex;flex-direction:column;align-items:center;
      justify-content:center;gap:10px;padding:10px;border:0;border-inline-end:1px solid var(--rule);background:var(--panel);border-radius:0}
    :is(.rlc-sim-match,.ow-preview .mp) .mp-tile-icon {position:static;transform:none;display:inline-flex;margin:0;width:auto;height:auto}
    :is(.rlc-sim-match>.ft-actions,.ow-preview .mp>.mp-bar) .mp-tile:is(:hover,:focus-visible):not(:disabled){border-color:var(--accent)}
    :is(.rlc-sim-match>.ft-actions,.ow-preview .mp>.mp-bar) .mp-tile:is(:hover,:focus-visible):not(:disabled){background:var(--panel-2);color:var(--text)}
    :is(.rlc-sim-match,.ow-preview .mp) .mp-tile-icon svg{width:26px;height:26px}
    .ow-preview .mp>.mp-board .mp-pitchbox {background:var(--navy-1,var(--ground));border:1px solid var(--rule);border-radius:7px}
    .ow-preview .mp>.mp-board .mp-head {background:var(--panel-2);border-color:var(--rule)}
    @media (max-width:680px){
      .card.rlc-qol-recap-tile{grid-template-columns:minmax(0,1fr) auto}
      .rlc-recap-tile-metrics{grid-row:2;grid-column:1/-1}
      .rlc-sim-match .ft-main{grid-template-columns:minmax(0,1fr) minmax(116px,1fr) minmax(0,1fr);gap:6px}
      .rlc-sim-match .ft-club{flex-direction:column;text-align:center}
    }
    .rlc-qol-recap{display:grid;gap:14px;padding:4px 0 12px}
    .rlc-recap-header,.rlc-recap-panel{background:var(--panel);border:1px solid var(--rule);border-radius:8px;padding:16px}
    .rlc-recap-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;border-inline-start:3px solid var(--accent)}
    .rlc-recap-header h3{margin:5px 0 0;font-size:clamp(20px,2.2vw,34px)}
    .rlc-recap-header dl{display:grid;grid-template-columns:repeat(4,minmax(78px,1fr));min-width:min(100%,360px);gap:7px;margin:0}
    .rlc-recap-header dl div{background:var(--panel-2);padding:7px 9px;border-radius:4px}
    .rlc-recap-header dt,.rlc-recap-panel time,.rlc-recap-panel p{color:var(--text-dim)}
    .rlc-recap-header dd{margin:3px 0 0;font-size:1.55em;font-weight:800;font-variant-numeric:tabular-nums}
    .rlc-recap-columns{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start;gap:12px}
    .rlc-recap-side{display:grid;gap:12px}
    .rlc-recap-panel h3{margin:0 0 10px;color:var(--accent);font-size:1.13em}
    .rlc-recap-panel h3 small{color:var(--text-dim);margin-inline-start:6px}
    .rlc-recap-table{overflow:auto}
    .rlc-recap-table table{border-collapse:collapse;font-variant-numeric:tabular-nums;width:100%;text-align:start}
    .rlc-recap-table :is(th,td){padding:8px 9px;border-bottom:1px solid var(--rule);text-align:start}
    .rlc-recap-table thead th{color:var(--text-dim);background:var(--panel-2);white-space:nowrap}
    .rlc-recap-table tbody tr:is(:hover,:focus-within){background:var(--raise)}
    .rlc-recap-score{font-weight:800;white-space:nowrap}
    .rlc-recap-result{white-space:nowrap;color:var(--text-dim)}
    .rlc-recap-result[data-result=win]{color:var(--green)}
    .rlc-recap-result[data-result=loss]{color:var(--red)}
    .rlc-recap-panel ul{list-style:none;padding:0;margin:0;display:grid;gap:4px}
    .rlc-recap-club,.rlc-recap-mail{display:flex;align-items:center;gap:8px;font:inherit;color:inherit;cursor:pointer;text-align:start}
    .rlc-recap-club{background:none;border:0;padding:0;font-weight:700}
    .rlc-recap-club .crest{width:24px;height:24px;flex:none}
    .rlc-recap-mail{width:100%;justify-content:space-between;background:var(--panel-2);border:1px solid var(--rule);border-radius:4px;padding:8px}
    .rlc-recap-mail:is(:hover,:focus-visible){border-color:var(--accent)}
    .rlc-recap-urgent{display:block;color:var(--gold)}
    @media(max-width:850px){.rlc-recap-columns{grid-template-columns:minmax(0,1fr)}}
    @media (max-width:760px) {
      .rlc-resume { grid-template-columns:minmax(0,1fr) auto; }
      .rlc-resume-next { grid-column:1 / -1; grid-row:2; }
      .rlc-resume-actions { grid-column:2; grid-row:1; }
    }
    @media (max-width:540px) {
      .rlc-resume { padding:14px; }
      .rlc-resume-identity,.rlc-resume-next { gap:8px; }
      .rlc-qol-option > .btn { flex:1 0 100%; }
    }
  `;
  document.head.append(style);
  if (typeof render === 'function' && typeof preSaves !== 'undefined' && preSaves?.length &&
      document.querySelector('#app .pm-wrap .pm-tiles')) render();
}

module.exports = { installHubQol };

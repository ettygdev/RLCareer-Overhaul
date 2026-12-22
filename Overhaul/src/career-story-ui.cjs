'use strict';

function installCareerStoryUi() {
  if (typeof BIG_LISTS !== 'object' || typeof WINDOW_GROUPS !== 'object' ||
      typeof window.hub?.getSeasonHistory !== 'function' || BIG_LISTS['rlc-career-story'] || BIG_LISTS.story) return;
  const tabs = WINDOW_GROUPS.matches;
  if (!Array.isArray(tabs) || !BIG_LISTS.honours) return;
  const tr = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const style = document.createElement('style');
  style.textContent = `
    .rlc-story{display:grid;gap:12px;max-width:1120px;margin:12px auto;color:var(--text)}
    .rlc-story section,.rlc-story details{background:var(--panel);border:1px solid var(--rule);border-radius:8px;padding:14px}
    .rlc-story h3{margin:0 0 10px;color:var(--accent)}
    .rlc-story dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:7px}
    .rlc-story dl>div{background:var(--panel-2);border-radius:4px;padding:8px 10px}
    .rlc-story dt,.rlc-story small{color:var(--text-dim)}
    .rlc-story dd{margin:4px 0 0;font-weight:800;font-variant-numeric:tabular-nums}
    .rlc-story summary{cursor:pointer;font-weight:750;margin:2px 0 8px}
    .rlc-story-clubs{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:8px}
    .rlc-story-club{display:inline-flex;align-items:center;gap:5px}
    .rlc-story-club .crest{width:26px;height:26px}.rlc-story-club img{width:100%;height:100%;object-fit:contain}
  `;
  document.head.appendChild(style);
  const labels = [['series',tr('Series','Séries')],['wins',tr('Wins','Victoires')],['games',tr('Games','Manches')],
    ['goals',tr('Goals','Buts')],['assists',tr('Assists','Passes')],['saves',tr('Saves','Arrêts')],['mvps','MVP']];
  const empty = () => Object.fromEntries(labels.map(([name])=>[name,0]));
  const numbers = stats => '<dl>' + labels.map(([key,label])=>'<div><dt>' + esc(label) +
    '</dt><dd>' + (stats[key] ?? '—') + '</dd></div>').join('') + '</dl>';
  function summarize(record,id) {
    const results = empty();
    const teams = new Map((record.teams || []).map(team=>[team.id,team]));
    const clubs = new Map(), competed = new Set(), titles = [];
    for (const fixture of record.fixtures || []) {
      if (!fixture.played) continue;
      let side = null;
      for (const game of fixture.games || []) {
        const home = game.homeLines?.find(row=>row?.id===id);
        const away = game.awayLines?.find(row=>row?.id===id);
        const line = home || away;
        if (!line) continue;
        side = home ? fixture.homeId : fixture.awayId;
        results.games++;
        for (const field of ['goals','assists','saves']) results[field] += line[field] || 0;
      }
      if (side==null) continue;
      results.series++;
      results.mvps += Number(fixture.mvpId===id);
      const sign = side===fixture.homeId ? 1 : -1;
      const difference = (fixture.homeWins || 0)-(fixture.awayWins || 0) ||
        (fixture.homeGoals || 0)-(fixture.awayGoals || 0);
      results.wins += Number(difference*sign>0);
      const club = teams.get(side);
      if (club && !club.duelSide && !club.nation && !club.national) clubs.set(side,club);
      competed.add(fixture.eventId+':'+side);
    }
    if (!clubs.size && teams.has(record.userTeamId)) clubs.set(record.userTeamId,teams.get(record.userTeamId));
    for (const event of record.events || []) if (event.championId!=null &&
        competed.has(event.id+':'+event.championId)) titles.push(event.name);
    return {season:record.season,results,clubs:[...clubs.values()],titles};
  }
  function paint(data,score) {
    const totals = empty();
    for (const season of data) for (const key of Object.keys(totals)) totals[key] += season.results[key];
    const medals=data.reduce((n,s)=>n+s.titles.length,0);
    const record=totals.series ? Math.round(100*totals.wins/totals.series)+'%' : '—';
    return '<div class="rlc-story"><section><h3>' + tr('Career totals','Bilan de carrière') + '</h3>' +
      '<div class="mp43-highlights"><strong>'+data.length+' '+tr('seasons','saisons')+'</strong><strong>'+
      medals+' '+tr('titles','titres')+'</strong><strong>'+record+' '+tr('series won','de séries gagnées')+'</strong>'+(Number.isFinite(score)?'<strong>Hall of Fame · '+score+'</strong>':'')+'</div>'+
      numbers(totals) + '</section>' + data.map((season,index)=>
      '<details' + (index===0?' open':'') + '><summary>' + tr('Season','Saison') + ' ' + esc(String(season.season)) +
      '<small>'+season.results.wins+' / '+season.results.series+' '+tr('series won','séries gagnées')+'</small></summary><div class="rlc-story-clubs">' + season.clubs.map(team=>'<span class="rlc-story-club">' +
        (typeof crest==='function' ? crest(team,'small') : '') + esc(team.name) + '</span>').join('') + '</div>' +
      numbers(season.results) + (season.titles.length ? '<p>' + season.titles.map(title=>esc(title)).join(' · ') + '</p>' : '') +
      '</details>').join('') + '</div>';
  }
  let loadedKey = '', content = '';
  async function load(key,id,seasons) {
    const results = await Promise.allSettled(seasons.map(season=>window.hub.getSeasonHistory(season)));
    if (loadedKey!==key || key.split(':')[0]!==String(S?.saveId)) return;
    const failed=results.find(r=>r.status==='rejected');
    if(failed) window.__rlcHubError?.(failed.reason?.message||String(failed.reason),tr('Could not load a season','Saison indisponible'));
    const data = results.flatMap(result=>result.status==='fulfilled' && result.value?.ok && result.value.record
      ? [summarize(result.value.record,id)] : []).sort((a,b)=>b.season-a.season);
    let score;
    if(window.__playerStory && data.length) {
      try {score=window.__playerStory.storyOf(results.filter(r=>r.value?.ok && r.value.record).map(r=>r.value.record),id).score}
      catch(e){console.warn('Career Story score',e)}
    }
    content = data.length ? paint(data,score) : '<div class="rlc-story"><p>' +
      tr('No seasons recorded yet.','Aucune saison enregistrée pour le moment.') + '</p></div>';
    if (typeof bigList!=='undefined' && bigList==='rlc-career-story') render();
  }
  BIG_LISTS['rlc-career-story'] = {
    title:BIG_LISTS.honours.title,group:'matches',
    render() {
      const career = C();
      const seasons = [...new Set([...(career.seasonHistory || []).map(entry=>entry.season),career.season])]
        .filter(Number.isSafeInteger);
      const key = [S.saveId,career.userPlayerId,career.season,career.currentDate,
        (career.fixtures || []).filter(f=>f.played).length].join(':');
      if (key!==loadedKey) {
        loadedKey = key;
        content = '';
        void load(key,career.userPlayerId,seasons);
      }
      return content || '<div class="rlc-story"><p>' + tr('Loading seasons…','Chargement des saisons…') + '</p></div>';
    }
  };
  Object.defineProperty(WINDOW_GROUPS,'matches',{configurable:true,enumerable:true,
    get:()=>S?.player ? [...tabs,['rlc-career-story',tr('Career story','Parcours de carrière')]] : tabs});
}

function installStandingsHistory() {
  if (typeof standingsCardHtml!=='function' || typeof standWindowHtml!=='function' ||
      typeof openSeasonHistory!=='function' || document.getElementById('rlc-standings-history')) return;
  const style = document.createElement('style');
  style.id = 'rlc-standings-history';
  style.textContent = `
    .stand-card .card-h:has(.rlc-format-tabs) { display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px }
    .stand-card .rlc-standings-history { margin-inline-start:auto }
    .stand-card .rlc-open-stages { min-width:0 }
  `;
  document.head.append(style);
  const title = esc(tl('History'));
  const action = 'data-action="rlc-standings-history"';
  function withHistory(html,holder,button) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const controls = template.content.querySelector(holder);
    if (!controls || controls.querySelector('[data-action="ux-history"]')) return html;
    controls.insertAdjacentHTML('beforeend',button);
    return template.innerHTML;
  }
  const card = standingsCardHtml;
  standingsCardHtml = function (...args) {
    return withHistory(card.apply(this,args),'.ptabs,.stand-card>.rlc-format-tabs',
      '<button type="button" class="ptab rlc-standings-history" '+action+'>'+title+'</button>');
  };
  const windowHtml = standWindowHtml;
  standWindowHtml = function (...args) {
    return withHistory(windowHtml.apply(this,args),'.tb-pick',
      '<button type="button" class="tb-item" '+action+'><span class="tb-name">'+title+'</span></button>');
  };
  document.addEventListener('click',event=>{
    if (!event.target.closest?.('[data-action="rlc-standings-history"]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    openSeasonHistory();
  },true);
}

module.exports = { installCareerStoryUi, installStandingsHistory };

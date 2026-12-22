'use strict';

function installMatchStatsUi(modifierActive = false) {
  if (typeof honoursViewHtml !== 'function' || document.getElementById('rlc-match-stats-style')) return;
  const style = document.createElement('style');
  style.id = 'rlc-match-stats-style';
  style.textContent = `
    .rlc-honours-board { display:grid;grid-template-columns:minmax(0,2fr) minmax(240px,1fr);
      gap:14px;align-items:start }
    .rlc-honours-board>section { background:var(--panel);border:1px solid var(--rule);
      border-radius:8px;padding:16px;min-width:0 }
    .rlc-honours-board h3 { margin:0 0 12px;color:var(--accent);font-size:17px }
    .rlc-honours-board header { display:flex;align-items:center;gap:12px;margin:0 0 12px }
    .rlc-honours-board header strong { font-size:clamp(20px,2.1vw,30px) }
    .rlc-honours-board header small { color:var(--text-dim) }
    .rlc-honours-board .crest { width:42px;height:42px;flex-shrink:0 }
    .rlc-honours-totals { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:0 }
    .rlc-honours-totals div { background:var(--panel-2);border-radius:4px;padding:9px 10px }
    .rlc-honours-totals dt { color:var(--text-dim);font-size:.82em }
    .rlc-honours-totals dd { margin:2px 0 0;font-weight:800;font-size:1.35em }
    .rlc-honours-board .btnrow { margin-top:12px }
    .rlc-honours-list { list-style:none;margin:0;padding:0;display:grid;gap:5px }
    .rlc-honours-list li { border-inline-start:2px solid var(--rule);padding:8px 10px;background:var(--panel-2) }
    .rlc-honours-list li[data-own-club] { border-inline-start-color:var(--accent) }
    @media(max-width:850px) { .rlc-honours-board { grid-template-columns:minmax(0,1fr) } }
    .rlc-match-stats { margin-top:20px; padding:16px; border:1px solid var(--line); border-radius:8px; background:var(--panel); }
    .rlc-match-stats h3 { margin:0; color:var(--text); font-size:17px; }
    .rlc-match-stats-controls,.rlc-match-stats-pages { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:10px 0; }
    .rlc-match-stats :is(input,select) { background:var(--panel-2); color:var(--text); border:1px solid var(--line); padding:6px 9px; border-radius:4px; max-width:100%; }
    .rlc-match-stats p { color:var(--text-dim); line-height:1.45; margin:8px 0; }
    .rlc-match-stats-scroll { overflow:auto; }
    .rlc-match-stats table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .rlc-match-stats :is(th,td) { text-align:right; padding:7px; border-bottom:1px solid var(--rule); }
    .rlc-match-stats :is(th,td):first-child { text-align:left; }
    .rlc-match-stats th { background:var(--panel-2); }
    .rlc-match-stats th button { background:transparent; color:inherit; border:0; padding:3px; cursor:pointer; font:inherit; }
    .rlc-match-stats th[aria-sort] button { color:var(--accent); }
    .rlc-match-stats [data-you] { color:var(--accent); }
    .rlc-match-stats .rlc-stats-num { color:var(--text-dim); }
    .rlc-career-match-stats { margin:14px 0 0; padding-top:12px; border-top:1px solid var(--rule); }
    .rlc-career-match-stats dl { margin:0; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,120px),1fr)); gap:8px; }
    .rlc-career-match-stats dl > div { background:var(--panel-2); border-radius:4px; padding:9px 10px; }
    .rlc-career-match-stats dt,.rlc-career-match-stats p,.rlc-career-match-stats small { color:var(--text-dim); }
    .rlc-career-match-stats dt { font-weight:700; font-size:.85em; }
    .rlc-career-match-stats dd { margin:3px 0 0; line-height:1.35; font-size:1.18em; font-weight:700; font-variant-numeric:tabular-nums; }
    .rlc-stats-mode { display:inline-flex; align-items:center; gap:7px; color:var(--text); font-size:.9em; }
    .rlc-career-match-stats .rlc-stats-mode { margin-bottom:9px; }
    .rlc-stats-mode input { accent-color:var(--accent); }
    .rlc-career-match-stats p { margin:8px 0 0; font-size:.84em; }
  `;
  document.head.append(style);

  const original = honoursViewHtml;
  const pageSize = 25;
  const metrics = ['goals', 'assists', 'saves', 'shots', 'demos', 'points'];
  const label = (en, fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const searchKey = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const columns = [
    ['name','Player','Joueur'], ['games','Games','Manches'],
    ['goals','Goals','Buts'], ['goalsAvg','Goals / g','Buts / m'],
    ['assists','Assists','Passes'], ['assistsAvg','Assists / g','Passes / m'],
    ['saves','Saves','Arrêts'], ['savesAvg','Saves / g','Arrêts / m'],
    ['shots','Shots','Tirs'], ['shotsAvg','Shots / g','Tirs / m'],
    ['accuracy','Shot %','Précision'],
    ['demos','Demos','Démos'], ['demosAvg','Demos / g','Démos / m'],
    ['points','Score','Score'], ['pointsAvg','Score / g','Score / m'],
  ];
  let stateKey, scope = 'all', search = '', sort = 'games', ascending = false, page = 0;
  let tableRates = false, careerRates = false;
  const isRate = key => key === 'accuracy' || key.endsWith('Avg');

  function playerRow(id, name) {
    return { id: String(id), name: String(name || id), games:0, totals:{}, coverage:{}, accuracy:[0,0,0], estimatedDemos:0 };
  }

  function mergeStats(player, stats) {
    player.games += stats.games;
    player.estimatedDemos += stats.estimatedDemos;
    for (const [index, count] of stats.accuracy.entries()) player.accuracy[index] += count;
    for (const metric of metrics) {
      player.totals[metric] = (player.totals[metric] || 0) + (stats.totals[metric] || 0);
      player.coverage[metric] = (player.coverage[metric] || 0) + (stats.coverage[metric] || 0);
    }
  }

  function rows(career) {
    const players = new Map((career.players || []).map(player => [String(player.id), playerRow(player.id, player.name)]));
    const seasons = career.rlcMatchStats || {};
    for (const season of scope === 'all' ? Object.values(seasons) : [seasons[scope]]) {
      for (const [id, stats] of Object.entries(season || {})) {
        if (!players.has(id)) players.set(id, playerRow(id, stats.name));
        mergeStats(players.get(id), stats);
      }
    }
    return Array.from(players.values());
  }

  function value(player, key) {
    if (key === 'name' || key === 'games') return player[key];
    if (key === 'accuracy') return player.accuracy[1] > 0 ? player.accuracy[0] / player.accuracy[1] : null;
    const metric = key.replace(/Avg$/, '');
    if (!player.coverage[metric]) return null;
    return key === metric ? player.totals[metric] : player.totals[metric] / player.coverage[metric];
  }

  function statLabels(locale) {
    const integer = new Intl.NumberFormat(locale);
    const average = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const percentage = new Intl.NumberFormat(locale, { style:'percent', maximumFractionDigits:1 });
    return (player, key) => {
      const result = value(player, key);
      if (result == null) return { text:'—', note:'' };
      const metric = key.replace(/Avg$/, '');
      const covered = key === 'accuracy' ? player.accuracy[2] : player.coverage[metric];
      const estimate = metric === 'demos' && player.estimatedDemos > 0;
      const partial = covered > 0 && covered < player.games;
      const format = key === 'accuracy' ? percentage : key.endsWith('Avg') ? average : integer;
      const note = [partial ? label(`${covered}/${player.games} games recorded`, `${covered}/${player.games} manches renseignées`) : '',
        estimate ? label(`Estimated in ${player.estimatedDemos} games`, `Estimé sur ${player.estimatedDemos} manches`) : ''].filter(Boolean).join(' · ');
      return { text:format.format(result) + (partial ? '*' : '') + (estimate ? '†' : ''), note };
    };
  }

  function ratesToggle(target, checked) {
    return `<label class="rlc-stats-mode"><input type="checkbox" data-rlc-stats-rates="${target}"${checked ? ' checked' : ''}>
      ${label('Per-game stats and shot accuracy','Moyennes par manche et précision des tirs')}</label>`;
  }

  function careerSummary(career) {
    const id = String(career.userPlayerId);
    const native = career.players?.find(player => String(player.id) === id);
    if (!native) return '';
    const player = playerRow(id, native.name);
    for (const season of Object.values(career.rlcMatchStats || {})) {
      if (Object.hasOwn(season, id)) mergeStats(player, season[id]);
    }
    const stat = statLabels(document.documentElement.lang || 'en');
    const fields = [
      ['goals', 'Goals', 'Buts'], ['assists', 'Assists', 'Passes'],
      ['saves', 'Saves', 'Arrêts'], ['shots', 'Shots', 'Tirs'],
      ['demos', 'Demos', 'Démos'], ['points', 'Score', 'Score'],
    ];
    const statHtml = key => {
      const { text, note } = stat(player, key);
      return note ? `<span title="${esc(note)}">${text}</span>` : text;
    };
    const notes = [];
    const nativeGames = (native.career?.games || 0) + (native.season?.games || 0);
    if (!player.games) notes.push(label('No detailed match records yet.', 'Aucune feuille de match détaillée disponible.'));
    else if (player.games < nativeGames) notes.push(label(
      `${player.games} of ${nativeGames} career games have detailed records.`,
      `Feuilles détaillées disponibles pour ${player.games} manches sur ${nativeGames}.`));
    if (metrics.some(key => player.coverage[key] > 0 && player.coverage[key] < player.games) ||
        (player.accuracy[2] > 0 && player.accuracy[2] < player.games)) {
      notes.push(label('* Partial coverage.', '* Données partielles.'));
    }
    if (player.estimatedDemos) notes.push(label('† Includes estimated demolitions.', '† Inclut les démolitions estimées.'));
    return `<dl>${fields.map(([key,en,fr]) => `<div><dt>${careerRates ? label(en + ' / g', fr + ' / m') : label(en,fr)}</dt>
      <dd>${statHtml(careerRates ? key + 'Avg' : key)}</dd></div>`).join('')}
      ${careerRates ? `<div><dt>${label('Shot accuracy','Précision des tirs')}</dt><dd>${statHtml('accuracy')}</dd></div>` : ''}</dl>
      ${notes.length ? `<p>${notes.join(' ')}</p>` : ''}`;
  }

  function detailCard(career) {
    const summary = careerSummary(career);
    return summary ? `<section class="rlc-career-match-stats" aria-label="${label('Career match statistics','Statistiques de match de carrière')}">${ratesToggle('career', careerRates)}<div data-rlc-career-stats-values>${summary}</div></section>` : '';
  }

  function careerCard(html, career) {
    const detail = detailCard(career);
    if (!detail) return html;
    const view = document.createElement('template');
    view.innerHTML = html;
    const chips = view.content.querySelector('.mx-who + .mx-chips, .stats-group > .leader-row + .statchips');
    if (!chips) return detail + html;
    chips.insertAdjacentHTML('afterend', detail);
    return view.innerHTML;
  }

  function honoursBoard(career, native) {
    if (modifierActive) return careerCard(native,career);
    const player = career.players?.find(entry=>entry.id===career.userPlayerId);
    if (!player) return native;
    const club = typeof teamById==='function' && teamById(career.userTeamId);
    const heading = label('Your career','Votre carrière');
    const fields = [['games','Games','Manches'],['goals','Goals','Buts'],
      ['assists','Assists','Passes'],['mvps','MVPs','MVP']];
    const total = key => (Number(player.career?.[key])||0)+(Number(player.season?.[key])||0);
    const honours = (career.honours || []).slice().reverse().filter(entry=>typeof entry==='string');
    return `<div class="rlc-honours-board"><section aria-label="${heading}">
      <h3>${heading}</h3><header>${club && typeof crest==='function' ? crest(club,'small') : ''}
      <strong>${esc(player.name)}</strong>${player.age == null ? '' : `<small>${esc(String(player.age))} ${label('years old','ans')}</small>`}</header>
      <dl class="rlc-honours-totals">${fields.map(([key,en,fr])=>`<div><dt>${label(en,fr)}</dt><dd>${total(key)}</dd></div>`).join('')}</dl>
      ${detailCard(career)}<div class="btnrow"><button class="btn ghost sm" data-action="player-detail" data-pid="${esc(String(player.id))}">${label('Full profile','Profil complet')}</button></div></section>
      <section><h3>${label('Honours','Palmarès')}</h3>${honours.length ?
        `<ul class="rlc-honours-list">${honours.map(entry=>`<li${club?.name && entry.includes(club.name) ? ' data-own-club' : ''}>${esc(entry)}</li>`).join('')}</ul>` :
        `<p>${label('No completed seasons yet.','Aucune saison terminée.')}</p>`}</section></div>`;
  }

  function paint(career) {
    const visibleColumns = columns.filter(([key]) => key === 'name' || key === 'games' || isRate(key) === tableRates);
    const needle = searchKey(search.trim());
    const filtered = rows(career).filter(player => searchKey(player.name).includes(needle));
    const locale = document.documentElement.lang || 'en';
    filtered.sort((a, b) => {
      const left = value(a, sort);
      const right = value(b, sort);
      if (left == null || right == null) return Number(left == null) - Number(right == null);
      const order = sort === 'name' ? left.localeCompare(right, locale) : left - right;
      return order * (ascending ? 1 : -1) || a.name.localeCompare(b.name, locale);
    });
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.max(0, Math.min(page, pages - 1));
    const integer = new Intl.NumberFormat(locale);
    const stat = statLabels(locale);

    return `
      <div class="rlc-match-stats-scroll" tabindex="0" aria-label="${label('Player statistics table','Tableau des statistiques des joueurs')}">
        <table><thead><tr>${visibleColumns.map(([key,en,fr]) => `<th scope="col"${sort === key ? ` aria-sort="${ascending ? 'ascending' : 'descending'}"` : ''}><button type="button" data-rlc-stats-sort="${key}">${label(en,fr)}${sort === key ? (ascending ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
        <tbody>${filtered.slice(page * pageSize, (page + 1) * pageSize).map(player => `
          <tr${player.id === String(career.userPlayerId) ? ' data-you' : ''}>${visibleColumns.map(([key]) => {
            if (key === 'name') return `<th scope="row">${esc(player.name)}</th>`;
            const { text, note } = stat(player, key);
            return `<td${note ? ` title="${esc(note)}"` : ''}>${text}</td>`;
          }).join('')}</tr>`).join('') || `<tr><td colspan="${visibleColumns.length}">${label('No matching players.','Aucun joueur correspondant.')}</td></tr>`}</tbody></table>
      </div>
      <div class="rlc-match-stats-pages">
        <button type="button" class="btn" data-rlc-stats-page="-1" ${page === 0 ? 'disabled' : ''}>${label('Previous','Précédent')}</button>
        <span class="rlc-stats-num" aria-live="polite">${page + 1} / ${pages} · ${integer.format(filtered.length)} ${label('players','joueurs')}</span>
        <button type="button" class="btn" data-rlc-stats-page="1" ${page + 1 >= pages ? 'disabled' : ''}>${label('Next','Suivant')}</button>
      </div>`;
  }

  honoursViewHtml = function (...args) {
    const html = original.apply(this, args);
    if (typeof bigList === 'undefined' || bigList !== 'honours' || !unclipped) return html;
    const career = C();
    const key = S.saveId;
    if (key !== stateKey) {
      stateKey = key;
      scope = 'all';
      search = '';
      sort = 'games';
      ascending = false;
      page = 0;
    }
    const seasons = Object.keys(career.rlcMatchStats || {}).sort((a,b) => Number(b) - Number(a));
    if (scope !== 'all' && !seasons.includes(scope)) scope = 'all';
    return honoursBoard(career, html) + `
      <section class="rlc-match-stats">
        <h3>${label('Player match statistics','Statistiques de match des joueurs')}</h3>
        <div class="rlc-match-stats-controls">
          <input type="search" data-rlc-stats-search aria-label="${label('Search players','Chercher un joueur')}" placeholder="${label('Search players','Chercher un joueur')}" value="${esc(search)}">
          <select data-rlc-stats-scope aria-label="${label('Season','Saison')}">
            <option value="all">${label('All recorded seasons','Toutes les saisons enregistrées')}</option>
            ${seasons.map(season => `<option value="${esc(season)}"${scope === season ? ' selected' : ''}>${label('Season','Saison')} ${esc(season)}</option>`).join('')}
          </select>
          ${ratesToggle('table', tableRates)}
        </div>
        <div data-rlc-stats-results>${paint(career)}</div>
        <details><summary>${label('How to read these stats','Comprendre les statistiques')}</summary><p>${label('One game is one game of a series. Averages use games with the stat available. * Partial coverage. † Includes estimated demos from simulations.',
                   'Une manche est une partie d’une série. Les moyennes portent sur les manches renseignées. * Données partielles. † Inclut les démolitions estimées en simulation.')}</p></details>
      </section>`;
  };

  function refresh(section, focusSelector) {
    const results = section.querySelector('[data-rlc-stats-results]');
    const scroll = results.firstElementChild.scrollLeft;
    results.innerHTML = paint(C());
    results.firstElementChild.scrollLeft = scroll;
    if (focusSelector) results.querySelector(focusSelector)?.focus({ preventScroll:true });
  }
  document.addEventListener('input', event => {
    if (!event.target.matches('[data-rlc-stats-search]')) return;
    search = event.target.value;
    page = 0;
    refresh(event.target.closest('.rlc-match-stats'));
  });
  document.addEventListener('change', event => {
    if (event.target.matches('[data-rlc-stats-rates="career"]')) {
      careerRates = event.target.checked;
      const values = event.target.closest('.rlc-career-match-stats').querySelector('[data-rlc-career-stats-values]');
      values.innerHTML = careerSummary(C());
      return;
    }
    if (event.target.matches('[data-rlc-stats-rates="table"]')) {
      tableRates = event.target.checked;
      if (sort === 'accuracy' && !tableRates) {
        sort = 'games';
        ascending = false;
      } else if (metrics.includes(sort.replace(/Avg$/, ''))) {
        sort = sort.replace(/Avg$/, '') + (tableRates ? 'Avg' : '');
      }
      page = 0;
      refresh(event.target.closest('.rlc-match-stats'));
      return;
    }
    if (!event.target.matches('[data-rlc-stats-scope]')) return;
    scope = event.target.value;
    page = 0;
    refresh(event.target.closest('.rlc-match-stats'));
  });
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-rlc-stats-sort],[data-rlc-stats-page]');
    if (!control) return;
    const { rlcStatsSort, rlcStatsPage } = control.dataset;
    if (rlcStatsSort) {
      ascending = sort === rlcStatsSort ? !ascending : rlcStatsSort === 'name';
      sort = rlcStatsSort;
      page = 0;
    } else {
      page += Number(rlcStatsPage);
    }
    refresh(control.closest('.rlc-match-stats'), rlcStatsSort
      ? `[data-rlc-stats-sort="${rlcStatsSort}"]` : `[data-rlc-stats-page="${rlcStatsPage}"]:enabled`);
  });
}

module.exports = { installMatchStatsUi };

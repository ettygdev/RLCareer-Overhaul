'use strict';

function installTournamentPresentation(presentation, originalMenus = false) {
  if (!presentation || window.__rlcTournamentLogoSrc) return;
  const logos = presentation.crest || {};
  const portraits = presentation.portraits || {};
  const portraitOf = name => {
    const key = String(name || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
    return Object.hasOwn(portraits,key) ? portraits[key] : '';
  };
  const available = club => typeof club === 'string' && Object.hasOwn(logos,club);
  const source = logo => typeof logo === 'string' && logo.startsWith('btier:') &&
    available(logo.slice(6)) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logos[logo.slice(6)]) : '';
  window.__rlcTournamentLogoSrc = source;
  if (typeof logoSrc === 'function') {
    const previous = logoSrc;
    logoSrc = function (logo,...args) {
      return typeof logo === 'string' && logo.startsWith('btier:') ? source(logo) : previous.call(this,logo,...args);
    };
  }
  if (typeof crest === 'function') {
    const previous = crest;
    crest = function (club,...args) {
      let local = club;
      if (club && !club.national && !club.nation) {
        if (!club.logo && available(club.name)) local = {...club,logo:'btier:'+club.name};
        else if (club.logo?.startsWith?.('btier:') && !available(club.logo.slice(6))) local = {...club,logo:null};
      }
      return previous.call(this,local,...args);
    };
  }
  if (typeof faceHtml === 'function') {
    const previous = faceHtml;
    faceHtml = function (name,id,css,...args) {
      const html = previous.call(this,name,id,css,...args);
      const image = portraitOf(name);
      if (!image || /<img\b/i.test(html) || (typeof isMe === 'function' && isMe(id))) return html;
      return '<img class="' + esc(css || '') + '" src="players/' + encodeURIComponent(image) +
        '" alt="" loading="lazy" decoding="async">';
    };
  }
  if (typeof openWorld === 'function') {
    const previous = openWorld;
    openWorld = async function (...args) {
      const result = await previous.apply(this,args);
      if (!wEd || !Array.isArray(wEd.base)) return result;
      const extra = presentation.extra?.[wEd.world?.rosterYear] || presentation.extra?.[2027] || {};
      const decorate = team => ({
        ...team,logo:team.logo || (available(team.name) ? 'btier:'+team.name : null),
        players:(team.players || []).map(player=>({...player,face:player.face || portraitOf(player.name) || null}))
      });
      const base = wEd.base.map(region => {
        const names = new Set((region.teams || []).map(team=>team.name));
        return {...region,teams:[...(region.teams || []),...(extra[region.id] || [])
          .filter(team=>!names.has(team.name)).map(decorate)]};
      });
      const existing = new Set(base.map(region=>region.id));
      wEd.base = [...base,...(presentation.tierB || []).filter(region=>!existing.has(region.id))
        .map(region=>({...region,teams:region.teams.map(decorate)}))];
      render();
      return result;
    };
  }
  if (!originalMenus && typeof boardWindowHtml === 'function') {
    const previous = boardWindowHtml;
    const tr = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
    const club = state => state?.u64 && state.teams?.find(team=>team.id===state.userTeamId);
    const html = value => esc(String(value ?? ''));
    const cash = value => typeof fmtMoney === 'function' ? fmtMoney(value) : String(value);
    const offersFor = (state,team) => team?.orgless && state?.u64?.offers?.expires>=state?.currentDate
      ? state.u64.offers.list || [] : [];
    if (typeof boardTileHtml === 'function') {
      const tile = boardTileHtml;
      boardTileHtml = function (...args) {
        const state = C(), team = club(state);
        const html = tile.apply(this,args);
        if (!team?.orgless) return html;
        const opening = html.match(/^\s*<div\b[^>]*>/)?.[0];
        if (!opening) return html;
        const count = team.u64Top32?.season===state.season ? team.u64Top32.n : 0;
        const offers = offersFor(state,team);
        return opening+'<div class="card-h">'+tr('Organisation','Structure')+'</div><div class="card-b">'+
          (offers.length ? tr('Offers available','Offres disponibles')+' · '+offers.length
            : tr('Open Top 32 finishes','Top 32 en Open')+' · '+count+' / 2')+'</div></div>';
      };
    }
    boardWindowHtml = function (...args) {
      const state = C(), team = club(state);
      if (!team?.orgless || (typeof isPlayerMode === 'function' && isPlayerMode()))
        return previous.apply(this,args);
      const offers = offersFor(state,team);
      const count = team.u64Top32?.season===state.season ? team.u64Top32.n : 0;
      const controls = offers.map(offer => '<div class="rlc-stage-event"><div><strong>' +
        html(offer.name) + '</strong><div>' + html(cash(offer.grant)) + ' · ' + html(cash(offer.bonus)) +
        '</div><small>' + html(offer.goal) + '</small></div>' +
        '<button type="button" class="btn" data-action="rlc-org-offer" data-offer="' + html(offer.id) +
        '">' + tr('Sign','Signer') + '</button></div>').join('');
      return '<div class="two-blocks board-screen"><button class="ow-close tb-close" data-action="big-close" aria-label="' +
        tr('Close','Fermer') + '">×</button><div class="tb-light"><div class="tb-col"><div class="tb-title">' +
        tr('Organisation','Structure') + '</div><p>' + html(team.name) + '</p><p>' +
        tr('Open Top 32 finishes','Top 32 en Open') + ' · ' + count + ' / 2</p></div></div>' +
        '<div class="tb-dark"><div class="tb-scroll"><h3>' + tr('Organisation offers','Offres de structures') +
        '</h3>' + (controls ? '<p>' + tr('Offers expire on','Offres valables jusqu’au') + ' ' + html(state.u64.offers.expires) +
          '</p>' + controls + '<button type="button" class="btn" data-action="rlc-org-offer">' +
          tr('Stay independent','Rester indépendant') + '</button>'
          : '<p>' + tr('Reach the Open Top 32 twice to unlock offers.','Atteins deux fois le Top 32 d’un Open pour recevoir des offres.') +
            '</p>') + '</div></div></div>';
    };
    let sending = false;
    document.addEventListener('click',async event=>{
      const control = event.target.closest?.('[data-action="rlc-org-offer"]');
      if (!control) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (sending) return;
      const state = C(), offered = offersFor(state,club(state));
      const id = control.dataset.offer || '';
      if (!offered.length || (id && !offered.some(offer=>String(offer.id)===id))) return;
      sending = true;
      try {
        const reply = await window.hub.placeBet({kind:'u64:'+JSON.stringify({a:id?'accept':'decline',id}),
          ref:0,teamId:0,stake:0});
        if (reply?.ok) S = {...S,...reply};
        else showToast(reply?.error || tr('The offer is unavailable.','Cette offre est indisponible.'),'error');
      } finally { sending = false; render(); }
    },true);
  }
}

module.exports = { installTournamentPresentation };

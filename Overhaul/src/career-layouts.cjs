'use strict';

function installCareerLayouts() {
  if (typeof tabInnerHtml !== 'function' || document.getElementById('rlc-career-layouts')) return;

  const style = document.createElement('style');
  style.id = 'rlc-career-layouts';
  style.textContent = `
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) {
      --rlc-page-gap:clamp(12px,1.3vw,24px);
      --rlc-page-pad:clamp(14px,1.4vw,25px);
      --rlc-surface:linear-gradient(155deg,var(--panel-2),var(--panel) 64%);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) #app > .content:has(> .rlc-career-page, > .rlc-qc, > .panel .rlc-gear-grid) {
      overflow:auto; overscroll-behavior:contain;
      padding-block:clamp(16px,3.8vh,40px) 25px;
      scrollbar-gutter:stable;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page {
      align-items:start; gap:var(--rlc-page-gap); min-width:0;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.fifa-main,.fifa-tiles,.season-pair) { min-width:0; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.panel,.tile,.card),
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-qc,.panel:has(.rlc-gear-grid),.doc-card) {
      border:1px solid var(--rule); border-radius:9px; background:var(--rlc-surface); box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .panel:has(> .panel-head),
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .panel:has(.rlc-gear-grid) { padding:0; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.panel-head,.tile > .tile-title,.card-h),
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-qc,.panel:has(.rlc-gear-grid),.doc-card) > :is(.panel-head,.card-h) {
      padding:var(--rlc-page-pad); background:var(--rlc-divider) left bottom / 100% 1px no-repeat; color:var(--head);
      border-bottom:0; line-height:1.2; margin-bottom:0;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.panel-title,.tile-title,.card-h) {
      font-size:clamp(16px,1.35vw,23px); color:var(--head);
      text-transform:uppercase; letter-spacing:.025em; font-style:italic; font-weight:800;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.panel-body,.card-b),
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .panel:has(.rlc-gear-grid) > .panel-body { padding:var(--rlc-page-pad); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .tile-body > .card { border:0; background:none; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .tile-body > .card > .card-b { padding:0; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .ptabs {
      margin:0 0 12px; padding:0; flex-wrap:wrap;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.clip-feed,.clip-inbox,.clip-season) {
      max-height:min(56vh,660px); height:auto; overflow:auto;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page :is(.clip-feed,.clip-inbox,.clip-season)::after { content:none; }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-squad-list-page { grid-template-columns:minmax(0,1fr); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-squad-list-page > .fifa-tiles {
      grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-table-scroll {
      max-height:min(62vh,600px); overflow:auto; border:1px solid var(--rule);
      border-radius:var(--r-sm); scrollbar-gutter:stable; isolation:isolate;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-table-scroll:focus-visible { outline:2px solid var(--accent); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-table-scroll .squad-table {
      min-width:max-content; margin:0; border-collapse:separate; border-spacing:0;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-table-scroll .squad-table thead th {
      position:sticky; top:0; z-index:1; white-space:nowrap;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) {
      font-variant-numeric:tabular-nums;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) thead th {
      padding:10px 12px; background:var(--navy-3); color:var(--text); border-bottom:1px solid var(--line);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) tbody td {
      padding:9px 12px; border-bottom:1px solid var(--rule);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) tbody tr:nth-child(even):not(.me,.mine,.selected,.on,.row-out,.row-bid,.row-leaving) {
      background:var(--navy-2);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) tbody :is(tr.clickrow,tr[data-action]):hover > td {
      background:var(--raise);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page,.office-window,.modal) :is(table.tbl,table.squad-table,table.world-table) tbody tr:focus-within > td {
      background:var(--raise);
    }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-market-page {
      grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-market-page > .rlc-offers { grid-column:1 / -1; margin:0 !important; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-market-page .search-cta {
      min-height:0; padding-block:var(--rlc-page-pad); gap:8px;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-offers .offer-row {
      min-height:56px; padding-inline:12px; gap:12px;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-offers .offer-row:nth-child(even) { background:var(--navy-2); }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen {
      height:auto; grid-template-rows:auto; grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);
      grid-template-areas:"season season" "calendar fixtures" "world world";
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .season-plate {
      grid-area:season; padding:var(--rlc-page-pad);
      background:linear-gradient(115deg,var(--panel-2),var(--ground));
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .sp-big { color:var(--head); align-self:center; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .sp-mark { height:clamp(35px,8vh,85px); max-width:32vw; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .big-cal { grid-area:calendar; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .season-pair {
      grid-area:fixtures; grid-template-columns:minmax(0,1fr); gap:var(--rlc-page-gap);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .world-tile {
      grid-area:world; grid-template-rows:auto minmax(0,1fr); max-height:380px;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .world-tile > :is(.tile-title,.tile-body) { grid-area:auto; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .world-tile > .tile-title { background:var(--navy-2); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen .world-tile > .tile-title::before { content:none; }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .leader-row:nth-child(even) { background:var(--navy-2); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .modal:has(.club-head) {
      width:min(940px,94vw); max-height:90vh; overflow:auto;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .modal:has(.club-head) .club-head {
      padding:var(--rlc-page-pad); background:var(--navy-2); border:1px solid var(--rule);
      border-radius:var(--r-sm);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .wc-grid { gap:var(--rlc-page-gap); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .wc-groups {
      grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));
    }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .doc-page { width:min(1220px,100%); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) [data-rlc-settings-panel="overhaul"]:not([hidden]) {
      display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; gap:var(--rlc-page-gap);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) [data-rlc-settings-panel="overhaul"] > * { margin-top:0; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) [data-rlc-settings-panel="overhaul"] > .rlc-setup-signature { grid-column:1 / -1; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-qc { max-width:none; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-qc-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-qc-group { padding:var(--rlc-page-pad); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-gear-grid { gap:var(--rlc-page-gap); }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-gear-product { border:1px solid var(--rule); border-radius:var(--r-sm); padding:var(--rlc-page-pad); }

    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .two-blocks:is(.stand-screen,.cal-screen,.world-screen,.search-screen,.media-screen,.fac-screen) {
      grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); gap:var(--rlc-page-gap);
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .two-blocks:is(.stand-screen,.cal-screen,.world-screen,.search-screen,.media-screen,.fac-screen) > :is(.tb-light,.tb-dark) {
      border:1px solid var(--rule); border-radius:var(--r-sm); min-width:0; clip-path:none;
    }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .stand-screen .sb-left .tbl :is(td,th).l { width:auto; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .stand-screen .sb-left .tbl .tname { white-space:normal; overflow-wrap:anywhere; }
    html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .stand-screen .sb-left .tbl tbody td.pts { color:var(--accent); }
    @media(max-width:1000px) {
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) :is(.rlc-career-page.fifa-screen,.wc-grid) {
        grid-template-columns:minmax(0,1fr);
      }
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page.season-screen {
        grid-template-areas:"season" "calendar" "fixtures" "world";
      }
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .two-blocks:is(.stand-screen,.cal-screen,.world-screen,.search-screen,.media-screen,.fac-screen) {
        grid-template-columns:minmax(0,1fr); height:auto; aspect-ratio:auto; max-height:none;
      }
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .office-window:has(.two-blocks:is(.stand-screen,.cal-screen,.world-screen,.search-screen,.media-screen,.fac-screen)) {
        justify-content:flex-start; overflow:auto;
      }
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .stand-screen > :is(.tb-light,.tb-dark) { height:auto; min-height:0; }
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .stand-screen > .tb-light { max-height:65vh; }
    }
    @media(max-width:660px) {
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-qc-grid,
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) [data-rlc-settings-panel="overhaul"]:not([hidden]) { grid-template-columns:minmax(0,1fr); }
    }
    @media(prefers-reduced-motion:reduce) {
      html[data-rlc-layout]:where(:not([data-rlc-native-agency])) .rlc-career-page .clickable:hover { transform:none; }
    }
  `;
  document.head.append(style);

  const pages = new Set(['squad','transfers','season','socials','inbox','objectives']);
  const original = tabInnerHtml;
  tabInnerHtml = function layoutCareerPage(...args) {
    const html = original.apply(this,args);
    if (localStorage.getItem('rlc-visual-style') === 'hub' || typeof tab === 'undefined' || !pages.has(tab) ||
        typeof html !== 'string') return html;
    const content = document.createElement('template');
    content.innerHTML = html;
    const page = [...content.content.children].find(node => node.matches('.fifa-screen,.office-page,.agency-page'));
    if (!page) return html;
    page.classList.add('rlc-career-page');
    if(tab==='socials')page.classList.add('rlc-social-scroll');

    const squad = page.querySelector('.squad-table');
    if (squad) {
      page.classList.add('rlc-squad-list-page');
      const scroll = document.createElement('div');
      scroll.className = 'rlc-table-scroll';
      scroll.tabIndex = 0;
      const label = page.querySelector('[data-action="squad-view"][data-view="list"]')?.textContent.trim();
      if (label) {
        scroll.setAttribute('role','region');
        scroll.setAttribute('aria-label',label);
      }
      squad.replaceWith(scroll);
      scroll.append(squad);
    }

    const scouts = page.querySelector(':scope > .fifa-tiles > .scouts-card');
    const offers = scouts?.nextElementSibling;
    if (offers?.matches('.card') && offers.parentElement.children.length === 2) {
      page.classList.add('rlc-market-page');
      offers.classList.add('rlc-offers');
      page.append(offers);
    }

    return content.innerHTML;
  };
  if (typeof render === 'function') {
    const originalRender = render;
    let previousTab;
    render = function renderCareerLayouts(...args) {
      const currentTab = typeof tab === 'undefined' ? undefined : tab;
      const changed = currentTab !== previousTab;
      previousTab = currentTab;
      const scroller = document.querySelector('#app .rlc-table-scroll');
      const position = scroller && !changed ? [scroller.scrollLeft,scroller.scrollTop] : null;
      const result = originalRender.apply(this,args);
      if (changed) {
        const page = document.querySelector('#app > .content:has(> .rlc-career-page)');
        if (page) page.scrollTop = 0;
      }
      if (position) {
        const table = document.querySelector('#app .rlc-table-scroll');
        if (table) table.scrollTo(...position);
      }
      return result;
    };
  }
}

function installPlayerViewLayouts() {
  if (document.getElementById('rlc-player-layouts')) return;
  const style = document.createElement('style');
  style.id = 'rlc-player-layouts';
  style.textContent = `
    .modal.rlc-player-profile { width:min(940px,calc(100vw - 32px)); max-width:940px; }
    .rlc-player-profile > .modal-b { padding:clamp(14px,2.4vw,25px); }
    .rlc-player-profile :is(.pp-head,.rlc-profile-group) {
      padding:clamp(12px,1.7vw,18px); background:var(--panel-2,var(--navy-2));
      border:1px solid var(--rule); border-radius:var(--r-sm,6px);
    }
    .rlc-player-profile .pp-head { background:linear-gradient(112deg,var(--card),var(--panel-2,var(--navy-2))); align-items:center; flex-wrap:wrap; }
    .rlc-player-profile .pp-id { flex:1; min-width:min(100%,180px); }
    .rlc-player-profile .pp-name { font-size:clamp(25px,3vw,39px); line-height:1.04; letter-spacing:0; text-transform:none; overflow-wrap:anywhere; }
    .rlc-player-profile .pp-sub { margin-top:5px; line-height:1.45; }
    .rlc-player-profile .rlc-profile-grid { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr); gap:12px; align-items:start; margin-top:12px; }
    .rlc-player-profile .rlc-profile-group { min-width:0; }
    .rlc-player-profile .rlc-profile-column > .rlc-profile-group + .rlc-profile-group { margin-top:12px; }
    .rlc-player-profile .rlc-profile-group h3 { margin:0 0 10px; font-size:var(--f-body); color:var(--text); }
    .rlc-player-profile .rlc-profile-group .statchips {
      display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,80px),1fr)); gap:6px; margin:0 !important;
    }
    .rlc-player-profile .rlc-profile-group .chip { min-width:0; padding:8px; background:var(--card); }
    .rlc-player-profile .rlc-profile-group .pp-career { border:0; margin:0; padding:8px 0; line-height:1.45; }
    .rlc-player-profile .rlc-profile-group .pp-career + .pp-career { border-top:1px solid var(--rule); }
    .rlc-player-profile .rlc-profile-attributes { margin:0; }
    .rlc-player-profile .rlc-profile-actions { border-top:1px solid var(--rule); padding-top:12px; margin-top:14px; flex-wrap:wrap; }
    .rlc-player-profile .rlc-profile-actions [data-action="close-modal"] { margin-inline-start:auto; }
    .ftr.rlc-player-training {
      --ftr-ink:var(--text); --ftr-dim:var(--text-dim); --ftr-yellow:var(--accent);
      --ftr-grey:var(--raise); --ftr-track:var(--raise); --ftr-panel-track:var(--raise);
      --ftr-panel:var(--panel); --ftr-panel-2:var(--card);
    }
    .rlc-player-training :is(.ftc,.fmc,.fms-panel) { background:var(--panel); border:1px solid var(--rule); border-radius:var(--r-sm,6px); overflow:hidden; }
    .rlc-player-training :is(.ftc.picked,.fmc.on) { border-color:var(--accent); background:var(--card); box-shadow:inset 0 0 0 1px var(--accent); }
    .rlc-player-training .ftc { padding:14px; min-height:0; gap:4px; }
    .rlc-player-training .ftc-name { text-align:start; font-size:18px; }
    .rlc-player-training .ftc-photo { border-radius:4px; color:var(--text-dim); background:var(--card); right:0; }
    .rlc-player-training .ftc-photo.lock { background:transparent; }
    .rlc-player-training .ftc.locked :is(.ftc-pos,.ftc-rate,.ftc-name,.ftc-rows) { opacity:1; color:var(--text-dim); }
    .rlc-player-training .ftc-banner { color:var(--accent-ink); border-radius:4px; }
    .rlc-player-training .ftc-banner i { color:inherit; }
    .rlc-player-training .ftc-banner.off { color:var(--text-dim); }
    .rlc-player-training :is(.ftg-k,.fmc-diff span,.fmc-state,.fms-empty,.oxb-cap.train) { color:var(--text-dim); }
    .rlc-player-training :is(.fmc-diff b,.fmc-diff i,.oxb-num,.fmc.on .fmc-diff b,.fmc.on .fmc-diff i) { color:var(--text); }
    .rlc-player-training .fmc.on :is(.fmc-title,.fmc-state) { color:var(--accent); }
    .rlc-player-training .fmc.on .fmc-diff span { color:var(--text-dim); }
    .rlc-player-training .fmc.locked:not(.on) .fmc-title { color:var(--text-dim); }
    .rlc-player-training .fmc-shot { background:var(--card); color:var(--text-dim); }
    .rlc-player-training .fms-grid { scrollbar-color:var(--raise) transparent; gap:10px; }
    .rlc-player-training .fms-panel { color:var(--text); }
    .rlc-player-training .fms-band { border-block:1px solid var(--rule); }
    .rlc-player-training .chat-face.fms-photo { background:var(--card); color:var(--text); border-radius:var(--r-sm,6px); }
    .rlc-player-training :is(.ftg-bar,.fmg-bar) { border-radius:3px; }
    .rlc-player-training .ftr-btn { border:1px solid var(--rule); border-radius:var(--r-sm,6px); background:var(--card); color:var(--text); font-weight:650; font-size:var(--f-lg); }
    .rlc-player-training .ftr-btn.hot { background:var(--accent); color:var(--accent-ink); border-color:var(--accent); }
    .rlc-player-training .ftr-ico.ff svg { color:currentColor; }
    @media(max-width:1050px) {
      .rlc-player-training .ftr-cards { grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr)); }
      .rlc-player-training .ftr-main { margin-top:14px; }
    }
    @media(max-width:760px) {
      .rlc-player-profile .rlc-profile-grid,.rlc-player-training .fms-body { grid-template-columns:minmax(0,1fr); }
      .rlc-player-training .fms-grid { height:auto; max-height:330px; }
      .rlc-player-training .fms-panel { height:auto; min-height:290px; }
    }
  `;
  document.head.append(style);

  if (typeof playerModalHtml === 'function') {
    const original = playerModalHtml;
    playerModalHtml = Object.assign(function (...args) {
      const html = original.apply(this, args);
      const template = document.createElement('template');
      template.innerHTML = html;
      const body = template.content.querySelector('.modal-b:has(> .pp-head)');
      const stats = body?.querySelector(':scope > .statchips');
      if (!stats) return html;
      body.parentElement.classList.add('rlc-player-profile');
      const grid = document.createElement('div');
      grid.className = 'rlc-profile-grid';
      stats.before(grid);
      const group = key => {
        const section = document.createElement('section');
        section.className = 'rlc-profile-group';
        const heading = document.createElement('h3');
        heading.textContent = /^fr\b/i.test(document.documentElement.lang) && key === 'Season stats' ? 'Statistiques de saison' : tl(key);
        section.append(heading);
        return section;
      };
      const season = group('Season stats');
      const career = group('Career');
      const column = document.createElement('div');
      column.className = 'rlc-profile-column';
      const attributes = body.querySelector(':scope > .rlc-recruit-block:not([data-rlc-person])');
      season.append(stats);
      for (const summary of body.querySelectorAll(':scope > .pp-career')) career.append(summary);
      if (attributes) {
        attributes.classList.add('rlc-profile-group','rlc-profile-attributes');
        column.append(season, career);
        grid.append(column, attributes);
      } else {
        grid.append(season, career);
      }
      body.querySelector(':scope > .btnrow:has([data-action="close-modal"])')?.classList.add('rlc-profile-actions');
      return template.innerHTML;
    }, original);
  }
  if (typeof playerTrainingHtml === 'function') {
    const original = playerTrainingHtml;
    playerTrainingHtml = function (...args) {
      return original.apply(this, args).replace(/class="ftr(?=[ "])/, 'class="ftr rlc-player-training');
    };
  }
}

module.exports = { installCareerLayouts, installPlayerViewLayouts };

'use strict';

function installHomePreview() {
  if (typeof homeHtml !== 'function' || typeof topbarHtml !== 'function' ||
      typeof render !== 'function' || document.getElementById('rlc-home-preview-style')) return;

  const style = document.createElement('style');
  style.id = 'rlc-home-preview-style';
  const visualMode = () => {
    const saved = localStorage.getItem('rlc-visual-style');
    return ['light','colorful','hub'].includes(saved) ? saved : 'overhaul';
  };
  const enabled = () => visualMode() !== 'hub';
  const syncVisualStyle = () => {
    document.documentElement.dataset.rlcVisualStyle = visualMode();
    document.documentElement.toggleAttribute('data-rlc-layout',enabled());
    document.documentElement.toggleAttribute('data-rlc-native-agency',
      typeof isPlayerMode === 'function' && isPlayerMode() && typeof tab !== 'undefined' && tab === 'agency');
  };
  const motionOff = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  style.textContent = `
    html[data-rlc-layout] #app .topbar,
    html[data-rlc-layout] #app .navrow,
    html[data-rlc-layout] #app > .content {
      width:100%; max-width:none; box-sizing:border-box; margin-inline:auto;
      padding-inline:clamp(16px,2.4vw,60px);
    }
    html[data-rlc-layout] #app .topbar {
      padding-block:clamp(16px,3vh,32px) 15px; align-items:center;
      display:flex; flex-wrap:wrap; gap:12px 20px;
    }
    html[data-rlc-layout] #app .ident-wrap { filter:none; }
    html[data-rlc-layout] #app .ident,
    html[data-rlc-layout] #app .statstrip { background:none; box-shadow:none; clip-path:none; padding-left:0; }
    html[data-rlc-layout] #app .ident .crest { margin-left:0; }
    html[data-rlc-layout] #app .ident-ovr { min-width:56px; padding-inline:9px 14px; font-size:1.55rem; }
    html[data-rlc-layout] #app .ident-text { padding-right:15px; }
    html[data-rlc-layout] #app .statstrip { flex:1 1 auto; margin:0; flex-wrap:wrap; }
    html[data-rlc-layout] #app .statstrip .ss { padding-inline:clamp(7px,1vw,14px); }
    html[data-rlc-layout] #app .rlc-home-utility {
      display:grid; justify-items:end; gap:5px; margin-inline-start:auto; min-width:0;
    }
    html[data-rlc-layout] #app .rlc-session-anchor { position:static; inset:auto; margin:0; }
    html[data-rlc-layout] .rlc-home-utility [data-rlc-inline-versions] {
      color:var(--text-dim); font-size:.72rem; line-height:1.35; text-align:end; overflow-wrap:anywhere;
    }
    html[data-rlc-layout] .rlc-home-utility [data-rlc-inline-versions]:empty { display:none; }
    html[data-rlc-layout] body:has(#app .rlc-home-utility [data-rlc-inline-versions]:not(:empty)) .version-label {
      display:none !important;
    }
    html[data-rlc-layout] #app .rlc-session-anchor > .rlc-session-launch:not(:disabled) {
      color:var(--text); background:var(--plate); border:1px solid var(--raise-line); padding:9px 13px;
      box-shadow:0 2px 10px color-mix(in srgb,var(--accent) 32%,transparent);
      border-radius:4px; font-size:0.83rem; text-transform:none; letter-spacing:0.01em;
    }
    html[data-rlc-layout] #app .rlc-session-anchor > .rlc-session-launch:not(:disabled):is(:hover,:focus-visible) {
      background:var(--raise); border-color:var(--accent);
    }
    html[data-rlc-layout] #app .navrow { margin-top:0; align-items:center; flex-wrap:wrap; gap:4px; }
    html[data-rlc-layout] #app .nav {
      flex:1 1 auto; flex-wrap:wrap; background:none; padding:0; border-block:1px solid var(--rule);
    }
    html[data-rlc-layout] #app .nav button {
      font-size:clamp(.79rem,1.22vw,1.02rem); padding:11px clamp(8px,1.25vw,23px);
      border:0; text-transform:none; letter-spacing:0; color:var(--text-dim);
    }
    html[data-rlc-layout] #app .nav button.active { background:transparent; color:var(--head); }
    html[data-rlc-layout] #app .nav button.active::after {
      left:12%; right:12%; background:var(--accent); height:3px; transform:skewX(-35deg);
    }
    #app:has(.rlc-home-preview) > .content {
      padding-top:clamp(16px,3.8vh,40px); position:relative; isolation:isolate;
      overflow-y:auto; overscroll-behavior:contain;
    }
    .rlc-home-preview.grid-home {
      grid-template-columns:minmax(0, 1.24fr) minmax(0, 1fr);
      gap:clamp(12px,1.5vw,24px); align-items:start;
    }
    .rlc-home-preview .home-left, .rlc-home-preview .home-right {
      grid-template-columns:minmax(0,1fr); grid-template-rows:auto;
      gap:clamp(12px,1.5vw,24px); align-content:start; min-width:0;
    }
    .rlc-home-preview .home-pair { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
    .rlc-home-preview .card, .rlc-home-preview .tile[data-key="training"] {
      background:linear-gradient(160deg,color-mix(in srgb,var(--panel-2) 96%,transparent),color-mix(in srgb,var(--panel) 96%,transparent));
      border:1px solid var(--line); border-radius:9px;
      box-shadow:0 8px 20px color-mix(in srgb,var(--ground) 70%,transparent),inset 0 1px color-mix(in srgb,var(--accent) 12%,transparent);
    }
    .rlc-home-preview .card-h, .rlc-home-preview .tile-title {
      background:transparent; color:var(--text); text-transform:none; letter-spacing:0;
    }
    .rlc-home-preview .card-h {
      border-bottom-color:var(--rlc-rule); font-size:clamp(1rem,1.35vw,1.28rem); line-height:1.25;
    }
    .rlc-home-preview .home-pair > .card { border-color:var(--line); background:color-mix(in srgb,var(--panel) 95%,transparent); }
    .rlc-home-preview .home-pair > .card > .card-h { padding:13px 15px 9px; }
    .rlc-home-preview .home-right > .tile[data-key="training"] {
      min-height:0; padding:15px 17px; gap:12px; align-items:center;
      background:linear-gradient(110deg,var(--raise),var(--panel-2) 77%);
    }
    .rlc-home-preview .tile[data-key="training"] .tile-desc {
      margin-top:4px; color:var(--text-dim); font-size:var(--f-body);
    }
    .rlc-home-preview .tile[data-key="training"] .tile-icon {
      width:38px; height:38px; font-size:.9rem; border-radius:6px; background:var(--panel); color:var(--accent);
    }
    .rlc-home-preview .stand-card {
      min-width:0; height:auto; background:linear-gradient(180deg,var(--panel-2),var(--panel) 135px);
    }
    .rlc-home-preview .stand-card .card-h {
      display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:15px 17px 11px;
    }
    .rlc-home-preview .stand-card .ptabs {
      display:flex; flex-wrap:wrap; gap:5px; margin:0; padding:4px 14px 10px; min-width:0;
    }
    .rlc-home-preview .stand-card .card-h .ptabs { padding:0; }
    .rlc-home-preview .stand-card .ptab {
      flex:0 1 auto; min-width:0; max-width:100%; white-space:normal;
      overflow-wrap:anywhere; text-transform:none; letter-spacing:0; text-align:start;
      padding:7px 10px; border:1px solid transparent; border-radius:4px;
      font-size:clamp(.8rem,.78vw,.95rem); line-height:1.2;
    }
    .rlc-home-preview .stand-card .ptab.active {
      color:var(--text); background:var(--raise); border-color:var(--raise-line);
    }
    .rlc-home-preview .stand-card .stand-clip {
      display:block; min-width:0; min-height:0; height:auto;
      max-height:min(56vh,590px); overflow:auto; padding:0 14px 12px;
      overscroll-behavior:contain;
    }
    .rlc-home-preview .stand-card .stand-clip .tbl { table-layout:auto; }
    .rlc-home-preview .stand-card .stand-clip .tbl thead th {
      position:sticky; top:0; z-index:1; background:var(--panel-2);
    }
    .rlc-home-preview .stand-card .stand-clip .tbl tbody td { height:auto; padding-block:8px; }
    .rlc-home-preview .stand-card .stand-clip .tbl td.l { width:auto; }
    .rlc-home-preview .stand-card .stand-clip .tbl .tname { white-space:normal; overflow-wrap:anywhere; }
    .rlc-home-preview .stand-card .tbl :is(th,td) { padding-inline:clamp(5px,.7vw,12px); }
    .rlc-home-preview .stand-card .stand-clip:has(.stand-event) { display:block; min-height:0; }
    .rlc-home-preview .stand-event { min-width:0; min-height:0; overflow:visible; }
    .rlc-home-preview .stand-event .gfx {
      position:relative; inset:auto; padding:12px; min-height:210px;
      color:var(--text);
    }
    html[data-rlc-layout] #app .rlc-home-preview .stand-event :is(.gfx,.dg):not(.gfx-poster,.gfx-source-poster,.duel-poster) {
      background:none!important; border-color:transparent; box-shadow:none;
      padding-inline:0;
    }
    html[data-rlc-layout] #app .rlc-home-preview .stand-event .gfx-title {
      color:var(--text); font-size:clamp(1.05rem,1.15vw,1.35rem);
      font-weight:800; letter-spacing:.025em; line-height:1.15;
    }
    html[data-rlc-layout] #app .rlc-home-preview .stand-event .gfx-event {
      color:var(--accent); font-size:.78rem; font-weight:700; letter-spacing:.14em;
      margin-top:4px;
    }
    html[data-rlc-layout] #app .rlc-home-preview .gfx-group .gfx-grouphead {
      background:linear-gradient(100deg,var(--accent),color-mix(in srgb,var(--accent) 78%,var(--text)))!important;
      font-size:.73rem; font-weight:800; letter-spacing:.08em; line-height:1.25;
      padding-block:4px; height:auto;
    }
    .rlc-home-preview .gfx-grouphead .gfx-cols {
      font-size:.61rem; letter-spacing:.055em;
    }
    .rlc-home-preview .stand-event .gfx:has(.brk-board,.gfx-groups) { min-width:min(38rem,84vw); }
    .rlc-home-preview .stand-event :is(.brk-name,.gfx-name) {
      color:var(--text); font-size:clamp(.72rem,.72vw,.87rem);
    }
    .rlc-home-preview .stand-event .gfx-row.mine { background:color-mix(in srgb,var(--accent) 19%,var(--panel)); }
    html[data-rlc-layout] .stand-screen {
      --q-mine:color-mix(in srgb,var(--accent) 19%,var(--panel)); --q-up:color-mix(in srgb,var(--accent) 68%,var(--blue)); --q-low:color-mix(in srgb,var(--accent) 50%,var(--teal));
    }
    html[data-rlc-layout] .stand-screen .sb-left .tbl { font-variant-numeric:tabular-nums; }
    html[data-rlc-layout] .stand-screen .sb-left .tbl:not(.sb-groups .tbl) .tname {
      white-space:normal; overflow-wrap:anywhere;
    }
    :is(.rlc-home-preview,html[data-rlc-layout] .stand-screen) .stand-clip .tbl tr.me td {
      background:color-mix(in srgb,var(--accent) 22%,var(--panel));
    }
    :is(.rlc-home-preview,html[data-rlc-layout] .stand-screen) .tbl td.pts {
      color:var(--gold); font-variant-numeric:tabular-nums;
    }
    html[data-rlc-layout] :is(.stand-event,.sb-bracket) .gfx:is(.gfx-bracket,:has(.brk-board)) {
      background:var(--panel);
    }
    html[data-rlc-layout] .stand-screen .sb-bracket :is(.brk-head,.brk-letter) {
      color:var(--text);
    }
    html[data-rlc-layout] .stand-screen .sb-bracket .brk-links { color:var(--raise-line); }
    .rlc-home-preview .home-pair .notif { height:auto; max-height:190px; overflow:auto; }
    .rlc-home-preview .home-pair .news-panel { padding:0; }
    .rlc-home-preview .home-pair .news-panel .hero { min-height:112px; border-radius:0 0 8px 8px; }
    .rlc-home-preview .home-pair .news-panel :is(.hero-line,.hero-sub) { background:var(--panel-2); color:var(--text); }
    .rlc-home-preview .home-pair .news-panel :is(.hero-art,.hero-photo) { opacity:.26; animation:none; }
    .rlc-home-preview .rlc-home-match {
      padding:clamp(16px,2.4vw,32px); position:relative;
      border-color:var(--raise-line);
      background:linear-gradient(122deg,transparent 71%,color-mix(in srgb,var(--accent) 7%,transparent) 71% 75%,transparent 75%),
        radial-gradient(ellipse at 2% 0%,var(--raise),var(--panel-2) 58%,var(--panel));
    }
    .rlc-home-preview .rlc-home-match::before {
      content:""; position:absolute; pointer-events:none; top:0; left:18px; width:clamp(38px,5vw,76px);
      height:2px; background:var(--accent); transform:skewX(-35deg);
    }
    .rlc-home-match h2 { margin:0; font-family:inherit; font-size:clamp(1.25rem,2.2vw,2rem); font-weight:750;
      line-height:1.1; text-transform:none; letter-spacing:0; }
    .rlc-home-match .rlc-match-meta { color:var(--text-dim); margin:.45rem 0 0; font-size:clamp(.86rem,1.05vw,1.03rem); }
    .rlc-home-match .rlc-match-teams {
      display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);
      align-items:center; gap:clamp(8px,1.35vw,22px); margin-block:clamp(14px,3vh,32px);
    }
    .rlc-match-team { display:flex; align-items:center; gap:clamp(6px,1vw,14px); min-width:0;
      font-size:clamp(1.02rem,1.7vw,1.6rem); font-weight:700; overflow-wrap:anywhere; }
    .rlc-home-match .rlc-match-team {
      flex-direction:column; text-align:center; gap:9px; line-height:1.12;
      font-size:clamp(1rem,1.35vw,1.45rem); text-transform:uppercase;
    }
    .rlc-match-team .crest { width:clamp(48px,5vw,84px); height:clamp(48px,5vw,84px); object-fit:contain; }
    .rlc-match-versus { color:var(--text-dim); font-size:var(--f-body); }
    .rlc-home-match .rlc-match-bench { color:var(--gold); margin-bottom:12px; }
    .rlc-home-match .rlc-match-actions { display:flex; align-items:stretch; gap:10px; flex-wrap:wrap; }
    .rlc-home-match .rlc-match-action {
      flex:1 1 8rem; appearance:none; color:var(--text); font:inherit; font-weight:700;
      text-transform:uppercase; letter-spacing:.045em; min-height:44px;
      border:1px solid var(--raise-line); border-radius:4px; padding:9px 16px; background:transparent; cursor:pointer;
    }
    .rlc-home-match .rlc-match-action[data-action="play-match"] {
      border-color:var(--accent); background:var(--accent); color:var(--accent-ink);
      box-shadow:0 3px 14px color-mix(in srgb,var(--accent) 15%,transparent);
    }
    .rlc-home-match .rlc-match-action:hover:not(:disabled) { filter:brightness(1.14); }
    .rlc-home-match .rlc-match-action:disabled { opacity:.58; cursor:default; }
    /* Keep the match spotlight distinct from the supporting panels. */
    html[data-rlc-layout] .rlc-home-preview :is(.card,.home-pair > .card,.tile[data-key="training"]):not(.rlc-home-match) {
      background:linear-gradient(155deg,var(--panel-2),var(--panel) 64%);
      border:1px solid var(--rule); border-radius:9px;
      box-shadow:inset 0 1px #ffffff08,0 6px 16px #020d191c;
    }
    html[data-rlc-layout] .rlc-home-preview :is(.card-h,.rlc-home-match > h2) {
      background:transparent; border-bottom:0; color:var(--text); min-width:0;
    }
    html[data-rlc-layout] .rlc-home-preview .rlc-home-panel-title {
      display:inline-flex; align-items:center; gap:10px; color:var(--text);
      font-size:clamp(1rem,1.25vw,1.28rem); font-weight:750; letter-spacing:.015em;
    }
    html[data-rlc-layout] #app .rlc-home-preview :is(.stand-clip,.stand-event,.notif,.notif .msg:not(:hover):not(:focus-visible)) {
      background:transparent!important; box-shadow:none!important;
      scrollbar-color:var(--raise-line) transparent!important;
    }
    html[data-rlc-layout] #app .rlc-home-preview :is(.stand-clip,.notif)::-webkit-scrollbar-track {
      background:transparent!important;
    }
    html[data-rlc-layout] .rlc-home-preview .card-h .rlc-home-panel-title {
      font-size:clamp(1.3rem,1.55vw,1.75rem); letter-spacing:.025em;
      text-transform:uppercase; font-weight:800; font-style:italic;
      flex:1 1 auto;
    }
    .rlc-home-preview .card-h .rlc-home-panel-title::after {
      content:""; flex:1; height:1px; margin-inline-start:5px;
      background:linear-gradient(90deg,var(--accent),transparent);
    }
    .rlc-home-preview .rlc-home-match { isolation:isolate; overflow:clip; }
    .rlc-home-preview .rlc-home-match::before { display:none; }
    .rlc-home-match .rlc-crest-art {
      position:absolute; inset:0; z-index:-1; pointer-events:none; overflow:hidden;
      mask-image:linear-gradient(transparent,#000 38%,#000 62%,transparent);
    }
    .rlc-home-match .rlc-crest-art .crest {
      position:absolute; top:50%; transform:translateY(-50%); opacity:.12;
      width:42%; height:130%; object-fit:contain; filter:saturate(.7);
    }
    .rlc-crest-art .crest:first-child { left:-9%; }
    .rlc-crest-art .crest:last-child { right:-9%; }
    .rlc-home-match .rlc-match-teams .rlc-match-versus {
      font-size:clamp(1.4rem,2vw,2rem); font-style:italic; color:var(--accent);
      text-shadow:0 0 18px color-mix(in srgb,var(--accent) 45%,transparent);
    }
    .rlc-home-match .rlc-match-team .crest {
      filter:drop-shadow(0 5px 7px #03102280);
    }
    html[data-rlc-layout] .rlc-home-preview .rlc-home-match {
      border:1px solid var(--raise-line); border-radius:10px;
      background:radial-gradient(ellipse at 75% 35%,color-mix(in srgb,var(--accent) 16%,transparent),transparent 65%),
        linear-gradient(118deg,var(--panel-2),var(--navy-1));
    }
    .rlc-home-preview .rlc-home-match h2 {
      display:flex; flex-wrap:wrap; align-items:center; gap:6px 16px;
      font-size:clamp(1.3rem,1.55vw,1.75rem);
    }
    .rlc-home-match h2 .rlc-home-panel-title {
      flex:1; white-space:nowrap; font-size:inherit; text-transform:uppercase;
      font-style:italic; letter-spacing:.025em;
    }
    .rlc-home-match h2 .rlc-home-panel-title::after {
      content:""; flex:1; height:1px; background:linear-gradient(90deg,var(--accent),transparent);
    }
    .rlc-home-match .rlc-match-date {
      font-size:.9rem; font-weight:600; color:var(--text-dim); text-transform:uppercase;
    }
    .rlc-home-match .rlc-match-meta {
      color:var(--accent); font-weight:700; letter-spacing:.085em; text-transform:uppercase;
    }
    .rlc-home-match .rlc-match-teams {
      align-items:start; gap:8px; margin-block:clamp(14px,2.2vh,26px);
    }
    .rlc-home-match .rlc-match-versus {
      display:grid; justify-items:center; align-content:center; gap:4px;
      min-height:clamp(48px,5vw,84px); font-weight:800;
    }
    .rlc-home-match .rlc-match-versus small {
      font-weight:700; line-height:1.2; font-size:.8rem; font-style:normal;
      color:var(--text-dim); letter-spacing:.1em; text-shadow:none;
    }
    html[data-rlc-layout] .rlc-home-preview .home-pair .notif .msg {
      border-radius:0; border-bottom:1px solid var(--rule);
      padding:10px 12px; margin:0;
    }
    @media (prefers-reduced-motion: no-preference) {
      .rlc-home-preview :is(.rlc-match-action,.ptab) {
        transition:background-color .16s ease, border-color .16s ease, filter .16s ease, transform var(--t-move);
      }
      .rlc-home-preview :is(.stand-card[data-action="stand-open"],.tile[data-key="training"][data-action],.rlc-library) {
        transition:transform var(--t-move);
      }
      .rlc-home-preview :is(.stand-card[data-action="stand-open"],.tile[data-key="training"][data-action],.rlc-library):hover,
      .rlc-home-preview .rlc-match-action:enabled:hover {
        transform:scale(1.01);
      }
      .rlc-home-preview :is(.stand-card[data-action="stand-open"],.tile[data-key="training"][data-action],.rlc-library):active,
      .rlc-home-preview .rlc-match-action:active {
        transform:none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .rlc-home-preview :is(.card.clickable,.clip[data-action],.tile[data-action],.stand-card[data-action]):hover {
        transform:none;
      }
    }
    html[data-rlc-layout] button:focus-visible,
    html[data-rlc-layout] [role="button"]:focus-visible { outline:2px solid var(--accent); outline-offset:3px; }
    @media (max-width:860px) {
      .rlc-home-preview.grid-home { grid-template-columns:minmax(0,1fr); }
      html[data-rlc-layout] #app .topbar { gap:8px 12px; }
    }
    @media (max-width:540px) {
      .rlc-home-preview .home-pair { grid-template-columns:minmax(0,1fr); }
      .rlc-match-team, .rlc-match-team:last-child { flex-direction:column; text-align:center; }
    }
  `;
  document.head.append(style);

  function templateFor(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template;
  }
  function localLabel(key, french) {
    const translated = tl(key);
    return translated === key && /^fr\b/i.test(document.documentElement.lang) ? french : translated;
  }
  const originalTop = topbarHtml;
  topbarHtml = function previewTopbar(...args) {
    const html = originalTop.apply(this,args);
    if (!enabled()) return html;
    const template = templateFor(html);
    const bar = template.content.querySelector('.topbar');
    const rocketLeague = template.content.querySelector('.rlc-session-anchor');
    if (!bar) return html;
    const utility = document.createElement('div');
    utility.className = 'rlc-home-utility';
    const versions = document.createElement('small');
    versions.dataset.rlcInlineVersions = '';
    if (rocketLeague) utility.append(rocketLeague);
    utility.append(versions);
    bar.append(utility);
    return template.innerHTML;
  };

  function compactMatch(left) {
    if (typeof nextUserFixture !== 'function' || typeof C !== 'function' ||
        typeof sideOf !== 'function' || typeof compOf !== 'function' || typeof crest !== 'function' ||
        typeof mySideTeam !== 'function' || typeof teamById !== 'function' ||
        typeof fmtDate !== 'function' || typeof esc !== 'function' || typeof tl !== 'function') return;
    const career = C();
    const fixture = nextUserFixture();
    if (!career || !fixture || fixture.played || fixture.simmingGames || S?.seasonComplete ||
        career.pendingMatch != null) return;
    const match = left.querySelector(':scope > .match-choice');
    const upcoming = fixture.date > career.currentDate;
    if (!match && !upcoming) return;
    const ours = mySideTeam(fixture);
    const other = teamById(fixture.homeId === sideOf(fixture) ? fixture.awayId : fixture.homeId);
    if (!ours || !other) return;
    const competition = compOf(fixture)?.name || career.leagueName;
    const score = fixture.games?.length ? tl('Series {a}&ndash;{b}', {
      a: (fixture.homeId === ours.id ? fixture.homeWins : fixture.awayWins) || 0,
      b: (fixture.homeId === ours.id ? fixture.awayWins : fixture.homeWins) || 0
    }).replace(/&ndash;/g, '–') : '';
    const format = fixture.bestOf > 0 ? '<small>BO' + esc(String(fixture.bestOf)) + '</small>' : '';
    const team = club => '<div class="rlc-match-team">' + crest(club,'big') + '<span>' + esc(club.name) + '</span></div>';
    const panel = document.createElement('section');
    panel.className = 'card rlc-home-match';
    panel.innerHTML = '<div class="rlc-crest-art" aria-hidden="true">' + crest(ours,'big') + crest(other,'big') +
      '</div><h2>' + esc(localLabel('Next match','Prochain match')) +
      '<span class="rlc-match-date">' + esc(fmtDate(fixture.date)) + '</span></h2>' +
      '<p class="rlc-match-meta">' + esc(competition || '') + '</p>' +
      '<div class="rlc-match-teams">' + team(ours) + '<span class="rlc-match-versus">' +
      esc(score || tl('VS')) + format + '</span>' + team(other) + '</div>';
    if (match) {
      const buttons = [...match.querySelectorAll(':scope > button')];
      if (!buttons.length || buttons.some(button => !button.querySelector('.mc-title'))) return;
      const bench = match.querySelector('.mc-benched');
      if (bench) {
        const note = document.createElement('p');
        note.className = 'rlc-match-bench';
        note.textContent = bench.textContent;
        panel.append(note);
      }
      const actions = document.createElement('div');
      actions.className = 'rlc-match-actions';
      for (const button of buttons) {
        button.textContent = button.querySelector('.mc-title').textContent;
        button.classList.remove('mc','mc-play','mc-sim');
        button.classList.add('rlc-match-action');
        actions.append(button);
      }
      panel.append(actions);
      match.replaceWith(panel);
    } else {
      left.prepend(panel);
    }
  }

  const originalHome = homeHtml;
  homeHtml = function previewHome(...args) {
    const html = originalHome.apply(this,args);
    if (!enabled() || (typeof tab !== 'undefined' && tab !== 'home')) return html;
    const template = templateFor(html);
    const grid = template.content.querySelector('.grid-home');
    const left = grid?.querySelector(':scope > .home-left');
    const right = grid?.querySelector(':scope > .home-right');
    if (!left || !right) return html;
    grid.classList.add('rlc-home-preview');
    const pair = left.querySelector(':scope > .home-pair');
    const standings = pair?.querySelector(':scope > .stand-card');
    const news = right.querySelector(':scope > .news-panel');
    if (standings && news) {
      pair.insertBefore(news,standings);
      right.prepend(standings);
    }
    const newsPanel = pair?.querySelector(':scope > .news-panel');
    if (newsPanel && typeof tl === 'function' && !newsPanel.querySelector('.card-h')) {
      const heading = document.createElement('h2');
      heading.className = 'card-h';
      heading.textContent = localLabel('News','Actualités');
      newsPanel.prepend(heading);
    }
    const standingsCard = right.querySelector(':scope > .stand-card');
    const standingsBody = standingsCard?.querySelector('.stand-clip');
    if (standingsBody) {
      standingsBody.tabIndex = 0;
      standingsBody.setAttribute('role','region');
      if (typeof tl === 'function') standingsBody.setAttribute('aria-label',localLabel('Standings','Classement'));
      for (const name of standingsBody.querySelectorAll('.tname,.gfx-name,.brk-name')) {
        if (!name.title && name.textContent.trim()) name.title = name.textContent.trim();
      }
    }
    compactMatch(left);
    for (const heading of grid.querySelectorAll('.card-h,.tile[data-key="training"] .tile-title,.rlc-home-match > h2')) {
      const title = [...heading.childNodes].find(node => node.nodeType === 3 && node.textContent.trim());
      if (!title) continue;
      const badge = document.createElement('span');
      badge.className = 'rlc-home-panel-title';
      badge.textContent = title.textContent.trim();
      title.replaceWith(badge);
    }
    return template.innerHTML;
  };
  let wasHome = false;
  let lastStandings = '';
  const nativeRender = render;
  render = function renderVisuals(...args) {
    syncVisualStyle();
    // Limit ID indexes to this synchronous preview. No stale entries after a state swap.
    const career=typeof C==='function'?C():null;
    const people=typeof playerById==='function'?playerById:null,clubs=typeof teamById==='function'?teamById:null;
    const indexed=(list,native)=>{
      let index,reads=0;
      return function(id){
        if(++reads<8)return native.apply(this,arguments);
        if(!index)index=new Map(list.map(row=>[row.id,row]));
        return index.get(id)??native.apply(this,arguments);
      };
    };
    let result;
    try{
      if(people&&career?.players?.length)playerById=indexed(career.players,people);
      if(clubs&&career?.teams?.length)teamById=indexed(career.teams,clubs);
      result=nativeRender.apply(this,args);
    }finally{
      if(people)playerById=people;
      if(clubs)teamById=clubs;
    }
    const grid = document.querySelector('#app .rlc-home-preview');
    const view = grid ? [...grid.querySelectorAll('.stand-card button.active')]
      .map(button => button.dataset.view || button.textContent.trim()).join('|') : '';
    if (grid && !motionOff()) {
      if (!wasHome) {
        for (const [index,panel] of [...grid.querySelectorAll('.home-left > *, .home-right > *')].entries()) {
          panel.animate?.([{opacity:0,translate:'0 6px'},{opacity:1,translate:'none'}],
            {duration:185,delay:Math.min(index,4)*24,easing:'ease-out',fill:'backwards'});
        }
      } else if (view !== lastStandings) {
        grid.querySelector('.stand-clip')?.animate?.([{opacity:.55},{opacity:1}],
          {duration:150,easing:'ease-out'});
      }
    }
    wasHome = Boolean(grid);
    lastStandings = view;
    return result;
  };
  const applyPreference = () => {
    syncVisualStyle();
    if (!document.querySelector('#app .topbar,#app .grid-home,#app .pm-wrap.pm-three')) return;
    const restoreFocus = document.activeElement?.id === 'rlc-visual-style';
    const scrollTop = document.querySelector('#app .content-setup')?.scrollTop;
    render();
    const settings = document.querySelector('#app .content-setup');
    if (settings && scrollTop !== undefined) settings.scrollTop = scrollTop;
    if (restoreFocus) document.getElementById('rlc-visual-style')?.focus({preventScroll:true});
  };
  document.addEventListener('rlc-visual-style-change',applyPreference);
  applyPreference();
}

module.exports = { installHomePreview };

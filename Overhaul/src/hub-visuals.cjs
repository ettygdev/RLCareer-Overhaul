'use strict';

function installHubVisuals(arenaImage) {
  if (document.getElementById('rlc-hub-visuals')) return;
  const arena = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(arenaImage || '') ? 'url("' + arenaImage + '")' : 'none';
  const style = document.createElement('style');
  style.id = 'rlc-hub-visuals';
  style.textContent = `
    html[data-rlc-layout] {
      --rlc-ground:#182434;
      --rlc-low:#1c293a;
      --rlc-navy:#223145;
      --rlc-raised:#263649;
      --rlc-panel:#233144;
      --rlc-secondary:#2b3c51;
      --rlc-hover:#31475e;
      --rlc-text:#edf3f8;
      --rlc-heading:#f0f4f8;
      --rlc-muted:#bdcad8;
      --rlc-border:#465970;
      --rlc-rule:#415268;
      --rlc-edge:#60819e;
      --rlc-accent:#92c8ed;
      --rlc-ink:#10212f;
      --rlc-bright:#b3ddf8;
      --rlc-teal:#9bcbed;
      --rlc-teal-bright:#bfdef5;
      --rlc-blue:#345777;
      --rlc-gold:#efc37a;
      --rlc-gold-bright:#f8d59b;
      --rlc-red:#ff9da7;
      --rlc-red-bright:#ffb4bc;
      --rlc-red-fill:#a93147;
      --rlc-green:#77dda5;
      --rlc-plate:#1d2b3c;
      --rlc-plate-rate:#2a3d52;
      --rlc-veil-top:rgba(17,26,38,.78);
      --rlc-veil-bottom:rgba(17,28,40,.44);
      --rlc-pitch-left:#1d4560;
      --rlc-pitch-middle:#1d2c3b;
      --rlc-pitch-right:#49372c;
    }
    html[data-rlc-visual-style="light"] {
      --rlc-scheme:light;
      --rlc-ground:#edf2f7;
      --rlc-low:#e7edf5;
      --rlc-navy:#e6edf6;
      --rlc-raised:#d9e5f1;
      --rlc-panel:#f9fbfe;
      --rlc-secondary:#edf4fb;
      --rlc-hover:#dceaf7;
      --rlc-text:#172c43;
      --rlc-heading:#142a45;
      --rlc-muted:#455e76;
      --rlc-border:#859eb7;
      --rlc-rule:#c3d3e2;
      --rlc-edge:#6c94b8;
      --rlc-accent:#215e91;
      --rlc-ink:#ffffff;
      --rlc-bright:#174975;
      --rlc-teal:#23667f;
      --rlc-teal-bright:#18526a;
      --rlc-blue:#d7e7f6;
      --rlc-gold:#875100;
      --rlc-gold-bright:#704300;
      --rlc-red:#a32339;
      --rlc-red-bright:#8b1f33;
      --rlc-red-fill:#9c2940;
      --rlc-green:#156040;
      --rlc-plate:#e3edf8;
      --rlc-plate-rate:#d2e3f2;
      --rlc-veil-top:rgba(234,241,249,.92);
      --rlc-veil-bottom:rgba(218,231,245,.87);
      --rlc-pitch-left:#b9daf3;
      --rlc-pitch-middle:#d7e8f4;
      --rlc-pitch-right:#ecd6bb;
    }
    html[data-rlc-visual-style="colorful"] {
      --rlc-ground:#171833;
      --rlc-low:#202043;
      --rlc-navy:#252650;
      --rlc-raised:#302958;
      --rlc-panel:#26264d;
      --rlc-secondary:#343363;
      --rlc-hover:#433a78;
      --rlc-text:#f5f2ff;
      --rlc-heading:#fffbff;
      --rlc-muted:#cec8eb;
      --rlc-border:#685787;
      --rlc-rule:#514773;
      --rlc-edge:#8c79c4;
      --rlc-accent:#75e3d2;
      --rlc-ink:#152b38;
      --rlc-bright:#b9fff0;
      --rlc-teal:#86e5e1;
      --rlc-teal-bright:#c5fff3;
      --rlc-blue:#3c4275;
      --rlc-gold:#ffd58a;
      --rlc-gold-bright:#ffe6b4;
      --rlc-red:#ff9ab9;
      --rlc-red-bright:#ffb4cd;
      --rlc-red-fill:#a72d66;
      --rlc-green:#9ce9a8;
      --rlc-plate:#20224a;
      --rlc-plate-rate:#3c376a;
      --rlc-veil-top:rgba(24,22,55,.82);
      --rlc-veil-bottom:rgba(31,35,77,.53);
      --rlc-pitch-left:#244d70;
      --rlc-pitch-middle:#242644;
      --rlc-pitch-right:#69445e;
    }
    /* The Hub writes the club palette inline on the root and on some panels.
       Keep those properties intact for the original appearance setting. */
    html[data-rlc-layout],
    html[data-rlc-layout] :is(.two-blocks,.tb-light,.tb-dark,.sf-screen,.news-desk,.xs,.xm-wrap,.office-window.ow-season .ow-panel) {
      --ground:var(--rlc-ground) !important; --navy-0:var(--rlc-ground) !important; --navy-1:var(--rlc-low) !important;
      --navy-2:var(--rlc-navy) !important; --navy-3:var(--rlc-raised) !important;
      --panel:var(--rlc-panel) !important; --panel-2:var(--rlc-secondary) !important; --card:var(--rlc-panel) !important;
      --raise:var(--rlc-hover) !important; --card-hover:var(--raise) !important;
      --raise-ink:var(--rlc-text) !important; --raise-line:var(--rlc-edge) !important;
      --line:var(--rlc-border) !important; --rule:var(--rlc-rule) !important;
      --head:var(--rlc-heading) !important; --text:var(--rlc-text) !important; --text-dim:var(--rlc-muted) !important;
      --accent:var(--rlc-accent) !important; --accent-ink:var(--rlc-ink) !important;
      --accent-deep:var(--rlc-accent) !important; --tab-line:var(--rlc-accent) !important;
      --tab-off:var(--rlc-panel) !important; --tab-off-ink:var(--rlc-muted) !important;
      --tab-on:var(--rlc-hover) !important; --tab-ink:var(--rlc-text) !important;
      --teal:var(--rlc-teal) !important; --teal-deep:var(--rlc-teal-bright) !important; --blue:var(--rlc-blue) !important;
      --blue-ink:var(--rlc-text) !important; --teal-ink:var(--rlc-ink) !important; --teal-deep-ink:var(--rlc-ink) !important;
      --gold:var(--rlc-gold) !important; --gold-deep:var(--rlc-gold-bright) !important;
      --gold-ink:#2c1b09 !important; --gold-deep-ink:#2c1b09 !important;
      --red:var(--rlc-red) !important; --red-deep:var(--rlc-red-bright) !important; --red-fill:var(--rlc-red-fill) !important;
      --red-ink:#351018 !important; --red-deep-ink:#351018 !important;
      --green:var(--rlc-green) !important; --green-ink:#0e2318 !important; --link:var(--rlc-bright) !important;
      --plate:var(--rlc-plate) !important; --plate-ink:var(--rlc-text) !important; --plate-dim:var(--rlc-muted) !important;
      --plate-ovr:var(--rlc-plate-rate) !important;
      --brk-one:var(--rlc-blue) !important; --brk-one-ink:var(--rlc-text) !important;
      --brk-two:var(--rlc-secondary) !important; --brk-two-ink:var(--rlc-text) !important;
      --neon:var(--rlc-accent) !important; --neon-ink:var(--rlc-ink) !important;
      --gfx-l1:22% !important; --gfx-l2:17% !important; --gfx-l3:13% !important;
      --advance:var(--rlc-accent) !important; --advance-2:var(--rlc-bright) !important;
      --advance-ink:var(--rlc-bright) !important; --advance-deep:var(--rlc-bright) !important;
      --stripes:none !important;
      color-scheme:var(--rlc-scheme,dark);
    }
    html[data-rlc-layout] {
      --rlc-arena:linear-gradient(180deg,var(--rlc-veil-top),var(--rlc-veil-bottom)),
        ${arena} center / cover no-repeat, var(--rlc-ground);
    }
    html[data-rlc-layout] :is(body,.pm,.pre,.match-lock) {
      background:var(--rlc-arena); color:var(--text);
    }
    html[data-rlc-layout].has-bg body::before,
    html[data-rlc-layout].has-bg body::after { content:none; }
    html[data-rlc-layout] .btn.primary:not(.danger,:disabled) {
      background:var(--accent); color:var(--accent-ink); border-color:var(--accent);
      box-shadow:0 2px 12px color-mix(in srgb,var(--accent) 25%,transparent);
    }
    html[data-rlc-layout] .btn.primary:not(.danger,:disabled):is(:hover,:focus-visible) {
      background:var(--advance-2); border-color:var(--advance-2);
    }
    html[data-rlc-layout] .btn.primary:disabled {
      background:var(--raise); border-color:var(--raise); color:var(--text-dim); box-shadow:none;
    }
    html[data-rlc-layout] :where(.card,.tile,.doc-platform,.doc-card) {
      border-radius:var(--r-sm); box-shadow:inset 0 0 0 1px var(--rule);
    }
    html[data-rlc-layout] :is(.tb-light,.tb-dark) { background:var(--panel); }
    html[data-rlc-layout] .tb-title { color:var(--head); }
    html[data-rlc-layout] .tb-close:is(:hover,:focus-visible) { color:var(--accent); }
    html[data-rlc-layout] .pm {
      --pm-white:var(--panel); --pm-coral:var(--raise); --pm-red:var(--accent); --pm-ink:var(--text);
    }
    html[data-rlc-layout] .pm-desc { color:var(--text-dim); }
    html[data-rlc-layout] .pm-tile:is(:hover,:focus-visible) .pm-title { color:var(--text); }
    html[data-rlc-layout] :is(.pm-tile,.pl-panel) {
      border:1px solid var(--rule); border-radius:var(--r-sm);
    }
    html[data-rlc-layout] .pre {
      --pre-panel:var(--panel); --pre-panel-2:var(--panel-2); --pre-white:var(--raise);
      --pre-ink:var(--text); --pre-text:var(--text); --pre-dim:var(--text-dim);
      --pre-red:var(--accent); --pre-blue:var(--accent); --pre-gold:var(--gold);
      --pre-club-bg:var(--panel-2);
    }
    html[data-rlc-layout] :is(.pre-title,.pre-back,.pre-hint) { color:var(--text); }
    html[data-rlc-layout] :is(.pre-back,.pre-hint):hover { color:var(--accent); }
    html[data-rlc-layout] :is(.pre-save-drop,.wed-danger) { color:var(--red); }
    html[data-rlc-layout] .pre-save-drop:hover { background:var(--red-fill); color:#fff; }
    html[data-rlc-layout] .pre-key { background:var(--raise); border-color:var(--line); }
    html[data-rlc-layout] .pre-hint:hover .pre-key {
      background:var(--accent); color:var(--accent-ink); border-color:var(--accent);
    }
    html[data-rlc-layout] .pl-panel { background:var(--panel); color:var(--text); }
    html[data-rlc-layout] .pl-row { background:var(--navy-2); }
    html[data-rlc-layout] .pl-row:nth-child(even) { background:var(--navy-3); }
    html[data-rlc-layout] .pl-row:is(:hover,.on) { background:var(--raise); color:var(--text); }
    html[data-rlc-layout] .pl-row.on { border-left-color:var(--accent); }
    html[data-rlc-layout] .pl-row.on .pl-act.danger:not(.armed) { color:var(--red); }
    html[data-rlc-layout] .fifa-inbox {
      --ib-back:var(--ground); --ib-panel:var(--panel); --ib-raise:var(--raise);
      --ib-line:var(--rule); --ib-text:var(--text); --ib-dim:var(--text-dim);
      --ib-cyan:var(--accent); --ib-cyan-ink:var(--accent-ink);
      --ib-tab-on:var(--panel-2); --ib-tab-off:var(--panel);
      --ib-tab-ink:var(--text); --ib-tab-off-ink:var(--text-dim); --tab-line:var(--accent);
    }
    html[data-rlc-layout] :is(.ib-row,.pc-row).on { background:var(--raise); }
    html[data-rlc-layout] :is(.ev-gfx,.ev-bracket,.stand-event,.sb-bracket,.u64-body,.sb-left,.cb-art,.history-body) .gfx:not(.gfx-poster,.gfx-source-poster,.duel-poster),
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket,.u64-body,.sb-left,.cb-art,.history-body) .dg {
      background:var(--panel); color:var(--text);
    }
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket,.u64-body) :is(.brk-board,.gfx-grid,.gfx-group,.dg-part),
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket,.u64-body) .gfx::before { background:none; }
    html[data-rlc-layout] .gfx:is(.gfx-bracket,:has(.brk-board)), html[data-rlc-layout] .dg {
      border:1px solid var(--rule); border-radius:8px;
      background:var(--panel); color:var(--text);
    }
    html[data-rlc-layout] .gfx-bracket :is(.brk-board,.brk-match) { background:none; }
    html[data-rlc-layout] .gfx-bracket :is(.brk-links,.brk-board.drawn .brk-links) { color:var(--raise-line); }
    html[data-rlc-layout] .gfx-bracket :is(.gfx-title,.brk-grouphead) { color:var(--accent); }
    html[data-rlc-layout] .gfx-bracket :is(.gfx-event,.brk-name,.brk-head,.brk-letter) { color:var(--text-dim); }
    html[data-rlc-layout] :is(.brk-score,.dg-match,.dg-team b) {
      background:var(--navy-1); color:var(--text); border-color:var(--rule);
    }
    html[data-rlc-layout] .dg-h { background:var(--panel-2);color:var(--text-dim);border-radius:4px; }
    html[data-rlc-layout] .dg-team + .dg-team { border-color:var(--rule); }
    html[data-rlc-layout] .dg-col + .dg-col .dg-match::before { border-color:var(--raise-line); }
    html[data-rlc-layout] .dg-team.mine { background:color-mix(in srgb,var(--accent) 18%,var(--panel)); }
    html[data-rlc-layout] :is(.dg-match,.brk-board .brk-sides) {
      gap:0; background:var(--navy-1); border:1px solid var(--rule); border-radius:4px;
    }
    html[data-rlc-layout] .brk-board .brk-sides {
      align-self:center; justify-content:start; height:auto; min-height:0; overflow:hidden;
    }
    html[data-rlc-layout] .brk-board .brk-side {
      box-sizing:border-box; height:27px; min-height:27px; padding:2px 0 2px 6px; gap:8px;
      background:transparent; font-size:var(--f-small); letter-spacing:normal; text-transform:none;
    }
    html[data-rlc-layout] .brk-board .brk-side + .brk-side { border-top:1px solid var(--rule); }
    html[data-rlc-layout] .brk-board .brk-side .brk-crest {
      width:20px; height:20px; background:transparent;
    }
    html[data-rlc-layout] .brk-board .brk-side .brk-crest :is(.crest,img) {
      width:20px!important; height:20px!important; max-width:100%; max-height:100%;
      object-fit:contain;
    }
    html[data-rlc-layout] .brk-board .brk-side .brk-name {
      background:transparent; padding:0; box-shadow:none; color:var(--text); font-weight:inherit;
    }
    html[data-rlc-layout] .brk-board .brk-side.tbd .brk-name { color:var(--text-dim); }
    html[data-rlc-layout] .brk-board .brk-side.mine {
      background:color-mix(in srgb,var(--accent) 19%,var(--panel)); box-shadow:inset 2px 0 var(--accent);
    }
    html[data-rlc-layout] .brk-board .brk-side .brk-score {
      width:24px; padding:0; align-self:stretch; display:grid; place-items:center;
      background:var(--navy-3); color:var(--text); font-weight:500; font-variant-numeric:tabular-nums;
    }
    html[data-rlc-layout] .brk-board .brk-side.won :is(.brk-name,.brk-score) { font-weight:800; }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-pick,.ptabs:not(.u64-stages)) {
      display:flex; flex-wrap:wrap; gap:6px; align-items:center;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-item,.ptab:not([data-action="u64-stage"])) {
      min-height:32px; width:auto; padding:6px 11px; border:1px solid var(--rule); border-radius:5px;
      background:var(--panel-2); color:var(--text-dim); font-weight:700; line-height:1.2;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-item,.ptab:not([data-action="u64-stage"]))::after { display:none; }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-item:hover,.tb-item:focus-visible) .tb-name,
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .ptab:is(:hover,:focus-visible) {
      text-decoration:none;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-item,.ptab:not([data-action="u64-stage"])):is(:hover,:focus-visible,.on,.active) {
      background:var(--raise); color:var(--text); border-color:var(--raise-line);
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) :is(.tb-item.on,.ptab.active:not([data-action="u64-stage"])) {
      box-shadow:inset 0 -2px var(--accent);
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl {
      background:var(--panel); color:var(--text); border:1px solid var(--rule); font-variant-numeric:tabular-nums;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl th {
      background:var(--panel-2); color:var(--text-dim); text-align:end; padding:8px 10px;
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl :is(th,td):is(:first-child,.l) { text-align:start; }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl tbody td { border-bottom-color:var(--rule); }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl tbody tr:nth-child(even):not(.me) td {
      background:color-mix(in srgb,var(--panel-2) 38%,var(--panel));
    }
    html[data-rlc-layout] :is(.stand-card,.stand-screen,.ow-standings) .tbl tbody tr.me td {
      background:color-mix(in srgb,var(--accent) 18%,var(--panel));
    }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups {
      grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr)); gap:16px;
    }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups > * {
      min-width:0; overflow-x:auto;
    }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups .tbl { min-width:390px; }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups .tbl :is(th,td) {
      padding-inline:6px; white-space:nowrap;
    }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups .tbl .teamcell { gap:6px; }
    html[data-rlc-layout] :is(.stand-screen,.stand-card,.ow-standings) .sb-groups .tbl .tname {
      white-space:nowrap; overflow:hidden; overflow-wrap:normal; text-overflow:ellipsis;
    }
    html[data-rlc-layout] .stand-card .stand-clip:has(.tbl) .tbl-band {
      padding:5px 9px;margin:2px 0 7px;border-radius:4px;background:var(--panel-2);color:var(--text-dim);
    }
    html[data-rlc-layout] .stand-card .stand-clip .tbl :is(.pos,.pts) {
      font-weight:800;font-variant-numeric:tabular-nums;
    }
    [data-action="ux-awards-open"],[data-action="ux-awards-tab"],[data-cabinet="open"],.tc-invite { display:none !important; }
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket) :is(.gfx-event,.gfx-gd) { color:var(--text-dim); }
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket) .gfx-row {
      background:var(--panel); border-color:var(--rule); color:var(--text);
    }
    html[data-rlc-layout] :is(.ev-gfx,.stand-event,.sb-bracket) .gfx-row.mine {
      background:color-mix(in srgb,var(--accent) 18%,var(--panel));
    }
    /* Shared career and pre-career surfaces. Keep layout and sizing local to each screen. */
    html[data-rlc-layout] {
      --rlc-surface:linear-gradient(155deg,var(--panel-2),var(--panel) 64%);
      --rlc-depth:inset 0 1px #ffffff08,0 6px 16px #020d191c;
      --rlc-highlight:linear-gradient(100deg,var(--raise),var(--panel-2));
      --rlc-divider:linear-gradient(90deg,var(--accent),transparent);
      scrollbar-color:var(--raise-line) transparent;
    }
    html[data-rlc-layout] :is(.card,.season-panel,.objectives-panel,.news-panel,
      .wed-panel,.xs-panel,.kick-panel,.fms-panel,.talk-panel,.pl-panel,.agy-agents-panel,
      .agy-coach-panel,.rlc-recap-panel,.pre-save,.pm-tile,.pre-form,.pm-resume):not(.rlc-home-match,.rlc-strategy,.rlc-home-preview *) {
      background-color:var(--panel); border-color:var(--rule); border-radius:9px; box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout] :is(.card,.season-panel,.wed-panel,.xs-panel,.news-panel,
      .objectives-panel,.pl-panel,.rlc-recap-panel):not(.rlc-home-match,.rlc-strategy,.rlc-home-preview *,.tile) {
      background-image:var(--rlc-surface);
    }
    html[data-rlc-layout] :is(.card-h,.setup-title,.panel-title,.ow-title,.pre-title,.cal-title,
      .xs-head-title,.xm-title,.sob-title,.dc-title,.doc-section-title,.mp-title,.pm-title,.pl-title,
      .wc-title,.wc-ko-title,.sf-title,.cred-title,.pick-club-title,.rlc-drill-title,
      .stand-screen h2,.modal h2,.wed-panel h2,.rlc-qc h2):not(.rlc-home-preview *,.rlc-strategy *) {
      color:var(--head); font-style:italic; font-weight:800; letter-spacing:.025em; text-transform:uppercase;
    }
    html[data-rlc-layout] :is(.card-h,.ow-head,.panel-head,.pre-head,.wed-pick-head,.cal-head,
      .reports-head,.kst-head,.fame-head,.obj-head,.xs-head,.locker-pick-head):not(.rlc-home-preview *,.rlc-strategy *) {
      background-color:transparent; border-color:var(--rule);
      background-image:var(--rlc-divider); background-size:100% 1px;
      background-repeat:no-repeat; background-position:left bottom;
    }
    html[data-rlc-layout] :is(.panel-sub,.ow-sub,.setup-sub,.pre-save-sub,.xs-head-sub,
      .club-sub,.hero-sub,.obj-sub,.pc-sub,.art-sub,.wed-club-sub,.msg-date) {
      color:var(--text-dim); letter-spacing:.04em;
    }
    html[data-rlc-layout] #app .navrow .nav button.active {
      color:var(--accent); background:linear-gradient(transparent,color-mix(in srgb,var(--accent) 11%,transparent));
    }
    html[data-rlc-layout] :is(.pre-door,.pre-save-open,.doc-platform,.rlc-qc-group,.scouts-card,.ftr-card,.rlc-profile-group):not(.rlc-strategy *) {
      background:var(--rlc-surface); color:var(--text); border-color:var(--rule); border-radius:8px;
    }
    html[data-rlc-layout] :is(.pre-door,.pre-save-open,.pm-tile):hover {
      box-shadow:inset 0 0 0 1px var(--accent),var(--rlc-depth);
    }
    html[data-rlc-layout] :is(.pre-door-k,.fmc-title,.doc-card h3,.rlc-qc-group legend,.tile-title):not(.rlc-home-preview *,.rlc-strategy *) {
      color:var(--head); font-style:italic; font-weight:800; letter-spacing:.025em; text-transform:uppercase;
    }
    html[data-rlc-layout] .ib-seg.on { color:var(--accent); box-shadow:inset 0 -3px var(--accent) }
    html[data-rlc-layout] :is(.ow-tabs,.kst-tabs,.xs-tabs,.wed-tabs,.ft-tabs,.locker-tabs,.ib-tabs) {
      background:var(--panel); border-color:var(--rule);
    }
    html[data-rlc-layout] :is(.ow-tab,.kst-tab,.xs-tab,.wed-tab,.tabstrip-tab,.ib-tab,
      .ft-tabs button,.locker-tabs button,.ptab,[role="tab"]):not(.rlc-home-preview *,.rlc-strategy *) {
      color:var(--text-dim); background:transparent; border-color:transparent;
      font-weight:700; transition:background-color .15s,color .15s;
    }
    html[data-rlc-layout] :is(.ow-tab,.kst-tab,.xs-tab,.wed-tab,.tabstrip-tab,.ib-tab,
      .ft-tabs button,.locker-tabs button,.ptab,[role="tab"]):not(.rlc-home-preview *,.rlc-strategy *):hover {
      color:var(--text); background:var(--raise);
    }
    html[data-rlc-layout] :is(.ow-tab,.kst-tab,.xs-tab,.wed-tab,.tabstrip-tab,.ib-tab,
      .ft-tabs button,.locker-tabs button,.ptab,[role="tab"]):not(.rlc-home-preview *,.rlc-strategy *):is(.active,.on,.selected,[aria-selected=true],[aria-pressed=true]) {
      color:var(--accent); background:var(--rlc-highlight); background-clip:padding-box!important; border-bottom:3px solid var(--accent)!important; box-shadow:none!important;
    }
    html[data-rlc-layout] :is(.modal,.career-menu-panel,.lang-menu,.review-modal,
      .rlc-drill-dialog,.rlc-we-club-dialog,.rlc-we-player-dialog,.ft-sheet) {
      background-color:var(--panel); border-color:var(--raise-line); color:var(--text);
      border-radius:10px; box-shadow:0 16px 48px #020c1d55;
    }
    html[data-rlc-layout] :is(.career-menu-item,.lang-item,.locker-item,.pre-save,.ib-row,.xc-row):is(:hover,:focus-visible) {
      background:var(--rlc-highlight); color:var(--text);
    }
    html[data-rlc-layout] :is(.career-menu-item,.lang-item,.locker-item,.pre-save):is(.active,.on,.selected) {
      background:var(--rlc-highlight); box-shadow:inset 3px 0 var(--accent);
    }
    html[data-rlc-layout] :is(input:not([type]),input[type=text],input[type=search],input[type=number],input[type=date],select,textarea):not(.rlc-strategy *) {
      color:var(--text); background-color:var(--navy-1); border-color:var(--raise-line);
      border-radius:5px; caret-color:var(--accent);
    }
    html[data-rlc-layout] :is(input,textarea)::placeholder { color:var(--text-dim); opacity:.85 }
    html[data-rlc-layout] :is(input,select,textarea):focus-visible { outline:2px solid var(--accent); outline-offset:1px }
    html[data-rlc-layout] :is(input,progress) { accent-color:var(--accent) }
    html[data-rlc-layout] .btn.ghost:not(.danger,.active,.on,:disabled,[aria-pressed=true],[data-rlc-preview],[data-rlc-strategy-delete]) {
      color:var(--text); background:var(--panel-2); border-color:var(--raise-line); border-radius:5px;
    }
    html[data-rlc-layout] .btn.ghost:not(.danger,:disabled):hover { border-color:var(--accent); color:var(--accent) }
    html[data-rlc-layout] .tbl thead th:not(.stand-screen *,.rlc-home-preview *) {
      background:var(--accent); color:var(--accent-ink); font-weight:800; letter-spacing:.06em;
    }
    html[data-rlc-layout] .tbl thead th :is(button,a) { color:inherit }
    html[data-rlc-layout] .tbl tbody tr.clickrow:hover { background-color:var(--raise) }
    html[data-rlc-layout] .toast-root .toast {
      background:var(--rlc-surface); color:var(--text); border:1px solid var(--rule);
      border-inline-start:4px solid var(--accent); border-radius:8px; box-shadow:0 8px 26px #020d193d;
      font-weight:600; line-height:1.45; overflow-wrap:anywhere;
    }
    html[data-rlc-layout] .toast-root .toast.err { border-inline-start-color:var(--red) }
    html[data-rlc-layout] .toast-root .toast.success { border-inline-start-color:var(--green) }

    /* Squad */
    html[data-rlc-layout] .rlc-career-page .squad-pitch .bench-col {
      background:var(--navy-1); border-radius:8px; box-shadow:inset 0 0 0 1px var(--rule);
    }
    html[data-rlc-layout] .squad-pitch .bench-head,
    html[data-rlc-layout] .rlc-squad-arena .club-tile .club-name {
      font-weight:800; font-style:italic; letter-spacing:.025em; text-transform:uppercase;
    }
    html[data-rlc-layout] .rlc-career-page .club-tile .club-league,
    html[data-rlc-layout] .squad-pitch .bench-head { color:var(--accent) }
    html[data-rlc-layout] .squad-pitch .pc-face img,
    html[data-rlc-layout] .rlc-squad-arena .club-crest .crest { filter:drop-shadow(0 4px 6px #04142255) }
    html[data-rlc-layout] .rlc-career-page .rlc-table-scroll table.squad-table thead th {
      background:var(--accent); color:var(--accent-ink); font-size:.8rem; letter-spacing:.055em;
      font-weight:800; text-transform:uppercase;
    }
    html[data-rlc-layout] .rlc-table-scroll .squad-table th button { color:inherit }
    html[data-rlc-layout] .squad-table tbody tr:is(.me,.selected,.on) td:first-child {
      box-shadow:inset 3px 0 var(--accent);
    }

    /* Season */
    html[data-rlc-layout] .season-screen .big-cal .cal-title { font-size:clamp(1.15rem,1.45vw,1.6rem) }
    html[data-rlc-layout] .season-screen .cal-nav { background:var(--panel-2); color:var(--accent); border-radius:6px }
    html[data-rlc-layout] .season-screen .cal-nav:hover { background:var(--raise) }
    html[data-rlc-layout] .season-screen .big-cal .cal-dow {
      color:var(--accent); text-transform:uppercase; font-weight:800; letter-spacing:.08em;
    }
    html[data-rlc-layout] .season-screen .big-cal .cal-cell { border-radius:6px; font-variant-numeric:tabular-nums }
    html[data-rlc-layout] .season-screen .cal-cell:not(.in-event,.has-match,.has-played,.today,.out) {
      background:color-mix(in srgb,var(--navy-1) 65%,transparent);
    }
    html[data-rlc-layout] .season-screen .cal-cell.has-match:not(.in-event,.has-played) {
      background:var(--rlc-highlight); border-color:var(--raise-line);
    }
    html[data-rlc-layout] .season-screen .cal-cell.today .cal-num {
      color:var(--accent-ink); background:var(--accent); border-radius:4px;
      width:fit-content; padding-inline:5px; font-weight:800;
    }
    html[data-rlc-layout] .season-screen .cal-cell[data-action]:hover { outline:1px solid var(--accent); outline-offset:-1px }

    /* Quick Chat */
    html[data-rlc-layout] .card.rlc-qc { max-width:1240px; max-height:calc(100dvh - 180px); overflow-y:auto }
    html[data-rlc-layout] .rlc-qc .rlc-qc-grid {
      grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px; margin-block:18px;
    }
    html[data-rlc-layout] .rlc-qc fieldset.rlc-qc-group {
      min-width:0; border-radius:9px; background:var(--navy-1); border:1px solid var(--rule);
    }
    html[data-rlc-layout] .rlc-qc .rlc-qc-group legend { font-size:1.04rem; letter-spacing:.045em }
    html[data-rlc-layout] .rlc-qc .rlc-qc-key {
      background:var(--panel-2); border-color:var(--raise-line); color:var(--accent); border-radius:6px;
    }
    html[data-rlc-layout] .rlc-qc .rlc-qc-slot { grid-template-columns:auto minmax(0,1fr) }
    html[data-rlc-layout] .rlc-qc .rlc-qc-slot select { min-width:0; background:var(--panel); border-color:var(--rule) }
    html[data-rlc-layout] .rlc-qc .rlc-qc-switches label:has(:checked) { color:var(--accent); background:var(--raise) }
    html[data-rlc-layout] .rlc-qc .rlc-qc-footer { flex-wrap:wrap; border-top:1px solid var(--rule); padding-top:14px }
    @media(max-width:800px) {
      html[data-rlc-layout] .rlc-qc .rlc-qc-grid { grid-template-columns:minmax(0,1fr) }
    }

    /* Agency */
    html[data-rlc-layout] .agency-page > .panel {
      background:var(--rlc-surface); border:1px solid var(--rule); border-radius:9px; box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout] .agency-page > .panel > .panel-head {
      background:var(--rlc-divider) left bottom / 100% 1px no-repeat; border:0;
    }
    html[data-rlc-layout] .agency-page .panel-head .panel-title {
      font-size:clamp(1.2rem,1.5vw,1.65rem); background:none; color:var(--text); clip-path:none;
    }
    html[data-rlc-layout] .agency-page .panel > .panel-body { overflow:auto; background:transparent }
    html[data-rlc-layout] .agency-page :is(.agy-agent-name,.rlc-agency-summary strong) {
      font-weight:800; font-style:italic; color:var(--text);
    }
    html[data-rlc-layout] .agency-page :is(.agy-agent-cut,.agy-offer-v b,.agy-row b) { color:var(--accent) }
    html[data-rlc-layout] .agency-page :is(.agy-agent-row,.agy-offer,.rlc-agency-row) {
      border-radius:6px; background:var(--navy-1); border-color:var(--rule);
    }
    html[data-rlc-layout] .agency-page :is(.agy-offer.taken,.rlc-agency-row[aria-current=true]) {
      background:var(--rlc-highlight); box-shadow:inset 3px 0 var(--accent); outline:none;
    }
    html[data-rlc-layout] .agency-page .agy-status.hot { color:var(--accent-ink) }

    /* Settings */
    html[data-rlc-layout] .doc-page > .ptabs { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px }
    html[data-rlc-layout] .doc-page [data-rlc-settings] { padding:10px 16px; border-radius:6px 6px 0 0 }
    html[data-rlc-layout] .doc-page [data-rlc-settings-panel] :is(.doc-platform,.doc-card) {
      border:1px solid var(--rule); border-radius:9px; background:var(--rlc-surface); box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout] .doc-page :is(.doc-platform-k,.doc-section-title,.rlc-changelog-label) {
      color:var(--accent); text-transform:uppercase; font-weight:800; font-style:italic; letter-spacing:.04em;
    }
    html[data-rlc-layout] .doc-page .doc-row { background:var(--navy-1); border-radius:6px }
    html[data-rlc-layout] .doc-page :is(.doc-detail,.doc-intro,.rlc-steam-steps) { color:var(--text-dim); line-height:1.5 }
    html[data-rlc-layout] .doc-page .rlc-visual-setting select { background:var(--navy-1); border-color:var(--raise-line); padding:8px }

    /* Keep both rows of chat categories on the same baseline. */
    .rlc-qc-options { display:flex; align-items:center; justify-content:space-between; gap:6px; min-height:38px; flex-wrap:wrap }
    .rlc-qc .rlc-qc-options .ptabs { margin:0; padding:0; display:flex; gap:4px }
    .rlc-qc .rlc-qc-options .ptab { padding:7px 9px; font-size:.8rem; min-height:0 }
    .rlc-qc [data-qc-kick-panel] { display:contents }
    .rlc-qc [data-qc-kick-panel][hidden] { display:none!important }
    #rlc-quick-chat-form .rlc-qc-grid { container-type:inline-size }
    @container (max-width:920px) {
      #rlc-quick-chat-form fieldset:nth-child(-n+2) .rlc-qc-options { min-height:74px }
    }

    /* Squad sidebar */
    html[data-rlc-layout] .rlc-squad-page .fifa-tiles .tile:is(.club-tile,:has(> .tile-text)) {
      background:radial-gradient(ellipse at left,var(--raise),transparent 65%),var(--panel);
      border-radius:10px; gap:16px; padding:18px clamp(16px,2vw,32px); align-items:center;
    }
    html[data-rlc-layout] .rlc-squad-page .fifa-tiles .tile.club-tile {
      display:grid; grid-template-columns:auto minmax(0,1fr); grid-template-rows:auto auto;
      grid-template-areas:"crest name" "crest league"; align-content:center; gap:4px 20px; padding-inline:36px;
    }
    html[data-rlc-layout] .rlc-squad-page .club-tile .club-name { grid-area:name; align-self:end; font-size:clamp(1.15rem,1.5vw,1.6rem) }
    html[data-rlc-layout] .rlc-squad-page .club-tile .club-league { grid-area:league; align-self:start; font-size:.9rem }
    html[data-rlc-layout] .rlc-squad-page .club-tile .club-crest { grid-area:crest }
    html[data-rlc-layout] .rlc-squad-page .tile:has(> .tile-text) > :is(.tile-icon,.chat-face,.face) { order:-1; flex-shrink:0 }
    html[data-rlc-layout] .rlc-squad-page .tile-text .tile-title { color:var(--accent); font-size:1.04rem; letter-spacing:.06em }
    html[data-rlc-layout] .rlc-squad-page .tile-text .tile-desc { color:var(--text); font-size:1.12rem; margin-top:5px; line-height:1.4 }
    html[data-rlc-layout] .rlc-squad-page [data-key="training"] .tile-icon { width:64px; color:var(--accent); text-align:center }

    /* Objectives */
    html[data-rlc-layout] .objectives-panel > .panel-body { overflow:auto; min-height:0 }
    html[data-rlc-layout] .objectives-panel .sob-head { padding-bottom:14px; border-bottom:1px solid var(--rule) }
    html[data-rlc-layout] .objectives-panel .sob-title { font-size:clamp(1.3rem,1.7vw,2rem); color:var(--accent) }
    html[data-rlc-layout] .objectives-panel .sob-sub { font-size:1rem; line-height:1.45; letter-spacing:0 }
    html[data-rlc-layout] .objectives-panel .sob-cols { grid-template-columns:minmax(180px,29%) minmax(0,1fr); gap:18px }
    html[data-rlc-layout] .objectives-panel :is(.sob-list,.sog-list) { gap:7px; min-width:0 }
    html[data-rlc-layout] .objectives-panel :is(.sob,.sog) {
      background:var(--navy-1); border-radius:7px; color:var(--text); padding:12px 14px;
    }
    html[data-rlc-layout] .objectives-panel .sog:hover { background:var(--raise) }
    html[data-rlc-layout] .objectives-panel .sog.on {
      background:var(--rlc-highlight); color:var(--accent); box-shadow:inset 3px 0 var(--accent);
    }
    html[data-rlc-layout] .objectives-panel .sob.done { background:color-mix(in srgb,var(--green) 8%,var(--navy-1)) }
    html[data-rlc-layout] .objectives-panel .sob-bar { height:6px; background:var(--rule) }
    html[data-rlc-layout] :is(.objectives-panel .sob-bar,.sob-side .oxb-track) i { background:linear-gradient(90deg,var(--raise-line),var(--accent)) }
    html[data-rlc-layout] .objectives-panel .sob-xp { color:var(--gold); font-weight:800; font-variant-numeric:tabular-nums }
    html[data-rlc-layout] .tile.sob-side .tile-body {
      background:radial-gradient(ellipse at 50% 35%,var(--raise),transparent 68%); overflow:auto;
    }
    html[data-rlc-layout] .sob-side .oxb-num { color:var(--accent); font-style:italic }
    html[data-rlc-layout] .sob-side .oxb-track { height:9px; border-radius:6px; background:var(--navy-1) }
    @media(max-width:1000px) {
      html[data-rlc-layout] .objectives-panel .sob-cols { grid-template-columns:1fr }
      html[data-rlc-layout] .objectives-panel .sog-list { grid-template-columns:repeat(auto-fit,minmax(150px,1fr)) }
    }

    /* Manager Office */
    html[data-rlc-layout] .rlc-manager-office :is(.rlc-office-main,.office-mosaic) > :is(.tile,.panel) {
      border:1px solid var(--rule); border-radius:9px; background:var(--rlc-surface); box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout] .rlc-manager-office :is(.rlc-office-main,.office-mosaic) :is(.panel-head,.tile > .tile-title) {
      background:var(--rlc-divider) left bottom / 100% 1px no-repeat; border:0; padding:15px 18px;
    }
    html[data-rlc-layout] .rlc-manager-office :is(.rlc-office-main,.office-mosaic) :is(.tile-title,.panel-title) {
      color:var(--text); font-weight:800; font-style:italic; font-size:clamp(1.2rem,1.5vw,1.65rem); letter-spacing:.025em;
    }
    html[data-rlc-layout] .rlc-manager-office .office-mosaic :is(.trow,.ux-blist > *) {
      background:var(--navy-1); border-radius:6px; padding:9px 12px; margin-bottom:5px;
    }
    html[data-rlc-layout] .rlc-manager-office .tile.content .tile-body { overflow:auto }
    html[data-rlc-layout] .rlc-manager-office .rlc-office-main .msg { background:transparent; border-bottom:1px solid var(--rule) }
    html[data-rlc-layout] .rlc-manager-office .rlc-office-main .msg-date { color:var(--accent) }

    /* Main menu */
    html[data-rlc-layout] .rlc-main-menu.pm-wrap { width:min(1440px,92vw); gap:clamp(10px,1.6vh,20px) }
    html[data-rlc-layout] .rlc-main-menu .pm-crumb {
      display:flex; align-items:center; gap:14px; background:none; padding:0; clip-path:none;
      font-weight:800; font-style:italic; font-size:1.45rem; color:var(--text);
    }
    html[data-rlc-layout] .rlc-main-menu .pm-crumb::after { content:""; height:1px; flex:1; background:var(--rlc-divider) }
    html[data-rlc-layout] .pm-wrap.rlc-main-menu .rlc-resume {
      background:linear-gradient(110deg,var(--raise),var(--panel) 64%); border-radius:10px; padding:18px 22px;
    }
    html[data-rlc-layout] .rlc-main-menu .rlc-resume-identity h2 { font-style:italic }
    html[data-rlc-layout] .rlc-main-menu .rlc-resume-next { border:0; border-left:1px solid var(--raise-line); border-radius:0; background:none; padding-left:22px }
    html[data-rlc-layout] .rlc-main-menu .pm-tiles .pm-tile {
      background:radial-gradient(ellipse at 84% 73%,var(--raise),transparent 65%),var(--rlc-surface);
      border:1px solid var(--rule); border-radius:12px; box-shadow:var(--rlc-depth);
    }
    html[data-rlc-layout] .rlc-main-menu .pm-tiles .pm-tile:is(:hover,:focus-visible) {
      border-color:var(--accent); box-shadow:inset 0 3px var(--accent),0 8px 24px #020d1944;
    }
    html[data-rlc-layout] .rlc-main-menu .pm-tile .pm-text { width:55%; gap:4cqw; padding:7cqw 0 0 6cqw }
    html[data-rlc-layout] .rlc-main-menu .pm-text .pm-title { color:var(--text); font-size:clamp(22px,7.3cqw,42px); line-height:1.02 }
    html[data-rlc-layout] .rlc-main-menu .pm-title::after { content:""; display:block; width:45%; height:3px; margin-top:3cqw; background:var(--accent); transform:skewX(-18deg) }
    html[data-rlc-layout] .rlc-main-menu .pm-text .pm-desc { color:var(--text-dim); line-height:1.4 }
    html[data-rlc-layout] .rlc-main-menu .pm-tile .pm-art { width:51%; height:91%; top:auto; bottom:0; background-position:right bottom }

    /* Socials dashboard and expanded Y reader */
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card),.xm-wrap) {
      --timeline:#182739; --edge:#374d63; --hover:#233950;
      font-family:"Segoe UI",sans-serif;
    }
    html[data-rlc-layout] .xs {
      background:#132132; border-radius:14px; overflow:hidden;
      grid-template-columns:clamp(170px,17vw,248px) minmax(0,1fr) clamp(230px,23vw,358px);
    }
    html[data-rlc-layout] .xs.chatting { grid-template-columns:clamp(170px,17vw,248px) minmax(0,1fr) }
    html[data-rlc-layout] .xs .xs-rail { overflow:auto; gap:5px; padding:16px 12px }
    html[data-rlc-layout] .xs .xs-logo svg { fill:var(--accent); width:34px; height:34px }
    html[data-rlc-layout] .xs .xs-nav { font-size:clamp(15px,1.1vw,20px); font-weight:550; padding:12px 16px; border-radius:28px; gap:12px }
    html[data-rlc-layout] .xs .xs-nav:is(:hover,.on) { background:var(--hover); color:var(--accent); font-weight:700 }
    html[data-rlc-layout] .xs :is(.xs-post,.xs-follow,.xc-send),html[data-rlc-layout] .xm-wrap .xm-post {
      color:#112234; background:var(--accent); font-weight:750; border-radius:32px; border:0;
    }
    html[data-rlc-layout] .xs .xs-mid { background:var(--timeline); border-inline:1px solid var(--edge); scrollbar-width:thin }
    html[data-rlc-layout] .xs .xs-head { background:#182739ed; padding:12px 20px; border-bottom:1px solid var(--edge) }
    html[data-rlc-layout] .xs :is(.xs-head-title,.xs-box-h,.xs-prof-name) { font:750 20px/1.2 "Segoe UI",sans-serif; letter-spacing:normal; text-transform:none }
    html[data-rlc-layout] .xs .xs-tabs { background:var(--timeline); gap:0; border:0; border-bottom:1px solid var(--edge) }
    html[data-rlc-layout] .xs .xs-tabs .xs-tab { padding:15px 6px; border:0!important; box-shadow:none!important; background:transparent; font:650 15px "Segoe UI",sans-serif; text-transform:none; letter-spacing:0 }
    html[data-rlc-layout] .xs .xs-tabs .xs-tab:hover { background:var(--hover) }
    html[data-rlc-layout] .xs .xs-tabs .xs-tab.on { color:var(--text); background:transparent }
    html[data-rlc-layout] .xs .xs-tabs .xs-tab.on::after { content:none!important; display:none!important }
    html[data-rlc-layout] .xs .xs-side { padding:52px 16px 18px; scrollbar-width:thin }
    html[data-rlc-layout] .xs :is(.xs-box,.xs-panel,.xa-stat) { background:var(--timeline); border:1px solid var(--edge); border-radius:16px; flex-shrink:0 }
    html[data-rlc-layout] .xs .xs-search,html[data-rlc-layout] .xc .xc-input { border:1px solid var(--edge); background:#101f30; border-radius:28px; padding:12px 16px; color:var(--text) }
    html[data-rlc-layout] .xs :is(.xs-row,.xs-note,.xs-rank,.xc-row):hover { background:var(--hover) }
    html[data-rlc-layout] .xs :is(.xs-check,.xs-box-more,.xs-row-handle,.x-mention) { color:var(--accent) }
    html[data-rlc-layout] .xs .xs-prof { padding-inline:20px; background:linear-gradient(#223951,transparent 95%) }
    html[data-rlc-layout] .xs .xs-prof-bio { line-height:1.55; font-size:15px }
    html[data-rlc-layout] .xs .xs-prof-counts { gap:22px; color:var(--text-dim) }
    html[data-rlc-layout] .xs .xs-note.xs-new { background:#233e58; box-shadow:inset 3px 0 var(--accent) }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-post {
      padding:15px 18px; gap:13px; border-bottom:1px solid var(--edge); border-radius:0; transition:background .15s;
    }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-post:hover { background:var(--hover) }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-post .x-avatar { width:44px; height:44px; flex:none; border-radius:50%; overflow:hidden }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-head { gap:6px; flex-wrap:wrap; line-height:1.3; font-size:14px }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-name { font-weight:750; color:var(--text); font-size:16px }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-text { font-size:15px; line-height:1.48; margin:4px 0 8px; overflow-wrap:anywhere }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-actions { justify-content:space-between; max-width:490px; gap:6px; flex-wrap:wrap; align-items:center; color:#bbd1e4; font-size:16px }
    html[data-rlc-layout] .x-post .x-actions > :is(span,button) { display:inline-flex; align-items:center; gap:7px; padding:4px 8px; min-height:34px; font-size:16px; border-radius:20px }
    html[data-rlc-layout] .x-actions svg { width:20px; height:20px }
    html[data-rlc-layout] .x-post .x-actions button:hover { background:#31516d; color:var(--accent) }
    html[data-rlc-layout] .card.x-compose { border:0; border-radius:0; background:#182739; border-bottom:1px solid #374d63; box-shadow:none; height:auto; max-height:none }
    html[data-rlc-layout] .card.x-compose > .card-h { font:700 19px/1.35 "Segoe UI",sans-serif; letter-spacing:0; text-transform:none; padding:18px 20px 4px; background:none; border:0; box-shadow:none }
    html[data-rlc-layout] .card.x-compose > .card-b { padding:0 20px 16px; overflow:visible }
    html[data-rlc-layout] .x-compose .x-compose-sub { font:14px/1.5 "Segoe UI",sans-serif; color:#a8c1d9; margin:0 0 14px }
    html[data-rlc-layout] .x-compose .x-option { font:15px/1.45 "Segoe UI",sans-serif; background:#21354a; color:var(--text); padding:12px 15px; border:1px solid #374f67; border-radius:12px; transform:none }
    html[data-rlc-layout] .x-compose .x-option:is(:hover,:focus-visible) { background:#2b4660; border-color:var(--accent); transform:none }
    html[data-rlc-layout] .x-compose .x-option-tone { margin-left:auto; border-radius:18px; padding:4px 10px; font-size:11px; font-weight:700 }
    html[data-rlc-layout] .x-compose .x-compose-hint { color:#aac1d5; font-size:13px; padding-top:5px }
    html[data-rlc-layout] :is(.xs,.fifa-screen:has(.follow-card)) .x-gif { border-radius:14px; max-width:100%; overflow:hidden }
    html[data-rlc-layout] .fifa-screen:has(.follow-card) { overflow-y:auto; scrollbar-gutter:stable; align-items:start }
    html[data-rlc-layout] .fifa-screen:has(.follow-card) .fifa-tiles { gap:16px; overflow:visible; height:auto; max-height:none; grid-auto-rows:max-content; grid-template-rows:none; padding:3px }
    html[data-rlc-layout] .fifa-screen .fifa-tiles :is(.follow-card,.me-card,.follow-card .card-b,.me-card .card-b) { overflow:visible!important; height:auto!important; max-height:none!important; transform:none!important; scale:1; animation:none }
    html[data-rlc-layout] .fifa-screen:has(.follow-card) :is(.me-card,.follow-card,[data-key="x"]) {
      border:1px solid var(--edge); border-radius:16px; background:var(--timeline); box-shadow:0 6px 20px #09172530;
    }
    html[data-rlc-layout] .fifa-screen .me-card .me-banner { border-radius:15px 15px 0 0; background-position:center; background-size:cover }
    html[data-rlc-layout] .fifa-screen .me-card .x-profile-name { font:750 21px/1.25 "Segoe UI",sans-serif; color:var(--text) }
    html[data-rlc-layout] .fifa-screen .me-card .x-stats { display:flex; gap:16px; flex-wrap:wrap; margin-top:9px; color:var(--text-dim) }
    html[data-rlc-layout] .fifa-screen .me-card .x-big { border:4px solid var(--timeline); border-radius:50% }
    html[data-rlc-layout] .fifa-screen .follow-card .card-h { padding:16px 18px; font:750 19px "Segoe UI",sans-serif; text-transform:none; letter-spacing:0 }
    html[data-rlc-layout] .fifa-screen .follow-card .leader-row { gap:9px; padding:7px 6px; border-color:var(--edge) }
    html[data-rlc-layout] .fifa-screen .follow-card .leader-val { margin-left:auto; color:var(--accent); font-variant-numeric:tabular-nums }
    html[data-rlc-layout] .fifa-screen .follow-card .leader-team { color:var(--text-dim); white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
    @media(max-width:980px) {
      html[data-rlc-layout] .xs:not(.chatting) { grid-template-columns:150px minmax(0,1fr) 200px }
      html[data-rlc-layout] .xs .xs-nav { padding:9px 5px; gap:6px; font-size:14px }
      html[data-rlc-layout] .xs .xs-side { padding-inline:6px }
    }
  `;
  document.head.append(style);
}

module.exports = { installHubVisuals };

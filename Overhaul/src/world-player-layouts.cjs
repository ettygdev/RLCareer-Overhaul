'use strict';

function installWorldPlayerLayouts() {
  if (document.getElementById('rlc-world-player-layouts')) return;
  const t = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const fragment = html => {
    const node = document.createElement('template');
    node.innerHTML = html;
    return node;
  };
  if (typeof playerCardHtml === 'function') {
    const native = playerCardHtml;
    playerCardHtml = Object.assign(function (...args) {
      const html = native.apply(this,args);
      const view = fragment(html);
      const card = view.content.querySelector('.pcard');
      const head = card?.querySelector('.pc-body');
      if (!head?.querySelector('.pc-name')) return html;
      card.classList.add('rlc-player-card');
      const metrics = document.createElement('div');
      metrics.className = 'rlc-player-card-metrics';
      for (const selector of [
        '.pc-top > .pc-rating,.pc-top > .rlc-rating-dial',
        '.pc-lines > .rlc-rating-pair,.pc-lines > .rlc-rating-dial,.pc-lines > .rlc-poise',
        ':scope > .pc-morale'
      ]) metrics.append(...card.querySelectorAll(selector));
      const top = card.querySelector('.pc-top');
      if (top && !top.children.length && !top.textContent.trim()) top.remove();
      if (metrics.children.length) head.after(metrics);
      return view.innerHTML;
    },native);
  }
  if (typeof worldEdHtml === 'function') {
    const native = worldEdHtml;
    worldEdHtml = Object.assign(function (...args) {
      const html = native.apply(this,args);
      const view = fragment(html);
      const editor = view.content.querySelector('.pre.wed');
      const top = editor?.querySelector('.wed-top');
      const name = top?.querySelector('#w-name');
      if (!name) return html;
      editor.classList.add('rlc-world-editor');
      const identity = document.createElement('label');
      identity.className = 'rlc-world-identity';
      const caption = document.createElement('span');
      caption.textContent = t('World name','Nom du monde');
      name.before(identity);
      identity.append(caption,name);
      const tabs = top.querySelector('.wed-tabs');
      if (tabs) {
        tabs.setAttribute('aria-label',t('World editor sections','Sections de l’éditeur'));
        top.after(tabs);
      }
      return view.innerHTML;
    },native);
  }
  const css = document.createElement('style');
  css.id = 'rlc-world-player-layouts';
  css.textContent = `
    .pcard.rlc-player-card {
      min-width:0; text-align:start; padding:8px; border-radius:8px;
      background:var(--panel); border:1px solid var(--rule); border-inline-start:3px solid var(--accent);
    }
    .pcard.rlc-player-card.on-pitch { width:clamp(128px,12vw,190px); }
    .pcard.rlc-player-card:hover { background:var(--card); border-color:var(--accent); }
    .pcard.rlc-player-card.drop-target { outline:2px solid var(--accent); }
    .pcard.rlc-player-card .pc-body { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:7px; }
    .pcard.rlc-player-card .pc-face { width:36px; height:36px; font-size:var(--f-small); }
    .pcard.rlc-player-card .pc-lines { text-align:start; }
    .pcard.rlc-player-card .pc-name { text-align:start; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .pcard.rlc-player-card .pc-sub { text-align:start; letter-spacing:0; margin-top:1px; }
    .rlc-player-card .rlc-player-card-metrics {
      display:flex; align-items:center; flex-wrap:wrap; gap:5px; padding-top:5px; margin-top:5px; border-top:1px solid var(--rule);
    }
    .rlc-player-card-metrics .pc-morale { margin:0 0 0 auto; align-self:center; }
    .rlc-player-card-metrics .rlc-rating-pair { gap:4px; }
    .pre.wed.rlc-world-editor {
      --pre-panel:var(--panel); --pre-red:var(--accent); --pre-text:var(--text); --pre-dim:var(--text-dim);
      --pre-white:var(--accent); --pre-ink:var(--accent-ink);
      grid-template-rows:auto auto minmax(0,1fr); gap:0;
    }
    .pre.wed.rlc-world-editor > :is(.wed-top,.wed-body,.wed-tabs) { width:min(1440px,100%); justify-self:center; }
    .rlc-world-editor > .wed-top {
      display:grid; grid-template-columns:auto minmax(160px,1fr) repeat(2,auto); gap:14px;
      background:var(--panel); border:1px solid var(--rule); border-radius:10px 10px 0 0;
      padding:12px clamp(14px,2.1vw,28px);
    }
    .rlc-world-identity { display:grid; gap:2px; min-width:0; color:var(--text-dim); }
    .rlc-world-identity > span { font-size:var(--f-small); }
    .rlc-world-editor .wed-name {
      width:100%; min-width:0; letter-spacing:0; text-transform:none; font-size:clamp(21px,2.3vw,34px);
      border:0; padding:2px 6px; border-radius:4px; background:var(--card); color:var(--text);
    }
    .rlc-world-editor .wed-name:focus { outline:2px solid var(--accent); }
    .rlc-world-editor > .wed-tabs {
      display:flex; flex-wrap:wrap; gap:6px; margin:0; padding:8px clamp(14px,2.1vw,28px);
      border-inline:1px solid var(--rule); border-bottom:1px solid var(--rule); background:var(--panel);
    }
    .rlc-world-editor :is(.wed-tab,.wed-chip) { border-radius:5px; min-height:32px; border:1px solid var(--rule); background:var(--card); color:var(--text-dim); }
    .rlc-world-editor :is(.wed-tab,.wed-chip).on { background:var(--accent); color:var(--accent-ink); border-color:var(--accent); }
    .rlc-world-editor > .wed-body {
      grid-template-columns:minmax(210px,.85fr) minmax(0,2fr); gap:14px; padding:14px 0 0;
      background:transparent;
    }
    .rlc-world-editor :is(.wed-left,.wed-panel) {
      border:1px solid var(--rule); border-radius:9px; background:var(--panel); padding:14px; color:var(--text);
    }
    .rlc-world-editor .wed-list { display:flex; flex-direction:column; gap:5px; }
    .rlc-world-editor .wed-team { flex:none; margin:0; border-radius:5px; border:1px solid var(--rule); background:var(--card); }
    .rlc-world-editor .wed-team.on { border-inline-start:3px solid var(--accent); background:var(--panel-2); }
    .rlc-world-editor .wed-team:hover { border-color:var(--accent); }
    .rlc-world-editor .wed-club {
      padding:12px; margin-bottom:12px; border:1px solid var(--rule); border-radius:7px;
      background:linear-gradient(112deg,var(--card),var(--panel));
    }
    .rlc-world-editor .wed-club-name { text-transform:none; letter-spacing:0; overflow-wrap:anywhere; }
    .rlc-world-editor .wed-panel :is(input,select) { border:1px solid var(--rule); border-radius:4px; background:var(--card); color:var(--text); }
    .rlc-world-editor :is(.wed-row3,.rlc-world-mmr) { min-width:0; }
    .rlc-world-editor .wed-right { padding-right:0; }
    html[data-rlc-layout] .pre.wed.rlc-world-editor {
      color:var(--text); color-scheme:var(--rlc-scheme,dark);
    }
    html[data-rlc-layout] .pre.wed.rlc-world-editor > .wed-top { background:var(--panel-2); }
    html[data-rlc-layout] .pre.wed.rlc-world-editor > .wed-body {
      background:var(--navy-1,var(--panel)); border:1px solid var(--rule);
      border-top:0; border-radius:0 0 10px 10px; padding:16px;
    }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-left,.wed-panel,.wed-list,.wed-right) {
      scrollbar-color:var(--rule) transparent;
    }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-man,.wed-pick-row,.wed-maker,.wed-form,.wed-year) {
      background:var(--panel-2); color:var(--text); border-color:var(--rule); border-radius:5px;
    }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-man,.wed-pick-row,.wed-form) { padding:9px 12px; }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-pick-row,.wed-team):is(:hover,:focus-visible) {
      background:var(--raise); color:var(--text); border-color:var(--accent); transform:none;
    }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-mark,.wed-rating) {
      color:var(--accent); background:var(--navy-1,var(--panel)); border-radius:4px;
    }
    html[data-rlc-layout] .rlc-world-editor .wed-mark.dim { color:var(--text-dim); }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-sec,.wed-pick-head) {
      padding-block:8px; color:var(--accent); border-bottom:1px solid var(--rule);
    }
    html[data-rlc-layout] .rlc-world-editor :is(.wed-field input,.wed-field select,.wed-search,.wed-select) {
      color:var(--text); background:var(--navy-1,var(--panel));
      min-height:36px; border:1px solid var(--rule); border-radius:5px; box-sizing:border-box;
    }
    html[data-rlc-layout] .rlc-world-editor :is(input,select,button):focus-visible {
      outline:2px solid var(--accent); outline-offset:1px;
    }
    html[data-rlc-layout] .rlc-world-editor option { color:var(--text);background:var(--panel); }
    html[data-rlc-layout] .pre:has(.wed-list-acts) :is(.wed-list-acts,.wed-intro) {
      background:var(--panel);color:var(--text);border:1px solid var(--rule);
      border-radius:8px;padding:12px 16px;box-sizing:border-box;
    }
    @media(max-width:820px) {
      .rlc-world-editor > .wed-body { grid-template-columns:1fr; overflow:auto; }
      .rlc-world-editor .wed-left { max-height:310px; }
      .rlc-world-editor .wed-right { overflow:visible; }
      .rlc-world-editor > .wed-top { grid-template-columns:auto minmax(0,1fr) auto; gap:8px; }
      .rlc-world-editor .wed-year { grid-column:2; justify-self:start; }
      .rlc-world-editor .wed-status { grid-column:3; grid-row:1; }
    }
  `;
  document.head.append(css);
}

module.exports = { installWorldPlayerLayouts };

'use strict';

function installCareerInbox(engine) {
  const accept=engine?.acceptMediaOffer;
  if(accept && !accept.rlcPersonal)engine.acceptMediaOffer=Object.assign(function(state,id){
    if(state?.mode==='player' && !state.mediaOffers?.some(o=>o.id===id && o.pid!=null && String(o.pid)===String(state.userPlayerId)))
      return {ok:false,error:'You can only accept your own sponsorship offers.'};
    return accept.apply(this,arguments);
  },accept,{rlcPersonal:true});
  const note = engine?.setDayNote;
  if (!note || note.rlcCareerInbox) return;
  engine.setDayNote = Object.assign(function (state, key, text) {
    if (key !== 'rlc-inbox-read/v1') return note.apply(this, arguments);
    let ids;
    try { ids = JSON.parse(text); } catch { return { ok:false }; }
    if (!Array.isArray(state?.inbox) || !Array.isArray(ids) ||
        ids.length > state.inbox.length || !ids.every(Number.isSafeInteger)) return { ok:false };
    const selected = new Set(ids);
    for (const mail of state.inbox) {
      if (selected.has(mail.id)) mail.unread = false;
    }
    return { ok:true };
  }, note, { rlcCareerInbox:true });
}

function installCareerInboxUi() {
  if (typeof inboxPaneHtml !== 'function' || typeof decisionIds !== 'function' ||
      typeof window.hub?.setDayNote !== 'function' || document.getElementById('rlc-inbox-style')) return;
  const t = (en, fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const original = inboxPaneHtml;
  const currentMail = () => C().inbox || [];
  const filters={inbox:'',chats:'',officeChat:''};
  let folder = 'all';
  const initials = name => name.trim().split(/\s+/).slice(0,2).map(word => word[0] || '').join('').toUpperCase();
  const toolbar=(key,placeholder)=>'<div class="rlc-mail-filter"><input type="search" data-rlc-mail-search="'+key+
    '" aria-label="'+placeholder+'" placeholder="'+placeholder+'" value="'+esc(filters[key])+'"></div>';
  function filterRows(root, key) {
    const query=filters[key].trim().toLocaleLowerCase();
    const selectors = { inbox:'.ib-row[data-mid]', chats:'.xc-row[data-cid]', officeChat:'.pc-row' };
    const rows=root.querySelectorAll(selectors[key]);
    let visible=0;
    for (const row of rows) {
      const excluded = key === 'inbox' && (
        (row.hasAttribute('data-archived') !== (folder==='archive')) ||
        (folder==='important' && !row.hasAttribute('data-important')) ||
        (folder==='starred' && !row.hasAttribute('data-starred')) ||
        (folder === 'unread' && !row.classList.contains('unread')) ||
        (folder === 'decisions' && !row.hasAttribute('data-decision')));
      row.hidden=excluded || Boolean(query && !row.textContent.toLocaleLowerCase().includes(query));
      if (!row.hidden) visible++;
    }
    const count=root.querySelector('[data-rlc-mail-count]');
    if (count) count.textContent=visible+' / '+rows.length;
    if (key === 'officeChat') root.querySelector('.rlc-no-mail').hidden = visible > 0;
    if (key !== 'inbox') return;
    for (const group of root.querySelectorAll('.rlc-inbox-group')) {
      let total = 0;
      for (let row = group.nextElementSibling; row?.matches('.ib-row'); row = row.nextElementSibling) {
        if (!row.hidden) total++;
      }
      group.hidden = !total;
      if(folder==='archive')group.querySelector('[data-rlc-inbox-read]')?.remove();
      group.querySelector('h3').textContent = group.dataset.label + ' · ' + total;
    }
    root.querySelector('.rlc-no-mail').hidden = visible > 0;
  }
  const informationIds = () => {
    const required = new Set(decisionIds());
    return currentMail().filter(mail => mail.unread && !required.has(mail.id) && !window.rlcMailFlags?.load().arch.includes(mail.id)).map(mail => mail.id);
  };

  function deadline(mail) {
    const offerId = mail.data?.offerId;
    const groups = { offer_in:C().offersIn, fee_accepted:C().offersOut,
      career_offer:S.careerMove?.offers, career_reply:S.careerMove?.offers, intl_offer:S.intl?.offers };
    const offer = offerId == null ? null : groups[mail.type]?.find(item => item.id === offerId);
    for (const record of [offer, mail.data, mail]) {
      const value = [record?.expires, record?.expiresOn, record?.expiresAt, record?.expiry, record?.deadline, record?.dueDate]
        .find(date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date));
      if (value) return value;
    }
    return '';
  }

  inboxPaneHtml = function (...args) {
    const decisions = new Set(decisionIds());
    const flags=window.rlcMailFlags;
    const {star=[],arch=[]}=flags?.load()||{};
    const mails = currentMail();
    const available=mails.filter(m=>arch.includes(m.id)===(folder==='archive'));
    if(!available.some(m=>m.id===inboxOpenId))inboxOpenId=available.findLast(m=>decisions.has(m.id))?.id??available.at(-1)?.id??null;
    const html = original.apply(this, args);
    const view = document.createElement('template');
    view.innerHTML = html;
    const list = view.content.querySelector('.ib-split > .ib-list');
    if (!list) return html;
    const byId = new Map(mails.map(mail => [String(mail.id), mail]));
    const actions = [], updates = [];
    for (const row of list.querySelectorAll('[data-action="inbox-open"][data-mid]')) {
      const mail = byId.get(row.dataset.mid);
      const required = decisions.has(mail?.id);
      if(mail && flags){
        row.toggleAttribute('data-archived',arch.includes(mail.id));
        row.toggleAttribute('data-important',flags.isImportant(mail));
        row.toggleAttribute('data-starred',star.includes(mail.id));
        if(star.includes(mail.id))row.querySelector('.ib-row-from')?.prepend('★ ');
      }
      row.toggleAttribute('data-decision',required);
      const sender = row.querySelector('.ib-row-from')?.textContent || '';
      const avatar = '<span class="rlc-mail-avatar" aria-hidden="true">' + esc(initials(sender)) + '</span>';
      row.insertAdjacentHTML('afterbegin',avatar);
      if (row.classList.contains('on') && mail) {
        const reader = view.content.querySelector('.ib-read');
        if(flags && Number.isInteger(mail.id))reader?.insertAdjacentHTML('afterbegin','<div class="rlc-mail-actions"><button class="btn sm ghost" data-action="ux-ib-star" data-mid="'+mail.id+'">'+(star.includes(mail.id)?t('★ Starred','★ Favori'):t('☆ Star','☆ Ajouter aux favoris'))+'</button><button class="btn sm ghost" data-action="ux-ib-arch" data-mid="'+mail.id+'">'+(arch.includes(mail.id)?t('Return to inbox','Restaurer'):t('Archive','Archiver'))+'</button></div>');
        reader?.insertAdjacentHTML('afterbegin','<header class="rlc-letter"><h2>' + esc(mail.title || '') +
          '</h2><div>' + avatar + '<strong>' + esc(sender) + '</strong><time>' +
          esc(fmtDate(mail.date)) + '</time></div></header>');
      }
      (required ? actions : updates).push(row);
      const expires = required ? deadline(mail) : '';
      if (expires) {
        const date = document.createElement('div');
        date.className = 'rlc-inbox-deadline';
        date.textContent = t('Due', 'Échéance') + ' · ' + fmtDate(expires);
        row.querySelector('.ib-row-text')?.append(date);
      }
    }
    function addGroup(title, rows) {
      const head = document.createElement('div');
      head.className = 'rlc-inbox-group';
      head.dataset.label = title;
      const label = document.createElement('h3');
      label.textContent = title + ' · ' + rows.length;
      head.append(label);
      if (rows === updates) {
        const ids = informationIds();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn sm ghost';
        button.dataset.rlcInboxRead = '';
        button.textContent = t('Mark updates as read', 'Marquer les infos comme lues');
        button.disabled = !ids.length;
        head.append(button);
      }
      list.append(head, ...rows);
    }
    list.classList.add('rlc-inbox-list');
    addGroup(t('Decisions', 'Décisions'), actions);
    addGroup(t('Updates', 'Infos'), updates);
    const folders = [['all',t('All','Tous')],['unread',t('Unread','Non lus')],['decisions',t('Decisions','Décisions')]];
    if(flags) folders.push(['important',t('Important','Importants')],['starred',t('Starred','Favoris')],['archive',t('Archive','Archives')]);
    const tabs = folders.map(([key,label]) => '<button type="button" data-mail-folder="'+key+
      '" aria-pressed="'+(folder===key)+'">'+label+'</button>').join('');
    list.insertAdjacentHTML('afterbegin','<div class="rlc-mail-tools"><div class="rlc-mail-summary"><strong>'+
      t('Inbox','Réception')+'</strong><span>'+
      mails.filter(mail=>mail.unread && !arch.includes(mail.id)).length+' '+t('unread','non lus')+
      '</span><small data-rlc-mail-count></small></div>'+toolbar('inbox',t('Search inbox','Rechercher un message'))+
      '<div class="rlc-folders">'+tabs+'</div></div>');
    list.insertAdjacentHTML('beforeend','<p class="rlc-no-mail" role="status">'+t('No matching messages','Aucun message correspondant')+'</p>');
    filterRows(list,'inbox');
    if(!available.length)view.content.querySelector('.ib-read')?.replaceChildren();
    return view.innerHTML;
  };
  function conversations(renderPane) {
    return function (...args) {
      const html = renderPane.apply(this,args);
      const view = document.createElement('template');
      view.innerHTML = html;
      const list = view.content.querySelector('.pc-pane > .pc-list');
      if (!list) return html;
      list.parentElement.classList.add('rlc-conversations');
      const unread = list.querySelectorAll('.pc-row.unread').length;
      const summary = unread ? '<span>'+unread+' '+t('unread','non lues')+'</span>' : '';
      list.insertAdjacentHTML('afterbegin','<div class="rlc-mail-tools"><div class="rlc-mail-summary">'+
        '<strong>'+t('Chats','Discussions')+'</strong>'+summary+'<small data-rlc-mail-count></small></div>'+
        toolbar('officeChat',t('Search conversations','Rechercher une conversation'))+'</div>');
      list.insertAdjacentHTML('beforeend','<p class="rlc-no-mail" role="status">'+
        t('No matching conversations','Aucune conversation correspondante')+'</p>');
      filterRows(list,'officeChat');
      return view.innerHTML;
    };
  }
  if (typeof careerChatPaneHtml === 'function') careerChatPaneHtml = conversations(careerChatPaneHtml);
  if (typeof chatPaneHtml === 'function') chatPaneHtml = conversations(chatPaneHtml);
  if (typeof xChatHtml==='function') {
    const nativeChats=xChatHtml;
    xChatHtml=function(...args) {
      const view=document.createElement('template');
      view.innerHTML=nativeChats.apply(this,args);
      const list=view.content.querySelector('.xc-list');
      if (!list) return view.innerHTML;
      list.closest('.xc').classList.add('rlc-chats');
      const header=list.querySelector('.xc-head');
      header?.insertAdjacentHTML('beforeend','<small data-rlc-mail-count></small>'+toolbar('chats',t('Search conversations','Rechercher une conversation')));
      filterRows(list,'chats');
      return view.innerHTML;
    };
  }
  document.addEventListener('input',event=>{
    const key=event.target.dataset?.rlcMailSearch;
    if (!Object.hasOwn(filters,key)) return;
    filters[key]=event.target.value;
    const root=event.target.closest('.ib-list,.xc-list,.pc-list');
    if (root) {
      if (key === 'officeChat') root.scrollTop = 0;
      filterRows(root,key);
    }
  });

  let readQueue = Promise.resolve();
  document.addEventListener('click',event=>{
    const button = event.target.closest('.rlc-inbox-list [data-mail-folder]');
    if (!button) return;
    const list = button.closest('.rlc-inbox-list');
    const previous=folder;
    folder = button.dataset.mailFolder;
    if((previous==='archive')!==(folder==='archive')){render();return}
    for (const tab of list.querySelectorAll('[data-mail-folder]')) {
      tab.setAttribute('aria-pressed',String(tab === button));
    }
    list.scrollTop = 0;
    filterRows(list,'inbox');
  });
  function markRead(ids) {
    if (!ids.length) return;
    const save = S.saveId;
    readQueue = readQueue.then(async () => {
      if (S?.saveId !== save) return;
      const response = await window.hub.setDayNote({ day:'rlc-inbox-read/v1', text:JSON.stringify(ids) });
      if (S?.saveId !== save || !response?.ok || !response.career) return;
      const requested = new Set(ids);
      const confirmed = new Set(response.career.inbox.filter(mail => requested.has(mail.id) && !mail.unread).map(mail => mail.id));
      for (const mail of currentMail()) {
        if (confirmed.has(mail.id)) mail.unread = false;
      }
      if (officeOpen && officeTab === 'inbox') render();
    }).catch(error => console.error('Career inbox could not mark messages read', error));
  }

  document.addEventListener('click', event => {
    if (!S?.career) return;
    const control = event.target.closest('[data-rlc-inbox-read],[data-action="office-open"],[data-action="office-tab"],[data-action="inbox-open"]');
    if (!control) return;
    const action = control.dataset.action;
    if (action === 'office-open') filters.officeChat = '';
    if ((action === 'office-open' && officeTab !== 'inbox') ||
        (action === 'office-tab' && control.dataset.otab !== 'inbox')) return;
    // The native inbox marks all unread mail on these clicks.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action === 'office-open') {
      folder = 'all';
      filters.inbox = '';
      officeOpen = true;
      windowJustOpened = true;
      render();
    } else if (action === 'office-tab') {
      officeTab = 'inbox';
      renderWindows();
    } else if (action === 'inbox-open') {
      const mail = currentMail().find(item => String(item.id) === control.dataset.mid);
      if (!mail) return;
      if (inboxOpenId === mail.id && control.dataset.link) {
        if (mail.unread) void markRead([mail.id]);
        void goToMailTarget(control.dataset.link);
        return;
      }
      inboxOpenId = mail.id;
      render();
      if (mail.unread) void markRead([mail.id]);
    } else {
      void markRead(informationIds());
    }
  }, true);

  const style = document.createElement('style');
  style.id = 'rlc-inbox-style';
  style.textContent = `
    .rlc-inbox-group { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between;
      gap:6px; padding:9px 10px; background:var(--panel-2); border-block-end:1px solid var(--rule); }
    .rlc-inbox-group h3 { margin:0; font-size:inherit; color:var(--head); }
    .rlc-inbox-deadline { margin-block-start:4px; color:var(--accent); font-size:.86em; }
    .rlc-inbox-list .ib-row-text { min-width:0; }
    .rlc-mail-summary { display:flex;align-items:center;gap:12px;padding:14px;background:var(--panel-2);
      color:var(--head);border-bottom:1px solid var(--rule) }
    .rlc-mail-summary :is(span,small),.rlc-chats [data-rlc-mail-count] { color:var(--text-dim) }
    [data-rlc-mail-count] { margin-inline-start:auto }
    .rlc-mail-filter { padding:8px 10px }
    .rlc-mail-filter input { width:100%; min-height:34px;padding:6px 10px;border:1px solid var(--rule);border-radius:5px;
      color:var(--text);background:var(--navy-1,var(--panel));font:inherit }
    .rlc-inbox-list .ib-row[hidden],.rlc-chats .xc-row[hidden] { display:none!important }
    .ib-split:has(.rlc-inbox-list) .ib-read { background:var(--panel);color:var(--text);border-color:var(--rule) }
    .ib-split:has(.rlc-inbox-list) {
      grid-template-columns:clamp(320px,32vw,460px) minmax(0,1fr);
      padding:0; border-block:1px solid var(--rule);
    }
    .ib-split .rlc-inbox-list {
      padding:0; background:var(--navy-1); min-width:0; scroll-padding-top:150px;
      scrollbar-color:var(--raise-line) transparent;
    }
    .rlc-mail-tools { position:sticky; top:0; z-index:2; background:var(--panel); padding:14px 16px 0 }
    .rlc-mail-tools .rlc-mail-summary { padding:0; border:0; background:none }
    .rlc-mail-summary strong { color:var(--text); font-size:1.55rem; font-style:italic; text-transform:uppercase }
    .rlc-mail-tools .rlc-mail-summary span { color:var(--accent); font-weight:700 }
    .rlc-mail-tools .rlc-mail-filter { padding:10px 0 4px }
    .rlc-mail-tools input[type=search] { background:var(--navy-1); color:var(--text); border-radius:6px }
    .rlc-mail-actions{display:flex;flex-wrap:wrap;gap:8px;padding:8px 16px}
    .rlc-inbox-list .ib-row[data-important]{box-shadow:inset 3px 0 var(--accent)}
    .rlc-inbox-list .rlc-folders{flex-wrap:wrap;display:flex;grid-template-columns:none}
    .rlc-folders { display:flex; gap:16px; border-bottom:1px solid var(--rule) }
    .rlc-folders button {
      padding:9px 0; border:0; background:none; color:var(--text-dim);
      font:inherit; font-weight:700; cursor:pointer;
    }
    .rlc-folders button[aria-pressed=true] { color:var(--accent); box-shadow:inset 0 -2px var(--accent) }
    .rlc-folders button:hover { color:var(--text) }
    .rlc-inbox-list .rlc-inbox-group { padding:9px 16px; background:var(--panel); color:var(--accent) }
    .rlc-inbox-list .rlc-inbox-group h3 { font-size:.8rem; letter-spacing:.08em; text-transform:uppercase; color:inherit }
    .rlc-inbox-group .btn.sm { padding:4px; background:none; border:none; font-size:.76rem; text-transform:none }
    .rlc-inbox-list [hidden] { display:none!important }
    .rlc-no-mail { text-align:center; color:var(--text-dim); padding:20px }
    .rlc-inbox-list .ib-row { position:relative; padding:15px 16px; gap:12px; border-color:var(--rule) }
    .rlc-inbox-list .ib-row:hover { background:var(--panel-2) }
    .ib-split .rlc-inbox-list .ib-row.on {
      background:linear-gradient(100deg,var(--raise),var(--panel-2)); box-shadow:inset 3px 0 var(--accent);
    }
    .rlc-mail-avatar {
      display:grid; place-items:center; flex:none; width:38px; height:38px; border-radius:50%;
      background:color-mix(in srgb,var(--accent) 15%,var(--panel)); color:var(--accent);
      font-size:.95rem; font-weight:800;
    }
    .rlc-inbox-list .ib-mark { position:absolute; left:42px; top:10px; width:14px; height:14px }
    .rlc-inbox-list .ib-mark.done { display:none }
    .rlc-inbox-list .ib-mark.new { background:var(--accent); border:2px solid var(--panel); box-shadow:none }
    .rlc-inbox-list .ib-row .ib-row-from { color:var(--text); font-weight:600 }
    .rlc-inbox-list .ib-row .ib-row-title { color:var(--text-dim); font-size:.95rem }
    .rlc-inbox-list .ib-row.unread .ib-row-title { color:var(--text); font-weight:750 }
    .rlc-inbox-list .ib-row .ib-row-date { font-size:.8rem; color:var(--text-dim); align-self:flex-start }
    .ib-split:has(.rlc-inbox-list) .ib-read { padding:clamp(18px,3vw,48px); overflow-wrap:anywhere; min-width:0 }
    .rlc-letter { padding-bottom:22px; border-bottom:1px solid var(--rule); margin-bottom:24px }
    .rlc-letter h2 { margin:0 0 18px; font-size:clamp(1.5rem,2vw,2.2rem); line-height:1.15; color:var(--text) }
    .rlc-letter > div { display:flex; align-items:center; flex-wrap:wrap; gap:12px; font-size:1rem }
    .rlc-letter strong { color:var(--accent) }
    .rlc-letter time { margin-left:auto; color:var(--text-dim); font-size:.9rem }
    .ib-split:has(.rlc-inbox-list) .ib-read-body { max-width:76ch; line-height:1.65 }
    @media(max-width:740px) {
      .ib-split:has(.rlc-inbox-list) { grid-template-columns:1fr; grid-template-rows:42% 58% }
      .rlc-mail-tools { position:static }
    }
    .rlc-chats .xc-list { background:var(--panel);border-inline-end:1px solid var(--rule);min-width:0 }
    .rlc-chats .xc-head { display:flex;flex-wrap:wrap;align-items:center;background:var(--panel-2) }
    .rlc-chats .rlc-mail-filter { flex-basis:100% }
    .rlc-chats .xc-row { border-bottom:1px solid var(--rule);background:var(--panel) }
    .rlc-chats .xc-row.on { background:var(--panel-2);box-shadow:inset 3px 0 var(--accent) }
    .rlc-chats .xc-row.fresh .xc-row-name { color:var(--accent) }
    .rlc-chats .xc-thread { background:var(--navy-1,var(--panel));min-width:0 }
    .pc-pane.rlc-conversations {
      grid-template-columns:clamp(320px,32vw,460px) minmax(0,1fr);
      padding:0; border-block:1px solid var(--rule); background:var(--panel);
    }
    .rlc-conversations .pc-list {
      min-width:0; padding:0; background:var(--navy-1); scroll-padding-top:110px;
      scrollbar-color:var(--raise-line) transparent;
    }
    .rlc-conversations .rlc-mail-tools { padding-bottom:10px; border-bottom:1px solid var(--rule) }
    .rlc-conversations .pc-row { border-bottom:1px solid var(--rule); padding:16px; gap:12px }
    .rlc-conversations .pc-row:hover { background:var(--panel-2) }
    .pc-pane.rlc-conversations .pc-row.on {
      background:linear-gradient(100deg,var(--raise),var(--panel-2));
      box-shadow:inset 3px 0 var(--accent);
    }
    .rlc-conversations .pc-row .pc-row-name { color:var(--text); font-weight:700 }
    .rlc-conversations .pc-row .pc-row-prev { margin-top:5px; font-size:.94rem; color:var(--text-dim) }
    .rlc-conversations .pc-row.unread .pc-row-name { color:var(--accent) }
    .rlc-conversations .pc-row.unread .pc-row-prev { color:var(--text); font-weight:700 }
    .rlc-conversations .pc-row .pc-row-date { color:var(--text-dim); font-size:.8rem; align-self:flex-start }
    .rlc-conversations [hidden] { display:none!important }
    .rlc-conversations .pc-main {
      padding:0; min-width:0; border-left:1px solid var(--rule); overflow-y:auto;
      --chat-pad:clamp(16px,2vw,32px);
    }
    .rlc-conversations .pc-head {
      padding:18px var(--chat-pad); background:var(--panel-2); border-bottom:1px solid var(--rule);
      flex-wrap:wrap; gap:12px;
    }
    .rlc-conversations .pc-id { min-width:120px; overflow-wrap:anywhere }
    .rlc-conversations .pc-last { color:var(--text); font-style:italic; font-size:clamp(1.35rem,1.7vw,2rem) }
    .rlc-conversations .pc-log {
      padding:var(--chat-pad); min-height:110px; scrollbar-color:var(--raise-line) transparent;
    }
    .rlc-conversations .pc-msg { margin-bottom:16px; align-items:flex-end }
    .rlc-conversations .pc-bubble {
      max-width:min(78%,64ch); padding:12px 17px; line-height:1.5; overflow-wrap:anywhere;
      color:var(--text); background:var(--raise); border-radius:15px 15px 15px 3px;
    }
    .rlc-conversations .pc-msg.mine .pc-bubble {
      background:var(--accent); color:var(--accent-ink); border-radius:15px 15px 3px 15px;
    }
    .rlc-conversations .pc-opts {
      padding:16px var(--chat-pad); margin:0; gap:10px;
      background:var(--panel-2); border-top:1px solid var(--rule);
    }
    .rlc-conversations .pc-opt { background:var(--panel); color:var(--text); border-radius:6px; padding:12px }
    .rlc-conversations .pc-opt:enabled:hover { background:var(--raise); box-shadow:inset 0 0 0 1px var(--accent) }
    .rlc-conversations .cc-stakes { margin:12px var(--chat-pad) 0 }
    .rlc-conversations .cc-hire { padding:var(--chat-pad) }
    @media(max-width:740px) {
      .pc-pane.rlc-conversations { grid-template-columns:1fr; grid-template-rows:32% 68% }
      .rlc-conversations .pc-opts { grid-template-columns:1fr }
    }
  `;
  document.head.append(style);
  if (typeof officeOpen !== 'undefined' && officeOpen && officeTab === 'inbox') render();
}

module.exports = { installCareerInbox, installCareerInboxUi };

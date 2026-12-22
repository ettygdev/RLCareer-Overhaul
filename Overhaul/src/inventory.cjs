'use strict';

function installInventoryEngine(engine, locker, titles, rcon, fs, path, loadThumbnails, titleCatalog, shopDefaults) {
  if (!engine?.setDayNote || !engine.matchTitleLines || !engine.sideLineup || !engine.teamById ||
      !locker?.encode || !titles?.choices || !rcon?.send) return 'waiting-engine';
  if (engine.setDayNote.rlcInventory) return 'already-installed';

  const prices = { decal: 350, wheels: 450, boost: 500, antenna: 100, topper: 180,
    finish: 140, accent: 140, engine: 180, trail: 250, goal: 750, anthem: 200 };
  const maxDropPurchaseQuantity = 99;
  const price = (slot, id) => slot === 'boost' && id === 32 ? 2400 : prices[slot];
  const record = state => state.rlcInventory ||= {
    owned: {}, active: 0,
    presets: Array.from({ length: 3 }, (_, i) => ({ name: 'Preset ' + (i + 1), items: {}, colors: {}, title: null }))
  };
  function notify(inv,label){
    const number=inv.grantSequence=(inv.grantSequence||0)+1;
    (inv.grantNotices??=[]).push({number,label:String(label).slice(0,60),at:Date.now()});
  }
  // Persist grants in the same locker as shop purchases, even before its first open.
  engine.rlcWelcome = state => {
    if(state?.mode!=='player'||state.freeAgency||state.sacked||state.userTeamId==null)return;
    const me=engine.playerById(state,state.userPlayerId);
    const club=engine.teamById(state,state.userTeamId);
    if(!club?.name||club.national||me?.teamId!==club.id)return;
    const inv=record(state);
    const sent=inv.clubKits??=[];
    if(sent.includes(club.id))return;
    const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
    const base=norm(club.name);
    const brand=({m8:'gentlemates',m8s:'gentlemates',ssg:'spacestationgaming',spacestation:'spacestationgaming',kc:'karminecorp'})[base]||base;
    const items=locker.items(), names=[];
    for(const slot of ['decal','goal','wheels','boost','trail','antenna','topper','anthem']){
      const matches=(items[slot]||[]).filter(([,name])=>norm(name.replace(/\s*(?:\([^)]*\)|20\d\d)$/,'') )===brand);
      const latest=matches.sort((a,b)=>b[0]-a[0])[0];
      if(!latest)continue;
      let received=false;
      for(const [id,name] of matches)if(name===latest[1]&&!inv.owned[slot+':'+id]){
        inv.owned[slot+':'+id]=true;
        if(!received)purchaseReceipt(inv,id,name);
        received=true;
      }
      names.push(latest[1]+' · '+slot);
    }
    // Clubs without licensed gear still supply an equippable item in the same welcome kit.
    if(!names.length){
      const stock=shopDropRewards.filter(([slot,q])=>q===4&&slot==='boost'||q===5&&slot==='wheels')
        .flatMap(([slot,,ids])=>ids.map(id=>[slot,id,items[slot]?.find(row=>row[0]===id)?.[1]]))
        .filter(([slot,id,name])=>name&&!inv.owned[slot+':'+id]);
      if(stock.length){
        const [slot,id,name]=stock[Math.abs(Number(club.id)||0)%stock.length];
        inv.owned[slot+':'+id]=true;
        purchaseReceipt(inv,id,name);
        names.push(name+' · '+slot);
      }
    }
    inv.shopCredits=(inv.shopCredits||0)+500;
    notify(inv,'+500 CR · '+club.name);
    inv.refreshGrants=true;
    sent.push(club.id);
    inv.lastKit={club:club.name,names,date:state.currentDate};
  };
  engine.rlcSeasonAward=(state,number,rewardLevel)=>{
    if(!Number.isInteger(rewardLevel)||rewardLevel<1||rewardLevel>8)return;
    const inv=record(state), archive=inv.rankedAwards??=[];
    if(archive.some(a=>a.number===number))return;
    const ranks=['Bronze','Silver','Gold','Platinum','Diamond','Champion','Grand Champion','Supersonic Legend'];
    const rank=ranks[rewardLevel-1];
    const items=locker.items(), titles=[], prizes=[];
    for(const slot of ['wheels','goal','boost','decal','trail','topper','anthem']){
      for(const [id,name] of items[slot]||[]){
        if(/^S(?:eason )?\d+ (?:- )?/.test(name)&&name.endsWith(' '+rank)&&
          (rank!=='Champion'||!name.endsWith('Grand Champion'))&&!inv.owned[slot+':'+id])
          prizes.push({slot,id,name});
      }
    }
    const prize=prizes[(number-25)%prizes.length];
    if(prize){
      inv.owned[prize.slot+':'+prize.id]=true;
      purchaseReceipt(inv,prize.id,prize.name);
    }else{
      inv.shopCredits=(inv.shopCredits||0)+500;
      notify(inv,'+500 CR · S'+number);
    }
    for(const required of [7,8])if(rewardLevel>=required){
      const level=required===8?22:19; // preserve existing title keys
      const display='S'+number+' '+ranks[level===22?7:6];
      notify(inv,display);
      titles.push({key:'rlc:season:'+number+':'+level,group:'ranked',display,french:display,
        id:level===22?'S31_SuperSonic_Legend':'S34_Grand_Champion'});
    }
    inv.refreshGrants=true;
    archive.push({number,rewardLevel,rank,titles,prize:prize?.name||'500 CR'});
  };
  const seasonTitles=state=>(state.rlcInventory?.rankedAwards||[]).flatMap(a=>a.titles);
  const tournamentTitle = value => typeof value === 'string' && /^(?:id:)?AutoTour_/i.test(value);
  function clearTournamentTitles(inventory, allowed) {
    for (const preset of inventory?.presets || []) {
      if (tournamentTitle(preset.title) && !allowed?.has(preset.title)) preset.title = null;
    }
  }
  const nativeChoices = titles.choices;
  titles.choices = function careerTitleChoices(player) {
    const standard = nativeChoices.apply(this, arguments) || [];
    const wins = new Set(standard.filter(title=>title.kind==='worlds_champion' && title.year).map(title=>title.year));
    const awards = [2,3].filter(count=>wins.size>=count).map(count=>({
      key:'rlc:worlds:'+count,
      id:'RLCS_2026_World_Champion',
      display:count===2?'Two-Time RLCS World Champion':'Three-Time RLCS World Champion',
      french:count===2?'Double champion du monde RLCS':'Triple champion du monde RLCS'
    }));
    return [...awards,...standard];
  };
  const starters = titleCatalog.starters.map(title => ({ ...title, key: 'id:' + title.id }));
  function nativeTournamentChoices() {
    if (!process.env.APPDATA) return [];
    try {
      const file = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode', 'overhaul-tournament-titles.tsv');
      const input = fs.readFileSync(file, 'utf8');
      if (input.length > 65536) return [];
      return input.split(/\r?\n/).flatMap(line => {
        const [id, display, ink, halo] = line.split('\t');
        if (!/^AutoTour_\d+_(?:SuperSonicLegend|GrandChampion)_\d+$/i.test(id) ||
            !display || display.length > 256 || !/^\d{1,8}$/.test(ink) || !/^\d{1,8}$/.test(halo) ||
            Number(ink) > 0xFFFFFF || Number(halo) > 0xFFFFFF) return [];
        const color = Number(ink).toString(16).padStart(6, '0');
        const glow = Number(halo) ? Number(halo).toString(16).padStart(6, '0') : undefined;
        return [{ id, key: 'id:' + id, display, group: 'tournament', color, glow }];
      });
    } catch { return []; }
  }
  // Stable product IDs from Rocket League's catalogue, including the unlocked
  // variants of the legacy event crates.
  const excludedContainerIds = new Set([
    1009, 1429, 1523, 1553, 1631, 1632, 1843, 1872, 2444, 2445, 2486, 2487,
    2521, 2522, 2697, 2730, 2731, 2897, 3009, 3010, 3011, 3262, 3457, 3458,
    4263, 4460, 4735, 4953, 5144, 5610, 5765, 5905, 6235, 6817, 7076, 7173, 7633,
    5895, 5903, 5904, 6128, 6832, 7174, 7698, 7876, 8457, 8810, 9100, 9330,
    9739, 10224, 10652, 10899, 11248, 11529, 11567, 11568, 12369, 12515, 12688, 12915
  ]);
  const excludedContainer = (id, label) => excludedContainerIds.has(id) ||
    (typeof label === 'string' && /^accolade\b/i.test(label.trim()));
  const dropShop = [
    [5302, 'Sport Drop', 100], [5301, 'Special Drop', 200], [5303, 'Deluxe Drop', 300],
    [5300, 'Import Drop', 500], [5299, 'Exotic Drop', 800], [5298, 'Black Market Drop', 1200]
  ].map(([id, label, cost], index) => {
    const rarity = index + 1;
    const tiers = Array.from({ length: Math.min(3, 7 - rarity) }, (_, offset) => rarity + offset);
    return { id, label, cost:cost / 2, tiers };
  });
  const shopDropById = new Map(dropShop.map(drop => [drop.id, drop]));
  const shopDropRewards = [
    ['topper', 1, [233, 235, 239, 240, 242, 243, 742, 743, 745, 748, 789, 2464]],
    ['decal', 2, [1048, 1102, 1130, 1442, 1453, 1456, 1520, 1532, 1545, 1562, 1593]],
    ['wheels', 3, [1423, 1945, 1950, 2819]], ['boost', 3, [45, 62, 405, 1093]], ['decal', 3, [1052, 1079, 1131, 1561]],
    ['body', 4, [1018, 1159, 1295, 1416, 1568, 4284]], ['boost', 4, [1092, 1542, 1552, 1584, 2837, 2899, 2904, 3331]],
    ['wheels', 5, [517, 731, 820, 1580, 1625, 1627, 1661, 2614]],
    ['decal', 6, [1435, 1437, 1438, 1578, 2966, 3239, 4989, 1436, 1577, 1579, 1679, 1888, 2694, 2854, 3854]],
    ['goal', 6, [2044, 2355, 1904, 1905, 1907, 1908, 2702, 2817, 3453, 3763]],
    ['trail', 3, [1898, 1899, 1900, 2695]], ['boost', 3, [1694]],
    ['boost', 4, [1736, 2916, 3808]], ['wheels', 5, [3079]],
  ];
  const hasContainerHash = entry => Number.isSafeInteger(entry?.hash) && entry.hash > 0 && entry.hash <= 0xFFFFFFFF;
  function readSessionContainers() {
    if (process.env.RLC_SESSION_TEST !== '1' || !process.env.APPDATA) return null;
    try {
      const file = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode',
        'overhaul-case-catalog.tsv');
      const input = fs.readFileSync(file, 'utf8');
      if (input.length > 512000) return null;
      const catalog = new Map();
      for (const line of input.split(/\r?\n/)) {
        const [id, label, hash, extra] = line.split('\t');
        if (extra !== undefined || !/^\d{1,8}$/.test(id) || Number(id) <= 0 || !label || label.length > 240 ||
            (hash !== undefined && (!/^\d{1,10}$/.test(hash) || Number(hash) > 0xFFFFFFFF)))
          continue;
        catalog.set(Number(id), { id: Number(id), label, quantity: 1, ...(hash ? { hash: Number(hash) } : {}) });
      }
      return catalog.size && catalog.size <= 2500
        ? Array.from(catalog.values())
          .filter(entry => !excludedContainer(entry.id, entry.label))
          .sort((a, b) => a.label.localeCompare(b.label) || a.id - b.id)
        : null;
    } catch { return null; }
  }
  function catalogueRewards(groups) {
    const catalogue = locker.items?.() || {};
    const products = new Map();
    let complete = true;
    for (const [slot, quality, ids] of groups) {
      const byId = new Map((catalogue[slot] || []).map(([id, name]) => [id, name]));
      for (const product of ids) {
        const label = byId.get(product);
        if (!label || products.has(product)) {
          complete = false;
          continue;
        }
        products.set(product, { key: (slot === 'body' ? 'loot' : slot) + ':' + product, product, quality, label });
      }
    }
    return { products, complete };
  }
  function goldenEgg18Pool() {
    // The original Golden Egg draws from Champions 1-4. The fallback covers
    // the base products; a native table, when available, takes priority.
    const groups = [
      ['decal', 2, [1130,1102,1453,1048,1456,1059,1087,1442,1455,1458,
        1520,1527,1534,1532,1501,1544,1545,1546,1562,1593]],
      ['decal', 3, [1131,1096,1047,1062,1079,1449,1522,1052,1104,1099,1443,1561]],
      ['wheels', 3, [1423,1502,1565]],
      ['boost', 3, [1093]],
      ['body', 4, [1018,1295,1159,1300,1416,1568]],
      ['boost', 4, [1158,1092,1551,1542,1584]],
      ['wheels', 4, [1564]],
      ['wheels', 5, [517,820,731,818,819,822,1580,1581]],
      ['decal', 6, [1438,1437,1436,1435,1577,1578]]
    ];
    return catalogueRewards(groups);
  }
  function readContainerLoot() {
    const pools = new Map();
    if (process.env.RLC_SESSION_TEST !== '1' || !process.env.APPDATA) return pools;
    try {
      const file = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode',
        'overhaul-case-loot.tsv');
      const input = fs.readFileSync(file, 'utf8');
      const slots = new Map(locker.SLOTS.map(slot => [slot.index, slot.key]));
      for (const line of input.length <= 2_000_000 ? input.split(/\r?\n/) : []) {
        const [rawCase, rawProduct, rawQuality, rawSlot, label, extra] = line.split('\t');
        if (extra !== undefined || !/^\d{1,8}$/.test(rawCase) || !/^\d{1,8}$/.test(rawProduct) ||
            !/^[0-9]$/.test(rawQuality) || !/^\d{1,2}$/.test(rawSlot) || !label || label.length > 240) continue;
        const [id, product, quality, slot] = [rawCase, rawProduct, rawQuality, rawSlot].map(Number);
        if (id <= 0 || product <= 0 || id === product || slot === 11 || shopDropById.has(product) ||
            shopDropById.has(id)) continue;
        if (!pools.has(id)) pools.set(id, new Map());
        pools.get(id).set(product, { key: (slots.get(slot) || 'loot') + ':' + product, product, quality, label });
      }
    } catch { /* The offline session may have no native drop table. */ }
    const champions = goldenEgg18Pool();
    if (champions.complete && !pools.has(3049)) pools.set(3049, champions.products);
    const { products } = catalogueRewards(shopDropRewards);
    // Reuse validated Champions items without changing the historical egg or native crates.
    for(const [id,item] of champions.products)if(!products.has(id))products.set(id,item);
    for (const drop of dropShop) {
      const entries = [...products].filter(([, item]) => drop.tiers.includes(item.quality));
      if (entries.length) pools.set(drop.id, new Map(entries));
    }
    return pools;
  }
  // Career weights. Psyonix's historical five rarity weights are the starting
  // point. Extra tiers use local weights and unavailable tiers are omitted.
  const rarityWeights = [65, 65, 55, 28, 12, 4, 1, 1, 1, 1];
  function drawContainerReward(pool) {
    const tiers = new Map();
    for (const reward of pool.values()) {
      if (!tiers.has(reward.quality)) tiers.set(reward.quality, []);
      tiers.get(reward.quality).push(reward);
    }
    let roll = Math.random() * Array.from(tiers.keys()).reduce((sum, quality) => sum + rarityWeights[quality], 0);
    for (const [quality, rewards] of tiers) {
      roll -= rarityWeights[quality];
      if (roll < 0) return rewards[Math.floor(Math.random() * rewards.length)];
    }
    return null;
  }
  const earned = state => titles.choices(engine.playerById(state, state.userPlayerId)) || [];
  const savedTournamentChoices = state => (Array.isArray(state.rlcInventory?.tournamentTitles)
    ? state.rlcInventory.tournamentTitles : []).flatMap(entry => {
      const { id, display, color, glow } = entry || {};
      if (typeof id !== 'string' || !/^AutoTour_\d+_(?:SuperSonicLegend|GrandChampion)_[12]$/i.test(id) ||
          typeof display !== 'string' || !display || display.length > 256) return [];
      const hex = value => typeof value === 'string' && /^[0-9a-f]{6}$/i.test(value) ? value : undefined;
      return [{ id, key: 'id:' + id, display, group: 'tournament', color: hex(color), glow: hex(glow) }];
    });
  const tournamentCatalog = state => {
    const owned = savedTournamentChoices(state);
    const native = new Map(nativeTournamentChoices().map(title => [title.id.toLowerCase(), title]));
    return owned.map(title => {
      const definition = native.get(title.id.toLowerCase());
      return definition ? { ...definition, key: title.key } : title;
    });
  };
  const tournamentAwards = state => new Set([...savedTournamentChoices(state), ...earned(state)]
    .filter(title => tournamentTitle(title.id) && title.kind !== 'catalog')
    .map(title => title.key));
  const choices = state => [...new Map([
    ...seasonTitles(state), ...starters, ...earned(state).filter(title => !tournamentTitle(title.id) || title.kind !== 'catalog')
      .map(title => ({ ...title, group: 'earned' })), ...tournamentCatalog(state)
  ].map(title => [title.key, title])).values()];
  const fundsOf = state => {
    if (engine.isPlayerCareer?.(state)) {
      return { personal: true, balance: Number.isFinite(state.wallet?.balance) ? state.wallet.balance : 0 };
    }
    const club = engine.teamById(state,state.userTeamId);
    return Number.isFinite(club?.budget) ? { personal:false, balance:club.budget, club } : null;
  };
  const fail = error => ({ ok: false, error });
  const insufficientFunds = funds => funds?.personal
    ? fail('Insufficient personal funds.')
    : fail('Insufficient club budget.');
  const creditPack = { amount: 1000, budgetCost: 1000 };
  const shopDay = 86400;
  const excludedShopIds = new Set([32]);
  // These widely available variants are included in the offline catalogue.
  const shopPaints = new Map([
    [1580, [1, 2, 4, 5, 7, 8, 9, 10, 11, 12, 13]], // Zomba
    [4284, [1, 2, 4, 5, 7, 8, 9, 10, 11, 12, 13]], // Fennec
    [1950, [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13]], // Yuzo
    [62, [1, 2, 4, 5, 7, 8, 9, 11, 12, 13]], // Sparkles
  ]);
  function crateRewardPaints(product) {
    try {
      const file = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode',
        'overhaul-case-paints.tsv');
      const input = fs.readFileSync(file, 'utf8');
      if (input.length && input.length <= 1_000_000) {
        const prefix = product + '\t';
        const colors = input.split(/\r?\n/).find(line => line.startsWith(prefix));
        return [...new Set((colors?.slice(prefix.length).split(',') || []).map(Number))]
          .filter(paint => Number.isInteger(paint) && paint >= 1 && paint <= 13 && locker.PAINTS[paint]);
      }
    } catch { /* Catalogue flags arrive with the local Rocket League session. */ }
    return shopPaints.get(product) || [];
  }
  const shopPrices = { ...prices, body: 800 };
  let shopPool;
  const shopDirectory = () => process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'RLCareer-Overhaul');
  let shopConfigText;
  let shopConfig = [];
  function resolveShopOffer(slot, id, paint = 0, cost = shopPrices[slot]) {
    if (!Object.hasOwn(shopPrices, slot) || !Number.isInteger(id) || id < 1 || id > 65535 ||
        !Number.isInteger(paint) || paint < 0 || (paint && (!locker.PAINTS[paint] || !shopPaints.get(id)?.includes(paint))) ||
        !Number.isInteger(cost) || cost < 1 || cost > 10000 || excludedShopIds.has(id)) return null;
    const list = slot === 'body' ? slot : locker.SLOT_BY_KEY[slot]?.list;
    const item = list && locker.itemIn(list, id);
    if (!item || /alpha reward|beta reward|gold rush|goldstone|gold cap|gold nugget|white hat|rocket league champion|season \d+ reward|^default$/i.test(item[1])) return null;
    const baseKey = (slot === 'body' ? 'loot' : slot) + ':' + id;
    return { slot, id, paint, cost, baseKey, key: paint ? baseKey + ':' + paint : baseKey,
      label: paint ? item[1] + ' (' + locker.PAINTS[paint] + ')' : item[1] };
  }
  const textField = (text, max) => typeof text === 'string' && !/[\x00-\x1f]/.test(text) &&
    text.trim().length <= max ? text.trim() : '';
  function resolveShopBundle(entry) {
    const label = textField(entry?.name, 48);
    if (!label || !Number.isInteger(entry.id) || entry.id < 1 || entry.id >= 8192 ||
        !Number.isInteger(entry.cost) || entry.cost < 1 || entry.cost > 10000 ||
        !Array.isArray(entry.items) || entry.items.length < 2 || entry.items.length > 8) return null;
    const items = entry.items.map(item => resolveShopOffer(item?.slot, item?.id, item?.paint));
    if (items.some(item => !item) || new Set(items.map(item => item.id * 32 + item.paint)).size !== items.length)
      return null;
    return { id: entry.id, label, description: textField(entry.description, 140), cost: entry.cost, paint: 0,
      items, contents: items.map(item => item.id + ':' + item.paint).join(',') };
  }
  function readShopTabs(data, used) {
    return (Array.isArray(data?.tabs) ? data.tabs : []).slice(0, 4).flatMap(tab => {
      const name = textField(tab?.name, 32);
      if (!name || used.has(name.toLowerCase())) return [];
      const bundle = tab.type === 'bundle';
      const unique = new Map();
      for (const entry of (Array.isArray(tab.offers) ? tab.offers : []).slice(0, 8)) {
        const offer = bundle ? resolveShopBundle(entry) : resolveShopOffer(entry?.slot, entry?.id, entry?.paint, entry?.cost);
        if (offer) unique.set(bundle ? offer.id : offer.id * 32 + offer.paint, offer);
      }
      if (!unique.size) return [];
      used.add(name.toLowerCase());
      return [{ name, bundle, offers: [...unique.values()] }];
    });
  }
  const reservedShopTabs = ['career shop', 'item shop', 'drops'];
  const defaultTabs = readShopTabs(shopDefaults, new Set(reservedShopTabs));
  function configuredShopTabs() {
    const directory = shopDirectory();
    let input = '';
    try {
      const file = directory && path.join(directory, 'career-shop.json');
      if (file && fs.statSync(file).size <= 32768) input = fs.readFileSync(file, 'utf8');
    } catch {}
    if (input === shopConfigText) return shopConfig;
    shopConfigText = input;
    try {
      const used = new Set([...reservedShopTabs, ...defaultTabs.map(tab => tab.name.toLowerCase())]);
      shopConfig = readShopTabs(JSON.parse(input), used);
    } catch { shopConfig = []; }
    return shopConfig;
  }
  function sampleShopOffers(pool, count, seed, excluded = new Set()) {
    const remaining = pool.filter(offer => !excluded.has(offer.key));
    const result = [];
    while (result.length < count && remaining.length) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const index = Math.floor(seed / 0x100000000 * remaining.length);
      result.push(remaining[index]);
      remaining[index] = remaining.at(-1);
      remaining.pop();
    }
    return result;
  }
  function eligibleShopItems() {
    if (shopPool) return shopPool;
    const lists = locker.items();
    shopPool = [...new Map(Object.keys(shopPrices).filter(slot => slot !== 'accent').flatMap(slot => {
      const list = slot === 'body' ? slot : locker.SLOT_BY_KEY[slot]?.list;
      return (lists[list] || []).flatMap(([id]) => [0, ...(shopPaints.get(id) || [])]
        .map(paint => resolveShopOffer(slot, id, paint, shopPrices[slot] + (paint ? 200 : 0))).filter(Boolean));
    }).map(offer => [offer.key, offer])).values()];
    const directory = shopDirectory();
    if (directory) try {
      fs.mkdirSync(directory, { recursive: true });
      const rows = shopPool.map(({ slot, id, paint, cost, label }) => ({ slot, id, paint, cost, label }));
      fs.writeFileSync(path.join(directory, 'career-shop-catalog.json'), JSON.stringify(rows, null, 2) + '\n');
    } catch {}
    return shopPool;
  }
  const nonnegative = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  function ownsShopItem(inventory, item) {
    const identity = item.id + (item.paint ? ':' + item.paint : '');
    return !!(inventory.owned[item.key] || inventory.owned['loot:' + identity] ||
      (item.slot === 'finish' && inventory.owned['accent:' + identity]) ||
      (item.slot === 'accent' && inventory.owned['finish:' + identity]));
  }
  function purchaseReceipt(inventory, product, label, paint = 0) {
    const receipts = inventory.purchaseReceipts ||= [];
    inventory.lastPurchaseReceipt = nonnegative(inventory.lastPurchaseReceipt) + 1;
    const receipt = { number: inventory.lastPurchaseReceipt, product, label, ...(paint ? { paint } : {}) };
    receipts.push(receipt);
    return receipt;
  }
  function debit(state, funds, cost, note) {
    if (funds.personal) {
      (state.wallet ||= {}).balance = funds.balance - cost;
      return;
    }
    funds.club.budget -= cost;
    if (!Array.isArray(state.ledger)) state.ledger = [];
    state.ledger.push({ date: state.currentDate, kind:'cosmetic', amount: -cost, note });
    if (state.ledger.length > 600) state.ledger.splice(0, state.ledger.length - 600);
  }
  function shopSnapshot(state, inventory) {
    const funds = process.env.RLC_SESSION_TEST === '1' ? fundsOf(state) : null;
    if (!funds) return null;
    const pool = eligibleShopItems();
    const day = Math.floor((Date.parse(state.currentDate)||0) / 86400000);
    const period = Math.floor(day / 2);
    const rotation = sampleShopOffers(pool, 2, (period ^ 0x5bad690d) >>> 0);
    const painted = sampleShopOffers(pool.filter(offer => offer.paint), 1, (day ^ 0x832f7ed4) >>> 0,
      new Set(rotation.map(offer => offer.key)));
    const daily = [...painted, ...sampleShopOffers(pool, 12 - painted.length, (day ^ 0xb21ad496) >>> 0,
      new Set([...rotation, ...painted].map(offer => offer.key)))];
    const stock = new Map((inventory.testContainers || []).map(container => [container.id, container]));
    const drops = dropShop.flatMap(({ id, cost }) => {
      const entry = stock.get(id);
      if (!hasContainerHash(entry) || !inventory.containerLootAvailable?.includes(id)) return [];
      return [{ id, label: entry.label, paint: 0, cost, container: true, stock: nonnegative(entry.quantity) }];
    });
    const sections = [{ name: 'Item Shop', offers: [
      ...rotation.map(offer => ({ ...offer, featured: true, expires: (period * 2 + 2) * shopDay })),
      ...daily.map(offer => ({ ...offer, expires: (day + 1) * shopDay })),
    ] }, ...defaultTabs, ...configuredShopTabs(), ...(drops.length ? [{ name: 'Drops', offers: drops }] : [])];
    const offers = sections.flatMap((section, tab) => section.offers.map(offer => ({
      ...offer, tab, code: section.bundle ? 33554432 + tab * 8192 + offer.id : tab * 2097152 + offer.id * 32 + offer.paint,
      owned: !offer.container && (offer.items || [offer]).every(item => ownsShopItem(inventory, item))
    })));
    return {
      revision: nonnegative(inventory.shopRevision),
      credits: nonnegative(inventory.shopCredits),
      budget: Math.floor(funds.balance),
      personal: funds.personal,
      pack: creditPack,
      offers, tabs: sections.map(section => section.name), bundleTabs: sections.map(section => !!section.bundle), day,
    };
  }
  const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const originalNote = engine.setDayNote;
  let body = 0;
  // Existing purchases and drops use loot:<product>[:paint]. Keep that ownership key.
  const bodySlot={key:'body',index:0,list:'body',paint:true};
  const ownedKey=(slot,id,paint)=> (slot==='body'?'loot':slot)+':'+id+(paint?':'+paint:'');
  function receiptSlot(inventory, receipt) {
    if (!Number.isSafeInteger(receipt?.product) || receipt.product < 1) return null;
    if(inventory.owned[ownedKey('body',receipt.product,receipt.paint)] && locker.itemIn('body',receipt.product))return bodySlot;
    return locker.SLOTS.find(slot => {
      if (!Object.hasOwn(prices, slot.key)) return false;
      const owned = inventory.owned[slot.key + ':' + receipt.product + (receipt.paint ? ':' + receipt.paint : '')];
      if (owned !== true && !(Number.isSafeInteger(owned) && owned > 0)) return false;
      const item = locker.itemIn(slot.list, receipt.product);
      return item && (slot.key !== 'decal' || !item[2] || Number(item[2]) === (inventory.presets[inventory.active]?.items?.body?.id || body));
    }) || null;
  }
  engine.setDayNote = function inventoryNote(state, day, text) {
    if (day !== 'rlc-inventory/v1') return originalNote.apply(this, arguments);
    if (typeof text !== 'string' || text.length > 500) return fail('Invalid request.');
    let action;
    try { action = JSON.parse(text); } catch { return fail('Invalid request.'); }
    if (!action || typeof action !== 'object' || !engine.playerById(state, state.userPlayerId)) {
      return fail('No career player.');
    }
    if((action.type==='cheat'||action.type==='cheat-list')&&state.rlcCheats!==true)return fail('Unavailable');
    if (action.type === 'thumbnails') {
      if (typeof loadThumbnails === 'function' && Array.isArray(action.ids)) {
        const ids = [...new Set(action.ids.slice(0, 12))].filter(id =>
          Number.isSafeInteger(id) && id > 0 &&
          (locker.itemIn('body', id) || locker.SLOTS.some(slot => locker.itemIn(slot.list, id))));
        void loadThumbnails(ids);
      }
      return { ok: false, inventoryThumbnailsRequested: true };
    }
    if(action.type==='cheat-list'&&state.rlcCheats===true){
      const available=locker.items();
      return {ok:false,cheatItems:Object.keys(prices).flatMap(key=>(available[locker.SLOT_BY_KEY[key]?.list]||[]).map(([id,name])=>[key,id,name])),
        cheatTitles:nativeTournamentChoices().filter(t=>/^AutoTour_\d+_(?:SuperSonicLegend|GrandChampion)_[12]$/i.test(t.id)),cheatDrops:dropShop};
    }
    if (action.type === 'catalogue') {
      const slots = locker.items?.();
      return { ok: false, inventoryCatalogue: slots && { slots, order: locker.SLOTS, paints: locker.PAINTS } };
    }
    if (action.type !== 'open' && state.pendingMatch != null) {
      return fail('Finish the current match first.');
    }
    if(action.type==='cheat-toggle'){
      if(typeof action.enabled!=='boolean'||state.liveGame||state.rlcRanked?.active&&!state.rlcRanked.active.fixture?.played)
        return fail('Unavailable');
      state.rlcCheats=action.enabled;
      return {ok:true};
    }
    cleanCareerRequests(state);
    if(action.type==='open')engine.rlcWelcome(state);
    const inventory = record(state);
    clearTournamentTitles(inventory, tournamentAwards(state));
    const preset = inventory.presets[inventory.active];
    const slot = action.slot==='body' && ['equip','favorite','unequip','clear'].includes(action.type) ? bodySlot :
      Object.hasOwn(prices, action.slot) ? locker.SLOT_BY_KEY[action.slot] : null;
    const item = slot && Number.isSafeInteger(action.id) ? locker.itemIn(slot.list, action.id) : null;
    switch (action.type) {
      case 'open': {
        delete inventory.refreshGrants;
        const social = inventory.social ||= { requests: [], friends: [] };
        social.requests = social.requests.filter(entry => entry.id !== 'zen' || entry.status !== 'pending' || entry.revision > 0);
        const zen = social.friends.find(entry => entry.id === 'zen');
        if (zen && zen.rankedId == null) {
          const player = state.players?.find(entry => /^zen$/i.test(entry.name) && !entry.retired);
          if (player) zen.rankedId = player.id;
        }
        const containers = readSessionContainers();
        if (containers) {
          const prior = new Map((inventory.testContainers || []).map(entry => [entry.id, entry.quantity]));
          inventory.testContainers = containers.map(entry => ({
            ...entry, quantity: Number.isSafeInteger(prior.get(entry.id)) ? Math.max(0, prior.get(entry.id)) : 1,
          }));
        } else if (Array.isArray(inventory.testContainers)) {
          inventory.testContainers = inventory.testContainers.filter(entry =>
            !excludedContainer(entry.id, entry.label));
        }
        const pools = readContainerLoot();
        if (process.env.RLC_SESSION_TEST === '1') {
          const known = new Map((inventory.testContainers || []).map(entry => [entry.id, entry]));
          for (const { id, label } of dropShop) {
            if (pools.has(id) && !known.has(id)) known.set(id, { id, label, quantity: 0 });
          }
          inventory.testContainers = [...known.values()];
        }
        inventory.containerLootAvailable = [...pools.keys()];
        inventory.containerPreview = Object.fromEntries([...pools].map(([id, pool]) =>
          [id, [...new Map([...pool.values()].map(item => [item.quality, item.product]))]
            .sort(([a], [b]) => a - b)]));
        inventory.titles = choices(state).map(({ key, id, display, french, group, color: nativeColor, glow: nativeGlow }) => {
          const styleId = typeof id === 'string' ? id.replace(/^RLCS_20\d{2}_/, 'RLCS_2026_') : '';
          const [color, glow] = titleCatalog.styles[id] || titleCatalog.styles[styleId] || [];
          const nativeId = typeof id === 'string' && !/^rlc:(worlds|season):/.test(key) ? id : '';
          return { key, display, french, group, color: nativeColor || color, glow: nativeGlow || glow, nativeId };
        });
        inventory.body = body;
        inventory.prices = { ...prices, 'boost:32': price('boost', 32) };
        break;
      }
      case 'grant-seen': {
        inventory.grantNotices=(inventory.grantNotices||[]).filter(n=>n.number!==action.number||n.at!==action.at);
        break;
      }
      case 'cheat': {
        if(state.liveGame||state.rlcRanked?.active&&!state.rlcRanked.active.fixture?.played)return fail('Unavailable');
        const me=engine.playerById(state,state.userPlayerId);
        const club=engine.teamById(state,state.userTeamId);
        const n=action.amount, valid=(min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
        const add=(target,key,label)=>{
          if(!target||!valid(1,100000000)||!Number.isSafeInteger((target[key]??0)+n))return false;
          target[key]=(target[key]??0)+n;
          notify(inventory,'+'+n+' '+label);
          return true;
        };
        switch(action.kind){
          case 'credits':if(!add(inventory,'shopCredits','CR'))return fail('Invalid amount');break;
          case 'money':if(!add(state.wallet,'balance','$'))return fail('Invalid wallet');break;
          case 'budget':if(!add(club,'budget','$ · '+club?.name))return fail('Invalid club');break;
          case 'followers':if(!add(me,'followers','Y'))return fail('Invalid amount');break;
          case 'morale':case 'trust':
            if(!valid(0,100))return fail('0–100');
            if(action.kind==='trust')state.trust=n;else me.morale=n;
            break;
          case 'skill':{
            const index=action.index;
            if(!valid(0,100)||!Number.isInteger(index)||index<0||index>=8)return fail('Invalid skill');
            const attrs=me.rlcAttributes;
            const source=Array.isArray(attrs)?attrs:attrs?.values;
            const values=source?.length===8?[...source]:Array(8).fill(me.rating);
            values[index]=n;
            me.rlcAttributes={rating:me.rating,values,offsets:values.map(v=>v-me.rating)};
            break;
          }
          case 'rating':{
            if(!valid(40,99))return fail('40–99');
            const attrs=me.rlcAttributes;
            const delta=n-me.rating;
            if(Array.isArray(attrs))me.rlcAttributes=attrs.map(v=>Math.max(1,Math.min(99,v+delta)));
            else if(attrs?.values){
              attrs.values=attrs.values.map(v=>Math.max(1,Math.min(99,v+delta)));
              attrs.rating=n;attrs.offsets=attrs.values.map(v=>v-n);
            }
            me.rating=me.ratingExact=n;
            if(Number.isFinite(me.potential))me.potential=Math.max(me.potential,n);
            break;
          }
          case 'mmr':{
            if(!valid(0,4000)||![1,2,3].includes(action.mode))return fail('Invalid MMR');
            const rules=engine.setDayNote.rlcRankedSocial;
            if(!rules)return fail('Ranked unavailable');
            const data=state.rlcRanked??=rules.initialState();
            rules.upgrade(state);
            (data.players[me.id]??={})[action.mode]=n;
            break;
          }
          case 'title':{
            const selected=nativeTournamentChoices().find(t=>t.id===action.title&&/^AutoTour_\d+_(?:SuperSonicLegend|GrandChampion)_[12]$/i.test(t.id));
            if(!selected)return fail('Title unavailable');
            if(!tournamentAwards(state).has(selected.key)){
              (inventory.tournamentTitles??=[]).push(selected);
              notify(inventory,selected.display);
            }
            preset.title=selected.key;
            inventory.refreshGrants=true;
            break;
          }
          case 'item':{
            if(!item||!slot||!valid(1,99)||action.id<1)return fail('Invalid item');
            const key=action.slot+':'+action.id;
            inventory.owned[key]=Number(inventory.owned[key]||0)+n;
            purchaseReceipt(inventory,action.id,item[1]);
            break;
          }
          case 'drop':{
            const drop=shopDropById.get(action.id);
            if(!drop||!valid(1,99))return fail('Invalid drop');
            const boxes=inventory.testContainers??=[];
            let box=boxes.find(d=>d.id===drop.id);
            if(!box){box={id:drop.id,label:drop.label,quantity:0};boxes.push(box)}
            box.quantity+=n;
            notify(inventory,'+'+n+' '+drop.label);
            inventory.refreshGrants=true;
            break;
          }
          default:return fail('Unknown cheat');
        }
        break;
      }
      case 'friend-seen': {
        const pending = inventory.social?.requests?.find(entry => entry.id === action.id && entry.status === 'pending');
        if (pending) pending.nativeNotified = true;
        break;
      }
      case 'accept-friend':
      case 'decline-friend': {
        const social = inventory.social;
        const request = social?.requests?.find(entry => entry.id === action.id && entry.status === 'pending');
        if (!request) return fail('This request is no longer pending.');
        request.status = action.type === 'accept-friend' ? 'accepted' : 'declined';
        request.resolved = state.currentDate || null;
        if (request.status === 'accepted') linkCareerFriend(social,state,request.id,request.name);
        break;
      }
      case 'invite-recent': {
        const recent = state.rlcRanked?.recent?.find(entry => entry.id === action.id);
        if (!recent) return fail('This player is no longer in recent players.');
        const id = /^zen$/i.test(recent.name) ? 'zen' : recent.id;
        const social = inventory.social ||= { requests: [], friends: [] };
        const rules = engine.setDayNote.rlcRankedSocial;
        const date = state.currentDate || null;
        if (!social.friends.some(friend => friend.id === id)) {
          const prior = social.requests.find(entry => entry.id === id);
          if (prior?.direction === 'outgoing' && prior.date === date) return fail('A request was already sent today.');
          const accepted = prior?.status === 'pending' || !rules || Math.random() < rules.socialChance(state,recent.id,'friend');
          const record = { id, name:recent.name, rankedId:recent.id, status:accepted ? 'accepted' : 'declined',
            direction:'outgoing', date, resolved:date };
          if (prior) Object.assign(prior,record);
          else social.requests.push(record);
          rules?.socialNotice(social,'friend-sent',recent.name);
          if (!accepted) break;
          rules?.socialNotice(social,'friend-accepted',recent.name);
        }
        linkCareerFriend(social,state,id,recent.name);
        break;
      }
      case 'invite-party':
      case 'accept-party':
      case 'decline-party':
      case 'remove-party': {
        const social = inventory.social;
        const friend = social?.friends?.find(entry => (entry.rankedId ?? entry.id) === action.id);
        if (!friend || !Number.isSafeInteger(action.id)) return fail('This career friend is unavailable.');
        const party = social.party ??= [];
        const incoming = social.partyRequests ??= [];
        if (action.type === 'remove-party') {
          social.party = party.filter(id => id !== action.id);
          break;
        }
        if (action.type !== 'invite-party' && !incoming.includes(action.id)) return fail('The request is no longer pending.');
        if (action.type === 'decline-party') {
          social.partyRequests = incoming.filter(id => id !== action.id);
          break;
        }
        if (party.includes(action.id)) break;
        if (party.length >= 2) return fail('The party is full.');
        const rules = engine.setDayNote.rlcRankedSocial;
        const invites = social.partyInvites ??= {};
        if (action.type === 'invite-party' && !incoming.includes(action.id)) {
          const now = Date.now();
          if (now - (invites[action.id] || 0) < 120000) return fail('A party invitation was already sent recently.');
          invites[action.id] = now;
          if (rules && Math.random() >= rules.socialChance(state,action.id,'party-accept')) {
            rules.socialNotice(social,'party-declined',friend.name);
            break;
          }
        }
        party.push(action.id);
        social.partyRequests = incoming.filter(id => id !== action.id);
        rules?.socialNotice(social,'party-joined',friend.name);
        break;
      }
      case 'resend-zen-request': {
        const social = inventory.social ||= { requests: [], friends: [] };
        const previous = social.requests.find(entry => entry.id === 'zen');
        const rankedId = social.friends.find(entry => entry.id === 'zen')?.rankedId;
        if (rankedId != null) {
          if (social.party) social.party = social.party.filter(id => id !== rankedId);
          if (social.partyRequests) social.partyRequests = social.partyRequests.filter(id => id !== rankedId);
        }
        social.requests = social.requests.filter(entry => entry.id !== 'zen');
        social.friends = social.friends.filter(entry => entry.id !== 'zen');
        if (social.aiFriends) delete social.aiFriends.zen;
        social.requests.push({ id: 'zen', name: 'Zen', status: 'pending', date: state.currentDate || null,
          revision: nonnegative(previous?.revision) + 1 });
        break;
      }
      case 'open-container':
      case 'open-container-native':
      case 'open-purchased-drop': {
        const purchased = action.type === 'open-purchased-drop';
        const receipts = inventory.purchaseReceipts || [];
        const purchaseIndex = purchased ? receipts.findIndex(receipt =>
          receipt.number === action.number && receipt.product === action.id && !receipt.container && !receipt.paint) : -1;
        if (purchased && (purchaseIndex < 0 || !shopDropById.has(action.id)))
          return fail('This drop purchase receipt is no longer available.');
        if (process.env.RLC_SESSION_TEST !== '1' || !Number.isSafeInteger(action.id)) {
          return fail('This container is unavailable.');
        }
        const container = inventory.testContainers?.find(entry => entry.id === action.id);
        if (!container || container.quantity < 1 || excludedContainer(container.id, container.label)) {
          return fail('This container has already been opened.');
        }
        const pool = readContainerLoot().get(container.id);
        const drawn = pool?.size ? drawContainerReward(pool) : null;
        if (!drawn) return fail('The item list for this crate is unavailable.');
        const paints = Math.random() < 0.25 ? crateRewardPaints(drawn.product) : [];
        const paint = paints.length ? paints[Math.floor(Math.random() * paints.length)] : 0;
        const reward = paint ? { ...drawn, key: drawn.key + ':' + paint,
          label: drawn.label + ' (' + locker.PAINTS[paint] + ')', paint } : drawn;
        const owned = inventory.owned[reward.key];
        const copies = Number.isSafeInteger(owned) && owned > 0 ? owned : owned === true ? 1 : 0;
        container.quantity -= 1;
        inventory.owned[reward.key] = copies === 0 ? true : copies + 1;
        if (paint || !Object.hasOwn(prices, reward.key.split(':')[0])) {
          const extras = inventory.extraLoot ||= {};
          extras[reward.key] = reward.label;
        }
        inventory.lastContainerOpening = { id: container.id, container: container.label, ...reward };
        if (purchased) receipts.splice(purchaseIndex, 1);
        const receipt = purchaseReceipt(inventory, reward.product, reward.label, paint);
        if (action.type !== 'open-container') {
          receipt.container = container.id;
        }
        if (purchased) {
          receipts.pop();
          receipts.unshift(receipt);
        }
        break;
      }
      case 'session-case': {
        if (process.env.RLC_SESSION_TEST !== '1' || inventory.sessionCaseReward) {
          return fail('No test case available.');
        }
        const candidates = ['boost', 'wheels', 'trail'].flatMap(kind =>
          (locker.items?.()[locker.SLOT_BY_KEY[kind]?.list] || []).filter(row => Array.isArray(row) &&
            Number.isSafeInteger(row[0]) && row[0] > 0 && !inventory.owned[kind + ':' + row[0]]).map(row =>
            ({ key: kind + ':' + row[0], name: row[1] })));
        if (!candidates.length) return fail('No new test item.');
        const reward = candidates[Math.floor(Math.random() * candidates.length)];
        inventory.owned[reward.key] = true;
        inventory.sessionCaseReward = reward.name;
        purchaseReceipt(inventory,Number(reward.key.split(':')[1]),reward.name);
        break;
      }
      case 'buy': {
        if (!item) return fail('Item unavailable.');
        const key = slot.key + ':' + item[0];
        if (inventory.owned[key]) break;
        const cost = price(slot.key, item[0]);
        const funds = fundsOf(state);
        if (!funds || funds.balance < cost) return insufficientFunds(funds);
        debit(state, funds, cost, item[1]);
        inventory.owned[key] = true;
        purchaseReceipt(inventory, item[0], item[1]);
        break;
      }
      case 'shop-credits':
      case 'shop-buy': {
        const shop = shopSnapshot(state, inventory);
        if (!shop) return fail('Career shop unavailable.');
        if (action.revision !== shop.revision) {
          return fail('The shop changed. Choose the offer again.');
        }
        if (action.type === 'shop-credits') {
          const funds = fundsOf(state);
          if (!funds || funds.balance < creditPack.budgetCost) return insufficientFunds(funds);
          if (!Number.isSafeInteger(shop.credits + creditPack.amount)) {
            return fail('Credit limit reached.');
          }
          debit(state, funds, creditPack.budgetCost, 'Career shop credits');
          inventory.shopCredits = shop.credits + creditPack.amount;
          notify(inventory,'+'+creditPack.amount+' CR');
        } else {
          const offer = shop.offers.find(entry => entry.code === action.offer && entry.id === action.id &&
            entry.paint === action.paint && (entry.expires || 0) === action.expires && entry.cost === action.price &&
            (entry.contents || '') === (action.contents || ''));
          if (!offer || offer.owned) return fail('Offer unavailable.');
          const quantity = action.quantity ?? 1;
          if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > (offer.container ? maxDropPurchaseQuantity : 1))
            return fail('Invalid purchase quantity.');
          const total = offer.cost * quantity;
          if (shop.credits < total) return fail('Insufficient career credits.');
          if (offer.container) {
            const container = inventory.testContainers?.find(entry => entry.id === offer.id);
            if (!hasContainerHash(container) || !Number.isSafeInteger(container.quantity) || container.quantity < 0 ||
                container.quantity + quantity > 9999 || !readContainerLoot().get(offer.id)?.size)
              return fail('Drop unavailable or stock limit reached.');
            inventory.shopCredits = shop.credits - total;
            container.quantity += quantity;
            const batch = quantity > 1 ? nonnegative(inventory.lastPurchaseReceipt) + 1 : 0;
            for (let index = 0; index < quantity; index++) {
              const receipt = purchaseReceipt(inventory, offer.id, offer.label);
              if (batch) receipt.batch = batch;
            }
            inventory.shopRevision = shop.revision + 1;
            break;
          }
          inventory.shopCredits = shop.credits - offer.cost;
          const batch = offer.items ? nonnegative(inventory.lastPurchaseReceipt) + 1 : 0;
          for (const item of offer.items || [offer]) {
            if (ownsShopItem(inventory, item)) continue;
            inventory.owned[item.key] = true;
            if (item.slot === 'body' || item.paint) (inventory.extraLoot ||= {})[item.key] = item.label;
            const receipt = purchaseReceipt(inventory, item.id, item.label, item.paint);
            if (batch) receipt.batch = batch;
          }
        }
        inventory.shopRevision = shop.revision + 1;
        break;
      }
      case 'equip-receipt': {
        if (process.env.RLC_SESSION_TEST === '1' && process.env.APPDATA) {
          const directory = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode');
          body = locker.bodyOf(Number.parseInt(read(path.join(directory, 'my_body.txt')), 10));
        }
        const receipts = inventory.purchaseReceipts || [];
        const index = receipts.findIndex(receipt => receipt.number === action.number);
        const receipt = receipts[index];
        const destination = receiptSlot(inventory, receipt);
        if (!destination) return fail('This reward cannot be equipped on the career preset.',
          'Ce gain ne peut pas être équipé sur le preset de carrière.');
        preset.items[destination.key] = { id: receipt.product, paint: receipt.paint || 0 };
        receipts.splice(index, 1);
        break;
      }
      case 'ack-purchase': {
        if (!Number.isSafeInteger(action.number)) return fail('Invalid purchase receipt.');
        const receipts = inventory.purchaseReceipts || [];
        const index = receipts.findIndex(receipt => receipt.number === action.number);
        if (index >= 0) receipts.splice(index, 1);
        break;
      }
      case 'ack-purchase-batch': {
        if (!Number.isSafeInteger(action.batch) || action.batch < 1 ||
            !Number.isSafeInteger(action.number) || action.number < action.batch ||
            action.number - action.batch >= maxDropPurchaseQuantity ||
            typeof action.all !== 'boolean') return fail('Invalid purchase receipt.');
        inventory.purchaseReceipts = (inventory.purchaseReceipts || []).filter(receipt =>
          receipt.batch !== action.batch || (!action.all && receipt.number > action.number));
        break;
      }
      case 'unequip': {
        const equipped = slot && preset.items[slot.key];
        if (equipped && equipped.id === action.id && (equipped.paint || 0) === (action.paint || 0))
          delete preset.items[slot.key];
        break;
      }
      case 'equip': {
        const paint = action.paint ?? 0;
        if (!item || !Number.isInteger(paint) || paint < 0 || (paint && (!slot.paint || !locker.PAINTS[paint])) ||
            !inventory.owned[ownedKey(slot.key,item[0],paint)])
          return fail('Item not owned.');
        if (paint || action.paint === 0 || preset.items[slot.key]?.id !== item[0])
          preset.items[slot.key] = { id: item[0], paint };
        break;
      }
      case 'favorite': {
        const paint = action.paint || 0;
        const key = item && ownedKey(slot.key,item[0],paint);
        if (!item || !Number.isInteger(paint) || paint < 0 || !inventory.owned[key] || typeof action.enabled !== 'boolean') {
          return fail('Item not owned.');
        }
        const favorites = inventory.favorites ||= {};
        if (action.enabled) favorites[key] = true;
        else delete favorites[key];
        break;
      }
      case 'paint': {
        const equipped = slot && preset.items[slot.key];
        if (!slot?.paint || !equipped || equipped.id !== action.id ||
            !Number.isInteger(action.paint) || action.paint < 0 || action.paint >= locker.PAINTS.length) {
          return fail('This paint cannot be applied.');
        }
        equipped.paint = action.paint;
        break;
      }
      case 'clear':
        if (!slot) return fail('Unknown slot.');
        delete preset.items[slot.key];
        break;
      case 'preset':
        if (!Number.isInteger(action.index) || !inventory.presets[action.index]) return fail('Unknown preset.');
        inventory.active = action.index;
        break;
      case 'rename':
        if (typeof action.name !== 'string' || !action.name.trim()) return fail('Enter a preset name.');
        preset.name = action.name.trim().slice(0, 32);
        break;
      case 'colors':
        if (!['blue', 'orange'].includes(action.side) || !isColor(action.primary) || !isColor(action.secondary)) {
          return fail('Invalid colors.');
        }
        preset.colors[action.side] = { primary: action.primary, secondary: action.secondary };
        break;
      case 'custom-colors':
        if (typeof action.enabled !== 'boolean') return fail('Invalid setting.');
        preset.customColors = action.enabled;
        break;
      case 'reset-colors':
        if (!['blue', 'orange'].includes(action.side)) return fail('Unknown team color.');
        delete preset.colors[action.side];
        break;
      case 'title':
        if (action.key !== null && !choices(state).some(title => title.key === action.key)) {
          return fail('Title not unlocked.');
        }
        preset.title = action.key;
        break;
      default: return fail('Unknown action.');
    }
    if (process.env.RLC_SESSION_TEST === '1' && process.env.APPDATA) {
      try {
        const previewDirectory = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode');
        const activePreset = inventory.presets[inventory.active];
        const lockerFile = path.join(previewDirectory, 'locker.txt');
        const code = costume(lockerFile, activePreset, false);
        inventory.trainingLook = code || '';
        fs.writeFileSync(path.join(previewDirectory, 'overhaul-garage-preview.txt'), inventory.trainingLook + '\n', 'utf8');
      } catch {
        inventory.trainingLook = '';
      }
    }
    inventory.equippableReceipts = (inventory.purchaseReceipts || [])
      .filter(receipt => receiptSlot(inventory, receipt)).map(receipt => receipt.number);
    inventory.shop = shopSnapshot(state, inventory);
    return { ok: true };
  };
  engine.setDayNote.rlcInventory = true;

  function cleanCareerRequests(state) {
    const social=state?.rlcInventory?.social;
    if(!social || !state.rlcPro)return;
    const self=entry=>entry.rankedId===state.userPlayerId || entry.id===state.userPlayerId ||
      entry.name?.toLowerCase()===state.rlcPro.name.toLowerCase();
    const seen=new Set();
    social.friends=(social.friends||[]).filter(entry=>!self(entry));
    social.requests=(social.requests||[]).filter(entry=>{
      const key=entry.rankedId??entry.id;
      if(self(entry)||seen.has(key))return false;
      seen.add(key);
      return true;
    });
  }
  engine.setDayNote.cleanCareerRequests=cleanCareerRequests;
  function inviteCareerTeammates(state) {
    cleanCareerRequests(state);
    if (!state || !engine.isPlayerCareer?.(state) || state.freeAgency || state.sacked) return;
    const me = engine.playerById(state, state.userPlayerId);
    const club = engine.teamById(state, state.userTeamId);
    if (!me || !club || club.national || me.teamId !== club.id) return;
    const teammates = (state.players || []).filter(player => player.id !== me.id &&
      player.teamId === club.id && !player.retired && typeof player.name === 'string');
    if (!teammates.length) return;
    const social = record(state).social ??= { requests: [], friends: [] };
    for (const player of teammates) {
      const id = /^zen$/i.test(player.name) ? 'zen' : player.id;
      const matchesPlayer = entry => entry.id === id || entry.rankedId === player.id;
      if (social.friends.some(matchesPlayer) || social.requests.some(matchesPlayer)) continue;
      social.requests.push({ id, name:player.name, rankedId:player.id, status:'pending',
        date:state.currentDate || null, revision:(social.nextNotice || 0) + 1 });
      engine.setDayNote.rlcRankedSocial?.socialNotice(social,'friend-request',player.name);
    }
  }

  for (const key of ['generateLeague','migrateState','answerCareerOffer','advance','startNextSeason']) {
    const native = engine[key];
    if (typeof native !== 'function') continue;
    engine[key] = Object.assign(function (state, ...args) {
      const result = native.call(this,state,...args);
      inviteCareerTeammates(key === 'generateLeague' ? result : state);
      return result;
    }, native);
  }

  function linkCareerFriend(social,state,id,name) {
    const since = state.currentDate || null;
    const rankedId = social.requests.find(request => request.id === id && Number.isSafeInteger(request.rankedId))?.rankedId ??
      (id === 'zen' ? state.players?.find(player => /^zen$/i.test(player.name) && !player.retired)?.id : id);
    if (!social.friends.some(friend => friend.id === id)) social.friends.push({ id,name,since,...(rankedId != null ? { rankedId } : {}) });
    const links = (social.aiFriends ??= {})[id] ??= [];
    if (!links.some(friend => friend.id === state.userPlayerId)) {
      const owner = state.players?.find(player => player.id === state.userPlayerId);
      links.push({ id:state.userPlayerId, name:owner?.name || 'You', since });
    }
  }

  let lineup;
  let ticket;
  let prepared;
  const originalLineup = engine.sideLineup;
  engine.sideLineup = function inventoryLineup(state, fixture, ...args) {
    const ids = originalLineup.call(this, state, fixture, ...args);
    if (fixture && !fixture.played && Array.isArray(ids)) lineup = { state, fixture, playing: ids.includes(state.userPlayerId) };
    return ids;
  };

  const sslTitle=state=>{
    const inv=state?.rlcInventory;
    const key=inv?.presets?.[inv.active]?.title;
    if(!key)return;
    const item=seasonTitles(state).find(t=>t.key===key)||starters.find(t=>t.key===key);
    if(item?.group==='ranked'&&/SuperSonic_Legend$/i.test(item.id)&&item.display)
      return '@you\t'+item.id+'\t'+item.display;
  };
  engine.rlcSslTitle=sslTitle;
  const originalTitles = engine.matchTitleLines;
  engine.matchTitleLines = function inventoryTitleLines(state, ids, ...args) {
    const active=state.rlcRanked?.active;
    const queued=active?.fixture?.rlcRanked&&!active.fixture.played&&active.home?.some(p=>p.id===state.userPlayerId);
    const fixture = state.pendingMatch != null ? engine.fixtureById(state, state.pendingMatch) :
      queued ? active.fixture :
      lineup && lineup.state.rlcInventory === state.rlcInventory && lineup.state.userPlayerId === state.userPlayerId ? lineup.fixture : null;
    const mayPlay = lineup?.fixture === fixture ? lineup.playing : fixture && !fixture.spectating;
    clearTournamentTitles(state.rlcInventory, tournamentAwards(state));
    const preset = state.rlcInventory?.presets?.[state.rlcInventory.active];
    const playerPreset = engine.isPlayerCareer?.(state) && preset &&
      (preset.title || Object.keys(preset.items || {}).length || Object.keys(preset.colors || {}).length);
    ticket = (state.locker == null || playerPreset) && fixture && !fixture.played && !fixture.spectating && mayPlay && preset
      ? { fixture: fixture.id, preset } : null;
    prepared = null;
    const starter = ticket && [...seasonTitles(state), ...starters, ...tournamentCatalog(state)].find(title => title.key === preset.title);
    const title = ticket && earned(state).find(title => title.key === preset.title);
    const lines = originalTitles.call(this, title ? { ...state, locker: { title: title.key } } : state, ids, ...args);
    if(starter?.key.startsWith('rlc:season:'))
      return [...lines.filter(line=>!line.startsWith('@you\t')), '@you\t'+starter.id+'\t'+starter.display];
    const ssl=ticket&&sslTitle(state);
    if(ssl)return [...lines.filter(line=>!line.startsWith('@you\t')),ssl];
    if (title?.key.startsWith('rlc:worlds:')) {
      return [...lines.filter(line => !line.startsWith('@you\t')), '@you\t' + title.id + '\t' + title.display];
    }
    if (!starter || title) return lines;
    return [...lines.filter(line => !line.startsWith('@you\t')), '@you\t' + starter.id + '\t'];
  };

  const read = file => {
    try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
  };
  const rgb = hex => [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16));
  function costume(file, preset, inheritItemOverride = true) {
    const directory = path.dirname(file);
    body = locker.bodyOf(Number.parseInt(read(path.join(directory, 'my_body.txt')), 10));
    const remembered = read(path.join(directory, 'locker_restore.txt')).trim();
    const config = remembered ? '' : read(path.resolve(directory, '../../cfg/config.cfg'));
    const enabled = remembered ? remembered.split('\t')[0] === '1' : /^\s*cl_itemmod_enabled\s+"1"/m.test(config);
    const code = remembered ? remembered.split('\t')[1] : config.match(/^\s*cl_itemmod_code\s+"([^"]*)"/m)?.[1];
    const base = inheritItemOverride && enabled && code ? locker.decode(code) : null;
    const selection = locker.normalize({ on: true, presets: [preset], active: 0 });
    const car=preset.items?.body;
    const selectedBody=car && locker.itemIn('body',car.id) ? car : null;
    const itemsCode = locker.codeFor(selection, base, null, selectedBody?.id || body);
    const colors = Object.entries(preset.customColors === false ? {} : preset.colors || {}).filter(([side, value]) =>
      ['blue', 'orange'].includes(side) && isColor(value?.primary) && isColor(value?.secondary));
    if (!colors.length && !selectedBody) return itemsCode;
    const decoded = itemsCode ? locker.decode(itemsCode) : base;
    const deck = Object.fromEntries(['blue', 'orange'].map(side => [
      side, { items: {}, wheelTeam: 0, ...decoded?.[side] }
    ]));
    if(selectedBody)for(const team of Object.values(deck)){
      team.items={...team.items,0:{id:selectedBody.id,paint:selectedBody.paint||0}};
      const decal=team.items[1] && locker.itemIn('decal',team.items[1].id);
      if(decal?.[2] && Number(decal[2])!==selectedBody.id)delete team.items[1];
    }
    for (const [side, value] of colors) {
      deck[side].colors = { primary: rgb(value.primary), secondary: rgb(value.secondary) };
    }
    return locker.encode(deck);
  }

  const write = fs.writeFileSync;
  fs.writeFileSync = function inventoryWrite(file, contents, ...args) {
    if (ticket && typeof file === 'string' && typeof contents === 'string' &&
        /[\\/]data[\\/]rlcareermode[\\/]locker\.txt$/i.test(file)) {
      const current = ticket;
      ticket = null;
      try {
        const code = costume(file, current.preset);
        if (code || Object.keys(current.preset.items || {}).length) {
          const result = write.call(this, file, code + '\n', ...args);
          prepared = { ...current, file };
          return result;
        }
      } catch { /* Leave the Hub's native appearance in place. */ }
    }
    return write.call(this, file, contents, ...args);
  };

  const send = rcon.send;
  rcon.rlcPrepareLocker = async function prepareLocker(options) {
    if (!prepared) return false;
    const code = costume(prepared.file, prepared.preset);
    if (!code) return false;
    write.call(fs, prepared.file, code + '\n', 'utf8');
    return await rcon.send(['rcon_refresh_allowed', 'rlcareer_locker'], options) !== false;
  };
  rcon.send = function inventoryRcon(commands, ...args) {
    const arm = prepared && Array.isArray(commands) && commands.indexOf('rlcareer_arm ' + prepared.fixture);
    if (Number.isInteger(arm) && arm >= 0) {
      try {
        const code = costume(prepared.file, prepared.preset);
        write.call(fs, prepared.file, code + '\n', 'utf8');
        if (code && !commands.includes('rlcareer_locker')) {
          commands = [...commands.slice(0, arm), 'rlcareer_locker', ...commands.slice(arm)];
        }
      } catch { /* Match launch remains available with the native appearance. */ }
    }
    return send.call(this, commands, ...args);
  };
  return 'installed';
}

module.exports = { installInventoryEngine };

'use strict';

function installInventoryEngine(engine, locker, titles, rcon, fs, path, loadThumbnails, titleCatalog) {
  if (!engine?.setDayNote || !engine.matchTitleLines || !engine.sideLineup || !engine.teamById ||
      !locker?.encode || !titles?.choices || !rcon?.send) return 'waiting-engine';
  if (engine.setDayNote.rlcInventory) return 'already-installed';

  const prices = { decal: 350, wheels: 450, boost: 500, antenna: 100, topper: 180,
    finish: 140, accent: 140, engine: 180, trail: 250, goal: 750, anthem: 200 };
  const price = (slot, id) => slot === 'boost' && id === 32 ? 2400 : prices[slot];
  const record = state => state.rlcInventory ||= {
    owned: {}, active: 0,
    presets: Array.from({ length: 3 }, (_, i) => ({ name: 'Preset ' + (i + 1), items: {}, colors: {}, title: null }))
  };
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
    const pool = new Map();
    const catalogue = locker.items?.() || {};
    for (const [slot, quality, ids] of groups) {
      const byId = new Map((catalogue[slot] || []).map(([id, name]) => [id, name]));
      for (const product of ids) {
        const label = byId.get(product);
        if (!label || pool.has(product)) return null;
        pool.set(product, { key: (slot === 'body' ? 'loot' : slot) + ':' + product, product, quality, label });
      }
    }
    return pool;
  }
  function readContainerLoot() {
    const pools = new Map();
    if (process.env.RLC_SESSION_TEST !== '1' || !process.env.APPDATA) return pools;
    try {
      const file = path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'data', 'rlcareermode',
        'overhaul-case-loot.tsv');
      const input = fs.readFileSync(file, 'utf8');
      if (input.length > 2_000_000) return pools;
      const slots = new Map(locker.SLOTS.map(slot => [slot.index, slot.key]));
      for (const line of input.split(/\r?\n/)) {
        const [rawCase, rawProduct, rawQuality, rawSlot, label, extra] = line.split('\t');
        if (extra !== undefined || !/^\d{1,8}$/.test(rawCase) || !/^\d{1,8}$/.test(rawProduct) ||
            !/^[0-9]$/.test(rawQuality) || !/^\d{1,2}$/.test(rawSlot) || !label || label.length > 240) continue;
        const [id, product, quality, slot] = [rawCase, rawProduct, rawQuality, rawSlot].map(Number);
        if (id <= 0 || product <= 0 || id === product || slot === 11) continue;
        if (!pools.has(id)) pools.set(id, new Map());
        pools.get(id).set(product, { key: (slots.get(slot) || 'loot') + ':' + product, product, quality, label });
      }
    } catch { /* The offline session may have no native drop table. */ }
    if (!pools.has(3049)) {
      const fallback = goldenEgg18Pool();
      if (fallback) pools.set(3049, fallback);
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
    ...starters, ...earned(state).filter(title => !tournamentTitle(title.id) || title.kind !== 'catalog')
      .map(title => ({ ...title, group: 'earned' })), ...tournamentCatalog(state)
  ].map(title => [title.key, title])).values()];
  const clubOf = state => engine.isPlayerCareer?.(state) ? null : engine.teamById(state, state.userTeamId);
  const fail = (en, fr) => ({ ok: false, error: en, inventoryFrench: fr });
  const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const originalNote = engine.setDayNote;
  let body = 0;
  function receiptSlot(inventory, receipt) {
    if (!Number.isSafeInteger(receipt?.product) || receipt.product < 1) return null;
    return locker.SLOTS.find(slot => {
      if (!Object.hasOwn(prices, slot.key)) return false;
      const owned = inventory.owned[slot.key + ':' + receipt.product];
      if (owned !== true && !(Number.isSafeInteger(owned) && owned > 0)) return false;
      const item = locker.itemIn(slot.list, receipt.product);
      return item && (slot.key !== 'decal' || !item[2] || Number(item[2]) === body);
    }) || null;
  }
  engine.setDayNote = function inventoryNote(state, day, text) {
    if (day !== 'rlc-inventory/v1') return originalNote.apply(this, arguments);
    if (typeof text !== 'string' || text.length > 500) return fail('Invalid request.', 'Action non valide.');
    let action;
    try { action = JSON.parse(text); } catch { return fail('Invalid request.', 'Action non valide.'); }
    if (!action || typeof action !== 'object' || !engine.playerById(state, state.userPlayerId)) {
      return fail('No career player.', 'Aucun joueur de carrière.');
    }
    if (action.type === 'thumbnails') {
      if (typeof loadThumbnails === 'function' && Array.isArray(action.ids)) {
        const ids = [...new Set(action.ids.slice(0, 12))].filter(id =>
          Number.isSafeInteger(id) && id > 0 && locker.SLOTS.some(slot => locker.itemIn(slot.list, id)));
        void loadThumbnails(ids);
      }
      return { ok: false, inventoryThumbnailsRequested: true };
    }
    if (action.type === 'catalogue') {
      const slots = locker.items?.();
      return { ok: false, inventoryCatalogue: slots && { slots, order: locker.SLOTS, paints: locker.PAINTS } };
    }
    if (action.type !== 'open' && state.pendingMatch != null) {
      return fail('Finish the current match first.', 'Termine le match en cours.');
    }
    const inventory = record(state);
    clearTournamentTitles(inventory, tournamentAwards(state));
    const preset = inventory.presets[inventory.active];
    const slot = Object.hasOwn(prices, action.slot) ? locker.SLOT_BY_KEY[action.slot] : null;
    const item = slot && Number.isSafeInteger(action.id) ? locker.itemIn(slot.list, action.id) : null;
    switch (action.type) {
      case 'open': {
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
        inventory.containerLootAvailable = [...pools.keys()];
        inventory.containerPreview = Object.fromEntries([...pools].map(([id, pool]) =>
          [id, [...new Map([...pool.values()].map(item => [item.quality, item.product]))]
            .sort(([a], [b]) => a - b)]));
        inventory.titles = choices(state).map(({ key, id, display, french, group, color: nativeColor, glow: nativeGlow }) => {
          const styleId = typeof id === 'string' ? id.replace(/^RLCS_20\d{2}_/, 'RLCS_2026_') : '';
          const [color, glow] = titleCatalog.styles[id] || titleCatalog.styles[styleId] || [];
          const nativeId = typeof id === 'string' && !String(key).startsWith('rlc:worlds:') ? id : '';
          return { key, display, french, group, color: nativeColor || color, glow: nativeGlow || glow, nativeId };
        });
        inventory.body = body;
        inventory.prices = { ...prices, 'boost:32': price('boost', 32) };
        break;
      }
      case 'open-container':
      case 'open-container-native': {
        if (process.env.RLC_SESSION_TEST !== '1' || !Number.isSafeInteger(action.id)) {
          return fail('This container is unavailable.', 'Cette caisse est indisponible.');
        }
        const container = inventory.testContainers?.find(entry => entry.id === action.id);
        if (!container || container.quantity < 1 || excludedContainer(container.id, container.label)) {
          return fail('This container has already been opened.', 'Cette caisse a déjà été ouverte.');
        }
        const pool = readContainerLoot().get(container.id);
        const reward = pool?.size ? drawContainerReward(pool) : null;
        if (!reward) return fail('The item list for this crate is unavailable.', 'La liste des objets de cette caisse est indisponible.');
        const owned = inventory.owned[reward.key];
        const copies = Number.isSafeInteger(owned) && owned > 0 ? owned : owned === true ? 1 : 0;
        container.quantity -= 1;
        inventory.owned[reward.key] = copies === 0 ? true : copies + 1;
        if (!Object.hasOwn(prices, reward.key.split(':')[0])) {
          const extras = inventory.extraLoot ||= {};
          extras[reward.key] = reward.label;
        }
        inventory.lastContainerOpening = { id: container.id, container: container.label, ...reward };
        const receipts = inventory.purchaseReceipts ||= [];
        inventory.lastPurchaseReceipt = (Number.isSafeInteger(inventory.lastPurchaseReceipt) ? inventory.lastPurchaseReceipt : 0) + 1;
        receipts.push({ number: inventory.lastPurchaseReceipt, product: reward.product, label: reward.label });
        if (action.type === 'open-container-native') {
          receipts.at(-1).container = container.id;
        }
        break;
      }
      case 'session-case': {
        if (process.env.RLC_SESSION_TEST !== '1' || inventory.sessionCaseReward) {
          return fail('No test case available.', 'Aucune caisse de test disponible.');
        }
        const candidates = ['boost', 'wheels', 'trail'].flatMap(kind =>
          (locker.items?.()[locker.SLOT_BY_KEY[kind]?.list] || []).filter(row => Array.isArray(row) &&
            Number.isSafeInteger(row[0]) && row[0] > 0 && !inventory.owned[kind + ':' + row[0]]).map(row =>
            ({ key: kind + ':' + row[0], name: row[1] })));
        if (!candidates.length) return fail('No new test item.', 'Aucun nouvel objet de test.');
        const reward = candidates[Math.floor(Math.random() * candidates.length)];
        inventory.owned[reward.key] = true;
        inventory.sessionCaseReward = reward.name;
        break;
      }
      case 'buy': {
        if (!item) return fail('Item unavailable.', 'Objet indisponible.');
        const key = slot.key + ':' + item[0];
        if (inventory.owned[key]) break;
        const cost = price(slot.key, item[0]);
        const club = clubOf(state);
        if (!club) return fail('Club purchases are only available in manager careers.', 'Les achats du club sont réservés aux carrières manager.');
        if (!Number.isFinite(club.budget) || club.budget < cost) return fail('Insufficient club budget.', 'Budget du club insuffisant.');
        club.budget -= cost;
        if (!Array.isArray(state.ledger)) state.ledger = [];
        state.ledger.push({ date: state.currentDate, kind: 'cosmetic', amount: -cost, note: item[1] });
        if (state.ledger.length > 600) state.ledger.splice(0, state.ledger.length - 600);
        inventory.owned[key] = true;
        const receipts = inventory.purchaseReceipts ||= [];
        const previousReceipt = Number.isSafeInteger(inventory.lastPurchaseReceipt) ? inventory.lastPurchaseReceipt : 0;
        inventory.lastPurchaseReceipt = previousReceipt + 1;
        receipts.push({ number: inventory.lastPurchaseReceipt, product: item[0], label: item[1] });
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
        if (preset.items[destination.key]?.id !== receipt.product) {
          preset.items[destination.key] = { id: receipt.product, paint: 0 };
        }
        receipts.splice(index, 1);
        break;
      }
      case 'ack-purchase': {
        if (!Number.isSafeInteger(action.number)) return fail('Invalid purchase receipt.', 'Reçu invalide.');
        const receipts = inventory.purchaseReceipts || [];
        const index = receipts.findIndex(receipt => receipt.number === action.number);
        if (index >= 0) receipts.splice(index, 1);
        break;
      }
      case 'equip':
        if (!item || !inventory.owned[slot.key + ':' + item[0]]) return fail('Item not owned.', 'Objet non possédé.');
        if (preset.items[slot.key]?.id !== item[0]) preset.items[slot.key] = { id: item[0], paint: 0 };
        break;
      case 'favorite': {
        if (!item || !inventory.owned[slot.key + ':' + item[0]] || typeof action.enabled !== 'boolean') {
          return fail('Item not owned.', 'Objet non possédé.');
        }
        const favorites = inventory.favorites ||= {};
        const key = slot.key + ':' + item[0];
        if (action.enabled) favorites[key] = true;
        else delete favorites[key];
        break;
      }
      case 'paint': {
        const equipped = slot && preset.items[slot.key];
        if (!slot?.paint || !equipped || equipped.id !== action.id ||
            !Number.isInteger(action.paint) || action.paint < 0 || action.paint >= locker.PAINTS.length) {
          return fail('This paint cannot be applied.', 'Cette peinture ne peut pas être appliquée.');
        }
        equipped.paint = action.paint;
        break;
      }
      case 'clear':
        if (!slot) return fail('Unknown slot.', 'Emplacement inconnu.');
        delete preset.items[slot.key];
        break;
      case 'preset':
        if (!Number.isInteger(action.index) || !inventory.presets[action.index]) return fail('Unknown preset.', 'Preset inconnu.');
        inventory.active = action.index;
        break;
      case 'rename':
        if (typeof action.name !== 'string' || !action.name.trim()) return fail('Enter a preset name.', 'Saisis un nom.');
        preset.name = action.name.trim().slice(0, 32);
        break;
      case 'colors':
        if (!['blue', 'orange'].includes(action.side) || !isColor(action.primary) || !isColor(action.secondary)) {
          return fail('Invalid colors.', 'Couleurs non valides.');
        }
        preset.colors[action.side] = { primary: action.primary, secondary: action.secondary };
        break;
      case 'custom-colors':
        if (typeof action.enabled !== 'boolean') return fail('Invalid setting.', 'Réglage non valide.');
        preset.customColors = action.enabled;
        break;
      case 'reset-colors':
        if (!['blue', 'orange'].includes(action.side)) return fail('Unknown team color.', 'Équipe inconnue.');
        delete preset.colors[action.side];
        break;
      case 'title':
        if (action.key !== null && !choices(state).some(title => title.key === action.key)) {
          return fail('Title not unlocked.', 'Titre non débloqué.');
        }
        preset.title = action.key;
        break;
      default: return fail('Unknown action.', 'Action inconnue.');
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
    return { ok: true };
  };
  engine.setDayNote.rlcInventory = true;

  let lineup;
  let ticket;
  let prepared;
  const originalLineup = engine.sideLineup;
  engine.sideLineup = function inventoryLineup(state, fixture, ...args) {
    const ids = originalLineup.call(this, state, fixture, ...args);
    if (fixture && !fixture.played && Array.isArray(ids)) lineup = { state, fixture, playing: ids.includes(state.userPlayerId) };
    return ids;
  };

  const originalTitles = engine.matchTitleLines;
  engine.matchTitleLines = function inventoryTitleLines(state, ids, ...args) {
    const fixture = state.pendingMatch != null ? engine.fixtureById(state, state.pendingMatch) :
      lineup && lineup.state.rlcInventory === state.rlcInventory && lineup.state.userPlayerId === state.userPlayerId ? lineup.fixture : null;
    const mayPlay = lineup?.fixture === fixture ? lineup.playing : fixture && !fixture.spectating;
    clearTournamentTitles(state.rlcInventory, tournamentAwards(state));
    const preset = state.rlcInventory?.presets?.[state.rlcInventory.active];
    ticket = state.locker == null && fixture && !fixture.played && !fixture.spectating && mayPlay && preset
      ? { fixture: fixture.id, preset } : null;
    prepared = null;
    const starter = ticket && [...starters, ...tournamentCatalog(state)].find(title => title.key === preset.title);
    const title = ticket && earned(state).find(title => title.key === preset.title);
    const lines = originalTitles.call(this, title ? { ...state, locker: { title: title.key } } : state, ids, ...args);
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
    const itemsCode = locker.codeFor(selection, base, null, body);
    const colors = Object.entries(preset.customColors === false ? {} : preset.colors || {}).filter(([side, value]) =>
      ['blue', 'orange'].includes(side) && isColor(value?.primary) && isColor(value?.secondary));
    if (!colors.length) return itemsCode;
    const decoded = itemsCode ? locker.decode(itemsCode) : base;
    const deck = Object.fromEntries(['blue', 'orange'].map(side => [
      side, { items: {}, wheelTeam: 0, ...decoded?.[side] }
    ]));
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

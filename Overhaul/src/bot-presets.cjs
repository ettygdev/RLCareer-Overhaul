'use strict';

function installBotPresets(presets) {
  const catalogue = presets?.players?.();
  if (!catalogue || !Array.isArray(presets.FIELDS) || typeof presets.sideOf !== 'function') return;
  const pool = Object.values(catalogue).flatMap(entry => entry.presets || [])
    .filter(preset => preset.blue?.carId && preset.orange?.carId);
  if (!pool.length) return;
  const known = new Map(Object.values(catalogue).filter(entry => entry.name && entry.presets?.length)
    .map(entry => [presets.keyOf(entry.name),entry.presets[0]]));
  const assigned = new Map();
  const fillInNames = new Set();
  const personal = name => presets.newest(name) || known.get(presets.keyOf(name));
  const presetFor = (name, randomOnly = false) => {
    const key = presets.keyOf(name);
    if (!randomOnly) {
      const preset = personal(name);
      if (preset) return preset;
    }
    if (!assigned.has(key)) assigned.set(key,pool[Math.floor(Math.random() * pool.length)]);
    return assigned.get(key);
  };
  // Products verified against the Hub goal slot.
  const explosions = [5287,2817,3953,2700,2044,1904,1905,1908,2355,3763,3071,3453,1907];
  const dress = (spec, roster = [], ranked = false) => {
    const used = new Set();
    function diversify(car) {
      const current = car.livery?.goalExplosionId;
      if (!ranked || (current && current !== 12015)) return car;
      const hash = [...presets.keyOf(car.name)].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);
      let i = hash % explosions.length;
      while (used.size < explosions.length && used.has(explosions[i])) i=(i+1)%explosions.length;
      used.add(explosions[i]);
      changed=true;
      return {...car,livery:{...car.livery,goalExplosionId:explosions[i],goalExplosionPaintId:0}};
    }
    for (const player of roster)
      if (player.profile && ['coach','creator','generated'].includes(player.role))
        fillInNames.add(presets.keyOf(player.name));
    let changed = false;
    const cars = spec.cars?.map(car => {
      if (!car?.name || car.type === 'human' || car.type === 'psyonix' ||
          (!car.botToml && car.type !== 'rlbot')) return car;
      const randomOnly = fillInNames.has(presets.keyOf(car.name));
      if (!randomOnly && car.livery?.preset && personal(car.name)) return diversify(car);
      const livery = { ...car.livery };
      const preset = presetFor(car.name,randomOnly);
      const side = presets.sideOf(preset,car.team);
      if (!side?.carId) return diversify(car);
      for (const field of presets.FIELDS) {
        delete livery[field];
        if (Number.isSafeInteger(side[field])) livery[field] = side[field];
      }
      livery.decalId ??= 0;
      livery.preset = preset.id;
      changed = true;
      return diversify({ ...car,livery });
    });
    return changed ? { ...spec,cars } : spec;
  };
  dress.partyProducts = name => {
    const side = presets.sideOf(presetFor(name,fillInNames.has(presets.keyOf(name))),0);
    if (!side?.carId) return [];
    return ['car','decal','wheels','boost','trails','goalExplosion']
      .filter(field => Number.isSafeInteger(side[field + 'Id']) && side[field + 'Id'] > 0)
      .map(field => [side[field + 'Id'],side[(field === 'car' ? 'body' : field) + 'PaintId'] || 0]);
  };
  dress.partyFinishes = name => {
    const side = presets.sideOf(presetFor(name,fillInNames.has(presets.keyOf(name))),0);
    return [side?.paintFinishId || 0,side?.customFinishId || 0];
  };
  dress.rankedWrapper = script => [
    'import runpy, sys, os',
    'entry = '+JSON.stringify(script),
    'sys.path.insert(0, os.path.dirname(entry))',
    'try:',
    '    import pro_liveries',
    '    original = pro_liveries.dress',
    '    def ranked_dress(spec):',
    '        choices = [(car, (car.get("livery") or {}).get("goalExplosionId"), (car.get("livery") or {}).get("goalExplosionPaintId",0)) for car in spec.get("cars", []) if car.get("type","rlbot") == "rlbot"]',
    '        try:',
    '            return original(spec)',
    '        finally:',
    '            for car, goal, paint in choices:',
    '                if goal and car.get("livery") is not None:',
    '                    car["livery"].update(goalExplosionId=goal, goalExplosionPaintId=paint)',
    '    pro_liveries.dress = ranked_dress',
    'except (ImportError, AttributeError):',
    '    pass',
    'sys.argv[0] = entry',
    'runpy.run_path(entry, run_name="__main__")'
  ].join('\n');
  return dress;
}

module.exports = { installBotPresets };

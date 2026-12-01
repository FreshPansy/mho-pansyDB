/* Independent search and comparison engine. Also runs in an offline Blob worker. */
function createSimEngine(data) {
  const N = data.skills.length;
  const elements = ['火', '水', '雷', '氷', '龍'];
  const reverseId = data.skills.find(s => s.name === '逆境').id;
  const cap = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function candidates(options) {
    const excluded = new Set(options.excluded || []);
    return Array.from({ length: 5 }, (_, slot) => data.armors.filter(a => a.slot === slot && !excluded.has(a.group) && a.min <= options.rarity && (!options.fixed?.[slot] || options.fixed[slot] === a.id)).map(a => {
      const rarity = Math.min(options.rarity, a.cap);
      const snapshot = a.snapshots.filter(s => s.rarity <= rarity).at(-1);
      const defense = a.defense.find(r => r[0] === rarity)?.[1];
      if (!snapshot || defense === null || defense === undefined) return null;
      return { id: a.id, slot, group: a.group, rarity, defense, skills: snapshot.skills };
    }).filter(Boolean));
  }

  function aggregate(items) {
    const levels = new Int16Array(N), counts = new Int8Array(data.sets.length), activeSets = [];
    let defense = 0;
    for (const a of items) {
      defense += a.defense; counts[a.group]++;
      for (const [id, lv] of a.skills) levels[id] += lv;
    }
    data.sets.forEach((set, g) => set.bonuses.forEach(b => {
      if (counts[g] >= b.count) { activeSets.push({ group: g, name: b.name, count: b.count }); for (const [id, lv] of b.skills) levels[id] += lv; }
    }));
    return { levels: Array.from(levels, (lv, id) => Math.min(lv, data.skills[id].max)), defense, activeSets };
  }

  function model(context) {
    const lut = data.skills.map(s => {
      const e = s.effect;
      return Array.from({ length: s.max + 1 }, (_, lv) => {
        const result = [0, 0, 0, 0, 0, 0]; // shared %, elemental %, affinity %, flat element, elemental crit %, log multiplier
        if (!lv || context.ignoreSkillBonuses) return result;
        if (s.id === reverseId) { result[5] = Math.log(1.1) * cap(context.stacks || 0, 0, 2); return result; }
        if (!e || e.types && !e.types.includes(String(context.weaponType))) return result;
        if (e.element && e.element !== elements[context.element]) return result;
        // Flat elemental bonuses are passive; attack-specific damage uses the selected attack.
        result[3] = context.element >= 0 ? e.flat?.[lv - 1] || 0 : 0;
        if (e.attacks && !e.attacks.includes(context.attack)) return result;
        if (e.variant && !context.variant) return result;
        const rate = e.passive ? 1 : cap(Number(context.rates?.[s.id] ?? 0), 0, 100) / 100;
        const v = (e.kind === 'element' && context.variant ? e.variantValues[lv - 1] : e.values[lv - 1]) * rate;
        const component = { shared: 0, element: 1, affinity: 2, criticalElement: 4 }[e.kind];
        result[component] = v;
        return result;
      });
    });
    const value = totals => {
      const affinity = cap(context.affinity + totals[2], -100, 100) / 100;
      const physicalCrit = 1 + affinity * (affinity < 0 ? .25 : .25 + (context.physicalCritBonus || 0) / 100);
      const elementCrit = 1 + affinity * (affinity < 0 ? .25 : .25 + ((context.elementCritBonus || 0) + totals[4]) / 100);
      const factor = .4 * (context.specialization ?? 1) * Math.exp(totals[5]);
      const physical = context.physical * (1 + (totals[0] + (context.physicalBonus || 0)) / 100) * physicalCrit * context.physicalHz / 100 * context.physicalMotion / 100 * factor;
      const elemental = context.element < 0 ? 0 : (context.elemental + totals[3]) * (1 + (totals[0] + totals[1] + (context.elementBonus || 0)) / 100) * elementCrit * context.elementHz / 100 * context.elementMotion / 100 * factor;
      return { score: physical + elemental, physical, elemental, affinity: affinity * 100, totals: Array.from(totals) };
    };
    const evaluate = levels => {
      const totals = new Float64Array(6);
      for (let id = 0; id < N; id++) {
        const r = lut[id][cap(levels[id] || 0, 0, data.skills[id].max)];
        for (let j = 0; j < 6; j++) totals[j] += r[j];
      }
      return value(totals);
    };
    return { lut, value, evaluate };
  }

  async function search(options, onProgress = () => {}) {
    const started = Date.now(), lists = candidates(options), required = options.required || [];
    const limit = cap(options.limit || 100, 1, 500), mode = options.sort || 'score';
    const calc = model(options.context), { lut } = calc;
    if (lists.some(list => !list.length)) return { results: [], elapsed: 0, visited: 0, total: 0, complete: true };
    // Search restrictive parts first. The result still keeps the canonical five part positions.
    const ordered = lists.map((list, slot) => ({ list, slot })).sort((a, b) => a.list.length - b.list.length);
    const total = lists.reduce((n, list) => n * list.length, 1);
    for (const { list } of ordered) list.sort((a, b) => {
      const aa = aggregate([a]), bb = aggregate([b]);
      const req = x => required.reduce((n, [id, lv]) => n + Math.min(x.levels[id], lv), 0);
      return req(bb) - req(aa) || (mode === 'defense' ? b.defense - a.defense : calc.evaluate(bb.levels).score - calc.evaluate(aa.levels).score) || b.defense - a.defense;
    });
    const relevant = data.skills.filter(s => required.some(r => r[0] === s.id) || lut[s.id].some(a => a.some(v => v !== 0))).map(s => s.id);
    const suffix = Array.from({ length: 6 }, () => new Int16Array(N));
    const groupSuffix = Array.from({ length: 6 }, () => new Int8Array(data.sets.length));
    const defenseSuffix = new Int32Array(6);
    for (let d = 4; d >= 0; d--) {
      suffix[d].set(suffix[d + 1]); groupSuffix[d].set(groupSuffix[d + 1]);
      defenseSuffix[d] = defenseSuffix[d + 1] + Math.max(...ordered[d].list.map(a => a.defense));
      const mx = new Int16Array(N), groups = new Set();
      for (const a of ordered[d].list) { groups.add(a.group); for (const [id, lv] of a.skills) mx[id] = Math.max(mx[id], lv); }
      for (let id = 0; id < N; id++) suffix[d][id] += mx[id];
      for (const g of groups) groupSuffix[d][g]++;
    }
    const levels = new Int16Array(N), counts = new Int8Array(data.sets.length), totals = new Float64Array(6), chosen = new Array(5);
    let defense = 0, visited = 0, nodes = 0, lastYield = Date.now();
    const heap = [];
    const compare = (a, b) => {
      const delta = Math.abs(a.score - b.score) < 1e-8 ? 0 : a.score - b.score;
      return mode === 'defense' ? a.defense - b.defense || delta : delta || a.defense - b.defense;
    };
    const push = row => {
      if (heap.length < limit) {
        heap.push(row); let i = heap.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (compare(heap[i], heap[p]) >= 0) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; }
      } else {
        if (compare(row, heap[0]) <= 0) return;
        heap[0] = row; let i = 0;
        while (true) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && compare(heap[c + 1], heap[c]) < 0) c++; if (compare(heap[c], heap[i]) >= 0) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; }
      }
    };
    function change(id, amount) {
      const max = data.skills[id].max, before = lut[id][Math.min(levels[id], max)];
      levels[id] += amount;
      const after = lut[id][Math.min(levels[id], max)];
      for (let j = 0; j < 6; j++) totals[j] += after[j] - before[j];
    }
    function possible(d) {
      const upper = new Int16Array(levels);
      for (const id of relevant) upper[id] += suffix[d][id];
      for (let g = 0; g < counts.length; g++) {
        for (const b of data.sets[g].bonuses) {
          if (counts[g] < b.count && counts[g] + groupSuffix[d][g] >= b.count) for (const [id, lv] of b.skills) upper[id] += lv;
        }
      }
      for (const [id, lv] of required) if (upper[id] < lv) return false;
      if (heap.length === limit && d >= 2) {
        const upperScore = calc.evaluate(upper).score, upperDefense = defense + defenseSuffix[d];
        if (compare({ score: upperScore + 1e-7, defense: upperDefense }, heap[0]) < 0) return false;
      }
      return true;
    }
    async function visit(d) {
      if (!possible(d)) return;
      const baseTotals = new Float64Array(totals);
      for (const a of ordered[d].list) {
        nodes++; chosen[a.slot] = a; defense += a.defense; counts[a.group]++;
        for (const [id, lv] of a.skills) change(id, lv);
        const activated = data.sets[a.group].bonuses.filter(b => counts[a.group] === b.count);
        for (const b of activated) for (const [id, lv] of b.skills) change(id, lv);
        if (d === 4) {
          visited++;
          if (required.every(([id, lv]) => levels[id] >= lv)) {
            const v = calc.value(totals);
            if (heap.length < limit || compare({ ...v, defense }, heap[0]) > 0) push({ score: v.score, defense, items: chosen.map(x => ({ id: x.id, rarity: x.rarity })) });
          }
        } else await visit(d + 1);
        for (const b of activated) for (const [id, lv] of b.skills) change(id, -lv);
        for (const [id, lv] of a.skills) change(id, -lv);
        counts[a.group]--; defense -= a.defense;
        totals.set(baseTotals);
        if ((nodes & 4095) === 0 && Date.now() - lastYield > 100) {
          onProgress({ visited, nodes, elapsed: Date.now() - started, found: heap.length });
          await new Promise(resolve => setTimeout(resolve, 0)); lastYield = Date.now();
        }
      }
    }
    await visit(0);
    const lookup = new Map(lists.flat().map(a => [a.id, a]));
    const results = heap.sort((a, b) => -compare(a, b)).map(r => {
      const all = aggregate(r.items.map(i => lookup.get(i.id)));
      return { ...r, ...all, ...calc.evaluate(all.levels) };
    });
    return { results, total, visited, nodes, elapsed: Date.now() - started, complete: true };
  }
  return { candidates, aggregate, model, search };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { createSimEngine };

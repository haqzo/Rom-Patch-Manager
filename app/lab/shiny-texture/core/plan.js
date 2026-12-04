/*
 * Turns what the user picked into a list of ROM writes, and reads back what a ROM
 * currently contains. Pure logic: no DOM.
 *
 * A "change" is one complete visual feature (a Surf model, a whole Fly bundle, one
 * battle scene in some battle types, …). Its writes always travel together.
 */
import * as rom from './rom.js';
import { inspectPlatforms, MEMBERS, modelFile, PLATFORM_PATH, platformWrites, verifiedSource } from './platforms.js';

// Exact original member fingerprints from verified English Black (4F6E5580)
// and White (B552501C), identical for these 25 members. Byte matching only;
// unknown members remain custom rather than assuming all languages match.
const STOCK_BATTLE = {
  "34": "51576:1A815020",
  "36": "51208:1B615A05",
  "37": "51608:13F2778D",
  "38": "51480:AE3E6349",
  "39": "51512:52478B61",
  "44": "44112:78361516",
  "46": "44080:9D0B231B",
  "47": "44144:99CF4405",
  "48": "43744:312D92D3",
  "49": "43488:7A791191",
  "54": "42180:9D233925",
  "56": "42116:3E60AC82",
  "58": "43340:AC9DFD35",
  "60": "43396:D6E04CBC",
  "62": "42968:436856D5",
  "64": "42940:83CF1CBA",
  "66": "43016:EA83CA6B",
  "68": "50644:CA20B0A9",
  "70": "59756:5D130CD2",
  "72": "50664:2CD87000",
  "74": "51452:CA6A64AB",
  "76": "51748:17A13D1A",
  "78": "60004:043DAE76",
  "80": "60728:51D36239",
  "82": "60488:66D496AE"
};

/**
 * picks = {
 *   items: { [category]: itemId },                     // one per category
 *   battle: { [slotModelIndex]: { scene, mode } },     // mode 'both' | 'model'
 *   extras: [setId],                                   // set support graphics
 *   custom: [{ id, name, writes:[{path, member, data}] }]
 * }
 * getFile(name) -> Uint8Array (library file)
 * Returns [{ key, kind, label, writes:[{path, member, data}] }]
 */
export function changesFor(picks, lib, getFile, context) {
  const out = [];
  for (const cat of lib.categories) {
    if (cat.id === 'platforms') { out.push(...platformWrites(picks, lib, getFile, context)); continue; }
    const id = picks.items[cat.id];
    if (!id) continue;
    const it = lib.items.find((x) => x.id === id);
    if (!it) continue;
    out.push({ key: 'item:' + it.id, kind: 'item', cat: cat.id, item: it, writes: it.writes.map((w) => ({ path: w.path, member: w.member, data: getFile(w.file) })) });
  }
  // battle: group slots that use the same scene + mode into one change
  const groups = new Map();
  for (const [slot, a] of Object.entries(picks.battle)) {
    const k = a.scene + '|' + a.mode;
    if (!groups.has(k)) groups.set(k, { scene: a.scene, mode: a.mode, slots: [] });
    groups.get(k).slots.push(+slot);
  }
  for (const g of groups.values()) {
    const s = lib.battle.scenes.find((x) => x.id === g.scene);
    if (!s) continue;
    const writes = [];
    for (const m of g.slots.sort((a, b) => a - b)) {
      const slot = lib.battle.slots.find((x) => x.model === m);
      writes.push({ path: lib.battle.path, member: m, data: getFile(s.model) });
      if (g.mode === 'both' && s.anim && slot) writes.push({ path: lib.battle.path, member: slot.anim, data: getFile(s.anim) });
    }
    out.push({ key: 'scene:' + g.scene + ':' + g.mode, kind: 'scene', scene: s, mode: g.mode, slots: g.slots, writes });
  }
  for (const setId of picks.extras) {
    const set = lib.battle.sets.find((x) => x.id === setId);
    if (!set || !set.extras.length) continue;
    out.push({ key: 'extras:' + setId, kind: 'extras', set, writes: set.extras.map((w) => ({ path: w.path, member: w.member, data: getFile(w.file) })) });
  }
  for (const c of picks.custom) out.push({ key: 'custom:' + c.id, kind: 'custom', custom: c, writes: c.writes });
  return out;
}

/** Which earlier change gets (partly) replaced by a later one. */
export function overlaps(changes) {
  const owner = new Map();
  const res = new Map(); // key -> Set of keys it overrides
  for (const c of changes) for (const w of c.writes) {
    const k = w.path + '#' + (w.member ?? '*');
    const prev = owner.get(k);
    if (prev && prev !== c.key) { if (!res.has(c.key)) res.set(c.key, new Set()); res.get(c.key).add(prev); }
    owner.set(k, c.key);
  }
  return res;
}

/** Estimated growth of the ROM's archives (bytes), the number the 25 MB size meter checks. */
export function sizeGrowth(romBytes, R, changes) {
  const byPath = new Map();
  for (const c of changes) for (const w of c.writes) {
    if (!byPath.has(w.path)) byPath.set(w.path, new Map());
    byPath.get(w.path).set(w.member, w.data.length);
  }
  let grow = 0;
  for (const [path, mems] of byPath) {
    let file;
    try { file = rom.readFile(romBytes, R, path); } catch { continue; }
    const N = rom.parseNarc(file);
    if (!N) { const whole = mems.get(null) ?? mems.get(undefined); if (whole != null) grow += Math.max(0, whole - file.length); continue; }
    let d = 0;
    for (const [m, len] of mems) if (m != null && N.members[m]) d += rom.align(len, 4) - rom.align(N.members[m].length, 4);
    grow += Math.max(0, d);
  }
  return grow;
}

/**
 * What the ROM contains now, per category: library item id, 'original', or 'custom'.
 * fps: Map(fileName -> fingerprint) of library files.
 * originals: { 'a/0/7/5#49': fingerprint, … } of clean data (optional).
 */
export function scanInstalled(romBytes, R, lib, fps, target, stock) {
  const cache = new Map();
  const memberFp = (path, m) => {
    const k = path + '#' + m;
    if (cache.has(k)) return cache.get(k);
    let v = null;
    try { v = rom.fingerprint(rom.readMember(romBytes, R, path, m)); } catch { v = null; }
    cache.set(k, v);
    return v;
  };
  const result = { items: {}, battle: {}, platforms: {} };
  for (const cat of lib.categories) {
    if (cat.pick !== 'one') continue;
    const items = lib.items.filter((x) => x.cat === cat.id);
    let hit = null;
    for (const it of items) if (it.writes.length && it.writes.every((w) => fps.has(w.file) && memberFp(w.path, w.member) === fps.get(w.file))) { hit = it.id; break; }
    if (!hit) {
      const orig = lib.originals?.[cat.id];
      if (orig) hit = orig.every((o) => memberFp(o.path, o.member) === o.fp) ? 'original' : 'custom';
      else hit = 'unknown';
    }
    result.items[cat.id] = hit;
  }
  for (const s of lib.battle.slots) {
    const f = memberFp(lib.battle.path, s.model);
    const sc = lib.battle.scenes.find((x) => fps.get(x.model) === f);
    const o = lib.originals?.battle?.[s.model] || STOCK_BATTLE[s.model];
    result.battle[s.model] = sc ? sc.id : o && o === f ? 'original' : 'custom';
  }
  target ||= inspectPlatforms(romBytes, R);
  if (stock === undefined && target.groupSafe) stock = verifiedSource(rom.describeRom(romBytes, R), target);
  for (const member of MEMBERS) {
    if (!target.valid.includes(member)) { result.platforms[member] = { kind: 'unavailable' }; continue; }
    const fp = memberFp(PLATFORM_PATH, member);
    if (stock?.models[member] && rom.bytesEqual(stock.models[member], target.models[member])) {
      result.platforms[member] = { kind: 'stock' };
      continue;
    }
    const model = lib.platforms?.models.find(m => fps.get(modelFile(m, member, lib)) === fp);
    result.platforms[member] = model ? { kind: 'model', id: model.id } : { kind: 'unknown' };
  }
  if (lib.categories.some(cat => cat.id === 'platforms') && result.items.platforms === 'unknown') {
    const kinds = new Set(Object.values(result.platforms).map(p => p.kind));
    if (kinds.size === 1 && kinds.has('stock')) result.items.platforms = 'original';
    else if (kinds.has('model') || kinds.has('stock')) result.items.platforms = 'mixed';
  }
  return result;
}

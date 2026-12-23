// Programm und Steigerungslogik. Ohne DOM, damit sie sich mit Node testen lässt.
const GRID = 2.5; // kleinste Scheibe 1,25 kg, eine je Seite
const round = w => Math.round(w / GRID) * GRID;

// type "top": 1 Top-Set plus boSets Back-offs (optional mit Drop). type "set": gleiche Sätze.
// group: Übungen mit gleicher Gruppe laufen reihum als Supersatz.
// of/pct: leichte Variante, deren Gewicht ein fester Anteil der schweren Übung ist.
const DEFAULT_PROGRAM = () => ({
  exercises: {
    bank: { name: 'Bankdrücken', type: 'top', w: 90, lo: 4, hi: 8, bo: 77.5, boLo: 8, boHi: 10, drop: 20, dropTotal: 15, step: 2.5, rest: 180, bar: true, warm: 3 },
    ohp: { name: 'Military Press', type: 'top', w: 50, lo: 4, hi: 8, bo: 42.5, boLo: 8, boHi: 10, drop: 20, dropTotal: 15, step: 2.5, rest: 150, bar: true, warm: 3 },
    rudern: { name: 'Rudern', type: 'top', w: 80, lo: 6, hi: 8, bo: 67.5, boLo: 10, boHi: 12, drop: 20, dropTotal: 18, step: 2.5, rest: 120, bar: false, warm: 1 },
    latzug: { name: 'Latzug', type: 'top', w: 87.5, lo: 6, hi: 8, bo: 72.5, boLo: 10, boHi: 12, drop: 20, dropTotal: 18, step: 2.5, rest: 120, bar: false, warm: 1 },
    dips: { name: 'Dips', type: 'set', w: 0, lo: 4, hi: 8, incAt: 10, sets: 2, step: 2.5, rest: 120, bar: false, warm: 0, body: true },
    curls: { name: 'Curls (Kabel)', type: 'set', w: 45, lo: 10, hi: 15, sets: 2, step: 2.5, rest: 75, bar: false, warm: 0, group: 'kabel' },
    pushdown: { name: 'Pushdown (EZ)', type: 'set', w: 55, lo: 10, hi: 15, sets: 2, step: 2.5, rest: 75, bar: false, warm: 0, group: 'kabel' },
    facepull: { name: 'Face Pulls', type: 'set', w: 15, lo: 10, hi: 15, sets: 2, step: 2.5, rest: 75, bar: false, warm: 0, group: 'kabel' },
    kniebeuge: { name: 'Kniebeugen', type: 'top', w: 80, lo: 4, hi: 8, bo: 65, boLo: 6, boHi: 10, boSets: 2, drop: 0, step: 2.5, rest: 180, bar: true, warm: 2 },
    kreuzheben: { name: 'Kreuzheben', type: 'top', w: 120, lo: 4, hi: 6, bo: 100, boLo: 6, boHi: 8, boSets: 2, drop: 0, step: 2.5, rest: 210, bar: true, warm: 2 },
    kniebeugeLeicht: { name: 'Kniebeugen leicht', type: 'set', w: 60, of: 'kniebeuge', pct: 75, lo: 6, hi: 8, sets: 3, step: 2.5, rest: 120, bar: true, warm: 2 },
    kreuzhebenLeicht: { name: 'Kreuzheben leicht', type: 'set', w: 90, of: 'kreuzheben', pct: 75, lo: 5, hi: 5, sets: 3, step: 2.5, rest: 120, bar: true, warm: 2 },
    crunch: { name: 'Kabel-Crunches', type: 'set', w: 60, lo: 10, hi: 15, sets: 2, step: 2.5, rest: 75, bar: false, warm: 0 }
  },
  days: [
    { id: 'oka', name: 'Oberkörper', list: ['bank', 'rudern', 'ohp', 'latzug', 'dips', 'curls', 'pushdown', 'facepull'] },
    { id: 'uka', name: 'Unterkörper A', list: ['kniebeuge', 'kreuzhebenLeicht', 'crunch'] },
    { id: 'ukb', name: 'Unterkörper B', list: ['kreuzheben', 'kniebeugeLeicht', 'crunch'] }
  ],
  order: ['oka', 'uka', 'oka', 'ukb'],
  rev: 3
});

const incAt = ex => ex.incAt || ex.hi;
const mainSets = e => e.sets.filter(s => (s.k === 'top' || s.k === 'set') && s.done && s.r > 0);

// Back-off und Drop hängen prozentual am Top-Set.
const backoff = (ex, top) => round(top * ex.bo / ex.w);
const dropWeight = (ex, bo) => round(bo * (1 - ex.drop / 100));

// Spielt alle Einheiten der Reihe nach ab. So bleibt der Vorschlag richtig,
// auch wenn eine alte Einheit geändert oder gelöscht wird.
function exState(id, ex, sessions, all) {
  const parent = ex.of && all && all[ex.of];
  const s = { w: ex.w, best: null, stalls: 0, why: 'start', last: null };
  for (const ses of [...sessions].sort((a, b) => a.t - b.t)) {
    const e = ses.ex.find(x => x.id === id);
    if (!e) continue;
    const main = mainSets(e);
    if (!main.length) continue;
    s.last = e;
    if (parent) continue;
    if (ses.t <= (ex.since || 0)) continue; // Gewicht wurde danach von Hand gesetzt
    if (ex.type === 'set' && main.length < ex.sets) { s.why = 'part'; continue; }
    const w = Math.min(...main.map(x => x.w));
    const low = Math.min(...main.map(x => x.r));
    const score = main.reduce((a, x) => a + x.r, 0);
    if (w > s.w && low < ex.lo) { s.why = 'hold'; continue; } // zu schwer probiert
    if (w !== s.w) { s.w = w; s.best = null; s.stalls = 0; }
    if (low >= incAt(ex) && !e.dirty) {
      s.w = w + ex.step; s.best = null; s.stalls = 0; s.why = 'up';
    } else if (s.best === null || score > s.best) {
      s.best = score; s.stalls = 0; s.why = 'hold';
    } else if (++s.stalls >= 2 && w > 0) {
      s.w = Math.max(ex.bar ? 20 : 0, round(w * 0.9)); s.best = null; s.stalls = 0; s.why = 'down';
    } else s.why = 'stall';
  }
  if (parent) { s.w = round(exState(ex.of, parent, sessions, all).w * ex.pct / 100); s.why = 'link'; }
  return s;
}

function makeEntry(id, ex, st) {
  const sets = [];
  const same = st.best !== null && st.last;
  if (ex.type === 'top') {
    const bo = backoff(ex, st.w);
    sets.push({ k: 'top', w: st.w, goal: same ? Math.min(st.best + 1, incAt(ex)) : ex.lo });
    for (let i = 0; i < (ex.boSets || 1); i++) sets.push({ k: 'bo', w: bo, goal: ex.boLo });
    if (ex.drop) sets.push({ k: 'drop', w: dropWeight(ex, bo), goal: Math.max(1, ex.dropTotal - ex.boLo) });
  } else {
    const prev = same ? mainSets(st.last) : [];
    for (let i = 0; i < ex.sets; i++)
      sets.push({ k: 'set', w: st.w, goal: prev[i] ? Math.min(prev[i].r + 1, incAt(ex)) : ex.lo });
  }
  return { id, name: ex.name, sets: sets.map(s => ({ ...s, r: null, done: false })), warm: [], dirty: false };
}

function warmups(ex, w) {
  if (!ex.warm || !w) return [];
  const plan = ex.warm >= 3 ? [[.5, 6], [.7, 3], [.85, 1]] : ex.warm === 2 ? [[.6, 5], [.8, 2]] : [[.5, 8]];
  return plan.map(([p, r]) => ({ w: Math.max(ex.bar ? 20 : 0, round(w * p)), r }));
}

function plates(w, has25) {
  let side = (w - 20) / 2;
  const out = [];
  if (side < 0) return null;
  for (const p of [...(has25 ? [25] : []), 20, 15, 10, 5, 2.5, 1.25])
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { list: out, rest: Math.round(side * 200) / 100 };
}

// Ein Tag kann in der Reihenfolge mehrfach vorkommen. Welche Stelle gemeint ist,
// verrät die letzte Einheit eines anderen Tages davor.
function nextDay(program, sessions) {
  const { days, order } = program, n = order.length;
  const done = [...sessions].sort((a, b) => b.t - a.t).map(s => s.day).filter(d => order.includes(d));
  if (!done.length) return days.findIndex(d => d.id === order[0]);
  const before = done.find(d => d !== done[0]);
  let at = order.findIndex((d, i) => d === done[0] && order[(i + n - 1) % n] === before);
  if (at < 0) at = order.indexOf(done[0]);
  return days.findIndex(d => d.id === order[(at + 1) % n]);
}

// Erste Version: vier Tage ohne "order". Oberkörper B entfällt (seine Einheiten zählen als Oberkörper),
// Face Pulls kommen dazu, Supersätze heißen "group" statt "pair".
function migrate(d) {
  const p = d.program;
  if (p.order) {
    // Zweite Version hatte Face Pulls mit 12-20 Wiederholungen.
    const f = p.exercises.facepull;
    if (!p.rev && f && f.lo === 12 && f.hi === 20) { f.lo = 10; f.hi = 15; delete f.incAt; }
    p.rev = 3;
    return d;
  }
  p.rev = 3;
  p.days = p.days.filter(x => x.id !== 'okb');
  p.days.forEach(x => { if (x.id === 'oka') x.name = 'Oberkörper'; });
  p.order = ['oka', 'uka', 'oka', 'ukb'];
  for (const id of ['curls', 'pushdown']) if (p.exercises[id]) { p.exercises[id].group = 'kabel'; delete p.exercises[id].pair; }
  p.exercises.facepull = DEFAULT_PROGRAM().exercises.facepull;
  const ok = p.days.find(x => x.id === 'oka');
  if (ok && !ok.list.includes('facepull')) ok.list.push('facepull');
  for (const s of [...d.sessions, ...(d.active ? [d.active] : [])]) if (s.day === 'okb') s.day = 'oka';
  return d;
}

// Nach einem Satz im Supersatz: welche Übung kommt dran, und ist vorher Pause?
// group: [{ i, done, total }] in Trainingsreihenfolge, i ist die Position der Übung.
function nextInGroup(group, cur) {
  const at = group.findIndex(g => g.i === cur), mine = group[at].done;
  const open = [...group.slice(at + 1), ...group.slice(0, at + 1)].filter(g => g.done < g.total);
  if (!open.length) return null;
  const to = open.reduce((a, g) => g.done < a.done ? g : a);
  return { i: to.i, rest: to.done >= mine };
}

const e1rm = (w, r) => w * (1 + Math.min(r, 12) / 30) * (r === 1 ? 30 / 31 : 1);

if (typeof module !== 'undefined') module.exports = { DEFAULT_PROGRAM, exState, makeEntry, warmups, plates, nextDay, nextInGroup, migrate, backoff, dropWeight, round, e1rm };

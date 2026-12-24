const VERSION = 6; // zusammen mit V in sw.js hochzählen
const KEY = 'gymtracker.v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const kg = n => (Math.round(n * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
const day = t => new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' });
const load = (ex, w) => ex && ex.body ? (w ? `KG + ${kg(w)}` : 'KG') : `${kg(w)} kg`;

const fresh = () => ({ v: 1, program: DEFAULT_PROGRAM(), sessions: [], active: null, has25: false, backupAt: 0, bp: [] });
let db = read(), tab = 'train', cur = 0, pick = null, chartId = null, rest = null, audio = null, lock = null, now = -1, sel = null, order = [], shown = '', draft = {};

function read() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); if (raw) return check(JSON.parse(raw)); }
  catch (e) {
    // Defekte Daten nie überschreiben, sondern beiseitelegen.
    try { if (raw) localStorage.setItem(KEY + '.defekt', raw); } catch (_) {}
    setTimeout(() => warn('Die gespeicherten Daten sind nicht lesbar. Bitte unter Programm ein Backup einlesen.'));
  }
  return fresh();
}
// Prüft gespeicherte Daten und Backups und wirft bei falschem Aufbau.
function check(d) {
  if (!d || d.v !== 1 || !d.program || !Array.isArray(d.program.days) || !d.program.days.length || !Array.isArray(d.sessions)) throw Error('Format');
  const ex = d.program.exercises;
  if (!ex || typeof ex !== 'object') throw Error('Format');
  for (const e of Object.values(ex)) {
    for (const k of ['w', 'lo', 'hi', 'step', 'rest', ...(e.of ? ['pct'] : []), ...(e.type === 'top' ? ['bo', 'boLo', 'boHi', 'drop'] : ['sets'])])
      if (typeof e[k] !== 'number') throw Error('Format');
  }
  for (const a of d.program.days) { if (!Array.isArray(a.list)) throw Error('Format'); a.list = a.list.filter(i => ex[i]); }
  for (const s of [...d.sessions, ...(d.active ? [d.active] : [])]) {
    if (typeof s.t !== 'number' || !Array.isArray(s.ex)) throw Error('Format');
    for (const e of s.ex) { if (!Array.isArray(e.sets)) throw Error('Format'); for (const x of e.sets) if (typeof x.w !== 'number') throw Error('Format'); }
  }
  if (d.bp && (!Array.isArray(d.bp) || d.bp.some(b => typeof b.t !== 'number' || typeof b.sys !== 'number' || typeof b.dia !== 'number'))) throw Error('Format');
  return migrate({ ...fresh(), ...d });
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { warn('Speichern fehlgeschlagen. Bitte jetzt unter Programm ein Backup sichern.'); }
}
function warn(t) { $('#warn').textContent = t; $('#warn').hidden = false; }

const EX = id => db.program.exercises[id];
const state = id => exState(id, EX(id), db.sessions, db.program.exercises);

/* ---------- Hantel ---------- */
const PL = { 25: [17, 104, '#d8232f'], 20: [17, 104, '#2360d8'], 15: [15, 90, '#f0b90b'], 10: [13, 74, '#1fa055'], 5: [10, 54, '#e8e8ec'], 2.5: [8, 40, '#d8232f'], 1.25: [7, 30, '#9a9aa4'] };
function barbell(w) {
  const p = plates(w, db.has25);
  if (!p) return '<p style="margin-top:14px">Leichter als die leere Stange (20 kg)</p>';
  let l = '', x = 117;
  // Nur neu aufgesteckte Scheiben gleiten auf die Stange.
  const old = shown.split(','), same = p.list.findIndex((q, i) => String(q) !== old[i]);
  p.list.slice(0, 8).forEach((q, i) => {
    const [d, h, c] = PL[q], neu = same >= 0 && i >= same;
    x -= d;
    [[x, 'pl'], [340 - x - d, 'pr']].forEach(([a, k]) => {
      const box = `x="${a}" y="${60 - h / 2}" width="${d}" height="${h}" rx="4"`;
      l += `<g ${neu ? `class="${k}" style="animation-delay:${(i - same) * 80}ms"` : ''}><rect ${box} fill="${c}"/><rect ${box} fill="url(#round)"/><rect x="${a + d * .5 - .75}" y="${60 - h / 2 + 3}" width="1.500" height="${h - 6}" fill="#000" opacity=".22"/></g>`;
    });
    x -= 1.5;
  });
  shown = p.list.join();
  const t = p.list.length ? p.list.map(kg).join(' + ') + ' kg je Seite' : 'leere Stange';
  return `<svg class="bar" viewBox="0 0 340 120" role="img" aria-label="${t}"><defs>
    <linearGradient id="round" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".2" stop-color="#fff" stop-opacity=".5"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></linearGradient>
    <linearGradient id="steel" x2="0" y2="1"><stop offset="0" stop-color="#8d8d98"/><stop offset=".3" stop-color="#fff"/><stop offset=".6" stop-color="#a9a9b6"/><stop offset="1" stop-color="#3b3b45"/></linearGradient>
    <pattern id="grip" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.200" height="3" fill="#000" opacity=".3"/></pattern></defs>
    <rect x="-20" y="54" width="140" height="12" rx="3" fill="url(#steel)"/><rect x="220" y="54" width="140" height="12" rx="3" fill="url(#steel)"/>
    <rect x="120" y="56.500" width="100" height="7" fill="url(#steel)"/><rect x="132" y="56.500" width="76" height="7" fill="url(#grip)"/>
    <rect x="118.500" y="48" width="7" height="24" rx="2.500" fill="url(#steel)"/><rect x="214.500" y="48" width="7" height="24" rx="2.500" fill="url(#steel)"/>${l}</svg><p>${t}${p.rest ? ` (${kg(p.rest)} kg nicht steckbar)` : ''}</p>`;
}

/* ---------- Ansichten ---------- */
const TABS = [['train', 'Training', '<path d="M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11"/>'], ['hist', 'Verlauf', '<path d="M4 18l5-6 4 3 7-9"/>'],
  ['bp', 'Blutdruck', '<path d="M12 20s-8-4.7-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.300 12 20 12 20z"/>'], ['prog', 'Programm', '<path d="M4 7h16M4 12h16M4 17h10"/>']];
$('#tabs').innerHTML = '<i></i>' + TABS.map(([k, n, d]) => `<button data-a="tab" data-v="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg><span>${n}</span></button>`).join('');
// anim: "in" beim Ansichtswechsel, "fwd"/"back" beim Blättern. Ohne anim bleibt alles ruhig stehen.
function render(anim) {
  const v = $('#view'), live = db.active && tab === 'train';
  v.className = ''; v.style.transform = '';
  if (anim) { shown = ''; void v.offsetWidth; v.className = anim; }
  const sx = !anim && $('.chips')?.scrollLeft, foc = !anim && document.activeElement?.dataset?.f && document.activeElement.tagName === 'BUTTON' ? { ...document.activeElement.dataset } : null;
  v.innerHTML = live ? vLive() : { train: vStart, hist: vHist, bp: vBp, prog: vProg }[tab]();
  now = -1;
  if (sx) $('.chips') && ($('.chips').scrollLeft = sx);
  // Tastaturfokus auf den Plus- und Minus-Knöpfen behalten.
  if (foc) $(`[data-a=step][data-v="${foc.v}"][data-f="${foc.f}"][data-d="${foc.d}"]`)?.focus({ preventScroll: true });
  const days = db.program.days, dayId = live ? db.active.day : days[pick ?? nextDay(db.program, db.sessions)]?.id;
  document.body.dataset.aura = tab === 'bp' ? 'bp' : tab === 'train' ? dayId : '';
  Aura.set(document.body.dataset.aura, live ? prog() : tab === 'train' ? Math.min(1, weekCount() / 3) * .6 : .15);
  const i = TABS.findIndex(t => t[0] === tab);
  document.querySelectorAll('#tabs button').forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-current', i === j ? 'page' : 'false'); });
  const lens = $('#tabs i'), to = `translateX(${i * 100}%)`;
  if (lens.style.transform !== to) { lens.style.transform = to; lens.className = ''; void lens.offsetWidth; lens.className = 'go'; }
  if (anim) document.body.classList.toggle('mini', !!live); // im Training zählt der Platz
  if (tab === 'hist') chart();
  if (tab === 'bp') bpChart();
}

const WHY = { up: ['up', 'gesteigert'], down: ['down', '10 % leichter, neu aufbauen'], stall: ['', 'gleich, noch 1 Versuch'], hold: ['', 'mehr Wiederholungen'], part: ['', 'letztes Mal unvollständig'], start: ['', 'Startgewicht'], link: ['', 'folgt der schweren Übung'] };

function vStart() {
  const days = db.program.days, i = pick ?? nextDay(db.program, db.sessions), d = days[i];
  const first = EX(d.list.find(id => EX(id).bar)), fs = first && state(d.list.find(id => EX(id).bar));
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const firstT = Math.min(...db.sessions.map(s => s.t), ...db.bp.map(b => b.t));
  const due = isFinite(firstT) && Date.now() - Math.max(db.backupAt, firstT) > 30 * 864e5;
  const wk = weekCount();
  return `<section class="hero"><p>${pick === null ? 'Als Nächstes' : 'Ausgewählt'}</p><h1>${esc(d.name)}</h1>
    ${first ? barbell(fs.w) : ''}
    <button class="big" data-a="start" data-v="${i}" ${d.list.length ? '' : 'disabled'}>Training starten</button>
    <div class="week">${[0, 1, 2].map(j => `<i class="${j < wk ? 'on' : ''}"></i>`).join('')}<span>${wk} von 3 diese Woche</span></div></section>
    <div class="chips">${days.map((x, j) => `<button data-a="pick" data-v="${j}" class="${j === i ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>
    <div>
    ${ios && !standalone && !window.PREVIEW ? `<p class="tip"><b>Erst installieren:</b> In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“. Trainiere nur in der installierten App, denn Safari speichert getrennt.</p>` : ''}
    ${due ? `<p class="tip"><b>Backup fällig:</b> Seit über 30 Tagen wurde nichts gesichert. <button class="big" data-a="export">Backup sichern</button></p>` : ''}
    <div class="card" style="margin-top:0">${d.list.map(id => { const e = EX(id), s = state(id), [c, t] = WHY[s.why];
      return `<div class="ex li"><span><b>${esc(e.name)}</b><span class="mut ${c}">${goalText(e)}, ${t}</span></span><span class="n">${load(e, s.w)}</span></div>`; }).join('')}</div>
    </div>`;
}
// Einheiten seit Montag
const weekCount = () => { const m = new Date(); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - (m.getDay() + 6) % 7); return db.sessions.filter(s => s.t >= m.getTime()).length; };
const range = (a, b) => a === b ? a : `${a}–${b}`;
const goalText = e => e.type === 'top' ? `Top ${range(e.lo, e.hi)}, ${e.boSets > 1 ? e.boSets + ' × ' : ''}Back-off ${range(e.boLo, e.boHi)}${e.drop ? ' + Drop' : ''}` : `${e.sets} × ${range(e.lo, e.hi)}`;
const CHK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
const complete = e => e.sets.every(s => s.done);
const summary = (e, ex) => e.sets.filter(s => s.done).map(s => `${s.k === 'drop' ? '↘ ' : ''}${load(ex, s.w).replace(' kg', '')} × ${s.r}`).join(' · ');

function vLive() {
  const a = db.active; cur = Math.min(cur, a.ex.length - 1);
  const e = a.ex[cur], ex = EX(e.id) || { name: e.name, type: 'set', lo: 1, hi: 1, sets: 1, step: 2.5, w: 0 };
  const st = EX(e.id) ? state(e.id) : { last: null };
  const top = e.sets[0].w, warm = warmups(ex, top), at = incAt(ex);
  const many = e.sets.filter(s => s.k === 'bo').length > 1;
  const mates = groupOf(e.id).filter(x => x !== e);
  const names = { top: 'Top-Set', bo: 'Back-off', drop: 'Drop, ohne Pause' };
  const want = s => s.k === 'top' ? range(ex.lo, ex.hi) : s.k === 'bo' ? range(ex.boLo, ex.boHi) : s.k === 'drop' ? `bis ca. ${ex.dropTotal} gesamt` : range(ex.lo, ex.hi);
  const isDone = complete(e), first = e.sets.findIndex(s => !s.done), big = sel ?? first;
  const label = (s, i) => s.k === 'drop' && s.done ? 'Drop' : names[s.k] ? names[s.k] + (many && s.k === 'bo' ? ' ' + i : '') : `Satz ${i + 1}`;
  const val = s => load(ex, s.w);
  const lastSes = [...db.sessions].sort((x, y) => y.t - x.t).find(x => x.ex.includes(st.last)), pos = lastSes?.ordered ? lastSes.ex.indexOf(st.last) + 1 : 0;
  const set = (s, i) => i === big
    ? `<div class="set now-set ${s.done ? 'edit' : ''}"><header><b>${label(s, i)}</b><span class="mut">${want(s)} Wdh.${s.done ? '' : `, heute mind. ${s.goal}`}</span></header>
      <div class="duo">${stepper(i, 'w', s.w, ex.body ? 'Zusatz-kg' : 'kg', '')}${stepper(i, 'r', s.r, 'Wdh.', s.goal)}</div>
      ${s.done ? `<button class="big" data-a="sel" data-v="">Übernehmen</button><button class="chk" data-a="done" data-v="${i}">Wieder auf offen setzen</button>` : `<button class="chk" data-a="done" data-v="${i}">Satz geschafft</button>`}</div>`
    : s.done ? `<button class="line ok ${now === i ? 'new' : ''}" data-a="sel" data-v="${i}" aria-label="${label(s, i)} erledigt, ändern"><span class="tick">${CHK}</span><span>${label(s, i)}</span><span class="n">${val(s)} × ${s.r}</span></button>`
    : `<button class="line open" data-a="sel" data-v="${i}" aria-label="${label(s, i)} offen, öffnen"><span class="tick"></span><span>${label(s, i)}</span><span class="n"><span id="v${i}">${val(s)}</span> × ${s.goal}+</span></button>`;
  const nx = nextOpen();
  return `<section class="hero"><div class="row"><p>${esc(a.name)}, <span id="mins">${mins()}</span> min</p><button class="glass" data-a="finish">Beenden</button></div>
      <h1>${esc(ex.name)}</h1>${isDone ? `<span class="badge">${CHK}Übung erledigt</span>` : ''}<div id="bar">${heroLoad(ex, top)}</div>
      <div class="prog" role="img" aria-label="${a.ex.filter(complete).length} von ${a.ex.length} Übungen erledigt">${a.ex.map(x => { const f = x.sets.filter(s => s.done).length / x.sets.length; return `<i class="${f === 1 ? 'ok' : ''}" style="--f:${f}"></i>`; }).join('')}</div></section>
    <div class="chips">${a.ex.map((x, i) => { const n = x.sets.filter(s => s.done).length, ok = complete(x); return `<button data-a="go" data-v="${i}" class="${i === cur ? 'on' : ''} ${ok ? 'ok' : ''}">${ok ? `<span class="tick">${CHK}</span>` : ''}${esc(x.name)}${n && !ok ? `<span class="cnt">${n}/${x.sets.length}</span>` : ''}</button>`; }).join('')}<button data-a="addlive">+ Übung</button></div>
    <div>
    ${st.last ? `<p class="mut" style="padding:0 4px">Zuletzt${pos ? ` als ${pos}. Übung` : ''}: ${summary(st.last, ex)}</p>` : ''}
    ${mates.length ? `<p class="mut" style="padding:4px 4px 0">Im ${mates.length > 1 ? 'Dreier-Satz' : 'Supersatz'} mit ${mates.map(x => esc(x.name)).join(' und ')}, ohne Pause dazwischen</p>` : ''}
    ${EX(e.id)?.note ? `<p class="memo">${esc(EX(e.id).note)}</p>` : ''}
    ${warm.length && !isDone ? `<h2>Aufwärmen</h2><div class="warmrow">${warm.map((x, i) => `<button data-a="warm" data-v="${i}" aria-pressed="${!!e.warm[i]}" class="${e.warm[i] ? 'on' : ''}"><span class="n">${kg(x.w)} × ${x.r}</span>${e.warm[i] ? '✓ erledigt' : ex.bar ? plateText(x.w) : 'kg'}</button>`).join('')}</div>` : ''}
    <h2>Arbeitssätze</h2>${e.sets.map(set).join('')}
    ${isDone && sel === null ? nx >= 0 ? `<button class="big" data-a="go" data-v="${nx}">Weiter: ${esc(a.ex[nx].name)}</button>` : `<button class="big" data-a="finish">Training abschließen</button>` : ''}
    ${EX(e.id) ? `<div class="card notes" style="margin-top:22px"><label for="note">Notizen</label><textarea id="note" rows="2" maxlength="500" placeholder="z. B. Sitzhöhe 4, Griff enger">${esc(ex.note)}</textarea></div>` : ''}
    ${ex.of && EX(ex.of) ? `<p class="mut note">Technik und Volumen: Das Gewicht bleibt bei ${kg(ex.pct)} % von ${esc(EX(ex.of).name)}.</p>` : `<div class="card"><label class="c">Technik war unsauber, noch nicht steigern<input type="checkbox" id="dirty" ${e.dirty ? 'checked' : ''}></label></div>
    <p class="mut note">${ex.type === 'top' ? `Ab ${at} sauberen Wiederholungen im Top-Set` : `Ab ${ex.sets} × ${at} sauberen Wiederholungen`} kommen nächstes Mal ${kg(ex.step)} kg drauf.</p>`}
    </div>`;
}
// Nächste offene Übung nach der aktuellen, sonst von vorn. -1: alles erledigt.
const nextOpen = () => { const x = db.active.ex, n = x.length; for (let k = 1; k <= n; k++) if (!complete(x[(cur + k) % n])) return (cur + k) % n; return -1; };
const prog = () => { const s = db.active.ex.flatMap(e => e.sets); return s.length ? s.filter(x => x.done).length / s.length : 0; };
const groupOf = id => { const g = EX(id)?.group; return g ? db.active.ex.filter(x => EX(x.id)?.group === g) : []; };
const heroLoad = (ex, w) => ex.bar ? barbell(w) : `<span class="n kg">${ex.body ? (w ? '+' + kg(w) : 'KG') : kg(w)}<small>${ex.body && !w ? 'Körpergewicht' : 'kg'}</small></span>`;
const plateText = w => { const p = plates(w, db.has25); return p && p.list.length ? p.list.map(kg).join('+') : 'Stange'; };
const mins = () => Math.floor((Date.now() - db.active.t) / 60000);
const stepper = (i, f, v, l, ph) => `<div class="st"><button data-a="step" data-v="${i}" data-f="${f}" data-d="-1" aria-label="${l} weniger">−</button><input id="s${i}${f}" data-i="${i}" data-f="${f}" inputmode="decimal" autocomplete="off" aria-label="${l}" placeholder="${ph}" value="${v === null ? '' : kg(v).replace(/\./g, '')}"><button data-a="step" data-v="${i}" data-f="${f}" data-d="1" aria-label="${l} mehr">+</button><em aria-hidden="true">${l}</em></div>`;

function setVal(i, f, v) {
  const e = db.active.ex[cur], ex = EX(e.id), s = e.sets[i];
  s[f] = v;
  // Offene Folgesätze ziehen mit, wenn sich das Gewicht ändert.
  if (f === 'w' && ex && v !== null) {
    if (s.k === 'top') e.sets.forEach(x => { if (x.k === 'bo' && !x.done) x.w = backoff(ex, v); });
    if (s.k === 'bo') e.sets.slice(i + 1).forEach(x => { if (x.k === 'bo' && !x.done) x.w = v; });
    if (s.k === 'top' || s.k === 'bo') { const bo = e.sets.find(x => x.k === 'bo'); e.sets.forEach(x => { if (x.k === 'drop' && !x.done && bo) x.w = dropWeight(ex, bo.w); }); }
    if (s.k === 'set') e.sets.slice(i + 1).forEach(x => { if (!x.done) x.w = v; });
  }
  if (f === 'r' && s.k === 'bo' && v) e.sets.forEach(x => { if (x.k === 'drop' && !x.done && ex) x.goal = Math.max(1, ex.dropTotal - v); });
  save();
}

function vHist() {
  const ids = Object.keys(db.program.exercises).filter(id => db.sessions.some(s => s.ex.some(e => e.id === id && mainSets(e).length)));
  if (!ids.length) return `<section class="top"><h1>Verlauf</h1><p>Nach deinem ersten Training siehst du hier deine Kraftkurve.</p></section>`;
  if (!ids.includes(chartId)) chartId = ids[0];
  const pts = points(chartId), last = pts.at(-1), best = pts.reduce((a, b) => b.v > a.v ? b : a), u = unit();
  return `<section class="top"><h1>Verlauf</h1><p>${db.sessions.length} ${db.sessions.length === 1 ? 'Einheit' : 'Einheiten'} gespeichert</p></section><div>
    <label class="f"><select aria-label="Übung" style="margin:0" id="chartsel">${ids.map(i => `<option value="${esc(i)}" ${i === chartId ? 'selected' : ''}>${esc(EX(i).name)}</option>`).join('')}</select></label>
    <div class="stat"><div><span class="n">${kg(last.v)} ${u}</span><span class="mut">${u === 'kg' ? 'Geschätzte Maximalkraft (1RM)' : 'Bester Satz'}, zuletzt</span></div>
    <div><span class="n">${kg(best.v)} ${u}</span><span class="mut">Bestwert, ${esc(best.txt)} am ${day(best.t)}</span></div></div>
    <div class="card"><svg class="ch" role="img" aria-label="Verlauf"></svg></div>
    <h2>Einheiten</h2><div class="card">${[...db.sessions].sort((a, b) => b.t - a.t).map(s => `<button class="ex li" data-a="open" data-v="${s.t}"><span><b>${esc(s.name)}</b><span class="mut">${day(s.t)}, ${s.min} min, ${s.ex.length} Übungen</span></span><span class="mut">Ansehen</span></button>`).join('')}</div></div>`;
}
const unit = () => EX(chartId).body ? 'Wdh.' : 'kg';
function points(id) {
  const body = EX(id).body;
  return [...db.sessions].sort((a, b) => a.t - b.t).flatMap(s => {
    const m = mainSets(s.ex.find(e => e.id === id) || { sets: [] });
    if (!m.length) return [];
    const val = x => body ? x.r : e1rm(x.w, x.r), b = m.reduce((a, x) => val(x) > val(a) ? x : a);
    return [{ t: s.t, v: Math.round(val(b) * 2) / 2, txt: `${load(EX(id), b.w)} × ${b.r}` }];
  });
}
function chart() {
  draw($('svg.ch'), [{ c: 'var(--acct)', p: points(chartId).map(x => ({ ...x, l: x.txt })) }], 2);
}
// Zeichnet eine oder mehrere Linien über die Zeit. limit: gestrichelte Orientierungslinie.
function draw(g, lines, pad, limit) {
  if (!g || !lines[0].p.length) return;
  const all = lines.flatMap(l => l.p), W = g.clientWidth, H = 210, L = 34, R = 34, T = 14, B = 28;
  let lo = Math.min(...all.map(x => x.v)), hi = Math.max(...all.map(x => x.v), limit || 0);
  const m = Math.max(pad, (hi - lo) * .12); lo = Math.max(0, Math.floor(lo - m)); hi = Math.ceil(hi + m);
  const ts = all.map(x => x.t), t0 = Math.min(...ts), t1 = Math.max(...ts), one = t0 === t1;
  const X = t => one ? (L + W - R) / 2 : L + 6 + (t - t0) / (t1 - t0) * (W - L - R - 6), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const d = t => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  const txt = (x, y, a, s, c = 'var(--mut)') => `<text x="${x}" y="${y}" text-anchor="${a}" font-size="13" fill="${c}">${s}</text>`;
  g.setAttribute('viewBox', `0 0 ${W} ${H}`);
  g.innerHTML = [lo, (lo + hi) / 2, hi].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/>${txt(0, Y(v) + 4, 'start', Math.round(v))}`).join('')
    + (limit ? `<line x1="${L}" x2="${W - R}" y1="${Y(limit)}" y2="${Y(limit)}" stroke="var(--lim)" stroke-width="1.5" stroke-dasharray="3 5"/>${txt(W - R + 6, Y(limit) + 4, 'start', limit, 'var(--lim)')}` : '')
    + (lines.length === 1 && !one ? `<defs><linearGradient id="area" x2="0" y2="1"><stop offset="0" stop-color="var(--acct)" stop-opacity=".38"/><stop offset="1" stop-color="var(--acct)" stop-opacity="0"/></linearGradient></defs><path fill="url(#area)" d="M${lines[0].p.map(x => `${X(x.t)},${Y(x.v)}`).join('L')}L${X(t1)},${H - B}L${X(t0)},${H - B}z"/>` : '')
    + lines.map(({ c, p, n }) => `<polyline class="ln" pathLength="1" points="${p.map(x => `${X(x.t)},${Y(x.v)}`).join(' ')}" fill="none" stroke="${c}" color="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
      + p.map((x, i) => p.length > 30 && i < p.length - 1 ? '' : `<circle cx="${X(x.t)}" cy="${Y(x.v)}" r="${i === p.length - 1 ? 5 : 3}" fill="${c}"><title>${d(x.t)}: ${esc(x.l)}</title></circle>`).join('')).join('')
    + txt(one ? X(t0) : L, H - 4, one ? 'middle' : 'start', d(t0)) + (one ? '' : txt(W - R, H - 4, 'end', d(t1)));
}

/* ---------- Blutdruck ---------- */
const pad2 = n => String(n).padStart(2, '0');
const local = t => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const clock = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const bpSorted = () => [...db.bp].sort((a, b) => a.t - b.t);
const avg = (l, k) => Math.round(l.reduce((a, b) => a + b[k], 0) / l.length);
const pair = l => l.length ? `${avg(l, 'sys')}/${avg(l, 'dia')}` : '–';
// Der Schlafscore gilt für den Tag und wird bei der zweiten Messung übernommen.
const todaySleep = () => bpSorted().filter(b => local(b.t).slice(0, 10) === local(Date.now()).slice(0, 10) && b.sleep).at(-1)?.sleep || null;
const bpForm = d => `<div class="bp"><label>Systolisch<input id="b-sys" inputmode="numeric" maxlength="3" placeholder="120" value="${d.sys || ''}"></label><span aria-hidden="true">/</span><label>Diastolisch<input id="b-dia" inputmode="numeric" maxlength="3" placeholder="80" value="${d.dia || ''}"></label></div>
  <div class="grid" style="grid-template-columns:2fr 1fr"><label class="f">Zeitpunkt<input id="b-t" type="datetime-local" value="${d.t || local(Date.now())}"></label><label class="f">Puls<input id="b-pul" inputmode="numeric" maxlength="3" placeholder="optional" value="${d.pul || ''}"></label></div>
  <p class="mut">Schlaf letzte Nacht, 1 schlecht bis 10 top</p><div class="ten" id="ten">${tenRow(d.sleep)}</div><p id="berr" class="down" role="alert"></p>`;
const tenRow = v => Array.from({ length: 10 }, (_, i) => `<button data-a="sleep" data-v="${i + 1}" aria-pressed="${v === i + 1}" class="${v === i + 1 ? 'on' : i < v ? 'in' : ''}">${i + 1}</button>`).join('');
function vBp() {
  if (draft.sleep === undefined) draft.sleep = todaySleep();
  const all = bpSorted(), wk = all.filter(b => b.t > Date.now() - 7 * 864e5), h = b => new Date(b.t).getHours();
  const bad = all.filter(b => b.sleep && b.sleep <= 5), good = all.filter(b => b.sleep >= 7);
  return `<section class="top"><h1>Blutdruck</h1></section>
    <div class="card" style="margin-top:0;padding-bottom:18px">${bpForm(draft)}<button class="big" data-a="bpsave">Messung speichern</button></div>
    ${all.length ? `<div><div class="stat"><div><span class="n">${pair(wk)}</span><span class="mut">Schnitt letzte 7 Tage</span></div><div><span class="n">${all.at(-1).sys}/${all.at(-1).dia}</span><span class="mut">Zuletzt, ${day(all.at(-1).t)}</span></div>
      <div><span class="n">${pair(wk.filter(b => h(b) < 12))}</span><span class="mut">Morgens, 7 Tage</span></div><div><span class="n">${pair(wk.filter(b => h(b) >= 17))}</span><span class="mut">Abends, 7 Tage</span></div>
      ${bad.length > 2 && good.length > 2 ? `<div><span class="n">${pair(bad)}</span><span class="mut">Nach Schlaf 1–5</span></div><div><span class="n">${pair(good)}</span><span class="mut">Nach Schlaf 7–10</span></div>` : ''}</div>
      <div class="card"><svg class="ch" role="img" aria-label="Blutdruckverlauf"></svg><p class="mut" style="padding-bottom:14px"><b style="color:var(--acct)">Systolisch</b> und <b style="color:var(--dia)">diastolisch</b>. Gestrichelt: ab 135 systolisch oder 85 diastolisch gelten Werte zu Hause im Schnitt als Bluthochdruck.</p></div>
      <h2>Messungen</h2><div class="card">${all.slice(-60).reverse().map(b => `<button class="ex li" data-a="bpedit" data-v="${Number(b.id)}"><span><b>${day(b.t)}, ${clock(b.t)}</b><span class="mut">${[b.pul && `Puls ${Number(b.pul)}`, b.sleep && `Schlaf ${Number(b.sleep)}/10`].filter(Boolean).join(', ') || 'Ohne Zusatzangaben'}</span></span><span class="n">${b.sys}/${b.dia}</span></button>`).join('')}</div></div>`
    : '<p class="mut note">Vor der Messung 5 Minuten ruhig sitzen, der Arm liegt auf Herzhöhe.</p>'}`;
}
function bpChart() {
  const p = bpSorted().slice(-90);
  draw($('svg.ch'), [{ c: 'var(--acct)', p: p.map(b => ({ t: b.t, v: b.sys, l: `${b.sys}/${b.dia}` })) }, { c: 'var(--dia)', p: p.map(b => ({ t: b.t, v: b.dia, l: `${b.sys}/${b.dia}` })) }], 5, 135);
}
function bpSave(id) {
  const box = id ? $('#dlg') : $('#view'), g = k => box.querySelector('#b-' + k), sys = num(g('sys').value), dia = num(g('dia').value), pul = g('pul').value ? num(g('pul').value) : null;
  // Uhrzeit nicht angefasst: der Moment des Speicherns zählt.
  const t = !id && !draft.t ? Date.now() : new Date(g('t').value).getTime();
  const err = !(sys >= 60 && sys <= 280 && dia >= 30 && dia <= 180) ? 'Bitte beide Werte prüfen.' : sys <= dia ? 'Der erste Wert muss höher sein als der zweite.' : pul !== null && !(pul >= 25 && pul <= 240) ? 'Bitte den Puls prüfen.' : !isFinite(t) || t > Date.now() + 6e4 ? 'Der Zeitpunkt darf nicht in der Zukunft liegen.' : '';
  if (err) { box.querySelector('#berr').textContent = err; return; }
  const sleep = (id ? bpEditing : draft).sleep || null, b = { id: id || Date.now(), t, sys, dia, pul, sleep };
  db.bp = db.bp.filter(x => x.id !== id).concat(b); draft = {}; save(); document.activeElement?.blur(); if (id) shut(); render();
  if (!id && (sys >= 180 || dia >= 110)) open(`<h1>Sehr hoher Wert</h1><p style="margin-top:8px">Setz dich 5 Minuten ruhig hin und miss noch einmal. Bleibt der Wert so hoch, lass das zeitnah ärztlich abklären. Bei Brustschmerz, Atemnot, Seh- oder Sprachstörungen oder Lähmungen wähle sofort 112.</p><button class="big" data-a="shut">Verstanden</button>`);
}
let bpEditing = null;
function bpEdit(id) {
  bpEditing = { ...db.bp.find(b => b.id === id) };
  open(`<h1>Messung ändern</h1>${bpForm({ ...bpEditing, t: local(bpEditing.t) })}<button class="big" data-a="bpsave" data-v="${id}">Speichern</button><button class="big sec" data-a="shut">Abbrechen</button><button class="link" data-a="bpdel" data-v="${id}">Messung löschen</button>`);
}

function vProg() {
  return `<section class="top"><h1>Programm</h1><p>Tippe auf eine Übung, um Gewicht, Sätze oder Drop zu ändern.</p></section><div>
    ${db.program.days.map((d, i) => `<h2>${esc(d.name)}</h2><div class="card">${d.list.map((id, j) => `<div class="row li"><button class="ex" style="flex:1" data-a="edit" data-v="${esc(id)}"><span><b>${esc(EX(id).name)}</b><span class="mut">${load(EX(id), state(id).w)}, ${goalText(EX(id))}</span></span></button>
      <span class="tools"><button data-a="move" data-v="${i}" data-j="${j}" aria-label="Nach oben" ${j ? '' : 'disabled'}>↑</button><button data-a="rm" data-v="${i}" data-j="${j}" aria-label="Aus diesem Tag entfernen">×</button></span></div>`).join('')}
      <button class="ex li up" style="font-weight:600" data-a="add" data-v="${i}">+ Übung</button></div>`).join('')}
    <h2>Einstellungen</h2>
    <div class="card"><label class="c">Mein Gym hat 25-kg-Scheiben<input type="checkbox" id="has25" ${db.has25 ? 'checked' : ''}></label></div>
    <h2>Backup</h2><p class="mut" style="padding:0 4px">Alles liegt nur auf diesem iPhone. ${db.backupAt ? `Letztes Backup: ${day(db.backupAt)}.` : 'Noch kein Backup gesichert.'} Löschst du die App, sind die Daten ohne Backup weg.</p>
    <button class="big" data-a="export">Backup sichern</button>
    <button class="big sec" data-a="import">Backup einlesen</button>
    <input type="file" id="file" accept=".json,application/json" hidden><p class="mut" style="text-align:center;margin-top:22px">Version ${VERSION}</p></div>`;
}

/* ---------- Dialoge ---------- */
let closing = 0;
function open(html) { clearTimeout(closing); const d = $('#dlg'); d.classList.remove('bye'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
function shut() { const d = $('#dlg'); if (!d.open) return; d.classList.add('bye'); closing = setTimeout(() => { d.close(); d.classList.remove('bye'); }, 180); }
const F = (id, l, v) => `<label class="f">${l}<input id="f-${id}" inputmode="decimal" value="${v === undefined ? '' : kg(v).replace(/\./g, '')}"></label>`;

function editDlg(id) {
  const e = EX(id), w = state(id).w, top = e.type === 'top', link = e.of && EX(e.of);
  open(`<h1>${esc(e.name)}</h1><div class="grid">
    ${link ? F('pct', `% von ${esc(link.name)}`, e.pct) : F('w', e.body ? 'Zusatzgewicht (kg)' : top ? 'Top-Set (kg)' : 'Gewicht (kg)', w) + F('step', 'Steigerung (kg)', e.step)}
    ${F('lo', 'Wdh. von', e.lo)}${F('hi', 'Wdh. bis', e.hi)}
    ${top ? F('bo', 'Back-off (kg)', backoff(e, w)) + F('boSets', 'Back-off-Sätze', e.boSets || 1) + F('drop', 'Drop in % (0 = aus)', e.drop) + F('boLo', 'Back-off Wdh. von', e.boLo) + F('boHi', 'Back-off Wdh. bis', e.boHi) + F('dropTotal', 'Wdh. gesamt mit Drop', e.dropTotal || 15) : F('sets', 'Sätze', e.sets) + (link ? '' : F('incAt', 'Steigern ab Wdh.', incAt(e)))}
    ${F('rest', 'Pause (Sekunden)', e.rest)}</div>
    <label class="c">Langhantel, Scheiben anzeigen<input type="checkbox" id="f-bar" ${e.bar ? 'checked' : ''}></label>
    <label class="f">Notizen<textarea id="f-note" rows="2" maxlength="500">${esc(e.note)}</textarea></label>
    <p id="err" class="down" role="alert"></p>
    <button class="big" data-a="saveex" data-v="${esc(id)}">Speichern</button><button class="big sec" data-a="shut">Abbrechen</button>`);
}
function saveEx(id) {
  const e = EX(id), old = state(id).w, n = {};
  for (const i of document.querySelectorAll('#dlg input[id^=f-]')) if (i.type !== 'checkbox') n[i.id.slice(2)] = num(i.value);
  const bad = Object.entries(n).some(([k, v]) => v === null || (!['w', 'drop'].includes(k) && v <= 0) || (['lo', 'hi', 'boLo', 'boHi', 'boSets', 'sets', 'incAt'].includes(k) && v % 1))
    || n.lo > n.hi || n.boLo > n.boHi || n.drop >= 100 || n.sets > 10 || n.boSets > 10 || n.pct > 100 || (e.type === 'top' && !n.w);
  if (bad) { $('#err').textContent = 'Bitte prüfe die Werte: „von“ darf nicht über „bis“ liegen und nichts leer sein.'; return; }
  if (e.type === 'set' && !n.pct && n.hi !== e.hi && n.incAt === incAt(e)) n.incAt = n.hi;
  // Nur ein geändertes Gewicht setzt die Steigerung neu auf.
  if (n.pct) {}
  else if (n.w !== old) e.since = Date.now();
  else if (e.type === 'top') { n.bo = n.bo * e.w / old; n.w = e.w; } else n.w = e.w;
  Object.assign(e, n, { bar: $('#f-bar').checked, note: $('#f-note').value.trim() });
  save(); shut(); render();
}
function addDlg(live, i) {
  const have = live ? db.active.ex.map(e => e.id) : db.program.days[i].list;
  const rest = Object.keys(db.program.exercises).filter(id => !have.includes(id));
  open(`<h1>Übung hinzufügen</h1>${rest.map(id => `<button class="ex li" data-a="${live ? 'putlive' : 'put'}" data-v="${esc(id)}" data-j="${i}"><b>${esc(EX(id).name)}</b></button>`).join('')}
    <h2>Neue Übung</h2><label class="f">Name<input id="nn" maxlength="40"></label><div class="grid">${F('nw', 'Gewicht (kg)', 0)}${F('ns', 'Sätze', 2)}</div>
    <label class="c">Mit Top-Set und Back-off<input type="checkbox" id="nt"></label><p id="err" class="down" role="alert"></p>
    <button class="big" data-a="new" data-v="${live ? 1 : ''}" data-j="${i}">Anlegen</button><button class="big sec" data-a="shut">Abbrechen</button>`);
}
function openSes(t) {
  const s = db.sessions.find(x => x.t === t);
  open(`<h1>${esc(s.name)}</h1><p class="mut">${day(s.t)}, ${s.min} min</p>${s.ex.map((e, a) => `<h2>${s.ordered ? a + 1 + '. ' : ''}${esc(e.name)}</h2>${e.sets.map((x, b) => `<div class="grid" style="margin:8px 0"><label class="f">${{ top: 'Top-Set', bo: 'Back-off', drop: 'Drop' }[x.k] || 'Satz ' + (b + 1)}, kg<input data-h="${a},${b},w" inputmode="decimal" value="${kg(x.w).replace(/\./g, '')}"></label><label class="f">Wdh.<input data-h="${a},${b},r" inputmode="numeric" value="${Number(x.r)}"></label></div>`).join('')}`).join('')}
    <p id="err" class="down" role="alert"></p><button class="big" data-a="saveses" data-v="${t}">Speichern</button><button class="big sec" data-a="shut">Schließen</button>
    <button class="link" data-a="delses" data-v="${t}">Einheit löschen</button>`);
}
function finish() {
  const a = db.active, n = a.ex.flatMap(e => e.sets).filter(s => s.done).length, all = a.ex.flatMap(e => e.sets).length;
  if (!n) { open(`<h1>Noch kein Satz geschafft</h1><button class="big" data-a="shut">Weiter trainieren</button><button class="link" data-a="discard">Training verwerfen</button>`); return; }
  // Vorschlag: nach dem Zeitpunkt des ersten erledigten Satzes.
  order = a.ex.map((e, i) => i).filter(i => a.ex[i].sets.some(s => s.done)).sort((x, y) => (a.ex[x].at || 0) - (a.ex[y].at || 0) || x - y);
  open(`<h1>Training abschließen</h1><p class="mut">${n === all ? 'Alle Sätze geschafft.' : `${n} von ${all} Sätzen geschafft. Offene Sätze werden nicht gespeichert.`}</p>
    ${order.length > 1 ? `<h2>In welcher Reihenfolge?</h2><p class="mut">So hast du die Übungen abgehakt. Zum Ändern am Griff ziehen oder auf den Pfeil tippen.</p><ol class="ord" id="ord"></ol>` : ''}
    <button class="big" data-a="end">Speichern und beenden</button><button class="big sec" data-a="shut">Weiter trainieren</button><button class="link" data-a="discard">Training verwerfen</button>`);
  drawOrder();
}
function drawOrder() {
  const o = $('#ord'); if (!o) return;
  o.innerHTML = order.map((i, j) => `<li data-i="${i}"><span class="n">${j + 1}</span><span>${esc(db.active.ex[i].name)}</span><button data-a="ordup" data-v="${j}" aria-label="${esc(db.active.ex[i].name)} nach oben" ${j ? '' : 'disabled'}>↑</button><button class="grip" aria-hidden="true" tabindex="-1">☰</button></li>`).join('');
}
// Ziehen am Griff: Zeilen tauschen, sobald die Mitte der Nachbarzeile erreicht ist.
$('#dlg').addEventListener('pointerdown', e => {
  const g = e.target.closest('.grip'); if (!g) return;
  e.preventDefault();
  const li = g.closest('li'), o = li.parentNode; let y0 = e.clientY;
  li.classList.add('drag'); g.setPointerCapture(e.pointerId);
  const move = ev => {
    const h = li.offsetHeight + 7; let d = ev.clientY - y0;
    while (d > h / 2 && li.nextElementSibling) { o.insertBefore(li.nextElementSibling, li); y0 += h; d -= h; }
    while (d < -h / 2 && li.previousElementSibling) { o.insertBefore(li, li.previousElementSibling); g.setPointerCapture(e.pointerId); y0 -= h; d += h; }
    li.style.transform = `translateY(${d}px)`;
    [...o.children].forEach((x, i) => x.firstElementChild.textContent = i + 1);
  };
  const stop = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
    order = [...o.children].map(x => +x.dataset.i); drawOrder();
  };
  addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
});
function end() {
  const a = db.active;
  const ses = { t: a.t, day: a.day, name: a.name, min: mins(), ordered: true, ex: (order.length ? order : a.ex.map((_, i) => i)).map(i => a.ex[i]).map(e => ({ id: e.id, name: e.name, dirty: e.dirty, sets: e.sets.filter(s => s.done).map(({ k, w, r }) => ({ k, w, r, done: true })) })).filter(e => e.sets.length) };
  stopRest(); db.sessions.push(ses); db.active = null; order = []; pick = null; save(); sleep();
  const vol = ses.ex.flatMap(e => e.sets).reduce((a, x) => a + x.w * x.r, 0);
  scrollTo(0, 0); render(); Aura.hit();
  const ups = ses.ex.filter(e => EX(e.id) && state(e.id).why === 'up').length;
  open(`<section class="hero win">${ups ? `<span class="n">+${ups}</span><h1>${ups === 1 ? 'Übung' : 'Übungen'} gesteigert</h1>` : '<h1>Training gespeichert</h1>'}<p>${esc(ses.name)}, ${ses.min} min${vol ? `, ${kg(Math.round(vol))} kg bewegt` : ''}</p></section><h2>Nächstes Mal</h2>${ses.ex.filter(e => EX(e.id)).map(e => { const s = state(e.id), [c, t] = WHY[s.why]; return `<div class="ex li"><span><b>${esc(e.name)}</b><span class="mut ${c}">${t}</span></span><span class="n ${c}">${load(EX(e.id), s.w)}</span></div>`; }).join('')}<button class="big" data-a="shut">Fertig</button>`);
}

/* ---------- Pausentimer ---------- */
function startRest(s) { rest = { end: Date.now() + s * 1000, len: s, rang: false }; keepRest(); tick(); }
function stopRest() { rest = null; $('#timer').hidden = true; keepRest(); }
// Die Pause übersteht so auch ein Neuladen der App.
function keepRest() { if (db.active) { db.active.rest = rest && { end: rest.end, len: rest.len }; save(); } }
function tick() {
  if (db.active && $('#mins')) $('#mins').textContent = mins();
  if (!rest) return;
  const l = Math.ceil((rest.end - Date.now()) / 1000), over = l <= 0, t = $('#timer');
  if (t.hidden || !t.firstChild) { t.innerHTML = `<i></i><span class="n"></span><button data-a="plus">+30 s</button><button data-a="skip">Weiter</button>`; t.hidden = false; }
  t.classList.toggle('over', over);
  t.children[1].textContent = over ? 'Los geht’s' : `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}`;
  t.children[0].style.transform = `scaleX(${Math.max(0, l / rest.len)})`;
  if (over && !rest.rang) { rest.rang = true; if (l > -3) beep(); }
}
setInterval(tick, 500);
function beep() {
  if (!audio) return;
  for (const i of [0, .25, .5]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + i); o.stop(audio.currentTime + i + .15); }
}
async function awake() { try { if (!lock) { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => lock = null; } } catch (e) {} }
function sleep() { lock?.release(); lock = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (db.active) awake(); tick(); } });

/* ---------- Backup ---------- */
async function exportData() {
  const f = new File([JSON.stringify(db)], `gym-backup-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  } catch (e) { if (e.name !== 'AbortError') warn('Backup hat nicht geklappt. Bitte noch einmal versuchen.'); return; }
  db.backupAt = Date.now(); save(); render();
}
let incoming = null;
async function importFile(f) {
  try { incoming = check(JSON.parse(await f.text())); }
  catch (e) { open(`<h1>Kein gültiges Backup</h1><p>Deine aktuellen Daten sind unverändert.</p><button class="big" data-a="shut">Schließen</button>`); return; }
  open(`<h1>Backup einlesen?</h1><p style="margin-top:8px">Das Backup enthält ${incoming.sessions.length} Einheiten und ${incoming.bp.length} Blutdruckmessungen. Es ersetzt alle aktuellen Daten: ${db.sessions.length} Einheiten, ${db.bp.length} Blutdruckmessungen und das Programm.</p><button class="big" data-a="doimport">Ersetzen</button><button class="big sec" data-a="shut">Abbrechen</button>`);
}

/* ---------- Aktionen ---------- */
const center = () => { const c = $('.chips'), o = c?.querySelector('.on'); if (o) c.scrollLeft = o.offsetLeft - (c.clientWidth - o.offsetWidth) / 2; };
const entry = id => makeEntry(id, EX(id), state(id));
const A = {
  tab: v => { if (v === 'bp') draft = {}; const same = tab === v; tab = v; if (same) scrollTo({ top: 0, behavior: 'smooth' }); else { render('in'); scrollTo(0, 0); } },
  pick: v => { pick = +v; const x = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = x; },
  start: v => { const d = db.program.days[v]; db.active = { t: Date.now(), day: d.id, name: d.name, ex: d.list.map(entry) }; cur = 0; sel = null; save(); awake(); navigator.storage?.persist?.().catch(() => {}); render('fwd'); scrollTo(0, 0); },
  go: v => { const d = +v >= cur ? 'fwd' : 'back'; cur = +v; sel = null; render(d); scrollTo(0, 0); center(); },
  sel: v => { sel = v === '' ? null : +v; render(); },
  ordup: v => { const j = +v; [order[j - 1], order[j]] = [order[j], order[j - 1]]; drawOrder(); },
  warm: v => { const w = db.active.ex[cur].warm; w[v] = !w[v]; save(); render(); },
  step: (v, d) => {
    const s = db.active.ex[cur].sets[v], f = d.f, by = f === 'w' ? 2.5 : 1;
    setVal(+v, f, f === 'r' && s.r === null ? (d.d > 0 ? s.goal : Math.max(1, s.goal - 1)) : Math.max(f === 'r' ? 1 : 0, s[f] + by * d.d)); render();
  },
  done: v => {
    const e = db.active.ex[cur], s = e.sets[v], ex = EX(e.id);
    if (s.done) { s.done = false; sel = +v; save(); render(); return; }
    if (!s.r) setVal(+v, 'r', s.goal);
    s.done = true; e.at ??= Date.now(); sel = null; save(); now = +v; Aura.hit();
    const next = e.sets[+v + 1], group = groupOf(e.id);
    const to = group.length > 1 && nextInGroup(group.map(x => ({ i: db.active.ex.indexOf(x), done: x.sets.filter(y => y.done).length, total: x.sets.length })), cur);
    if (to) {
      if (to.rest) startRest(ex.rest); else stopRest();
      if (to.i === cur) render(); else A.go(to.i);
      return;
    }
    if (next?.k === 'drop' && !next.done) stopRest();
    else if (db.active.ex.some(x => !complete(x))) startRest(ex?.rest || 90); else stopRest();
    render();
  },
  finish, end, shut,
  discard: () => { db.active = null; save(); stopRest(); sleep(); shut(); render(); },
  addlive: () => addDlg(true, 0),
  putlive: v => { db.active.ex.push(entry(v)); save(); shut(); A.go(db.active.ex.length - 1); },
  add: v => addDlg(false, +v),
  put: (v, d) => { db.program.days[d.j].list.push(v); save(); shut(); render(); },
  new: (v, d) => {
    const name = $('#nn').value.trim(), w = num($('#f-nw').value), sets = num($('#f-ns').value), top = $('#nt').checked;
    if (!name || w === null || (top && !w) || !(sets >= 1 && sets <= 10) || sets % 1) { $('#err').textContent = 'Bitte Name, Gewicht und Sätze (1 bis 10) prüfen.'; return; }
    const id = 'x' + Date.now();
    db.program.exercises[id] = { name, w, step: 2.5, rest: top ? 120 : 75, bar: false, warm: top ? 1 : 0, ...(top ? { type: 'top', lo: 4, hi: 8, bo: round(w * .85), boLo: 8, boHi: 10, drop: 20, dropTotal: 15 } : { type: 'set', lo: 10, hi: 15, sets, body: !w }) };
    if (v) A.putlive(id); else A.put(id, d);
  },
  edit: editDlg, saveex: saveEx,
  move: (v, d) => { const l = db.program.days[v].list, j = +d.j; [l[j - 1], l[j]] = [l[j], l[j - 1]]; save(); render(); },
  rm: (v, d) => { db.program.days[v].list.splice(d.j, 1); save(); render(); },
  open: v => openSes(+v),
  saveses: v => {
    const s = db.sessions.find(x => x.t === +v), ch = [...document.querySelectorAll('#dlg [data-h]')].map(i => [i.dataset.h.split(','), num(i.value)]);
    if (ch.some(([k, n]) => n === null || (k[2] === 'r' && (n < 1 || n % 1)))) { $('#err').textContent = 'Bitte gültige Zahlen eintragen.'; return; }
    ch.forEach(([k, n]) => s.ex[k[0]].sets[k[1]][k[2]] = n); save(); shut(); render();
  },
  delses: v => open(`<h1>Einheit löschen?</h1><p>Das lässt sich nicht rückgängig machen.</p><button class="big" data-a="dodel" data-v="${v}">Löschen</button><button class="big sec" data-a="shut">Abbrechen</button>`),
  dodel: v => { db.sessions = db.sessions.filter(s => s.t !== +v); save(); shut(); render(); },
  sleep: (v, d, b) => { const o = b.closest('dialog') ? bpEditing : draft; o.sleep = o.sleep === +v ? null : +v; b.parentNode.innerHTML = tenRow(o.sleep); },
  bpsave: v => bpSave(v ? +v : 0), bpedit: v => bpEdit(+v),
  bpdel: v => open(`<h1>Messung löschen?</h1><p>Das lässt sich nicht rückgängig machen.</p><button class="big" data-a="bpdodel" data-v="${v}">Löschen</button><button class="big sec" data-a="shut">Abbrechen</button>`),
  bpdodel: v => { db.bp = db.bp.filter(b => b.id !== +v); save(); shut(); render(); },
  plus: () => { rest = { end: Math.max(Date.now(), rest.end) + 30000, len: rest.len + 30, rang: false }; keepRest(); tick(); },
  skip: stopRest,
  export: exportData, import: () => $('#file').click(),
  doimport: () => { db = incoming; incoming = null; save(); shut(); render(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  // iOS erlaubt Ton nur nach einer Berührung.
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume(); } catch (_) {}
  A[b.dataset.a](b.dataset.v, b.dataset, b);
});
document.addEventListener('input', e => {
  const i = e.target;
  if (i.dataset.i !== undefined) {
    const v = num(i.value), f = i.dataset.f;
    if (f === 'w' && v === null) return;
    setVal(+i.dataset.i, f, f === 'r' ? (v ? Math.round(v) : null) : v);
    const x = db.active.ex[cur];
    x.sets.forEach((s, j) => { const o = $('#v' + j); if (o) o.textContent = load(EX(x.id), s.w); });
    if (+i.dataset.i === 0 && f === 'w' && EX(x.id)) $('#bar').innerHTML = heroLoad(EX(x.id), v);
  }
  if (i.id.startsWith('b-')) {
    if (!i.closest('dialog')) draft[i.id.slice(2)] = i.value;
    if (i.id === 'b-sys' && /^(1\d\d|2\d\d|[6-9]\d)$/.test(i.value) && !i.closest('dialog')) $('#view #b-dia').focus();
  }
  if (i.id === 'note') { EX(db.active.ex[cur].id).note = i.value; save(); }
  if (i.id === 'dirty') { db.active.ex[cur].dirty = i.checked; save(); }
  if (i.id === 'has25') { db.has25 = i.checked; save(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'chartsel') { chartId = e.target.value; render(); }
  if (e.target.id === 'file' && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ''; }
});
addEventListener('resize', () => tab === 'hist' ? chart() : tab === 'bp' && bpChart());

/* ---------- Leiste beim Scrollen verkleinern ---------- */
let lastY = 0;
addEventListener('scroll', () => {
  const y = Math.max(0, scrollY), end = y + innerHeight > document.documentElement.scrollHeight - 30;
  if (Math.abs(y - lastY) < 8) return;
  if (!(db.active && tab === 'train') && (!end || y < 40)) document.body.classList.toggle('mini', y > lastY && y > 40);
  lastY = y;
}, { passive: true });

/* ---------- Wischen zwischen Übungen ---------- */
let sw = null;
const V = $('#view');
V.addEventListener('touchstart', e => { sw = db.active && tab === 'train' && e.touches.length === 1 && !e.target.closest('.chips,input,textarea') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, on: null } : null; }, { passive: true });
V.addEventListener('touchmove', e => {
  if (!sw) return;
  const x = e.touches[0].clientX - sw.x, y = e.touches[0].clientY - sw.y;
  if (sw.on === null && Math.hypot(x, y) > 10) sw.on = Math.abs(x) > Math.abs(y) * 1.4;
  if (!sw.on) return;
  e.preventDefault();
  const edge = x > 0 ? cur === 0 : cur === db.active.ex.length - 1;
  sw.d = x; V.style.transform = `translateX(${x * (edge ? .15 : .7)}px)`;
}, { passive: false });
const drop = () => {
  if (!sw?.on) { sw = null; return; }
  const n = cur - Math.sign(sw.d), ok = Math.abs(sw.d) > 60 && n >= 0 && n < db.active.ex.length; sw = null;
  if (ok) A.go(n); else { V.style.transition = 'transform .35s cubic-bezier(.2,.9,.25,1)'; V.style.transform = ''; setTimeout(() => V.style.transition = '', 350); }
};
V.addEventListener('touchend', drop); V.addEventListener('touchcancel', drop);
$('#dlg').addEventListener('click', e => { if (e.target === e.currentTarget && e.clientY < e.currentTarget.getBoundingClientRect().top) shut(); });

if (db.active?.rest && db.active.rest.end > Date.now()) rest = { ...db.active.rest, rang: false };
if (db.active) cur = Math.max(0, db.active.ex.findIndex(e => !complete(e)));
render('in');
tick();
if (db.active) awake();
if (!window.PREVIEW && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
    // Installierte Apps bleiben oft tagelang offen: bei jeder Rückkehr nach einer neuen Version sehen.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}

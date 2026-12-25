// Planeador diario: acomoda los pasos en el horario y aprovecha los tiempos de espera.

const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();
const weekIndex = date => Math.floor((Date.parse(date + 'T00:00:00Z') / 864e5 + 3) / 7); // semanas que inician en lunes

function occurs(a, date) {
  if (a.freq.type === 'once') return a.freq.date === date;
  return a.freq.days.includes(weekday(date)) && weekIndex(date) % (a.freq.every || 1) === (a.freq.offset || 0) % (a.freq.every || 1);
}

const clash = (list, s, e) => list.find(b => s < b.end && e > b.start);

function firstGap(busy, from, dur, limit) {
  let s = from, c;
  while (s + dur <= limit) {
    c = clash(busy, s, s + dur);
    if (!c) return s;
    s = c.end;
  }
  return -1;
}

// Intenta colocar la cadena completa iniciando en `s`.
function tryChain(steps, s, win, busy, machines) {
  let t = s, slack = 0;
  const own = [], out = [], reserve = [];
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (st.type === 'wait') { out.push({ start: t, end: t + st.min }); t += st.min; continue; }
    const g = firstGap([...busy, ...own].sort((a, b) => a.start - b.start), t, st.min, win.end);
    if (g < 0 || (i === 0 && g !== s)) return null;
    slack += i ? g - t : 0;
    own.push({ start: g, end: g + st.min }); out.push({ start: g, end: g + st.min });
    t = g + st.min;
  }
  // Una máquina queda ocupada desde que se carga hasta que se vacía.
  for (let i = 0; i < steps.length; i++) {
    const m = steps[i].type === 'wait' && steps[i].machine;
    if (!m) continue;
    const r = { m, start: (out[i - 1] || out[i]).start, end: (out[i + 1] || out[i]).end };
    if (clash(machines.filter(x => x.m === m), r.start, r.end)) return null;
    reserve.push(r);
  }
  return { out, own, reserve, slack };
}

function place(steps, from, win, busy, machines) {
  let best = null;
  for (let s = Math.ceil(from / 5) * 5; s < win.end; s += 5) {
    const r = tryChain(steps, s, win, busy, machines);
    if (!r) continue;
    if (r.slack <= 15) return r;
    if (!best || r.slack < best.slack) best = r;
  }
  return best;
}

/**
 * tasks: tareas del día. Las que tienen `keep` conservan su horario; las demás se programan.
 * notBefore: minuto antes del cual se evita programar (para cambios hechos durante el día).
 */
function schedule(tasks, team, notBefore = 0) {
  const machines = [], busy = {};
  const spans = t => t.steps.filter(s => s.start != null);
  for (const e of team) {
    busy[e.id] = [];
    busy[e.id].push(...pausas(e).map(p => ({ start: p.start, end: p.end })));
  }
  for (const t of tasks) if (t.keep) {
    for (const s of spans(t)) if (s.type === 'active') for (const id of quienesDe(t)) busy[id]?.push(s);
    t.steps.forEach((s, i) => { if (s.type === 'wait' && s.machine && s.start != null) machines.push({ m: s.machine, start: (t.steps[i - 1] || s).start, end: (t.steps[i + 1] || s).end }); });
  }
  const chain = t => t.steps.some(s => s.type === 'wait');
  const order = t => (t.at ? 0 : quienesDe(t).length > 1 ? 1 : chain(t) ? 2 : 3); // lo que hacen juntas se acomoda antes: necesita a todas libres
  const todo = tasks.filter(t => !t.keep).sort((a, b) => order(a) - order(b) || (a.rank ?? 9) - (b.rank ?? 9) || a.name.localeCompare(b.name));
  for (const t of todo) {
    const van = team.filter(x => esDe(t, x.id));
    if (!van.length) continue;
    const win = { start: Math.max(...van.map(e => toMin(e.start))), end: Math.min(...van.map(e => toMin(e.end))) };
    const deps = tasks.filter(x => x !== t && van.some(e => esDe(x, e.id)) && (t.after || []).includes(x.key)).flatMap(spans).map(s => s.end);
    const base = Math.max(win.start, notBefore, ...deps);
    const wish = t.at && toMin(t.at) >= win.start ? Math.max(base, toMin(t.at)) : base;
    const b = van.flatMap(e => busy[e.id]);
    const r = place(t.steps, wish, win, b, machines) || (wish !== base && place(t.steps, base, win, b, machines)) || (notBefore && place(t.steps, win.start, win, b, machines)) || null;
    t.overflow = !r;
    t.steps.forEach((s, i) => { s.start = r ? r.out[i].start : null; s.end = r ? r.out[i].end : null; });
    if (r) { for (const e of van) busy[e.id].push(...r.own); machines.push(...r.reserve); }
  }
  return tasks;
}

/** Plan de un día. Es una función pura: todos los teléfonos calculan lo mismo con los mismos datos. */
function planDia(casa, date) {
  if (!casa.info.lista || date < casa.info.inicio) return [];
  const acts = Object.values(casa.acts).filter(a => !a.del && a.since <= date && (!a.until || a.until >= date) && occurs(a, date) && !casa.quitar[date + '|' + a.aid]?.on)
    .sort((a, b) => a.aid.localeCompare(b.aid));
  const team = Object.values(casa.team).filter(e => !e.baja || e.baja > date).sort((a, b) => a.id.localeCompare(b.id));
  const van = a => quienesDe(a).filter(id => team.some(e => e.id === id));
  const tasks = acts.filter(a => van(a).length).map(a => ({ id: date + '|' + a.aid, aid: a.aid, date, employeeId: van(a)[0], quienes: van(a), key: a.key, name: a.name, icon: a.icon, area: a.area, rank: a.rank, after: a.after, at: a.at, notes: a.notes, overflow: false,
    steps: a.steps.map(s => ({ ...s, start: null, end: null, status: s.type === 'active' ? 'pending' : '' })) }));
  return schedule(tasks, team);
}

/**
 * Reacomoda lo pendiente de una persona cuando algo se pospone.
 * Lo pospuesto se coloca primero, en cuanto se cumpla su nueva espera; lo demás se recorre a los huecos.
 * Lo que hacen juntas no se mueve, salvo que sea justo lo pospuesto (`actual`); `fija` es su nuevo horario ya decidido.
 * minDe convierte una hora ISO a minutos del día. Devuelve { idTarea: [[inicio, fin] por paso] }.
 */
function reacomodar(tasks, e, desde, minDe, team, actual, fija) {
  const win = { start: toMin(e.start), end: toMin(e.end) }, busy = pausas(e).map(p => ({ start: p.start, end: p.end })), machines = [], horas = {}, filas = [];
  for (const t of tasks) {
    if (!esDe(t, e.id)) { t.steps.forEach((s, i) => { if (s.type === 'wait' && s.machine && s.start != null) machines.push({ m: s.machine, start: (t.steps[i - 1] || s).start, end: (t.steps[i + 1] || s).end }); }); continue; }
    if (t.steps.some(s => s.status === 'skipped')) continue;
    const juntas = quienesDe(t).length > 1;
    if (juntas && (t.id !== actual || fija)) { t.steps.forEach((s, i) => { const [a, b] = t.id === actual ? fija[i] : [s.start, s.end]; if (s.type === 'active' && s.status === 'pending' && a != null) busy.push({ start: a, end: b }); }); continue; }
    const i0 = t.steps.findIndex(s => s.type === 'active' && s.status === 'pending'); if (i0 < 0) continue;
    const w = t.steps[i0 - 1], antes = t.steps[i0 - 2], espera = w?.type === 'wait' && antes?.doneAt;
    const listo = espera ? Math.max(desde, w.espera ? minDe(w.espera.hasta) : minDe(antes.doneAt) + w.min) : desde;
    filas.push({ t, juntas, i0, w: espera ? w : null, listo, pospuesta: !!(espera && w.espera), orden: espera ? 0 : t.steps[i0].startedAt ? 1 : t.at ? 2 : 3, ini: t.steps[i0].start ?? 9999 });
  }
  if (desde >= win.end) { // fuera de horario: solo se mueve lo pospuesto
    for (const f of filas) if (f.pospuesta) horas[f.t.id] = f.t.steps.map((s, i) => i === f.i0 ? [f.listo, f.listo + s.min] : [s.start, s.end]);
    return horas;
  }
  filas.sort((a, b) => a.orden - b.orden || (a.orden ? a.ini - b.ini : a.listo - b.listo));
  const fin = {}; // hora en que termina cada tarea, para respetar el orden (barrer antes que trapear)
  for (const f of filas) {
    const pasos = f.t.steps.slice(f.i0), previas = Math.max(0, ...(f.t.after || []).map(k => fin[k] || 0));
    const from = Math.max(f.listo, previas, f.orden === 2 ? toMin(f.t.at) : 0), otras = f.juntas ? team.filter(x => x.id !== e.id && esDe(f.t, x.id)) : [],
      r = place(pasos, from, { start: win.start, end: Math.min(win.end, ...otras.map(x => toMin(x.end))) }, [...busy, ...otras.flatMap(pausas)], machines);
    horas[f.t.id] = f.t.steps.map((s, i) => i < f.i0 ? [s.start, s.end] : r ? [r.out[i - f.i0].start, r.out[i - f.i0].end] : [null, null]);
    if (!r) continue;
    busy.push(...r.own); machines.push(...r.reserve); fin[f.t.key] = r.out.at(-1).end;
    if (f.w?.machine) machines.push({ m: f.w.machine, start: desde, end: r.out[0].end });
  }
  return horas;
}

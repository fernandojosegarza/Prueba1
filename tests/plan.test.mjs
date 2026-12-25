import test from 'node:test';
import assert from 'node:assert/strict';
import { telefono } from './cargar.mjs';
const { recommend, DEFAULT_PROFILE, CATALOG, schedule, occurs, addDays } = telefono();

const emp = (id, o = {}) => ({ id, name: id, days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', lunchStart: '14:00', lunchMin: 30, ...o });
const all = { ...DEFAULT_PROFILE, pets: 1, include: CATALOG.map(c => c.key) };
const tasksFor = (acts, date) => acts.filter(a => occurs(a, date)).map(a => ({ ...a, steps: a.steps.map(s => ({ ...s })) }));

function check(tasks, team) {
  for (const e of team) {
    const b = tasks.filter(t => t.employeeId === e.id).flatMap(t => t.steps.filter(s => s.type === 'active' && s.start != null)).sort((x, y) => x.start - y.start);
    for (let i = 1; i < b.length; i++) assert.ok(b[i].start >= b[i - 1].end, 'nadie hace dos cosas a la vez');
    for (const s of b) { assert.ok(s.start >= 480 && s.end <= 960, 'dentro del horario'); assert.ok(s.end <= 840 || s.start >= 870, 'respeta la comida'); }
  }
  const m = [];
  for (const t of tasks) t.steps.forEach((s, i) => { if (s.type === 'wait' && s.start != null) { assert.ok(t.steps[i + 1].start >= s.end, 'respeta la espera'); if (s.machine) m.push({ m: s.machine, start: t.steps[i - 1].start, end: t.steps[i + 1].end }); } });
  for (const x of m) for (const y of m) if (x !== y && x.m === y.m) assert.ok(x.end <= y.start || y.end <= x.start, 'una carga por máquina');
}

test('durante la espera de la lavadora se programan otras actividades', () => {
  const team = [emp('a')], tasks = tasksFor(recommend(DEFAULT_PROFILE, team), '2026-12-21');
  schedule(tasks, team); check(tasks, team);
  const wash = tasks.find(t => t.key === 'ropa'); assert.ok(wash);
  const w = wash.steps[1];
  assert.ok(tasks.some(t => t !== wash && t.steps.some(s => s.start >= w.start && s.end <= w.end)));
});
test('todo el catálogo, dos personas, cuatro semanas: sin traslapes', () => {
  const team = [emp('a'), emp('b', { days: [3, 4, 5, 6, 0] })], acts = recommend(all, team);
  for (let i = 0; i < 28; i++) { const t = tasksFor(acts, addDays('2026-12-21', i)); schedule(t, team); check(t, team); }
});
test('barrer va antes que trapear', () => {
  const team = [emp('a')], acts = recommend(DEFAULT_PROFILE, team); let seen = 0;
  for (let i = 0; i < 6; i++) { const t = tasksFor(acts, addDays('2026-12-21', i)); schedule(t, team); const b = t.find(x => x.key === 'barrer'), m = t.find(x => x.key === 'trapear'); if (b && m && !m.overflow) { seen++; assert.ok(m.steps[0].start >= b.steps[0].end); } }
  assert.ok(seen);
});
test('cubre las cargas de ropa recomendadas aunque trabaje pocos días', () => {
  const acts = recommend({ ...DEFAULT_PROFILE, include: ['ropa'] }, [emp('a', { days: [1, 4] })]);
  assert.equal(acts.reduce((n, a) => n + a.freq.days.length, 0), 5);
});
test('lo que no cabe se marca, no se encima', () => {
  const team = [emp('a', { start: '08:00', end: '09:30', lunchMin: 0 })], t = tasksFor(recommend(all, team), '2026-12-21');
  schedule(t, team); assert.ok(t.some(x => x.overflow)); 
});
test('los descansos quedan libres y descuentan el trabajo efectivo', () => {
  const T = telefono(), e = emp('a', { rest1Min: 45, rest1At: '', rest2Min: 20, rest2At: '15:00' }), p = T.pausas(e);
  assert.equal(p.length, 3); assert.ok(!p.some(x => x.mal)); assert.equal(T.capacity(e), 480 - 30 - 45 - 20);
  const acts = recommend(all, [e]);
  for (let i = 0; i < 14; i++) { const t = tasksFor(acts, addDays('2026-12-21', i)); schedule(t, [e]); check(t, [e]); for (const s of t.flatMap(x => x.steps)) if (s.type === 'active' && s.start != null) for (const x of p) assert.ok(s.end <= x.start || s.start >= x.end, 'nada durante el descanso'); }
  assert.ok(T.pausas({ ...e, rest2Min: 100, rest2At: '' }).some(x => x.mal));
});
test('lavavajillas: menos trabajo que a mano y la espera se aprovecha', () => {
  const team = [emp('a')], con = d => recommend({ ...DEFAULT_PROFILE, include: ['trastes', 'camas', 'barrer', 'sacudir', 'banos'], dishes: d }, team), min = l => l.find(a => a.key === 'trastes').steps.reduce((s, x) => s + (x.type === 'active' ? x.min : 0), 0);
  assert.ok(min(con('maquina')) < min(con('mano'))); assert.equal(con('mano').find(a => a.key === 'trastes').steps.length, 1);
  const t = tasksFor(con('maquina'), '2026-12-21'); schedule(t, team); check(t, team); const w = t.find(x => x.key === 'trastes').steps[1];
  assert.ok(t.some(x => x.key !== 'trastes' && x.steps.some(s => s.start >= w.start && s.end <= w.end)));
});

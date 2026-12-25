import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { telefono } from './cargar.mjs';
// GitHub simulado: archivos con sha y rechazo 409 si alguien guardó antes.
export function github({ privado = true } = {}) {
  const f = new Map(); let red = true; const sha = s => createHash('sha1').update(s).digest('hex');
  const r = (status, d) => ({ ok: status < 300, status, json: async () => structuredClone(d) });
  const fetch = async (url, o) => {
    if (!red) throw new TypeError('sin red');
    await new Promise(z => setTimeout(z, 1));
    if (o.headers.Authorization !== 'Bearer clave') return r(401, {});
    const p = new URL(url).pathname.replace('/repos/u/casa-datos', '');
    if (!p) return r(200, { private: privado, permissions: { push: true } });
    const n = p.replace('/contents/', '');
    if (o.method === 'PUT') { const b = JSON.parse(o.body), v = f.get(n); if (v ? b.sha !== v.sha : b.sha) return r(v ? 409 : 422, {}); const t = Buffer.from(b.content, 'base64').toString(); f.set(n, { t, sha: sha(t + Math.random()) }); return r(200, { content: { sha: f.get(n).sha } }); }
    if (n === 'datos') return f.size ? r(200, [...f].map(([k, v]) => ({ name: k.slice(6), sha: v.sha }))) : r(404, {});
    if (!f.has(n)) return r(404, {});
    return o.headers.Accept.includes('raw') ? r(200, JSON.parse(f.get(n).t)) : r(200, { sha: f.get(n).sha, content: Buffer.from(f.get(n).t).toString('base64') });
  };
  return { fetch, f, red: v => { red = v; } };
}
const enlace = () => ({ repo: 'u/casa-datos', clave: 'clave' }), plano = x => JSON.parse(JSON.stringify(x));
const persona = (id, name) => ({ id, name, days: [0, 1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', lunchStart: '14:00', lunchMin: 30 });
async function casa(gh) {
  const a = telefono(gh.fetch); a.D.yo = { rol: 'admin', id: 'admin' }; a.D.enlace = enlace();
  const team = [persona('1', 'Lupita'), persona('2', 'Rosa')];
  a.crearPlan('Casa', a.DEFAULT_PROFILE, team, a.recommend(a.DEFAULT_PROFILE, team)); await a.sincronizar(); assert.equal(a.D.estado, 'bien', a.D.aviso);
  const entra = async e => { const t = telefono(gh.fetch), i = t.leerInvitacion(a.invitacion({ id: e.id, rol: 'empleada' })); t.D.enlace = i.enlace; t.D.yo = i.yo; await t.sincronizar(); return t; };
  const [l, r] = a.equipo(); return { a, l: await entra(l), r: await entra(r), L: l, R: r };
}
const simple = (t, id) => t.tareas(t.hoyLocal()).filter(x => x.employeeId === id && x.steps.length === 1 && x.status === 'pending');

test('el administrador ve lo que terminó cada empleada', async () => {
  const gh = github(), { a, l, r, L, R } = await casa(gh);
  assert.deepEqual(plano(l.tareas(l.hoyLocal())), plano(a.tareas(a.hoyLocal())), 'mismo plan en todos los teléfonos');
  l.marcar(simple(l, L.id)[0].id, 0, 'done', { realMin: 21, issue: 'Faltó jabón' }); r.marcar(simple(r, R.id)[0].id, 0, 'skip', { reason: 'No había agua' });
  await Promise.all([l.sincronizar(), r.sincronizar()]); await a.sincronizar();
  const rep = a.reporte(a.hoyLocal(), a.hoyLocal()); assert.equal(rep.total.done, 1); assert.equal(rep.total.skipped, 1); assert.equal(rep.total.realMin, 21); assert.equal(rep.comments.length, 2);
});
test('sin internet guarda y luego envía; nada se pierde al chocar', async () => {
  const gh = github(), { a, l, L } = await casa(gh), l2 = telefono(gh.fetch); l2.D.enlace = enlace(); l2.D.yo = { rol: 'empleada', id: L.id }; await l2.sincronizar();
  const [x, y] = simple(l, L.id); gh.red(false); l.marcar(x.id, 0, 'done', { realMin: 5 }); await l.sincronizar(); assert.equal(l.D.estado, 'sin-red'); assert.equal(Object.keys(l.D.sucio).length, 1);
  gh.red(true); l2.marcar(y.id, 0, 'done', { realMin: 6 }); await l2.sincronizar(); await l.sincronizar(); await a.sincronizar();
  assert.equal(a.reporte(a.hoyLocal(), a.hoyLocal()).total.done, 2);
});
test('editar o quitar una tarea conserva lo ya hecho', async () => {
  const gh = github(), { a, l, L } = await casa(gh), x = simple(l, L.id)[0]; l.marcar(x.id, 0, 'done', { realMin: 5 }); await l.sincronizar(); await a.sincronizar();
  a.quitarActividad(a.actividades().find(z => z.aid === x.aid).id); await a.sincronizar(); await l.sincronizar();
  for (const t of [a, l]) assert.equal(t.tareas(t.hoyLocal()).find(z => z.id === x.id).status, 'done');
  assert.ok(!l.tareas(l.addDays(l.hoyLocal(), 1)).some(z => z.aid === x.aid));
});
test('deshacer se respeta en los otros teléfonos', async () => {
  const gh = github(), { a, l, L } = await casa(gh), x = simple(l, L.id)[0]; l.marcar(x.id, 0, 'done', { realMin: 5 }); await l.sincronizar(); await a.sincronizar(); l.marcar(x.id, 0, 'undo'); await l.sincronizar(); await a.sincronizar();
  assert.equal(a.reporte(a.hoyLocal(), a.hoyLocal()).total.done, 0);
});
test('rechaza un repositorio público y una clave mala', async () => {
  await assert.rejects(telefono(github({ privado: false }).fetch).probarEnlace(enlace()), /público/);
  await assert.rejects(telefono(github().fetch).probarEnlace({ repo: 'u/casa-datos', clave: 'x' }), /clave/);
  assert.throws(() => telefono().leerInvitacion('hola'), /no es válida/);
});
test('las empleadas no descargan el avance de otras', async () => {
  const gh = github(), { l, r, L, R } = await casa(gh); r.marcar(simple(r, R.id)[0].id, 0, 'done', { realMin: 5 }); await r.sincronizar(); await l.sincronizar(); assert.ok(!Object.keys(l.D.avance).some(k => k.includes(R.id)));
});
test('el ejemplo carga con tareas hechas', () => { const t = telefono(); t.cargarEjemplo(); assert.ok(t.reporte(t.addDays(t.hoyLocal(), -6), t.hoyLocal()).total.done > 20); });
test('pasar el perfil: tareas a la nueva, historial a la anterior', async () => {
  const gh = github(), { a, l, L } = await casa(gh), x = simple(l, L.id)[0]; l.marcar(x.id, 0, 'done', { realMin: 5 }); await l.sincronizar(); await a.sincronizar();
  const antes = a.actividades().filter(z => z.employeeId === L.id).length, id = a.pasarPerfil(L.id, { nombre: 'Carmen' }); await a.sincronizar();
  assert.equal(a.actividades().filter(z => z.employeeId === id).length, antes); assert.equal(a.actividades().filter(z => z.employeeId === L.id).length, 0);
  assert.equal(a.tareas(a.hoyLocal()).find(z => z.id === x.id).employeeId, L.id, 'lo hecho sigue siendo de Lupita');
  assert.ok(a.tareas(a.hoyLocal()).some(z => z.employeeId === id)); assert.ok(!a.tareas(a.addDays(a.hoyLocal(), 1)).some(z => z.employeeId === L.id));
  const c = telefono(gh.fetch), i = c.leerInvitacion(a.invitacion({ id, rol: 'empleada' })); c.D.enlace = i.enlace; c.D.yo = i.yo; await c.sincronizar(); assert.ok(simple(c, id).length);
  await l.sincronizar(); assert.equal(l.D.casa.team[L.id].baja, a.hoyLocal());
});
test('ropa húmeda: se pospone, se abre el hueco y el administrador lo ve', async () => {
  const gh = github(), { a, l, L } = await casa(gh), hoy = l.hoyLocal(), hora = m => new Date(hoy + 'T00:00:00').getTime() + m * 6e4;
  // una tarea de lavado garantizada para hoy
  a.guardarActividad({ key: 'ropa', name: 'Lavar edredón', icon: 'washer', area: 'ropa', employeeId: L.id, freq: { type: 'once', date: hoy }, steps: [{ name: 'Meter', type: 'active', min: 10 }, { name: 'Lavadora', type: 'wait', min: 50, machine: 'lavadora' }, { name: 'Pasar', type: 'active', min: 5 }, { name: 'Secadora', type: 'wait', min: 60, machine: 'secadora' }, { name: 'Doblar', type: 'active', min: 20 }] });
  await a.sincronizar(); await l.sincronizar();
  const id = l.tareas(hoy).find(t => t.name === 'Lavar edredón').id;
  assert.throws(() => l.posponer(id, 4, 30, hora(600)), /no se puede/);
  l.marcar(id, 0, 'done', { realMin: 10 }, hora(490)); l.marcar(id, 2, 'done', { realMin: 5 }, hora(545));
  l.posponer(id, 4, 30, hora(605)); l.posponer(id, 4, 20, hora(636));
  await l.sincronizar(); await a.sincronizar();
  assert.deepEqual(plano(a.tareas(hoy)), plano(l.tareas(hoy)), 'los dos ven el mismo horario');
  const ts = a.tareas(hoy).filter(t => t.employeeId === L.id), t = ts.find(x => x.id === id), e = a.D.casa.team[L.id];
  assert.ok(t.steps[4].start >= 656, 'regresa cuando se cumple la espera'); assert.equal(t.steps[3].espera.veces, 2); assert.equal(t.steps[3].espera.total, 50);
  const b = ts.flatMap(x => x.steps.filter(s => s.type === 'active' && s.status === 'pending' && s.start != null)).sort((x, y) => x.start - y.start);
  assert.ok(b.length > 1); for (let i = 1; i < b.length; i++) assert.ok(b[i].start >= b[i - 1].end, 'sin encimarse');
  for (const s of b) { assert.ok(s.start >= 636 && s.end <= 960); for (const p of a.pausas(e)) assert.ok(s.end <= p.start || s.start >= p.end, 'respeta descansos'); }
  assert.ok(a.reporte(hoy, hoy).comments.some(c => c.kind === 'snooze'));
  l.marcar(id, 4, 'done', { realMin: 20 }, hora(680)); assert.equal(l.tareas(hoy).find(x => x.id === id).status, 'done');
  l.marcar(id, 2, 'undo'); assert.ok(!l.tareas(hoy).find(x => x.id === id).steps[3].espera);
});
test('tareas juntas: misma hora, una marca vale para las dos', async () => {
  const gh = github(), { a, l, r, L, R } = await casa(gh), hoy = a.hoyLocal(), hora = m => new Date(hoy + 'T00:00:00').getTime() + m * 6e4;
  const base = { icon: 'star', area: 'otros', employeeId: L.id, con: [R.id], steps: [{ name: '', type: 'active', min: 40 }] };
  a.guardarPersona({ ...R, start: '09:00' });
  a.guardarActividad({ ...base, name: 'Mover muebles', freq: { type: 'weekly', days: [0, 1, 2, 3, 4, 5, 6], every: 1 } });
  a.guardarActividad({ ...base, name: 'Lavar cortinas', freq: { type: 'once', date: hoy }, steps: [{ name: 'Meter', type: 'active', min: 10 }, { name: 'Secadora', type: 'wait', min: 40, machine: 'secadora' }, { name: 'Colgar', type: 'active', min: 20 }] });
  await a.sincronizar(); await l.sincronizar(); await r.sincronizar();
  for (let d = 0; d < 7; d++) for (const e of a.equipo()) {
    const b = a.tareas(a.addDays(hoy, d)).filter(t => a.esDe(t, e.id)).flatMap(t => t.steps.filter(s => s.type === 'active' && s.start != null)).sort((x, y) => x.start - y.start);
    for (let i = 1; i < b.length; i++) assert.ok(b[i].start >= b[i - 1].end, 'sin encimarse'); for (const s of b) for (const p of a.pausas(e)) assert.ok(s.end <= p.start || s.start >= p.end);
  }
  const de = (t, n) => t.tareas(hoy).find(x => x.name === n), m = de(l, 'Mover muebles');
  assert.ok(m.steps[0].start >= 540, 'cuando las dos ya llegaron'); assert.equal(a.nombresDe(m), 'Lupita y Rosa');
  r.marcar(m.id, 0, 'done', { realMin: 35 }, hora(600)); await r.sincronizar(); await l.sincronizar(); await a.sincronizar();
  assert.equal(de(l, 'Mover muebles').status, 'done', 'Lupita ve lo que marcó Rosa'); assert.equal(de(a, 'Mover muebles').steps[0].by, R.id);
  l.marcar(m.id, 0, 'undo'); await l.sincronizar(); await r.sincronizar(); assert.equal(de(r, 'Mover muebles').status, 'pending', 'el último cambio gana');
  assert.ok(a.reporte(hoy, hoy).people.every(p => p.total > 0));
  const c = de(l, 'Lavar cortinas'); l.marcar(c.id, 0, 'done', { realMin: 10 }, hora(560)); l.posponer(c.id, 2, 30, hora(605)); await l.sincronizar(); await r.sincronizar(); await a.sincronizar();
  assert.equal(de(r, 'Lavar cortinas').steps[2].start, de(l, 'Lavar cortinas').steps[2].start, 'pospuesta para las dos'); assert.ok(de(r, 'Lavar cortinas').steps[2].start >= 635);
  for (const e of a.equipo()) { const b = a.tareas(hoy).filter(t => a.esDe(t, e.id)).flatMap(t => t.steps.filter(s => s.type === 'active' && s.status === 'pending' && s.start != null)).sort((x, y) => x.start - y.start); for (let i = 1; i < b.length; i++) assert.ok(b[i].start >= b[i - 1].end, 'sin encimarse tras posponer'); }
  assert.throws(() => { a.guardarPersona({ ...R, days: [1] }); a.guardarActividad({ ...base, name: 'X', freq: { type: 'weekly', days: [1, 2], every: 1 } }); }, /Rosa no trabaja: Mar/);
  const id = a.pasarPerfil(R.id, { nombre: 'Carmen' }); assert.equal(a.nombresDe(a.actividades().find(x => x.name === 'Mover muebles')), 'Lupita y Carmen'); assert.ok(id);
});

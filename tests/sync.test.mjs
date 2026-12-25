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

import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE } from '../core/catalog.js';
process.env.PORT = '0'; process.env.DB_FILE = ':memory:';
const { server } = await import('../server.js');
await new Promise(r => server.listening ? r() : server.once('listening', r));
const base = `http://localhost:${server.address().port}/api`;
test.after(() => server.close());

function client() {
  let cookie = '';
  return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return { status: r.status, ...(await r.json()) };
  };
}
const person = (id, login) => ({ id, name: login, login, pin: '123456', days: [0, 1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', lunchStart: '14:00', lunchMin: 30 });

async function house(n) {
  const admin = client();
  assert.equal((await admin('POST', '/register', { home: 'Casa ' + n, name: 'Admin', email: `a${n}@x.mx`, password: 'clave-larga', tz: 'America/Monterrey' })).status, 200);
  const team = [person('t1', `lupita${n}`), person('t2', `rosa${n}`)];
  const { activities } = await admin('POST', '/recommend', { profile: DEFAULT_PROFILE, team });
  const s = await admin('POST', '/setup', { profile: DEFAULT_PROFILE, team, activities });
  assert.equal(s.status, 200, s.error);
  const emp = client(); assert.equal((await emp('POST', '/login', { login: `lupita${n}`, password: '123456' })).status, 200);
  return { admin, emp };
}

test('flujo completo: plan, avance, comentario y reporte', async () => {
  const { admin, emp } = await house(1);
  const my = await emp('GET', '/my');
  assert.equal(my.days.length, 7);
  const today = my.days[3]; assert.ok(today.tasks.length); assert.ok(my.days[6].tasks.length, 've 3 días adelante');
  const [a, b] = today.tasks.filter(t => t.steps.length === 1);
  assert.equal((await emp('POST', `/tasks/${a.id}/step`, { i: 0, action: 'done', realMin: 33, issue: 'Faltó jabón' })).task.status, 'done');
  assert.equal((await emp('POST', `/tasks/${b.id}/step`, { i: 0, action: 'skip', reason: '' })).status, 400, 'el motivo es obligatorio');
  assert.equal((await emp('POST', `/tasks/${b.id}/step`, { i: 0, action: 'skip', reason: 'No había agua' })).task.status, 'skipped');
  const r = await admin('GET', '/report');
  assert.equal(r.total.done, 1); assert.equal(r.total.skipped, 1); assert.equal(r.total.realMin, 33);
  assert.deepEqual(r.comments.map(c => c.text).sort(), ['Faltó jabón', 'No había agua']);
  // Adelantar una actividad de mañana
  const f = my.days[4].tasks.find(t => t.steps.length === 1);
  assert.equal((await emp('POST', `/tasks/${f.id}/step`, { i: 0, action: 'done', realMin: 10 })).status, 200);
  // Editar actividades no borra lo ya reportado
  const { activities } = await admin('GET', '/activities'); const act = activities.find(x => x.id === a.activityId);
  assert.equal((await admin('PUT', `/activities/${act.id}`, { ...act, name: 'Otro nombre' })).status, 200);
  assert.ok((await admin('GET', '/day')).tasks.find(t => t.id === a.id && t.status === 'done'));
  assert.ok((await admin('GET', `/day?date=${my.days[5].date}`)).tasks.some(t => t.name === 'Otro nombre') || !my.days[5].tasks.some(t => t.activityId === act.id));
});
test('los pasos se hacen en orden', async () => {
  const { admin, emp } = await house(2); const { team } = await admin('GET', '/team');
  await admin('POST', '/activities', { name: 'Edredón', icon: 'washer', area: 'ropa', employeeId: team[0].id, freq: { type: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] }, steps: [{ name: 'Meter', type: 'active', min: 5 }, { name: 'Espera', type: 'wait', min: 40, machine: 'lavadora' }, { name: 'Sacar', type: 'active', min: 5 }] });
  const t = (await emp('GET', '/my')).days[4].tasks.find(x => x.name === 'Edredón');
  assert.equal((await emp('POST', `/tasks/${t.id}/step`, { i: 2, action: 'done', realMin: 5 })).status, 400);
  await emp('POST', `/tasks/${t.id}/step`, { i: 0, action: 'done', realMin: 5 });
  assert.equal((await emp('POST', `/tasks/${t.id}/step`, { i: 2, action: 'done', realMin: 5 })).task.status, 'done');
});
test('permisos: cada quien ve solo lo suyo', async () => {
  const { admin, emp } = await house(3), other = await house(4);
  assert.equal((await emp('GET', '/report')).status, 403);
  assert.equal((await client()('GET', '/my')).status, 401);
  const { activities, team } = await other.admin('GET', '/activities');
  assert.equal((await admin('PUT', `/activities/${activities[0].id}`, activities[0])).status, 404);
  assert.equal((await admin('PUT', `/team/${team[0].id}`, { ...team[0] })).status, 404);
  const t = (await other.emp('GET', '/my')).days[3].tasks[0];
  assert.equal((await emp('POST', `/tasks/${t.id}/step`, { i: 0, action: 'start' })).status, 404);
  const rosa = client(); await rosa('POST', '/login', { login: 'rosa4', password: '123456' });
  assert.equal((await rosa('POST', `/tasks/${t.id}/step`, { i: 0, action: 'start' })).status, 404);
  assert.ok(!JSON.stringify(await admin('GET', '/team')).includes('"pass"'));
});
test('desactivar a alguien cierra su sesión', async () => {
  const { admin, emp } = await house(5); const { team } = await admin('GET', '/team');
  await admin('PUT', `/team/${team[0].id}`, { ...team[0], active: false });
  assert.equal((await emp('GET', '/my')).status, 401);
});
test('bloquea tras varios PIN incorrectos', async () => {
  await house(6); const c = client(); let s;
  for (let i = 0; i < 7; i++) s = (await c('POST', '/login', { login: 'lupita6', password: '000000' })).status;
  assert.equal(s, 429);
});
test('no sirve archivos fuera de lo público', async () => {
  for (const p of ['/core/..%2fserver.js', '/..%2fserver.js', '/..%2fpackage.json']) assert.equal((await fetch(base.replace('/api', '') + p)).status, 404);
});

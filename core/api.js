// Reglas de negocio y permisos. No conoce HTTP ni la base de datos: recibe `db`, reloj y funciones de cifrado.
import { AREAS, CATALOG, recommend, capacity, activeMin, toMin } from './catalog.js';
import { addDays, occurs, schedule, weekday } from './planner.js';

export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (msg, status = 400) => { throw new ApiError(status, msg); };

const HORIZON = 7;       // días que se planean por adelantado
export const WINDOW = 3; // días antes y después que ve la empleada

const str = (v, max, label, min = 0) => {
  const s = String(v ?? '').trim();
  if (s.length < min) fail(`Falta: ${label}`);
  if (s.length > max) fail(`${label}: máximo ${max} caracteres`);
  return s;
};
const int = (v, lo, hi, label) => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < lo || n > hi) fail(`${label}: debe estar entre ${lo} y ${hi}`); return n; };
const hhmm = (v, label) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : fail(`${label}: hora no válida`);
const isDate = v => /^\d{4}-\d\d-\d\d$/.test(v || '') && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;
const dateOf = (v, label = 'Fecha') => isDate(v) ? v : fail(`${label} no válida`);
const daysOf = v => { const d = [...new Set((Array.isArray(v) ? v : []).map(Number))].filter(n => n >= 0 && n <= 6 && Number.isInteger(n)).sort(); return d.length ? d : fail('Elige al menos un día'); };

export function taskStatus(t) {
  const a = t.steps.filter(s => s.type === 'active');
  if (a.some(s => s.status === 'skipped')) return 'skipped';
  if (a.every(s => s.status === 'done')) return 'done';
  return a.some(s => s.status === 'done' || s.startedAt) ? 'progress' : 'pending';
}
const touched = t => t.cancelled || taskStatus(t) !== 'pending';

export function createApi({ db, now = () => new Date(), hash, verify, newId }) {
  const inHouse = (coll, hid) => db.all(coll).filter(x => x.hid === hid);
  const local = hid => { // fecha y minuto actuales en la zona horaria de la casa
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: db.get('households', hid).tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now()).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
  };
  const team = (hid, all) => inHouse('users', hid).filter(u => u.role === 'employee' && (all || u.active));
  const pub = u => { const { pass, ...rest } = u; return rest; };
  const own = (coll, id, hid) => { const x = db.get(coll, id); return x && x.hid === hid ? x : fail('No encontrado', 404); };

  // ---------- Planeación ----------
  function newTask(a, date) {
    return { id: newId(), hid: a.hid, date, employeeId: a.employeeId, activityId: a.id, rev: a.rev, key: a.key, name: a.name, icon: a.icon, area: a.area, rank: a.rank, after: a.after, at: a.at, notes: a.notes, overflow: false,
      steps: a.steps.map(s => ({ ...s, start: null, end: null, status: s.type === 'active' ? 'pending' : undefined })) };
  }
  function planDate(hid, date, today, minute) {
    const all = inHouse('tasks', hid).filter(t => t.date === date), acts = inHouse('activities', hid), staff = team(hid);
    const keep = [];
    for (const t of all) {
      const a = db.get('activities', t.activityId);
      const same = a && a.active && a.rev === t.rev && staff.some(e => e.id === t.employeeId && e.days.includes(weekday(date)));
      if (touched(t) || (date === today && same && !t.overflow)) keep.push(t); else db.del('tasks', t.id);
    }
    const fresh = acts.filter(a => a.active && a.since <= date && occurs(a, date) && !keep.some(t => t.activityId === a.id)
      && staff.some(e => e.id === a.employeeId && (a.freq.type === 'once' || e.days.includes(weekday(date))))).map(a => newTask(a, date));
    const list = [...keep.filter(t => !t.cancelled).map(t => ({ ...t, keep: true })), ...fresh];
    schedule(list, staff, date === today && all.length ? minute : 0);
    for (const t of fresh) db.put('tasks', t);
    db.put('days', { id: `${hid}|${date}`, hid, date });
  }
  function ensureDays(hid) {
    const h = db.get('households', hid);
    if (!h.ready) return;
    const { date: today, min } = local(hid);
    let d = h.plannedTo ? addDays(h.plannedTo, 1) : h.start;
    const to = addDays(today, HORIZON);
    if (d > to) return;
    for (; d <= to; d = addDays(d, 1)) if (!db.get('days', `${hid}|${d}`)) planDate(hid, d, today, min);
    db.put('households', { ...h, plannedTo: to });
  }
  function replan(hid) {
    ensureDays(hid);
    const { date: today, min } = local(hid);
    for (let i = 0; i <= HORIZON; i++) planDate(hid, addDays(today, i), today, min);
  }
  const tasksOn = (hid, date) => inHouse('tasks', hid).filter(t => t.date === date && !t.cancelled).map(t => ({ ...t, status: taskStatus(t) }));

  // ---------- Validación ----------
  function cleanProfile(p = {}) {
    return { adults: int(p.adults, 1, 15, 'Adultos'), kids: int(p.kids, 0, 15, 'Niños'), babies: int(p.babies, 0, 6, 'Bebés'), bedrooms: int(p.bedrooms, 1, 15, 'Recámaras'), bathrooms: int(p.bathrooms, 1, 12, 'Baños'),
      levels: int(p.levels, 1, 5, 'Pisos de la casa'), pets: int(p.pets, 0, 15, 'Mascotas'), dryer: p.dryer === 'tendedero' ? 'tendedero' : 'secadora', washMin: int(p.washMin, 10, 180, 'Minutos de lavadora'), dryMin: int(p.dryMin, 10, 300, 'Minutos de secado'),
      include: CATALOG.map(c => c.key).filter(k => (p.include || []).includes(k)) };
  }
  function cleanEmployee(b) {
    const e = { name: str(b.name, 40, 'Nombre', 1), days: daysOf(b.days), start: hhmm(b.start, 'Entrada'), end: hhmm(b.end, 'Salida'), lunchStart: hhmm(b.lunchStart || '14:00', 'Hora de comida'), lunchMin: int(b.lunchMin ?? 0, 0, 120, 'Minutos de comida') };
    if (toMin(e.end) - toMin(e.start) < 60) fail('La salida debe ser al menos una hora después de la entrada');
    return e;
  }
  const loginName = v => { const s = str(v, 80, 'Usuario', 3).toLowerCase(); return /^[a-z0-9._@+-]+$/.test(s) ? s : fail('Usuario: solo letras sin acento, números, punto o guion'); };
  const freeLogin = (login, id) => { if (db.all('users').some(u => u.login === login && u.id !== id)) fail(`El usuario "${login}" ya existe. Prueba con otro.`, 409); return login; };
  const pin = v => /^\d{6}$/.test(String(v ?? '')) ? String(v) : fail('El PIN debe tener 6 números');
  function cleanActivity(b, hid) {
    const staff = team(hid);
    if (!staff.some(e => e.id === b.employeeId)) fail('Elige a quién le toca');
    const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 12).map(s => ({ name: str(s.name, 80, 'Nombre del paso', 1), type: s.type === 'wait' ? 'wait' : 'active', min: int(s.min, 1, 480, 'Minutos'), machine: s.type === 'wait' ? str(s.machine, 20, 'Máquina') : '' }));
    if (!steps.some(s => s.type === 'active')) fail('Agrega al menos un paso de trabajo');
    if (steps[0].type === 'wait') fail('El primer paso no puede ser una espera');
    const f = b.freq || {}, every = [1, 2, 4].includes(+f.every) ? +f.every : 1;
    const freq = f.type === 'once' ? { type: 'once', date: dateOf(f.date) } : { type: 'weekly', days: daysOf(f.days), every, offset: int(f.offset || 0, 0, 3, 'Semana') % every };
    const c = CATALOG.find(x => x.key === b.key);
    return { key: c?.key || '', rank: c?.rank ?? 9, after: c?.after || [], name: str(b.name, 60, 'Nombre', 1), icon: /^[a-z]{1,12}$/.test(b.icon) ? b.icon : 'star', area: AREAS[b.area] ? b.area : 'otros', employeeId: b.employeeId, at: b.at ? hhmm(b.at, 'Hora') : '', notes: str(b.notes, 400, 'Indicaciones'), why: str(b.why, 120, 'Motivo'), steps, freq };
  }
  const addEmployee = (b, hid) => {
    const e = cleanEmployee(b), login = freeLogin(loginName(b.login)), n = team(hid, true).length;
    const u = { id: newId(), hid, role: 'employee', ...e, login, pass: hash(pin(b.pin)), color: n % 6, active: true };
    db.put('users', u); return u;
  };

  // ---------- Rutas ----------
  const pubRoutes = {
    'POST /register'(b) {
      const login = str(b.email, 80, 'Correo', 5).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) fail('Correo no válido');
      const pw = String(b.password ?? '');
      if (pw.length < 8 || pw.length > 200) fail('La contraseña debe tener al menos 8 caracteres');
      freeLogin(login);
      let tz = 'America/Monterrey';
      try { new Intl.DateTimeFormat('es', { timeZone: b.tz }); tz = b.tz || tz; } catch { /* zona desconocida: se usa la predeterminada */ }
      const hid = newId();
      const u = { id: newId(), hid, role: 'admin', name: str(b.name, 40, 'Tu nombre', 1), login, pass: hash(pw), active: true };
      db.put('households', { id: hid, name: str(b.home, 40, 'Nombre de la casa', 1), tz, ready: false });
      db.put('users', u);
      return { user: pub(u), session: u.id };
    },
    'POST /login'(b) {
      const login = String(b.login ?? '').trim().toLowerCase();
      const u = db.all('users').find(x => x.login === login);
      const ok = verify(String(b.password ?? ''), u?.pass);
      if (!u || !ok || !u.active) fail('Usuario o contraseña incorrectos', 401);
      return { user: pub(u), session: u.id };
    },
  };
  const adminRoutes = {
    'POST /recommend'(b) {
      const staff = (b.team || []).slice(0, 10).map(e => ({ id: String(e.id), ...cleanEmployee(e) }));
      return { activities: recommend(cleanProfile(b.profile), staff) };
    },
    // Guarda el cuestionario. Si la casa ya existía, conserva el equipo y las actividades propias.
    'POST /setup'(b, u) {
      const hid = u.hid, h = db.get('households', hid), profile = cleanProfile(b.profile), ids = {};
      const list = (b.team || []).slice(0, 10);
      if (!list.length) fail('Agrega al menos una persona');
      const isNew = e => !team(hid).some(x => x.id === e.id);
      const names = list.filter(isNew).map(e => { cleanEmployee(e); pin(e.pin); return freeLogin(loginName(e.login)); });
      if (new Set(names).size < names.length) fail('Cada persona necesita un usuario distinto');
      if (!(b.activities || []).length) fail('Deja al menos una actividad');
      for (const e of list) ids[e.id] = isNew(e) ? addEmployee(e, hid).id : e.id;
      const today = local(hid).date;
      const acts = b.activities.slice(0, 80).map(a => cleanActivity({ ...a, employeeId: ids[a.employeeId] }, hid));
      for (const a of inHouse('activities', hid)) if (a.active && a.key) db.put('activities', { ...a, active: false });
      for (const a of acts) db.put('activities', { id: newId(), hid, rev: 1, since: today, active: true, ...a });
      db.put('households', { ...h, profile, ready: true, start: h.start || today });
      replan(hid);
      return { ok: true };
    },
    'GET /day'(b, u, q) {
      const date = q.date ? dateOf(q.date) : local(u.hid).date;
      return { date, ...clock(u.hid), team: team(u.hid, true).map(pub), tasks: tasksOn(u.hid, date) };
    },
    'POST /tasks/:id/cancel'(b, u, q, id) {
      const t = own('tasks', id, u.hid);
      if (taskStatus(t) !== 'pending') fail('Ya tiene avance; no se puede quitar');
      db.put('tasks', { ...t, cancelled: true }); return { ok: true };
    },
    'GET /activities': (b, u) => ({ activities: inHouse('activities', u.hid).filter(a => a.active), team: team(u.hid).map(pub), ...clock(u.hid) }),
    'POST /activities'(b, u) {
      const a = { id: newId(), hid: u.hid, rev: 1, since: local(u.hid).date, active: true, ...cleanActivity(b, u.hid) };
      if (a.freq.type === 'once' && a.freq.date < a.since) fail('Esa fecha ya pasó');
      db.put('activities', a); replan(u.hid); return { activity: a };
    },
    'PUT /activities/:id'(b, u, q, id) {
      const old = own('activities', id, u.hid), a = { ...old, ...cleanActivity({ ...b, key: old.key, why: old.why }, u.hid), rev: old.rev + 1 };
      db.put('activities', a); replan(u.hid); return { activity: a };
    },
    'DELETE /activities/:id'(b, u, q, id) { db.put('activities', { ...own('activities', id, u.hid), active: false }); replan(u.hid); return { ok: true }; },
    'GET /team': (b, u) => ({ team: team(u.hid, true).map(pub), activities: inHouse('activities', u.hid).filter(a => a.active) }),
    'POST /team'(b, u) { const e = addEmployee(b, u.hid); return { employee: pub(e) }; },
    'PUT /team/:id'(b, u, q, id) {
      const old = own('users', id, u.hid);
      if (old.role !== 'employee') fail('No encontrado', 404);
      const e = { ...old, ...cleanEmployee(b), login: freeLogin(loginName(b.login), id), active: b.active !== false };
      if (b.pin) e.pass = hash(pin(b.pin));
      if (b.pin || !e.active) for (const s of db.all('sessions')) if (s.userId === id) db.del('sessions', s.id);
      db.put('users', e); replan(u.hid); return { employee: pub(e) };
    },
    'GET /report'(b, u, q) {
      const today = local(u.hid).date;
      let to = q.to ? dateOf(q.to) : today; if (to > today) to = today;
      const from = q.from ? dateOf(q.from) : addDays(to, -6);
      if (from > to || addDays(from, 366) < to) fail('Rango de fechas no válido');
      const staff = team(u.hid, true), tasks = inHouse('tasks', u.hid).filter(t => !t.cancelled && t.date >= from && t.date <= to).map(t => ({ ...t, status: taskStatus(t) }));
      const sum = list => {
        const r = { total: list.length, done: 0, skipped: 0, pending: 0, planMin: 0, realMin: 0 };
        for (const t of list) {
          r[t.status === 'done' ? 'done' : t.status === 'skipped' ? 'skipped' : 'pending']++;
          for (const s of t.steps) if (s.status === 'done') { r.planMin += s.min; r.realMin += s.realMin ?? s.min; }
        }
        return r;
      };
      const days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push({ date: d, ...sum(tasks.filter(t => t.date === d)) });
      const by = {}; for (const t of tasks) (by[t.activityId] ||= []).push(t);
      const who = Object.fromEntries(staff.map(e => [e.id, e.name]));
      const comments = [];
      for (const t of tasks) { let seen = ''; for (const s of t.steps) {
        const text = s.reason || s.issue; if (!text || (s.reason && s.reason === seen)) continue; seen = s.reason || '';
        comments.push({ date: t.date, who: who[t.employeeId] || '', task: t.name, icon: t.icon, area: t.area, step: s.name, kind: s.reason ? 'reason' : 'issue', text });
      } }
      return { from, to, today, total: sum(tasks), days, people: staff.map(e => ({ id: e.id, name: e.name, color: e.color, ...sum(tasks.filter(t => t.employeeId === e.id)) })).filter(e => e.total),
        activities: Object.values(by).map(l => ({ name: l[0].name, icon: l[0].icon, area: l[0].area, ...sum(l) })),
        comments: comments.sort((a, c) => c.date.localeCompare(a.date)),
        rows: tasks.sort((a, c) => a.date.localeCompare(c.date)).map(t => ({ date: t.date, who: who[t.employeeId] || '', name: t.name, icon: t.icon, area: t.area, status: t.status, planMin: activeMin(t.steps), realMin: t.steps.reduce((s, x) => s + (x.status === 'done' ? x.realMin ?? x.min : 0), 0), comment: [...new Set(t.steps.map(x => x.reason || x.issue).filter(Boolean))].join(' | ') })) };
    },
  };
  const employeeRoutes = {
    'GET /my'(b, u) {
      const c = clock(u.hid), days = [];
      for (let i = -WINDOW; i <= WINDOW; i++) { const date = addDays(c.today, i); days.push({ date, tasks: tasksOn(u.hid, date).filter(t => t.employeeId === u.id) }); }
      return { ...c, days };
    },
    'POST /tasks/:id/step'(b, u, q, id) {
      const t = structuredClone(own('tasks', id, u.hid));
      if (t.employeeId !== u.id || t.cancelled) fail('No encontrado', 404);
      const today = local(u.hid).date;
      if (t.date < addDays(today, -WINDOW) || t.date > addDays(today, WINDOW)) fail('Ese día ya no se puede cambiar');
      const i = int(b.i, 0, t.steps.length - 1, 'Paso'), s = t.steps[i], ts = now().toISOString();
      if (s.type !== 'active') fail('Ese paso es una espera');
      if (b.action !== 'undo' && t.steps.slice(0, i).some(x => x.type === 'active' && x.status !== 'done')) fail('Primero termina el paso anterior');
      if (b.action === 'start') { if (s.status !== 'pending') fail('Ese paso ya está registrado'); s.startedAt = ts; }
      else if (b.action === 'done') {
        Object.assign(s, { status: 'done', doneAt: s.doneAt || ts, realMin: int(b.realMin, 1, 720, 'Minutos'), issue: str(b.issue, 500, 'Comentario') }); delete s.reason;
      } else if (b.action === 'skip') {
        const reason = str(b.reason, 500, 'Cuéntanos por qué no se pudo', 1);
        for (const x of t.steps.slice(i)) if (x.type === 'active') { Object.assign(x, { status: 'skipped', doneAt: ts, reason }); delete x.realMin; delete x.issue; }
      } else if (b.action === 'undo') {
        for (const x of t.steps.slice(i)) if (x.type === 'active') { x.status = 'pending'; for (const k of ['startedAt', 'doneAt', 'realMin', 'issue', 'reason']) delete x[k]; }
      } else fail('Acción no válida');
      db.put('tasks', t);
      return { task: { ...t, status: taskStatus(t) } };
    },
  };
  const clock = hid => { const l = local(hid); return { today: l.date, nowMin: l.min }; };

  function handle(method, path, body, user, query = {}) {
    body = body && typeof body === 'object' ? body : {};
    const parts = path.split('/'), id = parts[2] || '';
    const key = `${method} ${id ? ['', parts[1], ':id', ...parts.slice(3)].join('/') : path}`;
    const has = r => Object.hasOwn(r, key);
    if (has(pubRoutes)) return pubRoutes[key](body);
    if (!user || !user.active) fail('Inicia sesión', 401);
    if (key === 'GET /me') { const h = db.get('households', user.hid); ensureDays(user.hid); return { user: pub(user), home: user.role === 'admin' ? h : { name: h.name }, ...clock(user.hid) }; }
    const routes = user.role === 'admin' ? adminRoutes : employeeRoutes;
    if (!has(routes)) fail(has(adminRoutes) || has(employeeRoutes) ? 'No tienes permiso' : 'No encontrado', has(adminRoutes) || has(employeeRoutes) ? 403 : 404);
    ensureDays(user.hid);
    return routes[key](body, user, query, id);
  }
  return { handle };
}

// Base en memoria con aviso de cambios; el servidor la respalda en SQLite y la demo en el navegador.
export function memoryDb(onPut = () => {}, onDel = () => {}) {
  const c = {}; const col = n => (c[n] ||= new Map());
  return { all: n => [...col(n).values()], get: (n, id) => col(n).get(id), put: (n, o) => { col(n).set(o.id, o); onPut(n, o); }, del: (n, id) => { col(n).delete(id); onDel(n, id); }, load: (n, o) => col(n).set(o.id, o), clear: () => { for (const k in c) delete c[k]; } };
}

import { AREAS, CATALOG, DAY_NAMES, DEFAULT_PROFILE, capacity, activeMin, weekLoad, toMin } from '/core/catalog.js';
import { icon, ACTIVITY_ICONS } from '/icons.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const S = { me: null, tab: 'dia', date: '', mode: 'login', days: 7 }; // estado de pantalla
let W = null;   // cuestionario en curso
let F = null;   // formulario del panel inferior

// ---------- Utilidades ----------
// En GitHub Pages la API vive en otro dominio (REMOTE) y la sesión viaja en un encabezado.
const REMOTE = globalThis.API_URL || '';
let memToken = '';
function token(v) {
  try { if (v === undefined) return localStorage.getItem('casa-sesion') || memToken; memToken = v; localStorage.setItem('casa-sesion', v); } catch { /* sin almacenamiento: la sesión dura hasta cerrar */ }
  return memToken;
}
async function call(method, path, body) {
  if (globalThis.DEMO) return globalThis.DEMO.call(method, path, body);
  const head = body ? { 'Content-Type': 'application/json' } : {}, tk = REMOTE && token();
  if (tk) head.Authorization = `Bearer ${tk}`;
  let r; try { r = await fetch((REMOTE || '/api') + path, { method, headers: head, body: body && JSON.stringify(body) }); }
  catch { throw new Error('Sin conexión. Revisa tu internet.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && S.me) { S.me = null; closeSheet(); showAuth(); }
  if (!r.ok) throw new Error(d.error || 'Algo falló');
  if (REMOTE && d.token) token(d.token);
  if (REMOTE && path === '/logout') token('');
  return d;
}
const clock = m => { m = Math.round(m); const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };
const ampm = m => `${clock(m)} ${m % 1440 < 720 ? 'am' : 'pm'}`;
const dur = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
const dd = date => new Date(date + 'T12:00:00');
const shift = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const longDay = date => { const s = dd(date).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
const rel = date => ({ [shift(S.today, -1)]: 'Ayer', [S.today]: 'Hoy', [shift(S.today, 1)]: 'Mañana' })[date] || longDay(date);
const tile = (ic, area, s) => `<span class="tile ${s ? 's' : ''} a-${esc(area)}">${icon(ic, s ? 20 : 27)}</span>`;
const avatar = e => `<span class="av p${e.color % 6}">${esc(e.name[0])}</span>`;
let toastT; const toast = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').textContent = ''; }, 2800); };
const paint = html => { $('#app').innerHTML = html; };
const stepper = (key, val, unit = '') => `<span class="step"><button type="button" data-a="dec" data-k="${key}" aria-label="Menos">−</button><output>${val}${unit}</output><button type="button" data-a="inc" data-k="${key}" aria-label="Más">+</button></span>`;
const dayPick = (days, k) => `<div class="dayp">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="chip" aria-pressed="${days.includes(d)}" data-a="day" data-k="${k}" data-v="${d}">${DAY_NAMES[d]}</button>`).join('')}</div>`;
const STATUS = { done: ['check', 'Terminada'], skipped: ['x', 'No se pudo'], progress: ['play', 'En proceso'], pending: ['clock', 'Pendiente'] };
const pill = s => `<span class="pill ${s}">${icon(STATUS[s][0], 15)}${STATUS[s][1]}</span>`;
const freqText = f => f.type === 'once' ? `Solo el ${longDay(f.date).toLowerCase()}` : (f.days.length === 7 ? 'Todos los días' : [1, 2, 3, 4, 5, 6, 0].filter(d => f.days.includes(d)).map(d => DAY_NAMES[d]).join(', ')) + ({ 2: ', cada 2 semanas', 4: ', cada 4 semanas' }[f.every] || '');

// ---------- Acceso ----------
function showAuth(err = '') {
  const reg = S.mode === 'register', areas = Object.keys(AREAS);
  const wall = ACTIVITY_ICONS.concat('home').map((n, i) => `<div class="a-${areas[(i * 3) % 7]}">${icon(n)}</div>`).join('');
  paint(`<main class="auth"><div class="wall" aria-hidden="true">${wall}</div><form data-s="auth">
    <h1>Casa en orden</h1><p class="dim">${reg ? 'Crea tu cuenta de administrador. Después damos de alta a tu equipo.' : 'Entra con tu usuario para ver las actividades del día.'}</p>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}
    ${reg ? `<label class="f">Tu nombre<input id="name" name="name" autocomplete="name" required maxlength="40"></label><label class="f">Nombre de la casa<input id="home" name="home" placeholder="Casa Garza" required maxlength="40"></label><label class="f">Correo<input id="email" name="email" type="email" autocomplete="email" required></label><label class="f">Contraseña (mínimo 8 caracteres)<input id="password" name="password" type="password" minlength="8" autocomplete="new-password" required></label>`
    : `<label class="f">Usuario o correo<input id="login" name="login" autocapitalize="none" autocomplete="username" required></label><label class="f">PIN o contraseña<input id="password" name="password" type="password" autocomplete="current-password" required></label>`}
    <button class="btn main full">${reg ? 'Crear cuenta' : 'Entrar'}</button>
    <button type="button" class="btn full" data-a="mode">${reg ? 'Ya tengo cuenta' : 'Soy administrador y quiero crear una cuenta'}</button></form></main>`);
}

// ---------- Lista del día (compartida) ----------
function entries(tasks) {
  const waits = [], list = [];
  for (const t of tasks) t.steps.forEach((s, i) => { if (s.type === 'wait' && s.start != null) waits.push({ t, s, i }); });
  for (const t of tasks) {
    const act = t.steps.filter(s => s.type === 'active');
    t.steps.forEach((s, i) => {
      if (s.type !== 'active') return;
      const w = waits.find(x => x.t !== t && s.start != null && s.start >= x.s.start && s.start < x.s.end);
      list.push({ t, s, i, n: act.indexOf(s) + 1, of: act.length, during: w, next: t.steps[i + 1], after: t.steps[i + 2], locked: t.steps.slice(0, i).some(x => x.type === 'active' && x.status !== 'done') });
    });
  }
  return list.sort((a, b) => (a.s.start ?? 9999) - (b.s.start ?? 9999));
}
function gantt(tasks, e) {
  const all = tasks.flatMap(t => t.steps.filter(s => s.start != null).map(s => ({ t, s })));
  const a = toMin(e.start), b = Math.max(toMin(e.end), ...all.map(x => x.s.end)), pc = m => (m - a) / (b - a) * 100;
  const marks = []; for (let h = Math.ceil(a / 120) * 120; h <= b; h += 120) if (pc(h) > 3 && pc(h) < 97) marks.push(h);
  return `<div class="gantt" role="img" aria-label="Horario de ${esc(e.name)}: arriba el trabajo, abajo las máquinas en espera">${e.lunchMin ? `<i class="l" style="left:${pc(toMin(e.lunchStart))}%;width:${e.lunchMin / (b - a) * 100}%"></i>` : ''}${all.map(({ t, s }) => `<i class="${s.type === 'wait' ? 'w' : 'a'} a-${t.area} ${s.status === 'skipped' ? 'sk' : ''}" style="left:${pc(s.start)}%;width:calc(${(s.end - s.start) / (b - a) * 100}% - 1px)"></i>`).join('')}${marks.map(h => `<span style="left:${pc(h)}%">${h / 60 % 12 || 12} ${h < 720 ? 'am' : 'pm'}</span>`).join('')}</div>`;
}
function waitLine(x, isToday) {
  const { s, next, after } = x;
  if (next?.type !== 'wait') return '';
  if (s.status === 'done') {
    if (after?.status !== 'pending') return '';
    const left = isToday ? Math.ceil((Date.parse(s.doneAt) + next.min * 6e4 - Date.now()) / 6e4) : 1;
    if (isToday && left > 0 && left <= next.min) return `<div class="wait">${icon('clock', 18)}${esc(next.name)}: faltan ${left} min</div>`;
    return `<div class="wait ready">${icon('warn', 18)}Ya puedes: ${esc(after.name)}</div>`;
  }
  return s.status === 'pending' ? `<div class="wait">${icon('clock', 18)}<span>${esc(next.name)}: ${dur(next.min)}.${after?.start != null ? ` Regresas a las ${ampm(after.start)}` : ''}</span></div>` : '';
}
function jobCard(x, o) {
  const { t, s } = x, title = x.of > 1 ? s.name : t.name;
  const st = s.status === 'pending' && s.startedAt ? 'progress' : s.status;
  const note = (s.issue ? `<div class="note">${esc(s.issue)}</div>` : '') + (s.reason ? `<div class="note r">${esc(s.reason)}</div>` : '');
  let acts = '';
  if (o.edit) acts = s.status === 'pending' ? (x.locked ? `<p class="sm dim row" style="margin-top:8px">${icon('lock', 16)}Primero el paso anterior</p>` : `<div class="acts"><button class="btn ok" data-a="done" data-id="${t.id}" data-i="${x.i}">${icon('check')}Listo</button><button class="btn bad" data-a="skip" data-id="${t.id}" data-i="${x.i}">No pude</button></div>${!s.startedAt && o.today ? `<button class="btn full" style="margin-top:8px" data-a="start" data-id="${t.id}" data-i="${x.i}">${icon('play', 20)}Empezar a contar el tiempo</button>` : ''}`)
    : `<button class="btn" style="margin-top:10px" data-a="undo" data-id="${t.id}" data-i="${x.i}">${icon('undo', 18)}Corregir</button>`;
  else if (o.admin && t.status === 'pending' && x.n === 1 && o.future) acts = `<button class="btn" style="margin-top:10px" data-a="cancel" data-id="${t.id}">Quitar solo este día</button>`;
  return `<div class="item"><div class="t">${s.start != null ? `<b>${clock(s.start)}</b>${s.start < 720 ? 'am' : 'pm'}` : 'Extra'}</div><article class="card job ${s.status} ${x.during ? 'during' : ''} ${x.locked ? 'locked' : ''} ${o.now ? 'now' : ''}" ${x.during ? `style="--w:var(--${x.during.t.area})"` : ''}>
    <div class="row" style="align-items:flex-start">${tile(t.icon, t.area)}<div class="grow"><h3>${esc(title)}</h3><p class="sm dim">${x.of > 1 ? `${esc(t.name)}, paso ${x.n} de ${x.of}. ` : ''}${s.status === 'done' ? `Tardó ${dur(s.realMin)} (plan ${dur(s.min)})` : dur(s.min)}</p>${x.during && s.status === 'pending' ? `<p class="sm" style="font-weight:500">Mientras: ${esc(x.during.s.name.toLowerCase())}</p>` : ''}${st === 'pending' ? '' : `<p style="margin-top:6px">${pill(st)}</p>`}</div></div>
    ${t.notes && x.n === 1 ? `<p class="sm" style="margin-top:10px">${esc(t.notes)}</p>` : ''}${note}${waitLine(x, o.today)}${acts}</article></div>`;
}
const dayBtn = (date, on, dot = '') => `<button data-a="date" data-v="${date}" aria-pressed="${on}">${date === S.today ? 'Hoy' : DAY_NAMES[dd(date).getDay()]}<b>${+date.slice(8)}</b><i class="${dot}"></i></button>`;

// ---------- Portal de empleada ----------
async function employee() {
  const d = await call('GET', '/my'); S.my = d; S.today = d.today;
  if (!d.days.some(x => x.date === S.date)) S.date = d.today;
  const day = d.days.find(x => x.date === S.date), list = entries(day.tasks), isToday = S.date === d.today;
  const done = list.filter(x => x.s.status === 'done').length, sk = list.filter(x => x.s.status === 'skipped').length;
  const ready = x => { const w = x.t.steps[x.i - 1], p = x.t.steps[x.i - 2]; return !w || w.type !== 'wait' || !p?.doneAt || Date.now() >= Date.parse(p.doneAt) + w.min * 6e4; };
  const open = list.filter(x => x.s.status === 'pending' && !x.locked), now = isToday ? open.find(x => x.s.startedAt) || open.find(x => x.i > 0 && ready(x)) || open.find(ready) || open[0] : null;
  const main = list.filter(x => x.s.start != null && x !== now), extra = list.filter(x => x.s.start == null && x !== now), o = { edit: true, today: isToday };
  const dot = x => !x.tasks.length || x.date > d.today ? '' : x.tasks.every(t => t.status === 'done') ? 'g' : x.date < d.today ? 'r' : '';
  paint(`<header class="top"><div class="row sp"><h1>Hola, ${esc(S.me.name)}</h1><button class="icon-btn" data-a="logout" aria-label="Salir">${icon('out')}</button></div><nav class="days" aria-label="Días">${d.days.map(x => dayBtn(x.date, x.date === S.date, dot(x))).join('')}</nav>
    <div style="margin-top:14px"><div class="row sp" style="margin-bottom:6px"><span>${esc(rel(S.date))}</span><b>${list.length ? `${done} de ${list.length} pasos listos` : 'Día libre'}</b></div><div class="bar"><i class="d" style="width:${done / (list.length || 1) * 100}%"></i><i class="k" style="width:${sk / (list.length || 1) * 100}%"></i></div></div></header>
    <main class="page" style="padding-bottom:40px">${S.date > d.today ? '<p class="card">Si te sobró tiempo, puedes adelantar actividades de este día.</p>' : ''}
    ${now ? `<section class="stackv"><h2>Ahora sigue</h2>${jobCard(now, { ...o, now: true })}</section>` : isToday && list.length ? '<section class="card"><h2>Terminaste lo de hoy</h2><p class="dim">Si quieres, adelanta algo de mañana.</p></section>' : ''}
    ${main.length ? `<section class="tl">${now ? '<h2>Todo el día</h2>' : ''}${main.map(x => jobCard(x, o)).join('')}</section>` : ''}
    ${extra.length ? `<section class="tl"><h2>Si queda tiempo</h2>${extra.map(x => jobCard(x, o)).join('')}</section>` : ''}
    ${list.length ? '' : '<p class="card dim">No hay actividades este día.</p>'}</main>`);
}

// ---------- Portal de administrador ----------
const TABS = [['dia', 'cal', 'Calendario'], ['acts', 'list', 'Actividades'], ['rep', 'chart', 'Reportes'], ['team', 'team', 'Equipo']];
const shell = (title, body, extra = '') => paint(`<header class="top"><div class="row sp"><div><p class="sm" style="opacity:.85">${esc(S.home.name)}</p><h1>${title}</h1></div><button class="icon-btn" data-a="logout" aria-label="Salir">${icon('out')}</button></div>${extra}</header><main class="page">${body}</main><nav class="tabs" aria-label="Secciones">${TABS.map(([k, i, n]) => `<button data-a="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(i)}${n}</button>`).join('')}</nav>`);

async function dayView() {
  const d = await call('GET', `/day${S.date ? `?date=${S.date}` : ''}`); S.today = d.today; S.date = d.date;
  const o = { admin: true, today: d.date === d.today, future: d.date >= d.today };
  const cards = d.team.filter(e => e.active || d.tasks.some(t => t.employeeId === e.id)).map(e => {
    const ts = d.tasks.filter(t => t.employeeId === e.id), list = entries(ts), done = ts.filter(t => t.status === 'done').length, sk = ts.filter(t => t.status === 'skipped').length, over = ts.filter(t => t.overflow).length;
    if (!ts.length) return `<section class="card row">${avatar(e)}<div><h2>${esc(e.name)}</h2><p class="dim">Sin actividades este día</p></div></section>`;
    return `<section class="stackv"><div class="row">${avatar(e)}<div class="grow"><h2>${esc(e.name)}</h2><p class="sm dim">${done} de ${ts.length} terminadas${sk ? `, ${sk} no se ${sk > 1 ? 'pudieron' : 'pudo'}` : ''}</p></div><b style="font-size:24px">${Math.round(done / ts.length * 100)}%</b></div>
      <div class="bar"><i class="d" style="width:${done / ts.length * 100}%"></i><i class="k" style="width:${sk / ts.length * 100}%"></i></div>${gantt(ts, e)}
      ${over ? `<p class="note" style="margin:0">${over} ${over > 1 ? 'actividades no caben' : 'actividad no cabe'} en su horario. ${over > 1 ? 'Aparecen' : 'Aparece'} como extra.</p>` : ''}
      <div class="tl">${list.map(x => jobCard(x, o)).join('')}</div></section>`;
  }).join('');
  shell(esc(rel(d.date)), `<div class="key"><span><i style="background:var(--ropa)"></i>Trabajo</span><span><i style="background:repeating-linear-gradient(135deg,var(--ropa) 0 3px,transparent 3px 6px);border:1px solid var(--ropa)"></i>Máquina en espera</span><span><i style="background:var(--line)"></i>Comida</span></div><div class="${d.team.length > 1 ? 'g2 ' : ''}stackv" style="gap:28px">${cards}</div><button class="btn main full" data-a="new-once">${icon('plus')}Agregar algo este día</button>`,
    `<nav class="days" aria-label="Días">${Array.from({ length: 11 }, (_, i) => shift(d.today, i - 3)).map(x => dayBtn(x, x === d.date)).join('')}</nav>`);
}
const loadChart = (acts, team) => { const l = weekLoad(acts, team); return team.map(e => `<div class="stackv" style="gap:8px"><div class="row">${avatar(e)}<h3>${esc(e.name)}</h3></div><div class="wk">${[1, 2, 3, 4, 5, 6, 0].map(d => { const p = l[e.id][d] / Math.max(1, capacity(e)) * 100; return `<div><u title="${Math.round(p)}% de su horario"><i class="${p > 100 ? 'over' : p > 85 ? 'hi' : ''}" style="height:${Math.min(100, p)}%"></i></u><span>${DAY_NAMES[d]}<br>${e.days.includes(d) ? Math.round(p) + '%' : '–'}</span></div>`; }).join('')}</div></div>`).join(''); };
const actRow = (a, who, act) => `<button class="card row" style="text-align:left;width:100%" data-a="${act}" data-id="${esc(a.id)}">${tile(a.icon, a.area)}<span class="grow"><h3>${esc(a.name)}</h3><span class="sm dim" style="display:block">${esc(freqText(a.freq))}</span><span class="sm dim" style="display:block">${esc(who)}, ${dur(activeMin(a.steps))}${a.steps.length > 1 ? ` en ${a.steps.filter(s => s.type === 'active').length} pasos` : ''}</span></span>${icon('edit', 20)}</button>`;
const byArea = (list, row) => Object.entries(AREAS).map(([k, n]) => { const l = list.filter(a => a.area === k); return l.length ? `<section class="stackv" style="gap:8px"><h2>${n}</h2>${l.map(row).join('')}</section>` : ''; }).join('');

async function actsView() {
  const d = await call('GET', '/activities'); S.acts = d.activities; S.team = d.team; S.today = d.today;
  shell('Actividades', `<button class="btn main full" data-a="new">${icon('plus')}Agregar actividad</button><section class="card stackv"><h2>Carga de la semana</h2><p class="sm dim">Porcentaje del horario ocupado con trabajo.</p>${loadChart(d.activities, d.team)}</section>${byArea(d.activities, a => actRow(a, d.team.find(e => e.id === a.employeeId)?.name || 'Sin asignar', 'edit'))}<button class="btn full" data-a="rewiz">Volver a hacer el cuestionario</button>`);
}
async function reportView() {
  const to = S.today, from = shift(to, 1 - S.days), r = await call('GET', `/report?from=${from}&to=${to}`); S.rep = r;
  const T = r.total, pct = n => T.total ? Math.round(n / T.total * 100) : 0, top = Math.max(1, ...r.days.map(d => d.total)), diff = T.planMin ? Math.round((T.realMin / T.planMin - 1) * 100) : 0;
  const late = r.activities.filter(a => a.done < a.total).sort((a, b) => b.total - b.done - (a.total - a.done)).slice(0, 6);
  const group = s => r.rows.filter(x => s === 'done' ? x.status === 'done' : x.status !== 'done').reverse();
  const rows = group(S.show || 'open');
  shell('Reportes', `<div class="chips">${[[1, 'Hoy'], [7, '7 días'], [14, '14 días'], [30, '30 días']].map(([n, t]) => `<button class="chip" data-a="range" data-v="${n}" aria-pressed="${S.days === n}">${t}</button>`).join('')}</div>
    ${T.total ? `<div class="kpis"><div class="kpi lead"><b>${pct(T.done)}%</b><span class="dim">Cumplimiento</span></div><div class="kpi"><b>${T.done}</b><span class="dim">Hechas de ${T.total}</span></div><div class="kpi"><b>${T.skipped + T.pending}</b><span class="dim">Sin hacer (${T.skipped} con motivo)</span></div><div class="kpi"><b>${diff > 0 ? '+' : ''}${diff}%</b><span class="dim">Tiempo real contra plan</span></div></div>
    <div class="g2 stackv"><section class="card stackv"><h2>Actividades por día</h2><div class="cols">${r.days.map((d, i) => `<div title="${longDay(d.date)}: ${d.done} hechas, ${d.skipped} no se pudieron, ${d.pending} sin reportar"><u>${['done', 'skipped', 'pending'].map((k, j) => d[k] ? `<i class="${'dkp'[j]}" style="height:${d[k] / top * 100}%"></i>` : '').join('')}</u><span>${r.days.length <= 14 || i % 5 === 0 ? +d.date.slice(8) : ''}</span></div>`).join('')}</div><div class="key"><span><i style="background:#25a56a"></i>Hechas</span><span><i style="background:#e0574c"></i>No se pudo</span><span><i style="background:var(--line)"></i>Sin reportar</span></div></section>
    <section class="card"><h2>Por persona</h2>${r.people.map(e => `<div class="hr"><div class="row">${avatar(e)}<div class="grow"><h3>${esc(e.name)}</h3><p class="sm dim">${e.done} de ${e.total} hechas, ${dur(e.realMin)} de trabajo</p></div><b>${Math.round(e.done / e.total * 100)}%</b></div><div class="bar"><i class="d" style="width:${e.done / e.total * 100}%"></i><i class="k" style="width:${e.skipped / e.total * 100}%"></i></div></div>`).join('')}</section>
    <section class="card"><h2>Comentarios</h2>${r.comments.length ? r.comments.slice(0, 40).map(c => `<div class="hr"><div class="row">${tile(c.icon, c.area, 1)}<div class="grow"><h3>${esc(c.task)}</h3><p class="sm dim">${esc(c.who)}, ${esc(rel(c.date).toLowerCase())}</p></div><span class="pill ${c.kind === 'reason' ? 'skipped' : 'warn'}">${c.kind === 'reason' ? 'No se pudo' : 'Inconveniente'}</span></div><p style="overflow-wrap:anywhere">${esc(c.text)}</p></div>`).join('') : '<p class="dim" style="margin-top:8px">Sin comentarios en este periodo.</p>'}</section>
    ${late.length ? `<section class="card"><h2>Lo que más se queda sin hacer</h2>${late.map(a => `<div class="hr"><div class="row">${tile(a.icon, a.area, 1)}<h3 class="grow">${esc(a.name)}</h3><b>${a.total - a.done} de ${a.total}</b></div></div>`).join('')}</section>` : ''}</div>
    <section class="card"><h2>Detalle</h2><div class="chips" style="margin-top:10px"><button class="chip" data-a="show" data-v="open" aria-pressed="${S.show !== 'done'}">Sin hacer</button><button class="chip" data-a="show" data-v="done" aria-pressed="${S.show === 'done'}">Hechas</button></div>${rows.slice(0, 60).map(x => `<div class="hr"><div class="row">${tile(x.icon, x.area, 1)}<div class="grow"><h3>${esc(x.name)}</h3><p class="sm dim">${esc(x.who)}, ${esc(rel(x.date).toLowerCase())}${x.realMin ? `, ${dur(x.realMin)}` : ''}</p></div>${pill(x.status)}</div></div>`).join('') || '<p class="dim" style="margin-top:10px">Nada por aquí.</p>'}${rows.length > 60 ? `<p class="sm dim" style="margin-top:10px">Se muestran 60 de ${rows.length}.</p>` : ''}</section>
    ${globalThis.DEMO ? '' : `<button class="btn full" data-a="csv">Descargar para Excel (CSV)</button>`}` : '<p class="card dim">Todavía no hay actividades en este periodo.</p>'}`);
}
async function teamView() {
  const d = await call('GET', '/team'); S.team = d.team;
  shell('Equipo', `<button class="btn main full" data-a="new-emp">${icon('plus')}Agregar persona</button>${d.team.map(e => `<button class="card stackv" style="text-align:left;${e.active ? '' : 'opacity:.6'}" data-a="edit-emp" data-id="${e.id}"><span class="row">${avatar(e)}<span class="grow"><h2>${esc(e.name)}</h2><span class="sm dim">Usuario: ${esc(e.login)}</span></span>${e.active ? icon('edit', 20) : '<span class="pill">Inactiva</span>'}</span><span class="dim sm">${freqText({ type: 'weekly', days: e.days })}<br>${ampm(toMin(e.start))} a ${ampm(toMin(e.end))}, ${d.activities.filter(a => a.employeeId === e.id).length} actividades</span></button>`).join('')}`);
}
async function render() {
  if (!S.me) return showAuth();
  try {
    if (S.me.role === 'employee') await employee();
    else if (W) wizard();
    else await ({ dia: dayView, acts: actsView, rep: reportView, team: teamView })[S.tab]();
  } catch (e) { if (S.me) toast(e.message); }
}

// ---------- Cuestionario inicial ----------
const blankEmp = () => ({ id: 'n' + Math.random().toString(36).slice(2), isNew: true, name: '', login: '', pin: '', days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', lunchStart: '14:00', lunchMin: 30, color: 0 });
function startWizard(team = []) { W = { step: 0, p: structuredClone({ ...DEFAULT_PROFILE, ...(S.home.profile || {}) }), team: team.length ? team.map(e => ({ ...e })) : [blankEmp()], acts: [], again: !!S.home.ready }; }
const counts = l => l.map(([k, n]) => `<div class="count"><span>${n}</span>${stepper(k, W.p[k])}</div>`).join('');
const empFields = (e, i) => `<label class="f">Nombre<input id="n${i}" data-e="${i}" data-k="name" value="${esc(e.name)}" maxlength="40"></label>
  <div class="two"><label class="f">Usuario para entrar<input id="u${i}" data-e="${i}" data-k="login" value="${esc(e.login)}" autocapitalize="none" autocomplete="off" placeholder="lupita"></label><label class="f">${e.isNew ? 'PIN de 6 números' : 'PIN nuevo (opcional)'}<input id="p${i}" data-e="${i}" data-k="pin" value="${esc(e.pin || '')}" inputmode="numeric" maxlength="6" autocomplete="off"></label></div>
  <div class="stackv" style="gap:6px"><b style="font-weight:500;font-size:15px">Días que trabaja</b>${dayPick(e.days, `e${i}`)}</div>
  <div class="two"><label class="f">Entrada<input id="s${i}" type="time" data-e="${i}" data-k="start" value="${e.start}"></label><label class="f">Salida<input id="x${i}" type="time" data-e="${i}" data-k="end" value="${e.end}"></label><label class="f">Hora de comida<input id="c${i}" type="time" data-e="${i}" data-k="lunchStart" value="${e.lunchStart}"></label><label class="f">Minutos de comida<input id="m${i}" type="number" min="0" max="120" data-e="${i}" data-k="lunchMin" value="${e.lunchMin}"></label></div>`;
const WIZ = [
  ['¿Quiénes viven en casa?', () => `<section>${counts([['adults', 'Adultos'], ['kids', 'Niños'], ['babies', 'Bebés'], ['pets', 'Mascotas']])}</section>`],
  ['¿Cómo es tu casa?', () => `<section>${counts([['bedrooms', 'Recámaras'], ['bathrooms', 'Baños'], ['levels', 'Pisos o niveles']])}</section>`],
  ['¿Qué quieres incluir?', () => `<p class="dim">Toca todo lo que se hace en tu casa. Después puedes agregar más.</p><div class="pick">${CATALOG.map(c => `<button data-a="inc-act" data-v="${c.key}" aria-pressed="${W.p.include.includes(c.key)}">${tile(c.icon, c.area)}${c.name}</button>`).join('')}</div>`],
  ['¿Cómo lavan la ropa?', () => `<p class="dim">Con esto calculamos la espera y ponemos otras actividades mientras.</p><div class="chips"><button class="chip" data-a="dryer" data-v="secadora" aria-pressed="${W.p.dryer === 'secadora'}">Con secadora</button><button class="chip" data-a="dryer" data-v="tendedero" aria-pressed="${W.p.dryer !== 'secadora'}">En tendedero</button></div><section>${counts([['washMin', 'Minutos de la lavadora'], ['dryMin', W.p.dryer === 'secadora' ? 'Minutos de la secadora' : 'Minutos para secarse']])}</section>`, () => W.p.include.some(k => ['ropa', 'sabanas', 'toallas'].includes(k))],
  ['¿Quién te ayuda en casa?', () => `<p class="dim">Agrega a una o varias personas. Cada una entra con su usuario y PIN.</p>${W.team.map((e, i) => `<section class="card stackv">${W.team.length > 1 && e.isNew ? `<div class="row sp"><h2>Persona ${i + 1}</h2><button class="btn bad" data-a="del-emp" data-v="${i}">Quitar</button></div>` : ''}${empFields(e, i)}</section>`).join('')}<button class="btn full" data-a="add-emp">${icon('plus')}Agregar otra persona</button>`],
  ['Tu plan recomendado', () => `<p class="dim">Toca cualquier actividad para cambiar días, tiempos o quién la hace.</p><section class="card stackv"><h2>Carga de la semana</h2>${loadChart(W.acts, W.team)}<div class="key"><span><i style="background:#25a56a"></i>Bien</span><span><i style="background:#e8a100"></i>Casi lleno</span><span><i style="background:#e0574c"></i>No cabe</span></div></section>${byArea(W.acts, a => `<div>${actRow(a, W.team.find(e => e.id === a.employeeId)?.name || '', 'edit-w')}${a.why ? `<p class="sm dim" style="padding:4px 14px 0">${esc(a.why)}</p>` : ''}</div>`)}<button class="btn full" data-a="new-w">${icon('plus')}Agregar otra actividad</button>`],
];
function wizard(err = '') {
  const [title, body] = WIZ[W.step], last = W.step === WIZ.length - 1;
  paint(`<header class="top"><p class="sm" style="opacity:.85">Paso ${W.step + 1} de ${WIZ.length}</p><h1>${title}</h1><div class="prog">${WIZ.map((_, i) => `<i class="${i <= W.step ? 'on' : ''}"></i>`).join('')}</div></header><main class="page">${err ? `<p class="err">${esc(err)}</p>` : ''}${body()}</main><footer class="foot"><div>${W.step || W.again ? `<button class="btn" data-a="wiz-back">${W.step ? 'Atrás' : 'Cancelar'}</button>` : ''}<button class="btn main grow" data-a="wiz-next">${last ? 'Crear calendario' : 'Continuar'}</button></div></footer>`);
}
function wizMove(n) { do W.step += n; while (WIZ[W.step][2] && !WIZ[W.step][2]()); wizard(); scrollTo(0, 0); }
async function wizNext() {
  if (W.step === 2 && !W.p.include.length) return wizard('Elige al menos una actividad.');
  if (W.step === 4) {
    for (const e of W.team) {
      if (!e.name.trim() || e.login.trim().length < 3) return wizard('Escribe el nombre y un usuario de al menos 3 letras.');
      if ((e.isNew || e.pin) && !/^\d{6}$/.test(e.pin)) return wizard(`El PIN de ${e.name} debe tener 6 números.`);
    }
    try { W.acts = (await call('POST', '/recommend', { profile: W.p, team: W.team })).activities.map((a, i) => ({ ...a, id: 'r' + i })); } catch (e) { return wizard(e.message); }
  }
  if (W.step < WIZ.length - 1) return wizMove(1);
  try { await call('POST', '/setup', { profile: W.p, team: W.team, activities: W.acts }); } catch (e) { return wizard(e.message); }
  W = null; S.tab = 'dia'; S.date = ''; await boot(); toast('Calendario creado');
}

// ---------- Panel inferior ----------
function openSheet(f) { F = f; drawSheet(); $('#sheet').hidden = false; $('#sheet form').scrollTop = 0; }
function closeSheet() { F = null; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
function drawSheet(err = '') {
  const old = $('#sheet form')?.scrollTop || 0;
  $('#sheet').innerHTML = `<form data-s="sheet" role="dialog" aria-modal="true" aria-label="${esc(F.title)}"><div class="row sp"><h2>${esc(F.title)}</h2><button type="button" class="icon-btn" data-a="close" aria-label="Cerrar">${icon('x')}</button></div>${err ? `<p class="err">${esc(err)}</p>` : ''}${F.body()}</form>`;
  $('#sheet form').scrollTop = err ? 0 : old;
}
const ISSUES = ['Faltó material', 'Se descompuso algo', 'Tardó más de lo normal', 'Hubo visitas'];
const REASONS = ['No me dio tiempo', 'Faltó material', 'Se descompuso algo', 'No había agua o luz', 'Me pidieron otra cosa'];
const quick = l => `<div class="chips">${l.map(t => `<button type="button" class="chip" data-a="quick" data-v="${t}" aria-pressed="${F.text === t}">${t}</button>`).join('')}</div>`;
function stepSheet(kind, id, i) {
  const t = S.my.days.flatMap(d => d.tasks).find(x => x.id === id), s = t.steps[i], name = t.steps.length > 1 ? s.name : t.name;
  const real = s.startedAt ? Math.max(1, Math.min(720, Math.round((Date.now() - Date.parse(s.startedAt)) / 6e4))) : s.min;
  openSheet({ title: name, text: '', real, kind, body: () => kind === 'done'
    ? `<div class="big stackv"><h3 style="text-align:center">¿Cuánto tardaste?</h3>${stepper('real', F.real, ' min')}</div><h3>¿Hubo algún inconveniente? (opcional)</h3>${quick(ISSUES)}<textarea id="txt" data-t maxlength="500" aria-label="Comentario" placeholder="Escribe aquí si quieres contar algo">${esc(F.text)}</textarea><button class="btn ok full">${icon('check')}Terminado</button>`
    : `<h3>¿Por qué no se pudo?</h3>${quick(REASONS)}<textarea id="txt" data-t maxlength="500" aria-label="Motivo" placeholder="O escribe el motivo">${esc(F.text)}</textarea><button class="btn main full">Guardar motivo</button>`,
    save: async () => { if (kind === 'skip' && !F.text.trim()) throw new Error('Elige o escribe un motivo.'); await call('POST', `/tasks/${id}/step`, kind === 'done' ? { i, action: 'done', realMin: F.real, issue: F.text } : { i, action: 'skip', reason: F.text }); toast(kind === 'done' ? 'Muy bien, quedó registrado' : 'Motivo guardado'); } });
}
function actSheet(a, team, { save, remove }) {
  const v = structuredClone(a || { name: '', icon: 'star', area: 'otros', employeeId: team[0]?.id, at: '', notes: '', steps: [{ name: '', type: 'active', min: 30 }], freq: { type: 'weekly', days: [...(team[0]?.days || [1])], every: 1 } });
  openSheet({ title: a?.id ? 'Editar actividad' : 'Nueva actividad', v, body: () => `
    <label class="f">Nombre<input id="an" data-v="name" value="${esc(v.name)}" maxlength="60" required></label>
    <div class="two"><label class="f">Quién la hace<select id="ae" data-v="employeeId">${team.map(e => `<option value="${e.id}" ${e.id === v.employeeId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label><label class="f">Área<select id="aa" data-v="area">${Object.entries(AREAS).map(([k, n]) => `<option value="${k}" ${k === v.area ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="stackv" style="gap:8px"><h3>¿Cuándo?</h3><div class="chips"><button type="button" class="chip" data-a="ftype" data-v="weekly" aria-pressed="${v.freq.type === 'weekly'}">Se repite</button><button type="button" class="chip" data-a="ftype" data-v="once" aria-pressed="${v.freq.type === 'once'}">Solo un día</button></div>
    ${v.freq.type === 'once' ? `<input id="ad" type="date" aria-label="Fecha" data-f="date" value="${v.freq.date}">` : `${dayPick(v.freq.days, 'act')}<select id="af" aria-label="Frecuencia" data-f="every">${[[1, 'Cada semana'], [2, 'Cada 2 semanas'], [4, 'Cada 4 semanas']].map(([n, t]) => `<option value="${n}" ${n === +v.freq.every ? 'selected' : ''}>${t}</option>`).join('')}</select>`}
    <label class="f">Hora fija (opcional)<input id="ah" type="time" data-v="at" value="${v.at || ''}"></label></div>
    <div class="stackv" style="gap:8px"><h3>Pasos y minutos</h3><p class="sm dim">Usa una espera cuando la máquina trabaja sola. En ese tiempo se programa otra cosa.</p>${v.steps.map((s, i) => `<div class="card stackv" style="gap:8px;${s.type === 'wait' ? 'background:var(--soft)' : ''}"><div class="row"><input id="sn${i}" aria-label="Paso ${i + 1}" data-st="${i}" data-k="name" value="${esc(s.name)}" placeholder="${v.steps.length > 1 ? 'Nombre del paso' : 'Igual que la actividad'}" maxlength="80"><button type="button" class="icon-btn" data-a="del-step" data-v="${i}" aria-label="Quitar paso" ${v.steps.length < 2 ? 'hidden' : ''}>${icon('x', 20)}</button></div><div class="two"><span class="row sm" style="font-weight:500">${icon(s.type === 'wait' ? 'clock' : 'check', 18)}${s.type === 'wait' ? 'Espera' : 'Trabajo'}</span><label class="row sm"><input id="sm${i}" type="number" min="1" max="480" data-st="${i}" data-k="min" value="${s.min}" aria-label="Minutos">min</label></div></div>`).join('')}<div class="two"><button type="button" class="btn" data-a="add-step" data-v="active">${icon('plus', 18)}Trabajo</button><button type="button" class="btn" data-a="add-step" data-v="wait">${icon('plus', 18)}Espera</button></div></div>
    <label class="f">Indicaciones (opcional)<textarea id="ao" data-v="notes" maxlength="400" placeholder="Ejemplo: usar el jabón azul">${esc(v.notes)}</textarea></label>
    <div class="stackv" style="gap:8px"><h3>Icono</h3><div class="chips">${ACTIVITY_ICONS.map(n => `<button type="button" class="chip" style="padding:8px 10px" data-a="ico" data-v="${n}" aria-pressed="${v.icon === n}" aria-label="Icono ${n}">${icon(n, 22)}</button>`).join('')}</div></div>
    <button class="btn main full">Guardar</button>${remove ? `<button type="button" class="btn bad full" data-a="remove">${F.sure ? 'Toca otra vez para eliminar' : 'Eliminar actividad'}</button>` : ''}`,
    remove, save: () => { for (const s of v.steps) if (!s.name.trim()) s.name = v.steps.length > 1 && s.type === 'wait' ? 'Espera' : v.name; if (v.freq.type === 'weekly' && !v.freq.days.length) throw new Error('Elige al menos un día.'); return save(v); } });
}
function empSheet(e) {
  const v = e ? { ...e, days: [...e.days], pin: '' } : blankEmp();
  openSheet({ title: e ? e.name : 'Nueva persona', emp: v, body: () => `${empFields(v, 0)}${e ? `<button type="button" class="btn ${v.active ? 'bad' : ''} full" data-a="toggle-emp">${v.active ? 'Desactivar acceso' : 'Activar acceso'}</button>` : '<p class="sm dim">Después asígnale actividades en la sección Actividades.</p>'}<button class="btn main full">Guardar</button>`,
    save: async () => { await (e ? call('PUT', `/team/${e.id}`, v) : call('POST', '/team', v)); toast('Guardado'); } });
}
const saveAct = async v => { await (v.id ? call('PUT', `/activities/${v.id}`, v) : call('POST', '/activities', v)); toast('Calendario actualizado'); };
const teamNow = async () => (S.team = (await call('GET', '/team')).team.filter(e => e.active));

// ---------- Eventos ----------
const LIMITS = { adults: [1, 15], kids: [0, 15], babies: [0, 6], pets: [0, 15], bedrooms: [1, 15], bathrooms: [1, 12], levels: [1, 5], washMin: [10, 180], dryMin: [10, 300], real: [1, 720] };
function bump(k, dir) {
  const [lo, hi] = LIMITS[k], step = ['washMin', 'dryMin', 'real'].includes(k) ? 5 : 1;
  const next = v => Math.min(hi, Math.max(lo, step === 5 ? (dir > 0 ? Math.floor(v / 5) * 5 + 5 : Math.ceil(v / 5) * 5 - 5) : v + dir));
  if (k === 'real') { F.real = next(F.real); drawSheet(); } else { W.p[k] = next(W.p[k]); wizard(); }
}
const flip = (l, v) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
const A = {
  mode() { S.mode = S.mode === 'login' ? 'register' : 'login'; showAuth(); },
  async logout() { await call('POST', '/logout').catch(() => {}); S.me = null; W = null; S.mode = 'login'; showAuth(); },
  tab(d) { S.tab = d.v; if (d.v === 'dia') S.date = ''; scrollTo(0, 0); return render(); },
  date(d) { S.date = d.v; return render(); }, range(d) { S.days = +d.v; return render(); }, show(d) { S.show = d.v; return render(); },
  inc: d => bump(d.k, 1), dec: d => bump(d.k, -1),
  day(d) { const v = +d.v; if (d.k === 'act') { F.v.freq.days = flip(F.v.freq.days, v); drawSheet(); } else { const e = F ? F.emp : W.team[+d.k.slice(1)]; e.days = flip(e.days, v); F ? drawSheet() : wizard(); } },
  'inc-act'(d) { W.p.include = flip(W.p.include, d.v); wizard(); }, dryer(d) { W.p.dryer = d.v; W.p.dryMin = d.v === 'secadora' ? 60 : 120; wizard(); },
  'add-emp'() { W.team.push({ ...blankEmp(), color: W.team.length }); wizard(); }, 'del-emp'(d) { W.team.splice(+d.v, 1); wizard(); },
  'wiz-next': () => wizNext(), 'wiz-back'() { if (!W.step) { W = null; return render(); } wizMove(-1); },
  async rewiz() { startWizard(await teamNow()); wizard(); scrollTo(0, 0); },
  'edit-w'(d) { const a = W.acts.find(x => x.id === d.id); actSheet(a, W.team, { save: v => { W.acts = W.acts.map(x => x.id === a.id ? v : x); }, remove: () => { W.acts = W.acts.filter(x => x.id !== a.id); } }); },
  'new-w'() { actSheet(null, W.team, { save: v => { W.acts.push({ ...v, id: 'r' + Date.now() }); } }); },
  edit(d) { const a = S.acts.find(x => x.id === d.id); actSheet(a, S.team, { save: saveAct, remove: async () => { await call('DELETE', `/activities/${a.id}`); toast('Actividad eliminada'); } }); },
  async new() { actSheet(null, await teamNow(), { save: saveAct }); },
  async 'new-once'() { const team = await teamNow(), date = S.date < S.today ? S.today : S.date; actSheet(null, team, { save: saveAct }); F.v.freq = { type: 'once', date }; drawSheet(); },
  ftype(d) { F.v.freq = d.v === 'once' ? { type: 'once', date: S.today || new Date().toLocaleDateString('en-CA') } : { type: 'weekly', days: [1], every: 1 }; drawSheet(); },
  'add-step'(d) { F.v.steps.push({ name: '', type: d.v, min: d.v === 'wait' ? 45 : 10, machine: '' }); drawSheet(); }, 'del-step'(d) { F.v.steps.splice(+d.v, 1); drawSheet(); },
  ico(d) { F.v.icon = d.v; drawSheet(); }, quick(d) { F.text = F.text === d.v ? '' : d.v; drawSheet(); },
  async remove() { if (!F.sure) { F.sure = true; return drawSheet(); } await F.remove(); closeSheet(); return render(); },
  'new-emp': () => empSheet(), 'edit-emp': d => empSheet(S.team.find(e => e.id === d.id)), 'toggle-emp'() { F.emp.active = !F.emp.active; drawSheet(); },
  close: closeSheet, done: d => stepSheet('done', d.id, +d.i), skip: d => stepSheet('skip', d.id, +d.i),
  async start(d) { await call('POST', `/tasks/${d.id}/step`, { i: +d.i, action: 'start' }); toast('Tiempo corriendo'); return render(); },
  async undo(d) { await call('POST', `/tasks/${d.id}/step`, { i: +d.i, action: 'undo' }); return render(); },
  async cancel(d) { await call('POST', `/tasks/${d.id}/cancel`); toast('Se quitó de este día'); return render(); },
  csv() {
    const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
    const rows = [['Fecha', 'Persona', 'Actividad', 'Estado', 'Minutos plan', 'Minutos reales', 'Comentario'], ...S.rep.rows.map(r => [r.date, r.who, r.name, STATUS[r.status][1], r.planMin, r.realMin, r.comment])];
    const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); l.download = `reporte_${S.rep.from}_${S.rep.to}.csv`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1e3);
  },
};
let busy = false;
document.addEventListener('click', async ev => {
  if (ev.target.id === 'sheet') return closeSheet();
  const b = ev.target.closest('[data-a]'); if (!b || busy || !A[b.dataset.a]) return;
  busy = true; try { await A[b.dataset.a](b.dataset); } catch (e) { toast(e.message); } finally { busy = false; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && F) closeSheet(); });
document.addEventListener('input', ev => {
  const el = ev.target, d = el.dataset, v = el.value;
  if ('t' in d) F.text = v;
  else if (d.e) { const e = F ? F.emp : W.team[+d.e]; e[d.k] = d.k === 'lunchMin' ? +v : v; }
  else if (d.st) F.v.steps[+d.st][d.k] = d.k === 'min' ? +v : v;
  else if (d.f) F.v.freq[d.f] = d.f === 'every' ? +v : v;
  else if (d.v && F?.v) F.v[d.v] = v;
});
document.addEventListener('submit', async ev => {
  ev.preventDefault(); if (busy) return; busy = true;
  const f = ev.target;
  try {
    if (f.dataset.s === 'auth') {
      const b = Object.fromEntries(new FormData(f)); b.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      try { await call('POST', S.mode === 'register' ? '/register' : '/login', b); S.date = ''; S.tab = 'dia'; await boot(); } catch (e) { const keep = b; showAuth(e.message); for (const k in keep) if (k !== 'password' && $('#' + k)) $('#' + k).value = keep[k]; }
    } else { try { await F.save(); closeSheet(); await render(); } catch (e) { F ? drawSheet(e.message) : toast(e.message); } }
  } finally { busy = false; }
});
setInterval(() => { if (S.me && !F && !W && !busy && !document.hidden && (S.me.role === 'employee' || S.tab === 'dia')) render(); }, 45e3);

async function boot() {
  try { const m = await call('GET', '/me'); S.me = m.user; S.home = m.home; S.today = m.today; } catch { S.me = null; }
  if (S.me?.role === 'admin' && !S.home.ready && !W) startWizard();
  await render();
}
globalThis.APP = { boot, reset() { W = null; S.me = null; S.date = ''; S.tab = 'dia'; closeSheet(); } };
if (!globalThis.DEMO) boot();

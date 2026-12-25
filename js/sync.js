// Datos: se guardan primero en el teléfono y se sincronizan con un repositorio PRIVADO de GitHub.
//   datos/casa.json                  plan y equipo; lo escribe el administrador
//   datos/avance-<persona>-<mes>.json  lo que cada persona marcó
// Cada registro lleva `t` (hora del cambio). Al juntar dos versiones gana la más reciente, registro por registro.
const LLAVE = 'casa-en-orden-3';
const casaVacia = () => ({ info: { t: 0 }, team: {}, acts: {}, quitar: {} });
const D = { yo: null, enlace: null, casa: casaVacia(), avance: {}, shas: {}, sucio: {}, demo: false, estado: 'local', aviso: '', rev: 0 };

const mezcla = {
  mapa(a = {}, b = {}) { const o = { ...a }; for (const k in b) if (!o[k] || (b[k].t || 0) > (o[k].t || 0)) o[k] = b[k]; return o; },
  casa(a, b) { return { info: (b.info?.t || 0) > (a.info?.t || 0) ? b.info : a.info, team: this.mapa(a.team, b.team), acts: this.mapa(a.acts, b.acts), quitar: this.mapa(a.quitar, b.quitar) }; },
};
const RUTA_CASA = 'casa.json';
const rutaAvance = (emp, date) => `avance-${emp}-${date.slice(0, 7)}.json`;
const leerLocal = p => p === RUTA_CASA ? D.casa : D.avance[p] || {};
const ponerLocal = (p, v) => { if (p === RUTA_CASA) D.casa = v; else D.avance[p] = v; D.rev++; };
const juntar = (p, a, b) => p === RUTA_CASA ? mezcla.casa(a, b) : mezcla.mapa(a, b);
const igual = (a, b) => { const f = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v); return f(a) === f(b); };

function guardar() {
  if (D.demo) return;
  const viejo = addDays(hoyLocal(), -70).slice(0, 7);
  for (const p in D.avance) if (p.slice(-12, -5) < viejo && !D.sucio[p]) { delete D.avance[p]; delete D.shas[p]; }
  try { localStorage.setItem(LLAVE, JSON.stringify({ yo: D.yo, enlace: D.enlace, casa: D.casa, avance: D.avance, shas: D.shas, sucio: D.sucio })); }
  catch { D.aviso = 'Este teléfono no tiene espacio para guardar.'; }
}
function cargar() { try { Object.assign(D, JSON.parse(localStorage.getItem(LLAVE)) || {}); } catch { /* sin datos previos */ } D.estado = D.enlace ? 'espera' : 'local'; }
function borrarTodo() { try { localStorage.removeItem(LLAVE); } catch { /* nada que borrar */ } Object.assign(D, { yo: null, enlace: null, casa: casaVacia(), avance: {}, shas: {}, sucio: {}, demo: false, estado: 'local', aviso: '' }); D.rev++; }
function hoyLocal() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

let reloj = 0;
const ahora = () => (reloj = Math.max(Date.now(), reloj + 1)); // siempre creciente, para ordenar cambios
function cambio(p) { D.sucio[p] = ahora(); D.rev++; guardar(); sincronizar(); }

// ---------- GitHub ----------
const b64 = s => { let o = ''; for (const c of new TextEncoder().encode(s)) o += String.fromCharCode(c); return btoa(o); };
const deB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
class ErrorGit extends Error { constructor(status, m) { super(m); this.status = status; } }
async function git(ruta, { method = 'GET', body, crudo, enlace = D.enlace } = {}) {
  const r = await fetch(`https://api.github.com/repos/${enlace.repo}${ruta}`, { method, cache: 'no-store', signal: globalThis.AbortSignal?.timeout?.(20000), body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${enlace.clave}`, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (r.ok) return r.json();
  throw new ErrorGit(r.status, r.status === 401 ? 'La clave de GitHub ya no es válida.' : r.status === 404 ? 'No encuentro el repositorio o la clave no tiene acceso.' : r.status === 403 || r.status === 429 ? 'GitHub no permitió el cambio. Revisa los permisos de la clave o espera unos minutos.' : `GitHub respondió ${r.status}.`);
}
async function probarEnlace(enlace) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(enlace.repo)) throw new Error('Escribe el repositorio como usuario/nombre.');
  const r = await git('', { enlace });
  if (!r.private) throw new Error('Ese repositorio es público. Hazlo privado antes de conectarlo.');
  if (r.permissions && !r.permissions.push) throw new Error('La clave solo puede leer. Dale permiso Contents: Read and write.');
}
const companeras = () => new Set(Object.values(D.casa.acts).filter(a => !a.del && a.con?.length && esDe(a, D.yo?.id)).flatMap(quienesDe)); // con quién comparte tareas
const interesa = n => n === RUTA_CASA || (/^avance-[\w-]+-\d{4}-\d\d\.json$/.test(n) && n.slice(-12, -5) >= addDays(hoyLocal(), -40).slice(0, 7) && (D.yo?.rol === 'admin' || n.startsWith(`avance-${D.yo?.id}-`) || [...companeras()].some(id => n.startsWith(`avance-${id}-`))));

async function bajar() {
  let lista = [];
  try { lista = await git('/contents/datos'); } catch (e) { if (e.status !== 404) throw e; await git(''); } // 404: todavía no hay datos
  let nuevo = false;
  for (const f of lista.sort((a, b) => (b.name === RUTA_CASA) - (a.name === RUTA_CASA))) { // el plan va primero
    if (!interesa(f.name) || D.shas[f.name] === f.sha) continue;
    const remoto = await git(`/contents/datos/${f.name}`, { crudo: true }), junto = juntar(f.name, leerLocal(f.name), remoto);
    if (!igual(junto, leerLocal(f.name))) { ponerLocal(f.name, junto); nuevo = true; }
    D.shas[f.name] = f.sha;
  }
  return nuevo;
}
async function subir(p) {
  for (let i = 0; i < 4; i++) {
    const marca = D.sucio[p];
    try {
      const r = await git(`/contents/datos/${p}`, { method: 'PUT', body: { message: `Actualiza ${p}`, content: b64(JSON.stringify(leerLocal(p))), ...(D.shas[p] && { sha: D.shas[p] }) } });
      D.shas[p] = r.content.sha; if (D.sucio[p] === marca) delete D.sucio[p];
      return;
    } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e; // alguien guardó antes: juntar y reintentar
      let f = null; try { f = await git(`/contents/datos/${p}`); } catch (x) { if (x.status !== 404) throw x; }
      if (!f) { delete D.shas[p]; continue; }
      ponerLocal(p, juntar(p, leerLocal(p), JSON.parse(deB64((f.content || '').replace(/\s/g, '')) || '{}'))); D.shas[p] = f.sha;
    }
  }
  throw new Error('No se pudo guardar. Se intentará de nuevo.');
}
let corriendo = null, otra = false, alSincronizar = () => {};
function sincronizar() {
  if (!D.enlace || D.demo) return Promise.resolve();
  if (corriendo) { otra = true; return corriendo; }
  corriendo = (async () => {
    let nuevo = false;
    try {
      do { otra = false; nuevo = await bajar() || nuevo; for (const p of Object.keys(D.sucio)) await subir(p); } while (otra);
      D.estado = 'bien'; D.aviso = '';
    } catch (e) { const sinRed = ['TypeError', 'TimeoutError', 'AbortError'].includes(e.name); D.estado = sinRed ? 'sin-red' : 'mal'; D.aviso = sinRed ? '' : e.message; }
    guardar(); corriendo = null; alSincronizar(nuevo);
  })();
  return corriendo;
}
const pendientes = () => Object.keys(D.sucio).length;

// ---------- Invitaciones ----------
const invitacion = (yo) => `${location.origin}${location.pathname}#/entrar/${b64(JSON.stringify({ r: D.enlace.repo, k: D.enlace.clave, i: yo.id, o: yo.rol })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
function leerInvitacion(txt) {
  const m = /#\/entrar\/([\w-]+)/.exec(txt) || /^([\w-]{40,})$/.exec(txt.trim());
  try { const d = JSON.parse(deB64(m[1].replace(/-/g, '+').replace(/_/g, '/'))); if (d.r && d.k && d.i && ['admin', 'empleada'].includes(d.o)) return { enlace: { repo: d.r, clave: d.k }, yo: { id: d.i, rol: d.o } }; } catch { /* no válida */ }
  throw new Error('Esa invitación no es válida. Pide que te la manden de nuevo.');
}

// ---------- Operaciones ----------
const motivoEspera = w => ['lavadora', 'lavavajillas'].includes(w.machine) ? 'Aún no termina' : w.machine === 'secadora' || /sec(a|á)/i.test(w.name) ? 'Aún está húmeda' : 'Aún no está lista';
const finEspera = (w, previo) => w.espera ? Date.parse(w.espera.hasta) : Date.parse(previo.doneAt) + w.min * 6e4;
const enLista = l => l.length < 2 ? l[0] || '' : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
const nombresDe = (a, team = Object.values(D.casa.team)) => enLista(quienesDe(a).map(id => team.find(e => e.id === id)?.name).filter(Boolean));
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const VENTANA = 3; // días antes y después que puede cambiar la empleada
const equipo = todas => Object.values(D.casa.team).filter(e => todas || !e.baja).sort((a, b) => a.color - b.color);
const actividades = () => { const h = hoyLocal(); return Object.values(D.casa.acts).filter(a => !a.del && (!a.until || a.until >= h)).sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)); };
function estadoDe(t) {
  const a = t.steps.filter(s => s.type === 'active');
  return a.some(s => s.status === 'skipped') ? 'skipped' : a.every(s => s.status === 'done') ? 'done' : a.some(s => s.status === 'done' || s.startedAt) ? 'progress' : 'pending';
}
let cache = { rev: -1 };
function tareas(date) {
  if (cache.rev !== D.rev) cache = { rev: D.rev };
  if (cache[date]) return cache[date];
  const hechas = {}; for (const p in D.avance) if (p.slice(-12, -5) === date.slice(0, 7)) for (const k in D.avance[p]) if (k.startsWith(date) && !k.endsWith('~plan')) { const r = D.avance[p][k]; if (!hechas[k] || r.t > hechas[k].t) hechas[k] = r; }
  const out = planDia(D.casa, date).map(t => { const r = hechas[t.id]; delete hechas[t.id]; return r && !r.libre ? { ...t, ...r.tarea } : t; });
  for (const r of Object.values(hechas)) if (!r.libre) out.push(r.tarea); // hecha antes de que cambiara el plan
  // Horarios recorridos por algo pospuesto
  for (const { horas: h } of Object.values(D.avance).map(x => x[date + '|~plan']).filter(Boolean).sort((a, b) => a.t - b.t)) { for (let i = 0; i < out.length; i++) { const x = h[out[i].id]; if (x?.length === out[i].steps.length) { const steps = out[i].steps.map((s, j) => s.status === 'done' || s.status === 'skipped' ? s : { ...s, start: x[j][0], end: x[j][1] }); out[i] = { ...out[i], steps, overflow: steps.some(s => s.type === 'active' && s.status === 'pending' && s.start == null) }; } } }
  return (cache[date] = out.map(t => ({ ...t, status: estadoDe(t) })));
}
const marcaDe = t => esDe(t, D.yo?.id) ? D.yo.id : t.employeeId; // quién lo registró
const despuesDe = id => { let m = 0; for (const p in D.avance) m = Math.max(m, D.avance[p][id]?.t || 0); return Math.max(ahora(), m + 1); };
function marcar(id, i, accion, datos = {}, cuando = Date.now()) {
  const date = id.slice(0, 10), hoy = hoyLocal(), t = structuredClone(tareas(date).find(x => x.id === id));
  if (date < addDays(hoy, -VENTANA) && !D.demo || date > addDays(hoy, VENTANA)) throw new Error('Ese día ya no se puede cambiar.');
  const s = t.steps[i], ts = new Date(cuando).toISOString();
  if (accion !== 'undo' && t.steps.slice(0, i).some(x => x.type === 'active' && x.status !== 'done')) throw new Error('Primero termina el paso anterior.');
  const desde = t.steps.slice(i).filter(x => x.type === 'active');
  if (accion === 'start') s.startedAt = ts;
  else if (accion === 'done') { Object.assign(s, { status: 'done', doneAt: ts, by: marcaDe(t), realMin: datos.realMin, issue: (datos.issue || '').trim().slice(0, 500) }); delete s.reason; }
  else if (accion === 'skip') { const reason = (datos.reason || '').trim().slice(0, 500); if (!reason) throw new Error('Elige o escribe un motivo.'); for (const x of desde) { Object.assign(x, { status: 'skipped', doneAt: ts, reason, by: marcaDe(t) }); delete x.realMin; delete x.issue; } }
  else { for (const x of t.steps.slice(i)) delete x.espera; for (const x of desde) { x.status = 'pending'; for (const k of ['startedAt', 'doneAt', 'realMin', 'issue', 'reason', 'by']) delete x[k]; } }
  t.status = estadoDe(t);
  const p = rutaAvance(marcaDe(t), date), { status, ...tarea } = t;
  D.avance[p] = { ...D.avance[p], [id]: { t: despuesDe(id), tarea, ...(status === 'pending' && { libre: true }) } };
  cambio(p);
}
const minutoDe = iso => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
/** Calcula cómo queda el día si el paso `i` se pospone `min` minutos. No guarda nada. */
function verPosponer(id, i, min, cuando = Date.now()) {
  const date = id.slice(0, 10), tasks = structuredClone(tareas(date)), t = tasks.find(x => x.id === id), w = t.steps[i - 1];
  if (date !== hoyLocal()) throw new Error('Solo puedes posponer lo de hoy.');
  if (w?.type !== 'wait' || t.steps[i].status !== 'pending' || t.steps[i - 2]?.status !== 'done') throw new Error('Ese paso no se puede posponer.');
  const antes = Object.fromEntries(tasks.map(x => [x.id, x.steps.map(s => s.start)]));
  w.espera = { hasta: new Date(cuando + min * 6e4).toISOString(), veces: (w.espera?.veces || 0) + 1, total: (w.espera?.total || 0) + min }; delete t.steps[i].startedAt;
  const desde = minutoDe(new Date(cuando).toISOString()), van = equipo().filter(e => esDe(t, e.id)), yo = van.find(e => e.id === marcaDe(t)) || van[0];
  const horas = reacomodar(tasks, yo, desde, minutoDe, van, id);
  if (horas[id]?.[i][0] != null) for (const e of van) if (e.id !== yo.id) Object.assign(horas, reacomodar(tasks, e, desde, minutoDe, van, id, horas[id]));
  const movidas = tasks.filter(x => x.id !== id && horas[x.id] && esDe(x, yo.id)).map(x => { const j = x.steps.findIndex(s => s.type === 'active' && s.status === 'pending'); return { name: x.steps.length > 1 ? x.steps[j].name : x.name, de: antes[x.id][j], a: horas[x.id][j][0] }; }).filter(m => m.de !== m.a).sort((x, y) => (x.a ?? 9999) - (y.a ?? 9999));
  return { t, horas, tarde: (horas[id]?.[i][0] ?? 0) - minutoDe(w.espera.hasta) > 5, regreso: horas[id]?.[i][0] ?? null, movidas };
}
function posponer(id, i, min, cuando = Date.now()) {
  const { t, horas } = verPosponer(id, i, min, cuando), date = id.slice(0, 10), p = rutaAvance(marcaDe(t), date), { status, ...tarea } = t;
  D.avance[p] = { ...D.avance[p], [id]: { t: despuesDe(id), tarea }, [date + '|~plan']: { t: ahora(), horas } };
  cambio(p);
}
function guardarActividad(v, revisarDias = true) {
  const hoy = hoyLocal(), vieja = v.id && D.casa.acts[v.id], t = ahora();
  const c = CATALOG.find(x => x.key === v.key);
  const a = { key: v.key || '', rank: c?.rank ?? 9, after: c?.after || [], name: v.name.trim(), icon: v.icon, area: v.area, employeeId: v.employeeId, con: (v.con || []).filter(id => id !== v.employeeId && D.casa.team[id]), at: v.at || '', notes: (v.notes || '').trim(), why: v.why || '', freq: v.freq,
    steps: v.steps.map(s => ({ name: (s.name || '').trim() || (s.type === 'wait' ? 'Espera' : v.name.trim()), type: s.type, min: Math.min(480, Math.max(1, Math.round(+s.min) || 1)), machine: s.machine || '' })) };
  if (!a.name) throw new Error('Escribe el nombre de la actividad.');
  if (!D.casa.team[a.employeeId]) throw new Error('Elige a quién le toca.');
  for (const id of revisarDias && a.con.length && a.freq.type === 'weekly' ? quienesDe(a) : []) { const e = D.casa.team[id], no = a.freq.days.filter(d => !e.days.includes(d)); if (no.length) throw new Error(`${e.name} no trabaja: ${no.map(d => DAY_NAMES[d]).join(', ')}. Para hacerla juntas, elige días en que trabajen todas.`); }
  if (a.steps[0].type === 'wait') throw new Error('El primer paso no puede ser una espera.');
  if (a.freq.type === 'weekly' ? !a.freq.days.length : !a.freq.date) throw new Error('Elige al menos un día.');
  if (vieja && vieja.since < hoy) { D.casa.acts[vieja.id] = { ...vieja, until: addDays(hoy, -1), t }; const id = nuevoId(); D.casa.acts[id] = { ...a, id, aid: vieja.aid, since: hoy, t }; }
  else { const id = vieja ? vieja.id : nuevoId(); D.casa.acts[id] = { ...a, id, aid: vieja ? vieja.aid : id, since: hoy, t }; }
  cambio(RUTA_CASA);
}
function quitarActividad(id) { const a = D.casa.acts[id], hoy = hoyLocal(), t = ahora(); D.casa.acts[id] = a.since < hoy ? { ...a, until: addDays(hoy, -1), t } : { ...a, del: true, t }; cambio(RUTA_CASA); }
function revisarHorario(v) {
  if (!v.start || !v.end || toMin(v.end) - toMin(v.start) < 60) throw new Error('La salida debe ser al menos una hora después de la entrada.');
  const mal = pausas(v).find(p => p.mal);
  if (mal) throw new Error(`El descanso ${mal.tipo === 'antes' ? 'antes' : 'después'} de la comida no cabe en su horario. Cambia los minutos o la hora.`);
  if (capacity(v) < 30) throw new Error('Con esos descansos casi no queda tiempo de trabajo.');
}
function guardarPersona(v) {
  if (!v.name.trim()) throw new Error('Escribe el nombre.');
  if (!v.days.length) throw new Error('Elige al menos un día de trabajo.');
  revisarHorario(v);
  const id = v.id && D.casa.team[v.id] ? v.id : nuevoId(), n = equipo(true).length;
  D.casa.team[id] = { id, name: v.name.trim().slice(0, 40), days: [...v.days].sort(), start: v.start, end: v.end, lunchStart: v.lunchStart || '14:00', lunchMin: Math.min(120, Math.max(0, +v.lunchMin || 0)), rest1Min: minutos(v.rest1Min), rest1At: v.rest1At || '', rest2Min: minutos(v.rest2Min), rest2At: v.rest2At || '', perfil: (v.perfil || '').trim().slice(0, 40), color: v.color ?? n % 6, baja: v.baja || '', t: ahora() };
  cambio(RUTA_CASA); return id;
}
const minutos = m => Math.min(180, Math.max(0, Math.round(+(m ?? DESCANSO)) || 0));
/** Pasa el perfil (horario, descansos y tareas) a otra persona desde hoy. Lo ya hecho sigue a nombre de quien lo hizo. */
function pasarPerfil(deId, { nombre, aId }) {
  const de = D.casa.team[deId], hoy = hoyLocal(), suyas = actividades().filter(a => esDe(a, deId));
  const id = aId || guardarPersona({ ...de, id: '', name: nombre, baja: '' });
  for (const a of suyas) { const q = [...new Set(quienesDe(a).map(x => x === deId ? id : x))]; guardarActividad({ ...a, employeeId: q[0], con: q.slice(1) }, false); }
  if (!de.baja) { D.casa.team[deId] = { ...de, baja: hoy, t: ahora() }; cambio(RUTA_CASA); }
  return id;
}
function crearPlan(nombre, perfil, team, acts) {
  const hoy = hoyLocal(), ids = {};
  D.casa.info = { nombre, perfil, lista: true, inicio: D.casa.info.inicio || hoy, t: ahora() };
  for (const e of team) ids[e.id] = guardarPersona(e);
  for (const a of actividades()) if (a.key) quitarActividad(a.id);
  for (const a of acts) guardarActividad({ ...a, id: null, employeeId: ids[a.employeeId], con: (a.con || []).map(x => ids[x]) });
}
function reporte(from, to) {
  const ts = [], days = []; for (let d = from; d <= to; d = addDays(d, 1)) { const l = tareas(d); ts.push(...l); days.push({ date: d, ...suma(l) }); }
  const quien = nombresDe, por = {}; for (const t of ts) (por[t.aid] ||= []).push(t);
  const comments = []; for (const t of ts) { let v = ''; for (const s of t.steps) { if (s.espera) comments.push({ date: t.date, who: quien(t), task: t.name, icon: t.icon, area: t.area, kind: 'snooze', text: `${motivoEspera(s)}. Se pospuso ${s.espera.veces === 1 ? 'una vez' : s.espera.veces + ' veces'}, ${s.espera.total} min en total` }); const text = s.reason || s.issue; if (!text || (s.reason && s.reason === v)) continue; v = s.reason || ''; comments.push({ date: t.date, who: quien(t), task: t.name, icon: t.icon, area: t.area, kind: s.reason ? 'reason' : 'issue', text }); } }
  return { from, to, total: suma(ts), days, comments: comments.reverse(), people: equipo(true).map(e => ({ ...e, ...suma(ts.filter(t => esDe(t, e.id))) })).filter(e => e.total), activities: Object.values(por).map(l => ({ name: l[0].name, icon: l[0].icon, area: l[0].area, ...suma(l) })), tasks: ts };
}
function suma(l) {
  const r = { total: l.length, done: 0, skipped: 0, pending: 0, planMin: 0, realMin: 0 };
  for (const t of l) { r[t.status === 'done' || t.status === 'skipped' ? t.status : 'pending']++; for (const s of t.steps) if (s.status === 'done') { r.planMin += s.min; r.realMin += s.realMin ?? s.min; } }
  return r;
}

// ---------- Ejemplo ----------
function cargarEjemplo() {
  borrarTodo(); D.demo = true; D.yo = { rol: 'admin', id: 'admin' };
  let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, uno = l => l[Math.floor(rnd() * l.length)], hoy = hoyLocal();
  const base = { lunchStart: '14:00', lunchMin: 30 }, team = [{ ...base, id: 'a', name: 'Lupita', days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', color: 0 }, { ...base, id: 'b', name: 'Rosa', days: [0, 3, 4, 5, 6], start: '09:00', end: '15:00', color: 1 }];
  const perfil = { ...DEFAULT_PROFILE, pets: 1, include: [...DEFAULT_PROFILE.include, 'mascotas', 'sabanas', 'planchar', 'patio', 'comida'] };
  crearPlan('Casa de ejemplo', perfil, team, recommend(perfil, team));
  D.casa.info.inicio = addDays(hoy, -9); for (const a of Object.values(D.casa.acts)) a.since = D.casa.info.inicio; D.rev++;
  for (let d = -9; d <= 0; d++) for (const e of equipo()) {
    const date = addDays(hoy, d), pasos = tareas(date).filter(t => t.employeeId === e.id).flatMap(t => t.steps.map((s, i) => ({ id: t.id, s, i }))).filter(x => x.s.type === 'active' && x.s.start != null).sort((a, b) => a.s.start - b.s.start);
    for (const { id, s, i } of pasos.slice(0, d ? 99 : Math.ceil(pasos.length * .45))) {
      const x = rnd(), hora = Math.min(Date.now(), new Date(date + 'T00:00:00').getTime() + (s.end + 5) * 6e4);
      try { if (x < .05 && d) marcar(id, i, 'skip', { reason: uno(['No me dio tiempo', 'No había agua', 'Se acabó el jabón']) }, hora); else if (x > .04) marcar(id, i, 'done', { realMin: Math.max(3, Math.round(s.min * (.85 + rnd() * .45))), issue: x > .94 ? uno(['Falta comprar cloro', 'La lavadora hizo un ruido raro']) : '' }, hora); } catch { /* el paso anterior no se hizo */ }
    }
  }
}

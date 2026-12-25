// Núcleo: rutas con #, eventos, actualización periódica y arranque.
const VERSION = '3.4.0';
const S = { tab: 'hoy', date: '', days: 7 }; // estado de pantalla
let W = null;   // cuestionario en curso
let F = null;   // formulario del panel inferior

function ir(r) { const h = '#/' + r; if (location.hash === h) render(); else location.hash = h; }
function render() {
  const [, r = 'hoy', x] = location.hash.split('/');
  document.body.classList.remove('con-tabs');
  if (r === 'entrar') { try { return aceptarInvitacion(location.hash); } catch (e) { return D.yo ? (toast(e.message), location.replace('#/hoy')) : vistaInicio(e.message); } }
  if (!D.yo) return vistaInicio();
  if (r === 'ajustes') return vistaAjustes();
  if (D.yo.rol !== 'admin') {
    const yo = D.casa.team[D.yo.id];
    if (yo?.baja && yo.baja <= hoyLocal() && !S.admin && !pendientes()) { borrarTodo(); return vistaInicio('Tu acceso terminó. Si es un error, pide una invitación nueva.'); }
    return vistaEmpleada(x);
  }
  if (r === 'conectar') return vistaConectar();
  if (!D.casa.info.lista && D.enlace && D.estado === 'espera') return paint('<header class="top"><h1>Casa en orden</h1></header><main class="page"><p class="card">Bajando los datos de tu casa.</p></main>');
  if (r === 'cuestionario' || !D.casa.info.lista) { if (!W) startWizard(equipo()); return wizard(); }
  W = null; S.tab = ({ hechas: 1, actividades: 1, reportes: 1, equipo: 1 })[r] ? r : 'hoy';
  document.body.classList.add('con-tabs');
  ({ hoy: () => vistaHoy(x), hechas: vistaHechas, actividades: vistaTareas, reportes: vistaReportes, equipo: vistaEquipo })[S.tab]();
}

// ---------- Eventos ----------
const LIMITS = { adults: [1, 15], kids: [0, 15], babies: [0, 6], pets: [0, 15], bedrooms: [1, 15], bathrooms: [1, 12], levels: [1, 5], cars: [0, 8], washMin: [10, 180], dryMin: [10, 300], dishMin: [15, 240], real: [1, 720] };
function bump(k, dir, boton) {
  const [lo, hi] = LIMITS[k], step = ['washMin', 'dryMin', 'dishMin', 'real'].includes(k) ? 5 : 1;
  const next = v => Math.min(hi, Math.max(lo, step === 5 ? (dir > 0 ? Math.floor(v / 5) * 5 + 5 : Math.ceil(v / 5) * 5 - 5) : v + dir));
  const v = k === 'real' ? (F.real = next(F.real)) : (W.p[k] = next(W.p[k]));
  boton.parentElement.querySelector('output').textContent = v + (k === 'real' ? ' min' : ''); // solo cambia el número: sin redibujar ni saltos
}
const flip = (l, v) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
const guardarTarea = v => { guardarActividad(v); toast('Calendario actualizado'); };
const A = {
  ir(d) { S.seguro = false; ir(d.v); scrollTo(0, 0); },
  empezar() { D.yo = { rol: 'admin', id: 'admin' }; guardar(); ir('cuestionario'); }, ejemplo() { cargarEjemplo(); ir('hoy'); },
  range(d) { S.days = +d.v; render(); }, show(d) { S.show = d.v; render(); }, quien(d) { S.quien = d.v; render(); }, 'mas-hechas'() { S.hechas = 30; render(); },
  inc: (d, b) => bump(d.k, 1, b), dec: (d, b) => bump(d.k, -1, b),
  day(d) { const v = +d.v; if (d.k === 'act') { F.v.freq.days = flip(F.v.freq.days, v); drawSheet(); } else { const e = F ? F.emp : W.team[+d.k.slice(1)]; e.days = flip(e.days, v); F ? drawSheet() : wizard(); } },
  'inc-act'(d) { W.p.include = flip(W.p.include, d.v); wizard(); }, dishes(d) { W.p.dishes = d.v; wizard(); }, dryer(d) { W.p.dryer = d.v; W.p.dryMin = d.v === 'secadora' ? 60 : 120; wizard(); },
  'add-emp'() { W.team.push({ ...blankEmp(), color: W.team.length % 6 }); wizard(); }, 'del-emp'(d) { W.team.splice(+d.v, 1); wizard(); },
  'wiz-next': () => wizNext(), 'wiz-back'() { if (!W.step) { W = null; return ir('actividades'); } wizMove(-1); },
  'edit-w'(d) { const a = W.acts.find(x => x.id === d.id); actSheet(a, W.team, { save: v => { W.acts = W.acts.map(x => x.id === a.id ? v : x); }, remove: () => { W.acts = W.acts.filter(x => x.id !== a.id); } }); },
  'new-w'() { actSheet(null, W.team, { save: v => { W.acts.push({ ...v, id: 'r' + Date.now() }); } }); },
  edit(d) { actSheet(D.casa.acts[d.id], equipo(), { save: guardarTarea, remove: () => { quitarActividad(d.id); toast('Tarea eliminada'); } }); },
  new() { if (!equipo().length) return toast('Primero agrega a alguien en Equipo'); actSheet(null, equipo(), { save: guardarTarea }); },
  'new-once'() { if (!equipo().length) return toast('Primero agrega a alguien en Equipo'); actSheet(null, equipo(), { save: guardarTarea }); F.v.freq = { type: 'once', date: S.date < hoyLocal() ? hoyLocal() : S.date }; drawSheet(); },
  ftype(d) { F.v.freq = d.v === 'once' ? { type: 'once', date: hoyLocal() } : { type: 'weekly', days: [1], every: 1 }; drawSheet(); },
  'add-step'(d) { F.v.steps.push({ name: '', type: d.v, min: d.v === 'wait' ? 45 : 10, machine: '' }); drawSheet(); }, 'del-step'(d) { F.v.steps.splice(+d.v, 1); drawSheet(); },
  asignar(d) {
    const v = F.v; if (!v.juntas) v.employeeId = d.v;
    else { const q = flip(quienesDe(v), d.v); if (!q.length) return; v.employeeId = q[0]; v.con = q.slice(1); }
    drawSheet();
  },
  juntas(d) { const v = F.v; v.juntas = !!d.v; const t = W ? W.team : equipo(); v.con = v.juntas && t.length === 2 ? t.map(e => e.id).filter(id => id !== v.employeeId) : []; drawSheet(); },
  ico(d) { F.v.icon = d.v; drawSheet(); }, quick(d) { F.text = F.text === d.v ? '' : d.v; drawSheet(); },
  remove() { if (!F.sure) { F.sure = true; return drawSheet(); } F.remove(); closeSheet(); render(); },
  'new-emp': () => empSheet(), 'edit-emp': d => empSheet(D.casa.team[d.id]), 'toggle-emp'() { F.emp.baja = F.emp.baja ? '' : hoyLocal(); drawSheet(); },
  close: () => closeSheet(), done: d => stepSheet('done', d.id, +d.i), skip: d => stepSheet('skip', d.id, +d.i),
  snooze: d => hojaPosponer(d.id, +d.i), 'snooze-min'(d) { F.min = +d.v; drawSheet(); },
  start(d) { marcar(d.id, +d.i, 'start'); toast('Tiempo corriendo'); render(); }, undo(d) { marcar(d.id, +d.i, 'undo'); render(); },
  cancel(d) { D.casa.quitar[d.id] = { on: true, t: ahora() }; cambio(RUTA_CASA); toast('Se quitó de este día'); render(); },
  'ver-como'(d) { S.admin = D.yo; D.yo = { rol: 'empleada', id: d.id }; ir('hoy'); scrollTo(0, 0); }, regresar() { D.yo = S.admin; S.admin = null; ir('equipo'); },
  reemplazar: d => hojaReemplazo(D.casa.team[d.id]), 'quien-t'(d) { S.quienT = d.v; W ? wizard() : render(); },
  invitar: d => hojaInvitar({ id: d.id, rol: 'empleada' }, D.casa.team[d.id].name), 'invitar-admin': () => hojaInvitar({ id: 'admin', rol: 'admin' }, 'administrador'),
  async copiar() { try { await navigator.clipboard.writeText(F.url); toast('Enlace copiado'); } catch { $('#url').select(); toast('Selecciónalo y cópialo'); } },
  tema(d) { ponerTema(d.v); render(); }, async sync() { D.estado = 'espera'; render(); await sincronizar(); },
  'salir-ya'() { borrarTodo(); S.admin = null; ir('inicio'); }, salir() { if (!S.seguro) { S.seguro = true; return render(); } S.seguro = false; borrarTodo(); S.admin = null; ir('inicio'); },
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
  busy = true; try { await A[b.dataset.a](b.dataset, b); } catch (e) { toast(e.message); } finally { busy = false; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && F) closeSheet(); });
document.addEventListener('input', ev => {
  const el = ev.target, d = el.dataset, v = el.value;
  if (el.id === 'buscar') { S.q = v; $('#lista').innerHTML = listaTareas(); }
  else if ('casa' in d) W.nombre = v;
  else if ('t' in d) F.text = v;
  else if (d.e) { const e = F ? F.emp : W.team[+d.e]; e[d.k] = /Min$/.test(d.k) ? +v : v; const r = el.closest('section,form').querySelector('[data-res]'); if (r) r.outerHTML = resumenJornada(e); if (d.k === 'aId') drawSheet(); }
  else if (d.st) F.v.steps[+d.st][d.k] = d.k === 'min' ? +v : v;
  else if (d.f) F.v.freq[d.f] = d.f === 'every' ? +v : v;
  else if (d.v && F?.v) F.v[d.v] = v;
});
document.addEventListener('submit', async ev => {
  ev.preventDefault(); if (busy) return; busy = true;
  const f = ev.target, b = Object.fromEntries(new FormData(f));
  try {
    if (f.dataset.s === 'entrar') { try { aceptarInvitacion(b.inv); } catch (e) { vistaInicio(e.message); } }
    else if (f.dataset.s === 'conectar') {
      const enlace = { repo: b.repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), clave: b.clave.trim() };
      f.querySelector('.btn.main').disabled = true;
      try { await probarEnlace(enlace); } catch (e) { return vistaConectar(e instanceof TypeError ? 'No hay internet o la clave no es válida.' : e.message, b.repo); }
      if (D.enlace?.repo !== enlace.repo) D.shas = {};
      D.enlace = enlace; D.sucio[RUTA_CASA] = ahora(); for (const p in D.avance) D.sucio[p] = ahora();
      guardar(); await sincronizar(); if (D.estado !== 'bien') return vistaConectar(D.aviso || 'No hay internet.', b.repo);
      ir('equipo'); toast('Listo. Ahora invita a tu equipo');
    } else { try { F.save(); closeSheet(); render(); } catch (e) { F ? drawSheet(e.message) : toast(e.message); } }
  } finally { busy = false; }
});
const quieto = () => !F && !W && !busy && !/conectar|cuestionario/.test(location.hash) && document.activeElement?.id !== 'buscar' && document.activeElement?.id !== 'inv';
alSincronizar = () => { if (D.yo && quieto()) render(); };
addEventListener('hashchange', () => { if (F) closeSheet(); render(); });
addEventListener('online', sincronizar);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sincronizar(); if (D.yo && quieto()) render(); } });
setInterval(() => { if (!document.hidden) sincronizar(); }, 2e4);
setInterval(() => { if (!document.hidden && D.yo && quieto() && !D.enlace) render(); }, 6e4);
ponerTema(temaActual()); cargar(); render(); sincronizar();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});

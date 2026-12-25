// Administrador: marco general, calendario del día y lo que ya se terminó.
const TABS = [['hoy', 'cal', 'Hoy'], ['hechas', 'check', 'Hechas'], ['actividades', 'list', 'Tareas'], ['reportes', 'chart', 'Reportes'], ['equipo', 'team', 'Equipo']];
const botonAjustes = () => `<button class="icon-btn" data-a="ir" data-v="ajustes" aria-label="Ajustes">${icon('gear')}</button>`;
const barraEstado = () => D.demo ? '<span class="estado espera">Ejemplo: nada se guarda</span>' : !D.enlace ? '<span class="estado espera">Solo en este teléfono</span>' : D.estado === 'bien' ? '<span class="estado">Al día</span>' : D.estado === 'sin-red' ? `<span class="estado espera">Sin internet${pendientes() ? ', se enviará después' : ''}</span>` : D.estado === 'mal' ? '<span class="estado mal">No se pudo sincronizar. Ve a Ajustes</span>' : '<span class="estado espera">Actualizando</span>';
const shell = (title, body, extra = '') => paint(`<header class="top"><div class="row sp"><div><p class="sm" style="opacity:.85">${esc(D.casa.info.nombre || 'Casa en orden')}</p><h1>${title}</h1></div>${botonAjustes()}</div>${barraEstado()}${extra}</header><main class="page">${body}</main><nav class="tabs" aria-label="Secciones">${TABS.map(([k, i, n]) => `<button data-a="ir" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(i)}${n}</button>`).join('')}</nav>`);

function vistaHoy(fecha) {
  const today = hoyLocal(), date = /^\d{4}-\d\d-\d\d$/.test(fecha || '') ? fecha : today, d = { today, date, team: equipo(true), tasks: tareas(date) }; S.date = date;
  const o = { admin: true, today: d.date === d.today, future: d.date >= d.today };
  const cards = d.team.filter(e => !e.baja || d.tasks.some(t => t.employeeId === e.id)).map(e => {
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

// Todo lo terminado, lo más reciente primero.
function vistaHechas() {
  const hoy = hoyLocal(), n = S.hechas || 7, lista = [];
  for (let i = -VENTANA; i < n; i++) for (const t of tareas(shift(hoy, -i))) if ((t.status === 'done' || t.status === 'progress') && (!S.quien || t.employeeId === S.quien)) {
    const todos = t.steps.filter(s => s.type === 'active'), p = todos.filter(s => s.status === 'done'); if (!p.length) continue;
    lista.push({ t, falta: p.length < todos.length ? `${p.length} de ${todos.length} pasos` : '', fin: p.map(s => s.doneAt).sort().at(-1), real: p.reduce((a, s) => a + s.realMin, 0), notas: p.map(s => s.issue).filter(Boolean) });
  }
  lista.sort((a, b) => b.fin.localeCompare(a.fin));
  const dia = x => new Date(x.fin).toLocaleDateString('en-CA'), grupos = {}; for (const x of lista) (grupos[dia(x)] ||= []).push(x);
  const deHoy = tareas(hoy).filter(t => !S.quien || t.employeeId === S.quien), ok = deHoy.filter(t => t.status === 'done').length;
  shell('Hechas', `<div class="chips"><button class="chip" data-a="quien" data-v="" aria-pressed="${!S.quien}">Todas</button>${equipo().map(e => `<button class="chip" data-a="quien" data-v="${esc(e.id)}" aria-pressed="${S.quien === e.id}">${esc(e.name)}</button>`).join('')}</div>
    <section class="kpi lead"><b>${ok} de ${deHoy.length}</b><span class="dim">tareas de hoy terminadas</span></section>
    ${Object.entries(grupos).map(([d, l]) => `<section class="card"><h2>${esc(rel(d))}</h2>${l.map(({ t, fin, real, notas, falta }) => `<div class="fila">${tile(t.icon, t.area, 1)}<div><h3>${esc(t.name)}</h3>${falta ? `<span class="pill warn">En proceso, ${falta}</span>` : ''}<p class="sm dim">${esc(D.casa.team[t.employeeId]?.name || '')}, tardó ${dur(real)}${t.date !== d ? `. Tocaba: ${esc(rel(t.date).toLowerCase())}` : ''}</p>${notas.map(x => `<p class="sm" style="overflow-wrap:anywhere">${esc(x)}</p>`).join('')}</div><span class="hora">${horaDe(fin)}</span></div>`).join('')}</section>`).join('') || '<p class="card dim">Todavía no hay tareas terminadas. Aquí aparecerán en cuanto las marquen.</p>'}
    ${n < 30 ? '<button class="btn full" data-a="mas-hechas">Ver 30 días</button>' : ''}`);
}

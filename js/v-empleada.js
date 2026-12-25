// Portal de la empleada.
function vistaEmpleada(fecha) {
  const today = hoyLocal(), yo = D.casa.team[D.yo.id];
  if (!yo) return paint(`<header class="top"><h1>Casa en orden</h1></header><main class="page"><p class="card">${D.enlace ? 'Estamos bajando tus tareas. Revisa que tengas internet.' : 'No encontramos tu usuario.'}</p>${D.aviso ? `<p class="err">${esc(D.aviso)}</p>` : ''}<button class="btn full" data-a="ir" data-v="ajustes">Ajustes</button></main>`);
  const d = { today, days: Array.from({ length: 7 }, (_, i) => shift(today, i - 3)).map(date => ({ date, tasks: tareas(date).filter(t => t.employeeId === yo.id) })) };
  S.date = d.days.some(x => x.date === fecha) ? fecha : today;
  const day = d.days.find(x => x.date === S.date), list = entries(day.tasks), isToday = S.date === d.today;
  const done = list.filter(x => x.s.status === 'done').length, sk = list.filter(x => x.s.status === 'skipped').length;
  const ready = x => { const w = x.t.steps[x.i - 1], p = x.t.steps[x.i - 2]; return !w || w.type !== 'wait' || !p?.doneAt || Date.now() >= Date.parse(p.doneAt) + w.min * 6e4; };
  const open = list.filter(x => x.s.status === 'pending' && !x.locked), now = isToday ? open.find(x => x.s.startedAt) || open.find(x => x.i > 0 && ready(x)) || open.find(ready) || open[0] : null;
  const reloj = new Date(), min = reloj.getHours() * 60 + reloj.getMinutes(), enPausa = isToday && list.length ? pausas(yo).find(p => min >= p.start && min < p.end) : null;
  const main = list.filter(x => x.s.start != null && x !== now), extra = list.filter(x => x.s.start == null && x !== now), o = { edit: true, today: isToday };
  const dot = x => !x.tasks.length || x.date > d.today ? '' : x.tasks.every(t => t.status === 'done') ? 'g' : x.date < d.today ? 'r' : '';
  paint(`<header class="top"><div class="row sp"><h1>Hola, ${esc(yo.name)}</h1>${botonAjustes()}</div>${barraEstado()}<nav class="days" aria-label="Días">${d.days.map(x => dayBtn(x.date, x.date === S.date, dot(x))).join('')}</nav>
    <div style="margin-top:14px"><div class="row sp" style="margin-bottom:6px"><span>${esc(rel(S.date))}</span><b>${list.length ? `${done} de ${list.length} pasos listos` : 'Día libre'}</b></div><div class="bar"><i class="d" style="width:${done / (list.length || 1) * 100}%"></i><i class="k" style="width:${sk / (list.length || 1) * 100}%"></i></div></div></header>
    <main class="page" style="padding-bottom:40px">${S.admin ? '<button class="btn sun full" data-a="regresar">Regresar a administrador</button>' : ''}${S.date > d.today ? '<p class="card">Si te sobró tiempo, puedes adelantar actividades de este día.</p>' : ''}
    ${enPausa ? `<section class="stackv"><h2>${enPausa.tipo === 'comida' ? 'Es hora de comer' : 'Es tu descanso'}</h2>${pausaCard(enPausa, true)}</section>` : ''}
    ${now ? `<section class="stackv"><h2>${enPausa ? 'Después sigue' : 'Ahora sigue'}</h2>${jobCard(now, { ...o, now: true })}</section>` : isToday && list.length ? '<section class="card"><h2>Terminaste lo de hoy</h2><p class="dim">Si quieres, adelanta algo de mañana.</p></section>' : ''}
    ${main.length ? `<section class="tl">${now ? '<h2>Todo el día</h2>' : ''}${conPausas(main, yo, o)}</section>` : ''}
    ${extra.length ? `<section class="tl"><h2>Si queda tiempo</h2>${extra.map(x => jobCard(x, o)).join('')}</section>` : ''}
    ${list.length ? '' : '<p class="card dim">No hay actividades este día.</p>'}</main>`);
}


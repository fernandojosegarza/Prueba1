// Lista del día: la usan el administrador y la empleada.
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
  return `<div class="gantt" role="img" aria-label="Horario de ${esc(e.name)}: arriba el trabajo, abajo las máquinas en espera">${pausas(e).map(p => `<i class="${p.tipo === 'comida' ? 'l' : 'r'}" style="left:${pc(p.start)}%;width:${(p.end - p.start) / (b - a) * 100}%"></i>`).join('')}${all.map(({ t, s }) => `<i class="${s.type === 'wait' ? 'w' : 'a'} a-${t.area} ${s.status === 'skipped' ? 'sk' : ''}" style="left:${pc(s.start)}%;width:calc(${(s.end - s.start) / (b - a) * 100}% - 1px)"></i>`).join('')}${marks.map(h => `<span style="left:${pc(h)}%">${h / 60 % 12 || 12} ${h < 720 ? 'am' : 'pm'}</span>`).join('')}</div>`;
}
function waitLine(x, isToday) {
  const { s, next, after } = x;
  if (next?.type !== 'wait') return '';
  if (s.status === 'done') {
    if (after?.status !== 'pending') return '';
    const left = isToday ? Math.ceil((finEspera(next, s) - Date.now()) / 6e4) : 1;
    if (isToday && left > 0) return `<div class="wait">${icon('clock', 18)}<span>${next.espera ? `${motivoEspera(next)}, se pospuso. Regresas en ${left} min` : `${esc(next.name)}: faltan ${left} min`}</span></div>`;
    return `<div class="wait ready">${icon('warn', 18)}Ya puedes: ${esc(after.name)}</div>`;
  }
  return s.status === 'pending' ? `<div class="wait">${icon('clock', 18)}<span>${esc(next.name)}: ${dur(next.min)}.${after?.start != null ? ` Regresas a las ${ampm(after.start)}` : ''}</span></div>` : '';
}
function jobCard(x, o) {
  const { t, s } = x, title = x.of > 1 ? s.name : t.name;
  const st = s.status === 'pending' && s.startedAt ? 'progress' : s.status;
  const note = (s.issue ? `<div class="note">${esc(s.issue)}</div>` : '') + (s.reason ? `<div class="note r">${esc(s.reason)}</div>` : '');
  let acts = '';
  if (o.edit) acts = s.status === 'pending' ? (x.locked ? `<p class="sm dim row" style="margin-top:8px">${icon('lock', 16)}Primero el paso anterior</p>` : `<div class="acts"><button class="btn ok" data-a="done" data-id="${t.id}" data-i="${x.i}">${icon('check')}Listo</button><button class="btn bad" data-a="skip" data-id="${t.id}" data-i="${x.i}">No pude</button></div>${!s.startedAt && o.today ? `<button class="btn full" style="margin-top:8px" data-a="start" data-id="${t.id}" data-i="${x.i}">${icon('play', 20)}Empezar a contar el tiempo</button>` : ''}${o.today && t.steps[x.i - 1]?.type === 'wait' ? `<button class="btn sun full" style="margin-top:8px" data-a="snooze" data-id="${t.id}" data-i="${x.i}">${icon('clock', 20)}${motivoEspera(t.steps[x.i - 1])}</button>` : ''}`)
    : `<button class="btn" style="margin-top:10px" data-a="undo" data-id="${t.id}" data-i="${x.i}">${icon('undo', 18)}Corregir</button>`;
  else if (o.admin && t.status === 'pending' && x.n === 1 && o.future) acts = `<button class="btn" style="margin-top:10px" data-a="cancel" data-id="${t.id}">Quitar solo este día</button>`;
  return `<div class="item"><div class="t">${s.start != null ? `<b>${clock(s.start)}</b>${s.start < 720 ? 'am' : 'pm'}` : 'Extra'}</div><article class="card job ${s.status} ${x.during ? 'during' : ''} ${x.locked ? 'locked' : ''} ${o.now ? 'now' : ''}" ${x.during ? `style="--w:var(--${x.during.t.area})"` : ''}>
    <div class="row" style="align-items:flex-start">${tile(t.icon, t.area)}<div class="grow"><h3>${esc(title)}</h3><p class="sm dim">${x.of > 1 ? `${esc(t.name)}, paso ${x.n} de ${x.of}. ` : ''}${s.status === 'done' ? `Tardó ${dur(s.realMin)} de ${dur(s.min)} planeados. Terminó ${horaDe(s.doneAt)}` : dur(s.min)}</p>${x.during && s.status === 'pending' ? `<p class="sm" style="font-weight:500">Mientras: ${esc(x.during.s.name.toLowerCase())}</p>` : ''}${st === 'pending' ? '' : `<p style="margin-top:6px">${pill(st)}</p>`}</div></div>
    ${quienesDe(t).length > 1 ? `<p class="wait">${icon('team', 18)}<span>Juntas: ${esc(nombresDe(t))}${s.by ? `. La marcó ${esc(D.casa.team[s.by]?.name || '')}` : ''}</span></p>` : ''}${t.notes && x.n === 1 ? `<p class="sm" style="margin-top:10px">${esc(t.notes)}</p>` : ''}${note}${s.status === 'pending' && !x.locked && t.steps[x.i - 1]?.espera ? `<div class="wait">${icon('clock', 18)}<span>${motivoEspera(t.steps[x.i - 1])}: se pospuso a las ${horaDe(t.steps[x.i - 1].espera.hasta)}</span></div>` : ''}${waitLine(x, o.today)}${acts}</article></div>`;
}
const dayBtn = (date, on, dot = '') => `<button data-a="ir" data-v="hoy/${date}" aria-pressed="${on}">${date === hoyLocal() ? 'Hoy' : DAY_NAMES[dd(date).getDay()]}<b>${+date.slice(8)}</b><i class="${dot}"></i></button>`;

// Tarjetas del día con la comida y los descansos en su lugar.
const pausaCard = (p, ya) => `<div class="item"><div class="t"><b>${clock(p.start)}</b>${p.start < 720 ? 'am' : 'pm'}</div><div class="pausa ${ya ? 'ya' : ''}">${icon(p.tipo === 'comida' ? 'pot' : 'sun', 22)}<span>${p.name}, ${dur(p.end - p.start)}. Hasta las ${ampm(p.end)}</span></div></div>`;
const conPausas = (list, e, o) => [...list.map(x => ({ s: x.s.start ?? 9999, h: jobCard(x, o) })), ...(list.length ? pausas(e).map(p => ({ s: p.start - .5, h: pausaCard(p) })) : [])].sort((a, b) => a.s - b.s).map(x => x.h).join('');

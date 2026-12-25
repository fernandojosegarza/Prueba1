// Cuestionario inicial y plan recomendado.
const blankEmp = () => ({ id: 'n' + Math.random().toString(36).slice(2), isNew: true, name: '', perfil: '', days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00', lunchStart: '14:00', lunchMin: 30, rest1Min: DESCANSO, rest1At: '', rest2Min: DESCANSO, rest2At: '', color: 0 });
function startWizard(team = []) { W = { step: 0, p: structuredClone({ ...DEFAULT_PROFILE, ...(D.casa.info.perfil || {}) }), team: team.length ? team.map(e => ({ ...e })) : [blankEmp(), { ...blankEmp(), color: 1 }], acts: [], again: !!D.casa.info.lista, nombre: D.casa.info.nombre || '' }; }
const counts = l => l.map(([k, n]) => `<div class="count"><span>${n}</span>${stepper(k, W.p[k])}</div>`).join('');
const empFields = (e, i) => `<label class="f">Nombre<input id="n${i}" data-e="${i}" data-k="name" value="${esc(e.name)}" maxlength="40"></label><label class="f">Perfil o puesto (opcional)<input id="q${i}" data-e="${i}" data-k="perfil" value="${esc(e.perfil || '')}" maxlength="40" placeholder="Cocina y ropa"></label>
  <div class="stackv" style="gap:6px"><b style="font-weight:500;font-size:15px">Días que trabaja</b>${dayPick(e.days, `e${i}`)}</div>
  <div class="two"><label class="f">Entrada<input id="s${i}" type="time" data-e="${i}" data-k="start" value="${e.start}"></label><label class="f">Salida<input id="x${i}" type="time" data-e="${i}" data-k="end" value="${e.end}"></label><label class="f">Hora de comida<input id="c${i}" type="time" data-e="${i}" data-k="lunchStart" value="${e.lunchStart}"></label><label class="f">Minutos de comida<input id="m${i}" type="number" min="0" max="120" data-e="${i}" data-k="lunchMin" value="${e.lunchMin}"></label></div>
  <h3>Descansos continuos</h3><p class="sm dim">En ese rato no se programa nada. Si dejas la hora vacía, se pone a la mitad de la mañana o de la tarde. Usa 0 para no incluirlo.</p>
  <div class="two">${[['1', 'antes'], ['2', 'después']].map(([n, t]) => `<label class="f">Minutos ${t} de comer<input id="r${n}m${i}" type="number" min="0" max="180" step="5" data-e="${i}" data-k="rest${n}Min" value="${e[`rest${n}Min`] ?? DESCANSO}"></label><label class="f">Hora (opcional)<input id="r${n}a${i}" type="time" data-e="${i}" data-k="rest${n}At" value="${e[`rest${n}At`] || ''}"></label>`).join('')}</div>${resumenJornada(e)}`;
function resumenJornada(e) {
  let mal = ''; try { revisarHorario(e); } catch (x) { mal = x.message; }
  if (mal) return `<p class="resumen mal" data-res>${esc(mal)}</p>`;
  const p = pausas(e), total = l => l.reduce((s, x) => s + x.end - x.start, 0), des = p.filter(x => x.tipo !== 'comida');
  return `<p class="resumen" data-res>Trabajo efectivo: ${dur(capacity(e))} al día. Jornada de ${dur(toMin(e.end) - toMin(e.start))}, menos ${dur(total(p.filter(x => x.tipo === 'comida')))} de comida y ${dur(total(des))} de descanso${des.length ? ` (${des.map(x => `${ampm(x.start)} a ${ampm(x.end)}`).join(' y ')})` : ''}.</p>`;
}
const WIZ = [
  ['¿Quiénes viven en casa?', () => `<label class="f">Nombre de tu casa<input id="casa" data-casa value="${esc(W.nombre)}" maxlength="40" placeholder="Casa Garza"></label><section>${counts([['adults', 'Adultos'], ['kids', 'Niños'], ['babies', 'Bebés'], ['pets', 'Mascotas']])}</section>`],
  ['¿Cómo es tu casa?', () => `<section>${counts([['bedrooms', 'Recámaras'], ['bathrooms', 'Baños'], ['levels', 'Pisos o niveles'], ['cars', 'Carros']])}</section>`],
  ['¿Qué quieres incluir?', () => `<p class="dim">Toca todo lo que se hace en tu casa. Después puedes agregar más.</p>${Object.entries(AREAS).map(([k, n]) => { const l = CATALOG.filter(c => c.area === k); return l.length ? `<section class="stackv" style="gap:8px"><h2>${n}</h2><div class="pick">${l.map(c => `<button data-a="inc-act" data-v="${c.key}" aria-pressed="${W.p.include.includes(c.key)}">${tile(c.icon, c.area)}${c.name}</button>`).join('')}</div></section>` : ''; }).join('')}`],
  ['¿Cómo lavan la ropa?', () => `<p class="dim">Con esto calculamos la espera y ponemos otras actividades mientras.</p><div class="chips"><button class="chip" data-a="dryer" data-v="secadora" aria-pressed="${W.p.dryer === 'secadora'}">Con secadora</button><button class="chip" data-a="dryer" data-v="tendedero" aria-pressed="${W.p.dryer !== 'secadora'}">En tendedero</button></div><section>${counts([['washMin', 'Minutos de la lavadora'], ['dryMin', W.p.dryer === 'secadora' ? 'Minutos de la secadora' : 'Minutos para secarse']])}</section>`, () => W.p.include.some(k => ['ropa', 'sabanas', 'toallas'].includes(k))],
  ['¿Cómo lavan los trastes?', () => { const n = c => CATALOG.find(x => x.key === 'trastes').make({ ...W.p, dishes: c }), min = c => dur(activeMin(n(c).steps)); return `<div class="pick" style="grid-template-columns:1fr 1fr"><button data-a="dishes" data-v="mano" aria-pressed="${W.p.dishes !== 'maquina'}">${tile('plate', 'cocina')}A mano<span class="sm dim">${min('mano')} de trabajo</span></button><button data-a="dishes" data-v="maquina" aria-pressed="${W.p.dishes === 'maquina'}">${tile('dishwasher', 'cocina')}En lavavajillas<span class="sm dim">${min('maquina')} de trabajo</span></button></div>${W.p.dishes === 'maquina' ? `<p class="dim">Mientras la máquina trabaja se programan otras tareas. Después regresa a sacar los trastes.</p><section>${counts([['dishMin', 'Minutos del lavavajillas']])}</section>` : ''}`; }, () => W.p.include.includes('trastes')],
  ['¿Quién te ayuda en casa?', () => `<p class="dim">Agrega a una o varias personas. Cada una verá sus tareas en su celular.</p>${W.team.map((e, i) => `<section class="card stackv">${W.team.length > 1 && e.isNew ? `<div class="row sp"><h2>Persona ${i + 1}</h2><button class="btn bad" data-a="del-emp" data-v="${i}">Quitar</button></div>` : ''}${empFields(e, i)}</section>`).join('')}<button class="btn full" data-a="add-emp">${icon('plus')}Agregar otra persona</button>`],
  ['Tu plan recomendado', () => `<p class="dim">Toca cualquier actividad para cambiar días, tiempos o quién la hace.</p><section class="card stackv"><h2>Carga de la semana</h2>${loadChart(W.acts, W.team)}<div class="key"><span><i style="background:#25a56a"></i>Bien</span><span><i style="background:#e8a100"></i>Casi lleno</span><span><i style="background:#e0574c"></i>No cabe</span></div></section>${chipsPersona(W.team)}${byArea(W.acts.filter(a => !W.team.some(e => e.id === S.quienT) || esDe(a, S.quienT)), a => `<div>${actRow(a, nombresDe(a, W.team), 'edit-w')}${a.why ? `<p class="sm dim" style="padding:4px 14px 0">${esc(a.why)}</p>` : ''}</div>`)}<button class="btn full" data-a="new-w">${icon('plus')}Agregar otra actividad</button>`],
];
function wizard(err = '') {
  const [title, body] = WIZ[W.step], last = W.step === WIZ.length - 1;
  paint(`<header class="top"><p class="sm" style="opacity:.85">Paso ${W.step + 1} de ${WIZ.length}</p><h1>${title}</h1><div class="prog">${WIZ.map((_, i) => `<i class="${i <= W.step ? 'on' : ''}"></i>`).join('')}</div></header><main class="page">${err ? `<p class="err">${esc(err)}</p>` : ''}${body()}<div class="foot">${W.step || W.again ? `<button class="btn" data-a="wiz-back">${W.step ? 'Atrás' : 'Cancelar'}</button>` : ''}<button class="btn main grow" data-a="wiz-next">${last ? 'Crear calendario' : 'Continuar'}</button></div></main>`);
}
function wizMove(n) { do W.step += n; while (WIZ[W.step][2] && !WIZ[W.step][2]()); wizard(); scrollTo(0, 0); }
function wizNext() {
  if (W.step === 2 && !W.p.include.length) return wizard('Elige al menos una tarea.');
  if (WIZ[W.step][0].startsWith('¿Quién te ayuda')) {
    for (const e of W.team) {
      if (!e.name.trim()) return wizard('Escribe el nombre de cada persona.');
      if (!e.days.length) return wizard(`Elige los días de ${e.name}.`);
      try { revisarHorario(e); } catch (x) { return wizard(`${e.name}: ${x.message}`); }
    }
    W.acts = recommend(W.p, W.team).map((a, i) => ({ ...a, id: 'r' + i }));
  }
  if (W.step < WIZ.length - 1) return wizMove(1);
  if (!W.acts.length) return wizard('Deja al menos una tarea.');
  crearPlan(W.nombre.trim() || 'Mi casa', W.p, W.team, W.acts);
  W = null; ir('hoy'); toast('Calendario creado');
}

// Panel inferior: marcar avance, editar tareas y personas.
function openSheet(f) { F = f; $('#sheet').classList.add('abre'); drawSheet(); $('#sheet').hidden = false; setTimeout(() => $('#sheet').classList.remove('abre'), 250); $('#sheet form').scrollTop = 0; }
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
  const t = tareas(id.slice(0, 10)).find(x => x.id === id), s = t.steps[i], name = t.steps.length > 1 ? s.name : t.name;
  const real = s.startedAt ? Math.max(1, Math.min(720, Math.round((Date.now() - Date.parse(s.startedAt)) / 6e4))) : s.min;
  openSheet({ title: name, text: '', real, kind, body: () => kind === 'done'
    ? `<div class="big stackv"><h3 style="text-align:center">¿Cuánto tardaste?</h3>${stepper('real', F.real, ' min')}</div><h3>¿Hubo algún inconveniente? (opcional)</h3>${quick(ISSUES)}<textarea id="txt" data-t maxlength="500" aria-label="Comentario" placeholder="Escribe aquí si quieres contar algo">${esc(F.text)}</textarea><button class="btn ok full">${icon('check')}Terminado</button>`
    : `<h3>¿Por qué no se pudo?</h3>${quick(REASONS)}<textarea id="txt" data-t maxlength="500" aria-label="Motivo" placeholder="O escribe el motivo">${esc(F.text)}</textarea><button class="btn main full">Guardar motivo</button>`,
    save: () => { marcar(id, i, kind, { realMin: F.real, issue: F.text, reason: F.text }); toast(kind === 'done' ? 'Muy bien, quedó registrado' : 'Motivo guardado'); } });
}
function actSheet(a, team, { save, remove }) {
  const pocas = team.length <= 3; // hasta 3 personas se eligen con un toque; con más, en una lista
  const v = structuredClone(a || { name: '', icon: 'star', area: 'otros', employeeId: team[0]?.id, at: '', notes: '', steps: [{ name: '', type: 'active', min: 30 }], freq: { type: 'weekly', days: [...(team[0]?.days || [1])], every: 1 } });
  v.con = (v.con || []).filter(id => team.some(e => e.id === id)); v.juntas = v.con.length > 0;
  openSheet({ title: a?.id ? 'Editar tarea' : 'Nueva tarea', v, body: () => `
    ${pocas || v.juntas ? `<div class="stackv" style="gap:8px"><h3>¿Quién la hace?</h3><div class="chips">${team.map(e => `<button type="button" class="chip row" style="gap:8px;padding:6px 14px 6px 8px" data-a="asignar" data-v="${esc(e.id)}" aria-pressed="${v.juntas ? esDe(v, e.id) : e.id === v.employeeId}"><span class="av p${e.color % 6}" style="width:30px;height:30px;font-size:15px">${esc(e.name[0])}</span>${esc(e.name)}</button>`).join('')}</div></div>` : ''}
    ${team.length > 1 ? `<div class="stackv" style="gap:8px"><div class="chips"><button type="button" class="chip" data-a="juntas" data-v="" aria-pressed="${!v.juntas}">Una sola persona</button><button type="button" class="chip" data-a="juntas" data-v="1" aria-pressed="${!!v.juntas}">Juntas</button></div>${v.juntas ? '<p class="sm dim">Toca a todas las que participan. Se programa cuando estén libres al mismo tiempo, y con que una la marque queda lista para todas.</p>' : ''}</div>` : ''}
    <label class="f">Nombre<input id="an" data-v="name" value="${esc(v.name)}" maxlength="60" required></label>
    <div class="${pocas || v.juntas ? '' : 'two'}">${pocas || v.juntas ? '' : `<label class="f">Quién la hace<select id="ae" data-v="employeeId">${team.map(e => `<option value="${e.id}" ${e.id === v.employeeId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>`}<label class="f">Área<select id="aa" data-v="area">${Object.entries(AREAS).map(([k, n]) => `<option value="${k}" ${k === v.area ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="stackv" style="gap:8px"><h3>¿Cuándo?</h3><div class="chips"><button type="button" class="chip" data-a="ftype" data-v="weekly" aria-pressed="${v.freq.type === 'weekly'}">Se repite</button><button type="button" class="chip" data-a="ftype" data-v="once" aria-pressed="${v.freq.type === 'once'}">Solo un día</button></div>
    ${v.freq.type === 'once' ? `<input id="ad" type="date" aria-label="Fecha" data-f="date" value="${v.freq.date}">` : `${dayPick(v.freq.days, 'act')}<select id="af" aria-label="Frecuencia" data-f="every">${[[1, 'Cada semana'], [2, 'Cada 2 semanas'], [4, 'Cada 4 semanas']].map(([n, t]) => `<option value="${n}" ${n === +v.freq.every ? 'selected' : ''}>${t}</option>`).join('')}</select>`}
    <label class="f">Hora fija (opcional)<input id="ah" type="time" data-v="at" value="${v.at || ''}"></label></div>
    <div class="stackv" style="gap:8px"><h3>Pasos y minutos</h3><p class="sm dim">Usa una espera cuando la máquina trabaja sola. En ese tiempo se programa otra cosa.</p>${v.steps.map((s, i) => `<div class="card stackv" style="gap:8px;${s.type === 'wait' ? 'background:var(--soft)' : ''}"><div class="row"><input id="sn${i}" aria-label="Paso ${i + 1}" data-st="${i}" data-k="name" value="${esc(s.name)}" placeholder="${v.steps.length > 1 ? 'Nombre del paso' : 'Igual que la tarea'}" maxlength="80"><button type="button" class="icon-btn" data-a="del-step" data-v="${i}" aria-label="Quitar paso" ${v.steps.length < 2 ? 'hidden' : ''}>${icon('x', 20)}</button></div><div class="two"><span class="row sm" style="font-weight:500">${icon(s.type === 'wait' ? 'clock' : 'check', 18)}${s.type === 'wait' ? 'Espera' : 'Trabajo'}</span><label class="row sm"><input id="sm${i}" type="number" min="1" max="480" data-st="${i}" data-k="min" value="${s.min}" aria-label="Minutos">min</label></div></div>`).join('')}<div class="two"><button type="button" class="btn" data-a="add-step" data-v="active">${icon('plus', 18)}Trabajo</button><button type="button" class="btn" data-a="add-step" data-v="wait">${icon('plus', 18)}Espera</button></div></div>
    <label class="f">Indicaciones (opcional)<textarea id="ao" data-v="notes" maxlength="400" placeholder="Ejemplo: usar el jabón azul">${esc(v.notes)}</textarea></label>
    <div class="stackv" style="gap:8px"><h3>Icono</h3><div class="chips">${ACTIVITY_ICONS.map(n => `<button type="button" class="chip" style="padding:8px 10px" data-a="ico" data-v="${n}" aria-pressed="${v.icon === n}" aria-label="Icono ${n}">${icon(n, 22)}</button>`).join('')}</div></div>
    <button class="btn main full">Guardar</button>${remove ? `<button type="button" class="btn bad full" data-a="remove">${F.sure ? 'Toca otra vez para eliminar' : 'Eliminar tarea'}</button>` : ''}`,
    remove, save: () => { if (v.juntas && !v.con.length) throw new Error('Elige al menos a dos personas para hacerla juntas.'); if (!v.juntas) v.con = []; for (const s of v.steps) if (!s.name.trim()) s.name = v.steps.length > 1 && s.type === 'wait' ? 'Espera' : v.name; if (v.freq.type === 'weekly' && !v.freq.days.length) throw new Error('Elige al menos un día.'); return save(v); } });
}
function empSheet(e) {
  const v = e ? { ...e, days: [...e.days] } : { ...blankEmp(), id: '', color: undefined };
  openSheet({ title: e ? e.name : 'Nueva persona', emp: v, body: () => `${empFields(v, 0)}${e && !v.baja ? `<button type="button" class="btn full" data-a="reemplazar" data-id="${esc(e.id)}">${icon('team', 20)}Pasar su perfil a otra persona</button>` : ''}${e ? `<button type="button" class="btn ${v.baja ? '' : 'bad'} full" data-a="toggle-emp">${v.baja ? 'Volver a activar' : 'Ya no trabaja aquí'}</button>` : '<p class="sm dim">Después asígnale actividades en la sección Tareas.</p>'}<button class="btn main full">Guardar</button>`,
    save: () => { guardarPersona(v); toast('Guardado'); } });
}
function hojaPosponer(id, i) {
  const t = tareas(id.slice(0, 10)).find(x => x.id === id), w = t.steps[i - 1];
  openSheet({ title: motivoEspera(w), min: 30, body: () => {
    const v = verPosponer(id, i, F.min), m = v.movidas;
    return `<h3>¿En cuánto tiempo regresas a revisar?</h3><div class="chips">${[10, 15, 20, 30, 45, 60].map(n => `<button type="button" class="chip" data-a="snooze-min" data-v="${n}" aria-pressed="${F.min === n}">${n} min</button>`).join('')}</div>
    ${v.regreso == null ? '<p class="resumen mal">Ya no cabe antes de tu salida. Quedará en "Si queda tiempo". Elige menos minutos si puedes.</p>' : `<p class="resumen">${esc(t.steps[i].name)}: a las ${ampm(v.regreso)}${v.tarde ? ', cuando termine tu descanso o lo que ya empezaste' : ''}</p>`}
    ${m.length ? `<div><h3>Se recorren estas tareas</h3>${m.map(x => `<div class="fila" style="grid-template-columns:1fr auto"><span>${esc(x.name)}</span><span class="hora">${x.a == null ? 'Si queda tiempo' : ampm(x.a)}</span></div>`).join('')}</div>` : '<p class="dim">Las demás tareas no cambian de hora.</p>'}<button class="btn main full">Posponer</button>`; },
    save: () => { posponer(id, i, F.min); toast('Listo, se acomodó tu día'); } });
}

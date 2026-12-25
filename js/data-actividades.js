// Catálogo de actividades y reglas de recomendación.
// Cada regla recibe el perfil de la casa (p) y devuelve minutos, veces por semana y el porqué.

const AREAS = { ropa: 'Ropa', cocina: 'Cocina', pisos: 'Pisos', banos: 'Baños', cuartos: 'Recámaras', fuera: 'Exterior', otros: 'Otros' };
const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const gente = p => p.adults + p.kids + p.babies;
const cuartosDe = p => p.bedrooms + p.levels * 2;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function laundrySteps(p, first = 'Meter la ropa a lavar', last = 'Doblar y guardar', firstMin = 10) {
  const dryer = p.dryer === 'secadora';
  return [
    { name: first, type: 'active', min: firstMin },
    { name: 'Lavadora trabajando', type: 'wait', min: p.washMin, machine: 'lavadora' },
    { name: dryer ? 'Pasar a la secadora' : 'Sacar y tender', type: 'active', min: dryer ? 5 : 15 },
    { name: dryer ? 'Secadora trabajando' : 'Secándose en el tendedero', type: 'wait', min: p.dryMin, machine: dryer ? 'secadora' : '' },
    { name: last, type: 'active', min: 20 },
  ];
}
const unPaso = (name, min) => [{ name, type: 'active', min: Math.round(min / 5) * 5 }];

// Una carga por persona a la semana; los bebés cuentan doble.
const laundryLoads = p => Math.max(1, Math.ceil(p.adults + p.kids * 1.25 + p.babies * 2));

const CATALOG = [
  { key: 'desayuno', name: 'Preparar desayuno', icon: 'sun', area: 'cocina', rank: 0,
    make: p => ({ steps: unPaso('Preparar desayuno', 20 + 3 * gente(p)), week: 7, why: `Para ${plural(gente(p), 'persona', 'personas')}` }) },
  { key: 'camas', name: 'Tender camas', icon: 'bed', area: 'cuartos', rank: 1,
    make: p => ({ steps: unPaso('Tender camas', 5 + 5 * p.bedrooms), week: 7, why: plural(p.bedrooms, 'recámara', 'recámaras') }) },
  { key: 'trastes', name: 'Lavar trastes', icon: 'plate', area: 'cocina', rank: 2,
    make: p => p.dishes === 'maquina'
      ? { steps: [{ name: 'Meter trastes al lavavajillas', type: 'active', min: Math.min(20, Math.round((5 + 1.5 * gente(p)) / 5) * 5) }, { name: 'Lavavajillas trabajando', type: 'wait', min: p.dishMin, machine: 'lavavajillas' }, { name: 'Sacar y guardar trastes', type: 'active', min: 10 }], week: 7, why: `Con lavavajillas, para ${plural(gente(p), 'persona', 'personas')}` }
      : { steps: unPaso('Lavar trastes', Math.min(50, 15 + 5 * gente(p))), week: 7, why: `A mano, para ${plural(gente(p), 'persona', 'personas')}` } },
  { key: 'mascotas', name: 'Limpiar área de mascotas', icon: 'paw', area: 'fuera', rank: 3,
    make: p => ({ steps: unPaso('Limpiar área de mascotas', 10 + 5 * Math.max(1, p.pets)), week: 7, why: p.pets ? plural(p.pets, 'mascota', 'mascotas') : 'A diario por higiene' }) },
  { key: 'sacudir', name: 'Sacudir muebles', icon: 'duster', area: 'cuartos', rank: 4,
    make: p => ({ steps: unPaso('Sacudir muebles', 10 + 6 * p.bedrooms), week: 2, why: 'Dos veces por semana controla el polvo' }) },
  { key: 'barrer', name: 'Barrer', icon: 'broom', area: 'pisos', rank: 5, after: ['sacudir'],
    make: p => ({ steps: unPaso('Barrer', 5 + 4 * cuartosDe(p)), week: p.pets || p.kids + p.babies ? 7 : 3, why: p.pets ? 'Diario, por las mascotas' : p.kids + p.babies ? 'Diario, por los niños' : 'Casa sin niños ni mascotas' }) },
  { key: 'aspirar', name: 'Aspirar alfombras', icon: 'vacuum', area: 'pisos', rank: 5, after: ['sacudir'],
    make: p => ({ steps: unPaso('Aspirar alfombras', 10 + 5 * p.bedrooms), week: p.pets ? 3 : 2, why: p.pets ? 'Las mascotas sueltan pelo' : 'Dos veces por semana basta' }) },
  { key: 'trapear', name: 'Trapear pisos', icon: 'mop', area: 'pisos', rank: 6, after: ['barrer', 'aspirar'],
    make: p => { const n = 2 + (p.pets ? 1 : 0) + (p.kids + p.babies ? 1 : 0); return { steps: unPaso('Trapear pisos', 10 + 5 * cuartosDe(p)), week: n, why: n > 2 ? 'Más seguido por niños o mascotas' : 'Dos veces por semana basta' }; } },
  { key: 'banos', name: 'Lavar baños', icon: 'toilet', area: 'banos', rank: 7,
    make: p => ({ steps: unPaso('Lavar baños', 20 * p.bathrooms), week: gente(p) >= 4 ? 3 : 2, why: `${plural(p.bathrooms, 'baño', 'baños')} para ${plural(gente(p), 'persona', 'personas')}` }) },
  { key: 'cocina', name: 'Limpiar cocina', icon: 'stove', area: 'cocina', rank: 8, after: ['comida'],
    make: () => ({ steps: unPaso('Limpiar cocina', 25), week: 7, why: 'Estufa, barra y tarja a diario' }) },
  { key: 'comida', name: 'Preparar comida', icon: 'pot', area: 'cocina', rank: 7, at: '12:00',
    make: p => ({ steps: unPaso('Preparar comida', 60 + 5 * gente(p)), week: 7, why: `Para ${plural(gente(p), 'persona', 'personas')}` }) },
  { key: 'ropa', name: 'Lavar ropa', icon: 'washer', area: 'ropa', rank: 0,
    make: p => { const n = laundryLoads(p); return { steps: laundrySteps(p), week: n, multi: true, why: `${plural(n, 'carga', 'cargas')} por semana para ${plural(gente(p), 'persona', 'personas')}` }; } },
  { key: 'sabanas', name: 'Cambiar y lavar sábanas', icon: 'sheet', area: 'ropa', rank: 0,
    make: p => ({ steps: laundrySteps(p, 'Quitar sábanas y meter a lavar', 'Doblar y guardar', 5 + 5 * p.bedrooms), week: 1, why: 'Una vez por semana' }) },
  { key: 'toallas', name: 'Lavar toallas', icon: 'towel', area: 'ropa', rank: 0,
    make: p => ({ steps: laundrySteps(p, 'Juntar toallas y meter a lavar'), week: gente(p) >= 5 ? 2 : 1, why: gente(p) >= 5 ? 'Dos veces, por ser 5 o más' : 'Una vez por semana' }) },
  { key: 'planchar', name: 'Planchar', icon: 'iron', area: 'ropa', rank: 9,
    make: p => ({ steps: unPaso('Planchar', Math.min(90, 20 + 12 * gente(p))), week: gente(p) >= 4 ? 2 : 1, why: `Ropa de ${plural(gente(p), 'persona', 'personas')}` }) },
  { key: 'basura', name: 'Sacar la basura', icon: 'trash', area: 'otros', rank: 10,
    make: () => ({ steps: unPaso('Sacar la basura', 10), week: 3, why: 'Ajusta los días a tu ruta de recolección' }) },
  { key: 'super', name: 'Ir al súper', icon: 'cart', area: 'otros', rank: 9,
    make: () => ({ steps: unPaso('Ir al súper', 75), week: 1, why: 'Una compra grande por semana' }) },
  { key: 'patio', name: 'Barrer patio', icon: 'broom', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Barrer patio', 20), week: 3, why: 'Tres veces por semana' }) },
  { key: 'regar', name: 'Regar plantas', icon: 'water', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Regar plantas', 20), week: 3, why: 'Tres veces por semana; súbelo en época de calor' }) },
  { key: 'cochera', name: 'Limpiar cochera', icon: 'garage', area: 'fuera', rank: 4,
    make: p => ({ steps: unPaso('Limpiar cochera', 15 + 5 * Math.max(1, p.cars)), week: 1, why: 'Una vez por semana' }) },
  { key: 'banqueta', name: 'Barrer banqueta', icon: 'broom', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Barrer banqueta', 15), week: 2, why: 'Dos veces por semana' }) },
  { key: 'carros', name: 'Lavar los carros', icon: 'car', area: 'fuera', rank: 4,
    make: p => ({ steps: unPaso('Lavar los carros', 40 * Math.max(1, p.cars)), week: 1, why: plural(Math.max(1, p.cars), 'carro', 'carros') + ', una vez por semana' }) },
  { key: 'zacate', name: 'Cortar el zacate', icon: 'mower', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Cortar el zacate', 60), week: 1, every: 2, why: 'Cada dos semanas; en época de lluvia puede tocar cada semana' }) },
  { key: 'podar', name: 'Podar plantas', icon: 'shears', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Podar plantas', 45), week: 1, every: 4, why: 'Una vez al mes' }) },
  { key: 'hojas', name: 'Recoger hojas y quitar maleza', icon: 'leaf', area: 'fuera', rank: 3,
    make: () => ({ steps: unPaso('Recoger hojas y quitar maleza', 30), week: 1, why: 'Una vez por semana' }) },
  { key: 'terraza', name: 'Limpiar asador y muebles de exterior', icon: 'grill', area: 'fuera', rank: 4,
    make: () => ({ steps: unPaso('Limpiar asador y muebles de exterior', 30), week: 1, every: 2, why: 'Cada dos semanas' }) },
  { key: 'ninos', name: 'Apoyo con los niños', icon: 'kid', area: 'otros', rank: 9,
    make: () => ({ steps: unPaso('Apoyo con los niños', 45), week: 7, why: 'Ajusta la hora a tu rutina' }) },
  { key: 'ventanas', name: 'Limpiar ventanas', icon: 'window', area: 'cuartos', rank: 9,
    make: p => ({ steps: unPaso('Limpiar ventanas', 15 + 8 * p.bedrooms), week: 1, every: 2, why: 'Cada dos semanas' }) },
  { key: 'refri', name: 'Limpiar refrigerador', icon: 'fridge', area: 'cocina', rank: 9,
    make: () => ({ steps: unPaso('Limpiar refrigerador', 40), week: 1, every: 2, why: 'Cada dos semanas' }) },
  { key: 'closets', name: 'Ordenar clósets y alacena', icon: 'closet', area: 'cuartos', rank: 9,
    make: () => ({ steps: unPaso('Ordenar clósets y alacena', 45), week: 1, every: 4, why: 'Una vez al mes' }) },
];

const DEFAULT_PROFILE = {
  adults: 2, kids: 2, babies: 0, bedrooms: 3, bathrooms: 2, levels: 2, floor: 'duro', yard: true, pets: 0, cars: 1,
  dryer: 'secadora', washMin: 50, dryMin: 60, dishes: 'mano', dishMin: 90,
  include: ['camas', 'trastes', 'barrer', 'trapear', 'banos', 'cocina', 'ropa', 'sacudir', 'basura'],
};

function toMin(hhmm) { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; }
// Pausas del día: comida y un descanso continuo antes y otro después. Sin hora fija, el descanso va a la mitad de ese tramo.
const DESCANSO = 30;
function pausas(e) {
  const a = toMin(e.start), b = toMin(e.end), c = toMin(e.lunchStart || '14:00'), hay = (e.lunchMin || 0) > 0 && c >= a && c + e.lunchMin <= b, out = [];
  if (hay) out.push({ tipo: 'comida', name: 'Comida', start: c, end: c + e.lunchMin });
  const tramo = (tipo, name, min, at, x, y) => {
    if (!min) return;
    const s = at ? toMin(at) : Math.round((x + y - min) / 10) * 5;
    out.push({ tipo, name, start: s, end: s + min, mal: s < x || s + min > y });
  };
  const m = hay ? c : Math.round((a + b) / 2);
  tramo('antes', 'Descanso', e.rest1Min ?? DESCANSO, e.rest1At, a, m);
  tramo('despues', 'Descanso', e.rest2Min ?? DESCANSO, e.rest2At, hay ? c + e.lunchMin : m, b);
  return out.sort((p, q) => p.start - q.start);
}
// Trabajo efectivo: jornada menos comida y descansos.
const capacity = e => Math.max(0, toMin(e.end) - toMin(e.start) - pausas(e).reduce((s, p) => s + p.end - p.start, 0));
const activeMin = steps => steps.reduce((s, x) => s + (x.type === 'active' ? x.min : 0), 0);

// Carga promedio (minutos activos) por empleado y día de la semana.
// Personas de una tarea: una sola o varias juntas.
const quienesDe = a => a.quienes || [...new Set([a.employeeId, ...(a.con || [])])];
const esDe = (a, id) => quienesDe(a).includes(id);
function weekLoad(activities, team) {
  const out = {};
  for (const e of team) out[e.id] = Array(7).fill(0);
  for (const a of activities) {
    if (a.freq.type !== 'weekly') continue;
    for (const id of quienesDe(a)) if (out[id]) for (const d of a.freq.days) out[id][d] += activeMin(a.steps) / (a.freq.every || 1);
  }
  return out;
}

function recommend(profile, team) {
  const list = [], load = {}, offsets = {};
  for (const e of team) load[e.id] = Array(7).fill(0);
  const ratio = (e, d) => load[e.id][d] / Math.max(1, capacity(e));
  const add = (c, m, e, days, suffix = '') => {
    const every = m.every || 1;
    offsets[every] = ((offsets[every] ?? -1) + 1) % every;
    days = [...days].sort((a, b) => a - b);
    list.push({ key: c.key, name: c.name + suffix, icon: c.icon, area: c.area, rank: c.rank, after: c.after || [], at: c.at || '',
      steps: m.steps, freq: { type: 'weekly', days, every, offset: offsets[every] }, employeeId: e.id, why: m.why, notes: '' });
    for (const d of days) load[e.id][d] += activeMin(m.steps) / every;
  };
  const picked = CATALOG.filter(c => profile.include.includes(c.key)).map(c => ({ c, m: c.make(profile) }));
  const daily = picked.filter(x => x.m.week >= 7);
  const rest = picked.filter(x => x.m.week < 7).sort((a, b) => activeMin(b.m.steps) * b.m.week - activeMin(a.m.steps) * a.m.week);
  if (!team.length) return list;

  // Diarias: se cubre cada día en que trabaja alguien, con quien tenga menos carga.
  for (const { c, m } of daily) {
    const by = {};
    for (let d = 0; d < 7; d++) {
      const who = team.filter(e => e.days.includes(d)).sort((a, b) => ratio(a, d) - ratio(b, d))[0];
      if (who) { (by[who.id] ||= []).push(d); load[who.id][d] += 0.001; }
    }
    for (const e of team) if (by[e.id]) add(c, m, e, by[e.id]);
  }
  // Las demás: quien tenga menos carga, en días espaciados y ligeros.
  for (const { c, m } of rest) {
    let left = m.week, round = 1;
    while (left > 0) {
      let best = null;
      for (const e of team) {
        const n = Math.min(left, e.days.length);
        for (const days of spread(e.days, n)) {
          const score = Math.max(...days.map(d => ratio(e, d))) + days.reduce((s, d) => s + ratio(e, d), 0) / n + (m.week - n) * 0.01;
          if (!best || score < best.score - 1e-9) best = { e, days, score };
        }
      }
      if (!best || !best.days.length) break;
      add(c, m, best.e, best.days, round > 1 ? ` (carga ${round})` : '');
      left -= best.days.length; round++;
      if (!m.multi || round > 3) break;
    }
  }
  return list.sort((a, b) => a.rank - b.rank);
}

// Combinaciones de n días lo más espaciadas posible dentro de los días laborables.
function spread(days, n) {
  const D = days.length;
  if (n >= D) return [[...days]];
  const out = [];
  for (let o = 0; o < D; o++) out.push([...new Set(Array.from({ length: n }, (_, i) => days[(o + Math.floor(i * D / n)) % D]))]);
  return out;
}

// Servidor simulado para la demo: usa las mismas reglas que el servidor real.
import { DEFAULT_PROFILE } from '../core/catalog.js';
import { createApi, memoryDb } from '../core/api.js';

const KEY = 'casa-demo-1', DAY = 864e5;
let fake = 0, user = null, dirty = false;
const COLLS = ['households', 'users', 'activities', 'tasks', 'days'];
const db = memoryDb(() => { dirty = true; }, () => { dirty = true; });
let n = Date.now();
const api = createApi({ db, now: () => new Date(fake || Date.now()), hash: p => p, verify: (p, h) => p === h, newId: () => 'd' + (n++).toString(36) });
const save = () => { if (!dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(COLLS.map(c => db.all(c)))); } catch { /* la demo funciona sin guardar */ } };
const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (!d?.[1]?.length) return false; COLLS.forEach((c, i) => d[i].forEach(o => db.load(c, o))); return true; } catch { return false; } };
const byLogin = l => db.all('users').find(u => u.login === l);

globalThis.DEMO = {
  async call(method, path, body) {
    if (path === '/logout') { user = null; return {}; }
    const [p, q] = path.split('?');
    const out = structuredClone(api.handle(method, p, body && structuredClone(body), user && db.get('users', user.id), Object.fromEntries(new URLSearchParams(q))));
    if (out.session) user = db.get('users', out.session);
    save(); return out;
  },
};

function seed() {
  const real = Date.now(), at = (p, m, b, u, q) => api.handle(p, m, b, u, q);
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, pick = l => l[Math.floor(rnd() * l.length)];
  fake = real - 9 * DAY;
  at('POST', '/register', { home: 'Casa de ejemplo', name: 'Admin', email: 'admin@ejemplo.mx', password: 'demo-demo' });
  const admin = byLogin('admin@ejemplo.mx');
  const base = { pin: '123456', lunchStart: '14:00', lunchMin: 30 };
  const team = [{ ...base, id: 'a', name: 'Lupita', login: 'lupita', days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '16:00' }, { ...base, id: 'b', name: 'Rosa', login: 'rosa', days: [0, 3, 4, 5, 6], start: '09:00', end: '15:00' }];
  const profile = { ...DEFAULT_PROFILE, pets: 1, include: [...DEFAULT_PROFILE.include, 'mascotas', 'sabanas', 'planchar', 'patio', 'comida', 'ventanas'] };
  at('POST', '/setup', { profile, team, activities: at('POST', '/recommend', { profile, team }, admin).activities }, admin);
  for (let d = 9; d >= 0; d--) {
    fake = real - d * DAY;
    for (const login of ['lupita', 'rosa']) {
      const u = byLogin(login), day = at('GET', '/my', null, u).days[3];
      const steps = day.tasks.flatMap(t => t.steps.map((s, i) => ({ t, s, i }))).filter(x => x.s.type === 'active' && x.s.start != null).sort((a, b) => a.s.start - b.s.start);
      steps.slice(0, d ? steps.length : Math.ceil(steps.length * .45)).forEach(({ t, s, i }) => {
        const x = rnd(), path = `/tasks/${t.id}/step`;
        try {
          if (x < .05 && d) at('POST', path, { i, action: 'skip', reason: pick(['No me dio tiempo', 'No había agua', 'Se acabó el jabón', 'Hubo visitas en la sala']) }, u);
          else if (x > .04) at('POST', path, { i, action: 'done', realMin: Math.max(3, Math.round(s.min * (.85 + rnd() * .45))), issue: x > .94 ? pick(['Falta comprar cloro', 'La lavadora hizo un ruido raro', 'Había mucho más de lo normal']) : '' }, u);
        } catch { /* paso bloqueado por el anterior: queda pendiente */ }
      });
    }
  }
  fake = 0;
}
export function startDemo() {
  if (!load()) seed(); save();
  const go = role => {
    if (role === 'new') { api.handle('POST', '/register', { home: 'Mi casa', name: 'Admin', email: `nuevo${n++}@ejemplo.mx`, password: 'demo-demo' }); user = db.all('users').at(-1); }
    else user = byLogin(role === 'admin' ? 'admin@ejemplo.mx' : role);
    document.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === role));
    APP.reset(); APP.boot(); scrollTo(0, 0);
  };
  document.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => go(b.dataset.r); });
  go('admin');
}

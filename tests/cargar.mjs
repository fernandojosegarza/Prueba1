// Carga los scripts de la app en un contexto aislado, como si fuera un teléfono.
import vm from 'node:vm'; import { readFileSync } from 'node:fs';
const leer = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
export function telefono(fetch) {
  const m = new Map(), c = vm.createContext({ console, structuredClone, TextEncoder, TextDecoder, btoa, atob, fetch, Date, Intl, location: { origin: 'https://x', pathname: '/a/' }, localStorage: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } });
  vm.runInContext(['data-actividades.js', 'plan.js', 'sync.js'].map(leer).join('\n') + '\nglobalThis.T = { D, recommend, DEFAULT_PROFILE, CATALOG, schedule, occurs, addDays, hoyLocal, crearPlan, tareas, marcar, sincronizar, invitacion, leerInvitacion, actividades, guardarActividad, quitarActividad, pasarPerfil, nombresDe, esDe, posponer, verPosponer, reacomodar, guardarPersona, pausas, capacity, equipo, reporte, probarEnlace, cargar, cargarEjemplo };', c);
  return c.T;
}

// Utilidades de texto, fechas y piezas de interfaz.
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const horaDe = iso => { const d = new Date(iso); return ampm(d.getHours() * 60 + d.getMinutes()); };
const clock = m => { m = Math.round(m); const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };
const ampm = m => `${clock(m)} ${m % 1440 < 720 ? 'am' : 'pm'}`;
const dur = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
const dd = date => new Date(date + 'T12:00:00');
const shift = addDays;
const longDay = date => { const s = dd(date).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
const rel = date => ({ [shift(hoyLocal(), -1)]: 'Ayer', [hoyLocal()]: 'Hoy', [shift(hoyLocal(), 1)]: 'Mañana' })[date] || longDay(date);
const tile = (ic, area, s) => `<span class="tile ${s ? 's' : ''} a-${esc(area)}">${icon(ic, s ? 20 : 27)}</span>`;
const avatar = e => `<span class="av p${e.color % 6}">${esc(e.name[0])}</span>`;
let toastT; const toast = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').textContent = ''; }, 2800); };
const paint = html => { $('#app').innerHTML = html; };
const stepper = (key, val, unit = '') => `<span class="step"><button type="button" data-a="dec" data-k="${key}" aria-label="Menos">−</button><output>${val}${unit}</output><button type="button" data-a="inc" data-k="${key}" aria-label="Más">+</button></span>`;
const dayPick = (days, k) => `<div class="dayp">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="chip" aria-pressed="${days.includes(d)}" data-a="day" data-k="${k}" data-v="${d}">${DAY_NAMES[d]}</button>`).join('')}</div>`;
const STATUS = { done: ['check', 'Terminada'], skipped: ['x', 'No se pudo'], progress: ['play', 'En proceso'], pending: ['clock', 'Pendiente'] };
const pill = s => `<span class="pill ${s}">${icon(STATUS[s][0], 15)}${STATUS[s][1]}</span>`;
const freqText = f => f.type === 'once' ? `Solo el ${longDay(f.date).toLowerCase()}` : (f.days.length === 7 ? 'Todos los días' : [1, 2, 3, 4, 5, 6, 0].filter(d => f.days.includes(d)).map(d => DAY_NAMES[d]).join(', ')) + ({ 2: ', cada 2 semanas', 4: ', cada 4 semanas' }[f.every] || '');


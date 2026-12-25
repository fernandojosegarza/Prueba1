// Servidor HTTP sin dependencias: archivos estáticos, sesiones y API sobre SQLite.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { createApi, memoryDb } from './core/api.js';

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT ?? 3000);
const FILE = process.env.DB_FILE || path.join(ROOT, 'data', 'casa.db');
const DAYS = 30;
if (FILE !== ':memory:') await mkdir(path.dirname(FILE), { recursive: true });

const sql = new DatabaseSync(FILE);
sql.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs (coll TEXT, id TEXT, json TEXT NOT NULL, PRIMARY KEY (coll, id)) WITHOUT ROWID');
const putQ = sql.prepare('INSERT INTO docs VALUES (?,?,?) ON CONFLICT DO UPDATE SET json=excluded.json');
const delQ = sql.prepare('DELETE FROM docs WHERE coll=? AND id=?');
const db = memoryDb((n, o) => putQ.run(n, o.id, JSON.stringify(o)), (n, id) => delQ.run(n, id));
const loadAll = () => { db.clear(); for (const r of sql.prepare('SELECT coll, json FROM docs').all()) db.load(r.coll, JSON.parse(r.json)); };
loadAll();

const hash = pw => { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`; };
const dummy = hash('x');
const verify = (pw, stored) => { const [salt, h] = (stored || dummy).split(':'); return timingSafeEqual(scryptSync(pw, salt, 32), Buffer.from(h, 'hex')) && !!stored; };
const api = createApi({ db, hash, verify, newId: randomUUID });

// Los cambios de una petición se guardan todos o ninguno.
function atomic(fn) {
  sql.exec('BEGIN');
  try { const r = fn(); sql.exec('COMMIT'); return r; } catch (e) { sql.exec('ROLLBACK'); loadAll(); throw e; }
}

// ---------- Sesiones y límite de intentos ----------
const sha = t => createHash('sha256').update(t).digest('hex');
const cookieOf = req => /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
function userOf(req) {
  const t = cookieOf(req), s = t && db.get('sessions', sha(t));
  return s && s.until > Date.now() ? db.get('users', s.userId) : null;
}
const secure = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
const setCookie = (req, token, age) => `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${secure(req) ? '; Secure' : ''}`;
const tries = new Map(), LOCK = 15 * 60e3;
const recent = k => { const t = tries.get(k); if (t && t.until < Date.now()) { tries.delete(k); return 0; } return t?.n || 0; };
const miss = k => tries.set(k, { n: recent(k) + 1, until: Date.now() + LOCK });
setInterval(() => {
  for (const k of tries.keys()) recent(k);
  for (const s of db.all('sessions')) if (s.until < Date.now()) db.del('sessions', s.id);
}, 36e5).unref();

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" };
const send = (res, code, body, head = {}) => { res.writeHead(code, { ...HEAD, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...head }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };

async function readBody(req) {
  let n = 0; const parts = [];
  for await (const c of req) { n += c.length; if (n > 3e5) throw Object.assign(new Error('Demasiados datos'), { status: 413 }); parts.push(c); }
  if (!n) return {};
  if (!/^application\/json/.test(req.headers['content-type'] || '')) throw Object.assign(new Error('Se espera JSON'), { status: 415 });
  try { return JSON.parse(Buffer.concat(parts)); } catch { throw Object.assign(new Error('JSON no válido'), { status: 400 }); }
}

async function onApi(req, res, url) {
  const p = url.pathname.slice(4), body = await readBody(req), token = cookieOf(req);
  if (req.method === 'POST' && p === '/logout') {
    if (token) db.del('sessions', sha(token));
    return send(res, 200, { ok: true }, { 'Set-Cookie': setCookie(req, '', 0) });
  }
  const auth = req.method === 'POST' && (p === '/login' || p === '/register');
  const who = 'u:' + String(body?.login ?? '').trim().toLowerCase(), ip = 'ip:' + req.socket.remoteAddress;
  if (auth && ((p === '/login' && recent(who) >= 6) || recent(ip) >= 60)) return send(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
  let out;
  try { out = atomic(() => api.handle(req.method, p, body, userOf(req), Object.fromEntries(url.searchParams))); }
  catch (e) { if (auth) { miss(ip); if (e.status === 401) miss(who); } throw e; }
  const head = {};
  if (out.session) {
    const t = randomBytes(32).toString('base64url');
    db.put('sessions', { id: sha(t), userId: out.session, until: Date.now() + DAYS * 864e5 });
    head['Set-Cookie'] = setCookie(req, t, DAYS * 86400); tries.delete(who); delete out.session;
  }
  send(res, 200, out, head);
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await onApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Método no permitido' });
    const name = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const base = name.startsWith('/core/') ? ROOT : path.join(ROOT, 'public');
    const file = path.normalize(path.join(base, name));
    if (!file.startsWith(path.join(base, name.startsWith('/core/') ? 'core' : '') ) || !TYPES[path.extname(file)]) return send(res, 404, { error: 'No encontrado' });
    send(res, 200, await readFile(file), { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
  } catch (e) {
    const code = e.status || (e.code === 'ENOENT' ? 404 : 500);
    if (code === 500) console.error(e);
    if (!res.headersSent) send(res, code, { error: code === 500 ? 'Algo falló. Intenta de nuevo.' : code === 404 && !e.status ? 'No encontrado' : e.message });
  }
});
server.listen(PORT, () => console.log(`Casa en orden lista en http://localhost:${server.address().port}`));

// Level 29 Boot Camp online backend on Cloudflare Workers + SQLite Durable Objects.
// Reuses the exact game service (supabase/functions/bootcamp-command/service.js) and
// swaps the Supabase REST database for Durable Object SQLite storage.
import { createService, createHandler } from '../supabase/functions/bootcamp-command/service.js';

const unavailable = () => Object.assign(new Error('Database unavailable. Retry shortly; local play remains available.'), { status: 503 });

export class BootcampStore {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bootcamp_profiles (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, data TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bootcamp_rooms (
      code TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bootcamp_limits (
      bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL)`);
  }
  rows(query, ...args) { return this.sql.exec(query, ...args).toArray(); }
  parse(row) { return row ? { ...row, data: JSON.parse(row.data) } : undefined; }

  async rate(bucket, limit, seconds) {
    const now = Date.now();
    const row = this.rows('SELECT count, expires_at FROM bootcamp_limits WHERE bucket = ?', bucket)[0];
    let hits;
    if (!row || row.expires_at <= now) {
      hits = 1;
      this.sql.exec('INSERT INTO bootcamp_limits(bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count = 1, expires_at = excluded.expires_at', bucket, now + seconds * 1000);
    } else {
      hits = row.count + 1;
      this.sql.exec('UPDATE bootcamp_limits SET count = ? WHERE bucket = ?', hits, bucket);
    }
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM bootcamp_limits WHERE expires_at <= ?', now);
    return hits <= limit;
  }
  async get(table, key, value) {
    if (table !== 'bootcamp_profiles' && table !== 'bootcamp_rooms') throw unavailable();
    if (key !== 'id' && key !== 'token_hash' && key !== 'code') throw unavailable();
    return this.parse(this.rows(`SELECT * FROM ${table} WHERE ${key} = ? LIMIT 1`, value)[0]);
  }
  async insert(table, row) {
    if (table === 'bootcamp_profiles') {
      this.sql.exec('INSERT INTO bootcamp_profiles(id,token_hash,data,version) VALUES (?,?,?,0)', row.id, row.token_hash, JSON.stringify(row.data));
      return this.get(table, 'id', row.id);
    }
    if (table === 'bootcamp_rooms') {
      this.sql.exec('INSERT INTO bootcamp_rooms(code,data,version,expires_at) VALUES (?,?,0,?)', row.code, JSON.stringify(row.data), row.expires_at);
      return this.get(table, 'code', row.code);
    }
    throw unavailable();
  }
  async change(table, key, value, fn) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await this.get(table, key, value);
      if (!row) throw Object.assign(new Error('Profile or room not found.'), { status: 404 });
      const result = await fn(row.data, row);
      let updated;
      if (table === 'bootcamp_profiles') {
        updated = this.rows('UPDATE bootcamp_profiles SET data = ?, version = ?, updated_at = ? WHERE id = ? AND version = ? RETURNING id',
          JSON.stringify(row.data), row.version + 1, new Date().toISOString(), row.id, row.version);
      } else {
        updated = this.rows('UPDATE bootcamp_rooms SET data = ?, version = ? WHERE code = ? AND version = ? RETURNING code',
          JSON.stringify(row.data), row.version + 1, row.code, row.version);
      }
      if (updated.length) return result;
    }
    throw Object.assign(new Error('Room is busy. Please retry.'), { status: 409 });
  }
  // Only the two PostgREST-style calls the service makes.
  async request(path, options = {}) {
    const url = new URL('https://db/' + path);
    if (url.pathname === '/bootcamp_rooms' && options.method === 'DELETE') {
      const lt = url.searchParams.get('expires_at');
      if (!lt || !lt.startsWith('lt.')) throw unavailable();
      this.sql.exec('DELETE FROM bootcamp_rooms WHERE expires_at < ?', lt.slice(3));
      return [];
    }
    if (url.pathname === '/bootcamp_rooms' && (!options.method || options.method === 'GET')) {
      const gt = url.searchParams.get('expires_at');
      const limit = Number(url.searchParams.get('limit') || 40);
      const rows = gt && gt.startsWith('gt.')
        ? this.rows('SELECT code, data FROM bootcamp_rooms WHERE expires_at > ? LIMIT ?', gt.slice(3), limit)
        : this.rows('SELECT code, data FROM bootcamp_rooms LIMIT ?', limit);
      return rows.map(r => this.parse(r));
    }
    throw unavailable();
  }

  async fetch(req) {
    const { action, payload, token } = await req.json();
    try {
      const service = createService(this);
      const result = await service(action, payload || {}, token);
      return Response.json({ ok: true, result });
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      return Response.json({ ok: false, status, error: status === 500 ? 'Server error. Local play remains available.' : error.message }, { status: 200 });
    }
  }
}

const DEFAULT_ORIGINS = [
  'https://level29ent.github.io',
  'capacitor://localhost',
  'ionic://localhost',
  'https://localhost',
  'http://localhost',
];

export default {
  async fetch(req, env) {
    const extra = (env.BOOTCAMP_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const origins = [...DEFAULT_ORIGINS, ...extra];
    // Local development servers (any port), matching the Jester Rush multiplayer service.
    const reqOrigin = req.headers.get('Origin');
    if (reqOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(reqOrigin)) origins.push(reqOrigin);
    const store = env.STORE.get(env.STORE.idFromName('bootcamp-v1'));
    // The shared handler expects the service to throw errors with a status.
    const service = async (action, payload, token) => {
      const res = await store.fetch('https://store/command', { method: 'POST', body: JSON.stringify({ action, payload, token }) });
      const body = await res.json();
      if (!body.ok) throw Object.assign(new Error(body.error), { status: body.status });
      return body.result;
    };
    if (req.method === 'GET') {
      const url = new URL(req.url);
      if (url.pathname === '/' || url.pathname === '/health') {
        try {
          const health = await service('health', {}, '');
          return Response.json({ ...health, service: 'bootcamp-command', transport: 'https-polling', storage: 'durable-objects-sqlite' }, { headers: { 'Cache-Control': 'no-store' } });
        } catch {
          return Response.json({ ok: false }, { status: 503 });
        }
      }
    }
    return createHandler(service, { origins })(req);
  },
};

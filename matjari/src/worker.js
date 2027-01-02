import { DurableObject } from 'cloudflare:workers';
import { openShop, SCHEMA, Bad } from './core.js';
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function derive(p, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(p.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256)); }
const hash = async (p) => { const s = rand(16); return s + ':' + await derive(p, s); };
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };
const check = async (p, h) => { const [s, d] = String(h).split(':'); return same(await derive(p, s), d ?? ''); };
const word = (v) => { const s = String(v ?? ''); if (s.length < 8 || s.length > 100) throw new Bad('كلمة السر لازم 8 حروف أو أكتر'); return s; };
const uname = (v) => { const s = String(v ?? '').trim().toLowerCase(); if (!/^[a-z0-9._-]{3,30}$/.test(s)) throw new Bad('اسم الدخول بالإنجليزي، 3 حروف أو أكتر من غير مسافات'); return s; };
const pname = (v) => { const s = String(v ?? '').trim(); if (!s || s.length > 60) throw new Bad('اكتب الاسم'); return s; };
const WEEK = 14 * 86400000;
const newCode = () => rand(6).toUpperCase().match(/.{4}/g).join('-');
const okCode = (c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c);
const addMonths = (base, n) => { const d = new Date(base); d.setMonth(d.getMonth() + n); return d.getTime(); };

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.ctx = ctx; const sql = ctx.storage.sql; sql.exec(SCHEMA); let deep = false;
    const db = { all: (q, ...a) => sql.exec(q, ...a).toArray(), run: (q, ...a) => { sql.exec(q, ...a).toArray(); }, tx: (f) => { if (deep) return f(); deep = true; try { return ctx.storage.transactionSync(f); } finally { deep = false; } } };
    this.db = db; this.shopx = openShop(db); this.tries = new Map();
  }
  one(q, ...a) { return this.db.all(q, ...a)[0]; }
  setting(k) { return this.one('SELECT v FROM settings WHERE k=?', k)?.v; }
  setSetting(k, v) { this.db.run('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)', k, v); }
  async start(user) { const t = rand(32), now = Date.now(); this.db.run('DELETE FROM sessions WHERE until<?', now); this.db.run('INSERT INTO sessions VALUES(?,?,?)', await sha(t), user, now + WEEK); return t; }
  slow(k) { const now = Date.now(), t = (this.tries.get(k) ?? []).filter((x) => now - x < 900000); if (t.length >= 8) throw new Bad('محاولات كتير. جرّب بعد ربع ساعة', 429); t.push(now); if (this.tries.size > 5000) this.tries.clear(); this.tries.set(k, t); }
  empty() { return !this.one('SELECT 1 x FROM users'); }
  async code(user) { const c = rand(10).toUpperCase().match(/.{4}/g).join('-'); this.setSetting('code', await sha(user + c)); return c; }

  // ---- worker-only (reseller stays in control) ----
  provision(name, until) { this.setSetting('provisioned', '1'); if (this.setting('active') == null) this.setSetting('active', '1'); const n = String(name ?? '').trim().slice(0, 80); if (n) this.setSetting('storeName', n); if (until != null) this.setSetting('until', String(Math.max(0, Math.floor(Number(until)) || 0))); return { ok: true }; }
  setActive(on) { this.setSetting('active', on ? '1' : '0'); if (!on) this.db.run('DELETE FROM sessions'); return { ok: true }; }
  setUntil(until) { this.setSetting('until', String(Math.max(0, Math.floor(Number(until)) || 0))); return { ok: true }; }
  info() { return { name: this.setting('name') || this.setting('storeName') || '', active: this.setting('active') !== '0', until: Number(this.setting('until') ?? 0), setup: !this.empty(), products: this.one('SELECT COUNT(*) n FROM products')?.n ?? 0, seen: Number(this.setting('seen') ?? 0) }; }
  async destroy() { await this.ctx.storage.deleteAll(); this.ctx.storage.sql.exec(SCHEMA); return { ok: true }; }
  dump() { return this.shopx.dump(); }

  async ask(name, a, token, ip) {
    try { return await this.go(name, a, token, ip); } catch (e) { if (e instanceof Bad || typeof e.code === 'number') return { code: e.code, error: e.message }; console.error(name, e.message); return { code: 500, error: 'حصلت مشكلة. جرّب تاني' }; }
  }
  async go(name, a, token, ip) {
    if (this.setting('provisioned') !== '1') throw new Bad('الرابط مش مظبوط أو المتجر لسه مش متفعّل', 404);
    if (this.setting('active') === '0') throw new Bad('المتجر موقوف مؤقتًا. كلّم مزوّد الخدمة', 403);
    { const until = Number(this.setting('until') ?? 0); if (until && Date.now() > until) throw new Bad('انتهى اشتراك المتجر. كلّم مزوّد الخدمة للتجديد', 403); }
    if (name === 'shop') { if (this.empty()) throw new Bad('المتجر لسه مش جاهز', 404); return { out: this.shopx.shop() }; } // public storefront
    if (name === 'state') { const u = await this.who(token); return { out: { empty: this.empty(), in: !!u } }; }
    if (name === 'setup') {
      if (!this.empty()) throw new Bad('المتجر عليه حساب خلاص. ادخل بيه'); const n = pname(a.name), u = uname(a.username), store = String(a.store ?? '').trim().slice(0, 80), p = await hash(word(a.password)); if (!store) throw new Bad('اكتب اسم المتجر');
      const { id } = this.one("INSERT INTO users(name,username,pass,role) VALUES(?,?,?,'owner') RETURNING id", n, u, p); this.setSetting('name', store); this.setSetting('seen', String(Date.now())); return { out: { code: await this.code(u) }, token: await this.start(id) };
    }
    if (name === 'restore') { if (!this.empty()) throw new Bad('المتجر فيه بيانات. الاسترجاع للمتجر الجديد بس'); this.shopx.load(a.data); return { out: {} }; }
    if (name === 'login') {
      const u = String(a.username ?? '').trim().toLowerCase(); this.slow('u' + u); this.slow('i' + ip); const r = this.one('SELECT * FROM users WHERE username=?', u), ok = await check(String(a.password ?? ''), r?.pass ?? 'x:' + '0'.repeat(64)); if (!r || !ok || !r.active) throw new Bad('اسم الدخول أو كلمة السر غلط', 401); this.tries.delete('u' + u); this.setSetting('seen', String(Date.now())); return { out: {}, token: await this.start(r.id) };
    }
    if (name === 'recover') {
      this.slow('recover'); const r = this.one("SELECT * FROM users WHERE role='owner' ORDER BY id LIMIT 1"), u = r?.username, c = String(a.code ?? '').toUpperCase().replace(/[^A-F0-9]/g, '').match(/.{1,4}/g)?.join('-') ?? '', saved = this.setting('code'); if (!r || !saved || !same(await sha(u + c), saved)) throw new Bad('كود الاسترجاع غلط', 401);
      const p = await hash(word(a.password)); this.db.run('UPDATE users SET pass=? WHERE id=?', p, r.id); this.db.run('DELETE FROM sessions WHERE user=?', r.id); return { out: { code: await this.code(u), username: u }, token: await this.start(r.id) };
    }
    const me = await this.who(token); if (!me) throw new Bad('ادخل بحسابك الأول', 401);
    if (name === 'logout') { this.db.run('DELETE FROM sessions WHERE token=?', await sha(token)); return { out: {}, token: '' }; }
    if (name === 'self') return { out: { username: me.username } };
    if (name === 'backup') return { out: this.shopx.dump() };
    if (name === 'newCode') return { out: { code: await this.code(me.username) } };
    if (name === 'password') {
      this.slow('p' + me.id); if (!await check(String(a.old ?? ''), me.pass)) throw new Bad('كلمة المرور الحالية غلط'); const u = a.username ? uname(a.username) : me.username, moved = u !== me.username; if (!moved && !a.password) throw new Bad('ما غيرتش حاجة'); const p = a.password ? await hash(word(a.password)) : me.pass; if (moved && this.one('SELECT 1 x FROM users WHERE username=? AND id<>?', u, me.id)) throw new Bad('اسم الدخول ده مستخدم');
      this.db.run('UPDATE users SET username=?, pass=? WHERE id=?', u, p, me.id); this.tries.delete('p' + me.id); this.db.run('DELETE FROM sessions WHERE user=?', me.id); return { out: { username: u, ...(moved ? { code: await this.code(u) } : {}) }, token: await this.start(me.id) };
    }
    return { out: this.shopx.call({ id: me.id, name: me.name, role: me.role }, name, a) };
  }
  async who(token) { if (!token) return null; const s = this.one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.until>? AND u.active=1', await sha(token), Date.now()); return s ?? null; }
}

const HUB_SCHEMA = `
CREATE TABLE IF NOT EXISTS admins(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stores(code TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, until INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);`;

export class Hub extends DurableObject {
  constructor(ctx, env) { super(ctx, env); const sql = ctx.storage.sql; sql.exec(HUB_SCHEMA); this.db = { all: (q, ...a) => sql.exec(q, ...a).toArray(), run: (q, ...a) => { sql.exec(q, ...a).toArray(); } }; this.tries = new Map(); }
  one(q, ...a) { return this.db.all(q, ...a)[0]; }
  empty() { return !this.one('SELECT 1 x FROM admins'); }
  slow(k) { const now = Date.now(), t = (this.tries.get(k) ?? []).filter((x) => now - x < 900000); if (t.length >= 8) throw new Bad('محاولات كتير. جرّب بعد ربع ساعة', 429); t.push(now); this.tries.set(k, t); }
  async start(user) { const t = rand(32), now = Date.now(); this.db.run('DELETE FROM sessions WHERE until<?', now); this.db.run('INSERT INTO sessions VALUES(?,?,?)', await sha(t), user, now + WEEK); return t; }
  async savedCode(user, c) { this.db.run("INSERT OR REPLACE INTO settings(k,v) VALUES('code',?)", await sha(user + c)); }
  async code(user) { const c = rand(10).toUpperCase().match(/.{4}/g).join('-'); await this.savedCode(user, c); return c; }
  async who(token) { if (!token) return null; return this.one('SELECT u.* FROM sessions s JOIN admins u ON u.id=s.user WHERE s.token=? AND s.until>? AND u.active=1', await sha(token), Date.now()) ?? null; }

  async ask(name, a, token, ip) {
    try { return await this.go(name, a, token, ip); } catch (e) { if (e instanceof Bad || typeof e.code === 'number') return { code: e.code, error: e.message }; console.error('hub', name, e.message); return { code: 500, error: 'حصلت مشكلة. جرّب تاني' }; }
  }
  async go(name, a, token, ip) {
    if (name === 'state') return { out: { empty: this.empty(), in: !!await this.who(token) } };
    if (name === 'setup') { if (!this.empty()) throw new Bad('فيه مالك خلاص. ادخل بيه'); const n = pname(a.name), u = uname(a.username), p = await hash(word(a.password)); const { id } = this.one("INSERT INTO admins(name,username,pass) VALUES(?,?,?) RETURNING id", n, u, p); return { out: { code: await this.code(u) }, token: await this.start(id) }; }
    if (name === 'login') { const u = String(a.username ?? '').trim().toLowerCase(); this.slow('u' + u); this.slow('i' + ip); const r = this.one('SELECT * FROM admins WHERE username=?', u), ok = await check(String(a.password ?? ''), r?.pass ?? 'x:' + '0'.repeat(64)); if (!r || !ok || !r.active) throw new Bad('اسم الدخول أو كلمة السر غلط', 401); this.tries.delete('u' + u); return { out: {}, token: await this.start(r.id) }; }
    if (name === 'recover') { this.slow('recover'); const r = this.one('SELECT * FROM admins ORDER BY id LIMIT 1'), u = r?.username, c = String(a.code ?? '').toUpperCase().replace(/[^A-F0-9]/g, '').match(/.{1,4}/g)?.join('-') ?? '', saved = this.one("SELECT v FROM settings WHERE k='code'")?.v; if (!r || !saved || !same(await sha(u + c), saved)) throw new Bad('كود الاسترجاع غلط', 401); const p = await hash(word(a.password)); this.db.run('UPDATE admins SET pass=? WHERE id=?', p, r.id); this.db.run('DELETE FROM sessions WHERE user=?', r.id); return { out: { code: await this.code(u), username: u }, token: await this.start(r.id) }; }
    const me = await this.who(token); if (!me) throw new Bad('ادخل بحسابك الأول', 401);
    if (name === 'logout') { this.db.run('DELETE FROM sessions WHERE token=?', await sha(token)); return { out: {}, token: '' }; }
    if (name === 'self') return { out: { username: me.username } };
    if (name === 'password') { this.slow('p' + me.id); if (!await check(String(a.old ?? ''), me.pass)) throw new Bad('كلمة المرور الحالية غلط'); const u = a.username ? uname(a.username) : me.username, moved = u !== me.username; if (!moved && !a.password) throw new Bad('ما غيرتش حاجة'); if (moved && this.one('SELECT 1 x FROM admins WHERE username=? AND id<>?', u, me.id)) throw new Bad('اسم الدخول ده مستخدم'); const p = a.password ? await hash(word(a.password)) : me.pass; this.db.run('UPDATE admins SET username=?,pass=? WHERE id=?', u, p, me.id); this.db.run('DELETE FROM sessions WHERE user=?', me.id); return { out: { username: u, ...(moved ? { code: await this.code(u) } : {}) }, token: await this.start(me.id) }; }
    if (name === 'stores') return { out: this.db.all('SELECT code,name,active,until,created FROM stores ORDER BY created DESC').map((c) => ({ ...c, active: !!c.active })) };
    if (name === 'createStore') { const n = String(a.name ?? '').trim().slice(0, 80); if (!n) throw new Bad('اكتب اسم المتجر'); if (this.db.all('SELECT 1 x FROM stores').length >= 5000) throw new Bad('وصلت للحد الأقصى من المتاجر'); const months = Math.floor(Number(a.months) || 0), until = months > 0 ? addMonths(Date.now(), months) : 0; let code; do { code = newCode(); } while (this.one('SELECT 1 x FROM stores WHERE code=?', code)); this.db.run('INSERT INTO stores(code,name,until,created) VALUES(?,?,?,?)', code, n, until, Date.now()); return { out: { code, name: n, until } }; }
    if (name === 'renew') { const c = this.one('SELECT * FROM stores WHERE code=?', a.code); if (!c) throw new Bad('المتجر مش موجود'); const months = Math.floor(Number(a.months) || 0), until = months > 0 ? addMonths(Math.max(Date.now(), Number(c.until) || 0), months) : 0; this.db.run('UPDATE stores SET until=? WHERE code=?', until, a.code); return { out: { until } }; }
    if (name === 'renameStore') { const n = String(a.name ?? '').trim().slice(0, 80); if (!n) throw new Bad('اكتب الاسم'); if (!this.one('SELECT 1 x FROM stores WHERE code=?', a.code)) throw new Bad('المتجر مش موجود'); this.db.run('UPDATE stores SET name=? WHERE code=?', n, a.code); return { out: {} }; }
    if (name === 'setActive') { if (!this.one('SELECT 1 x FROM stores WHERE code=?', a.code)) throw new Bad('المتجر مش موجود'); this.db.run('UPDATE stores SET active=? WHERE code=?', a.active ? 1 : 0, a.code); return { out: {} }; }
    if (name === 'deleteStore') { if (!this.one('SELECT 1 x FROM stores WHERE code=?', a.code)) throw new Bad('المتجر مش موجود'); this.db.run('DELETE FROM stores WHERE code=?', a.code); return { out: {} }; }
    if (name === 'backupAll') return { out: this.db.all('SELECT code,name FROM stores ORDER BY created DESC') };
    throw new Bad('طلب غير صحيح', 400);
  }
}

const SAFE = { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000' };
const cookie = (key, token) => `${key}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${token ? WEEK / 1000 : 0}`;
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) { const r = await env.ASSETS.fetch(req), h = new Headers(r.headers); for (const [k, v] of Object.entries(SAFE)) h.set(k, v); h.set('Cache-Control', /\.woff2$/.test(url.pathname) ? 'public, max-age=31536000' : 'no-cache'); return new Response(r.body, { status: r.status, headers: h }); }
    const say = (o, status = 200, more = {}) => new Response(JSON.stringify(o), { status, headers: { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...more } });
    if (req.method !== 'POST' || req.headers.get('X-App') !== '1') return say({ error: 'طلب غير صحيح' }, 400);
    const path = url.pathname.slice(5), text = await req.text(); const cap = path === 'restore' ? 25e6 : /product|settings/.test(path) ? 1.2e6 : 200000; if (text.length > cap) return say({ error: 'البيانات كبيرة زيادة' }, 413);
    let a; try { a = JSON.parse(text || '{}'); } catch { return say({ error: 'طلب غير صحيح' }, 400); } if (!a || typeof a !== 'object' || Array.isArray(a)) return say({ error: 'طلب غير صحيح' }, 400);
    const cookies = req.headers.get('Cookie') ?? '', ip = req.headers.get('CF-Connecting-IP') ?? '';
    const send = (r, keyName) => { if (r.error) return say({ error: r.error }, r.code); return say(r.out ?? {}, 200, r.token == null ? {} : { 'Set-Cookie': cookie(keyName, r.token) }); };

    if (path.startsWith('hub/')) {
      const name = path.slice(4), token = /(?:^|; )h=([a-f0-9]{64})/.exec(cookies)?.[1] ?? '', hub = env.HUB.get(env.HUB.idFromName('hub'));
      const r = await hub.ask(name, a, token, ip);
      if (!r.error) {
        if (name === 'createStore' && r.out?.code) await env.STORE.get(env.STORE.idFromName(r.out.code)).provision(r.out.name ?? '', r.out.until);
        if (name === 'renew' && okCode(a.code) && r.out?.until != null) await env.STORE.get(env.STORE.idFromName(a.code)).setUntil(r.out.until);
        if (name === 'setActive' && okCode(a.code)) await env.STORE.get(env.STORE.idFromName(a.code)).setActive(!!a.active);
        if (name === 'renameStore' && okCode(a.code)) await env.STORE.get(env.STORE.idFromName(a.code)).provision(String(a.name ?? ''));
        if (name === 'deleteStore' && okCode(a.code)) await env.STORE.get(env.STORE.idFromName(a.code)).destroy();
        if (name === 'stores' && Array.isArray(r.out)) for (const c of r.out) { try { const i = await env.STORE.get(env.STORE.idFromName(c.code)).info(); c.setup = i.setup; c.products = i.products; c.seen = i.seen; } catch { c.setup = false; } }
        if (name === 'backupAll' && Array.isArray(r.out)) { const stores = []; for (const c of r.out) { try { stores.push({ code: c.code, name: c.name, data: await env.STORE.get(env.STORE.idFromName(c.code)).dump() }); } catch { /* skip */ } } r.out = { app: 'matjari-backup', v: 1, at: Date.now(), stores }; }
      }
      return send(r, 'h');
    }

    const co = (req.headers.get('X-Store') ?? '').toUpperCase();
    if (!okCode(co)) return say({ error: 'افتح رابط المتجر' }, 400);
    const token = /(?:^|; )s=([a-f0-9]{64})/.exec(cookies)?.[1] ?? '';
    const r = await env.STORE.get(env.STORE.idFromName(co)).ask(path, a, token, ip);
    return send(r, 's');
  },
};

// Noor Light server. Needs Node 22.13 or newer: `npm install`, then `node server.js`
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { openKeep } from './keep.js';
import { openVideos } from './videos.js';
import { openPush } from './push.js';
import { SCHEMA, AppError, createCore, cleanUsername, migrate } from './core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA = path.resolve(process.env.DATA_DIR || path.join(here, 'data'));
const ON_RENDER = process.env.RENDER === 'true';           // Render sets this by itself
const TRIAL = ON_RENDER && !process.env.DATA_DIR && !process.env.DATABASE_URL;          // no lasting storage: everything is wiped on restart
const PROXY = (process.env.TRUST_PROXY ?? (ON_RENDER ? '1' : '')) === '1';            // set to 1 behind a host that adds HTTPS for you
const IP_HEADER = (process.env.IP_HEADER || (ON_RENDER ? 'cf-connecting-ip' : 'x-forwarded-for')).toLowerCase(); // where the host puts the visitor's address
const ADMIN = (process.env.ADMIN_USERNAME || '').toLowerCase(); // this username becomes the moderator when it signs up
const UPLOADS = path.join(DATA, 'uploads'), PUBLIC = path.join(here, 'public');
const MONTH = 30 * 86400000, MAX_IMAGE = 8 << 20, MAX_VIDEO = 40 << 20;
fs.mkdirSync(UPLOADS, { recursive: true });

// ---- database ----
let keep = null;
if (process.env.DATABASE_URL) {
  // If the saved copy cannot be reached, stop. The host tries again, and nothing is lost.
  // Takes the address alone, or the whole `psql '...'` line that Neon offers to copy.
  try { keep = await openKeep({ url: process.env.DATABASE_URL.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0], dir: DATA, selfUrl: process.env.RENDER_EXTERNAL_URL }); }
  catch (e) { console.error('Could not open DATABASE_URL:', e.code || '', e.message); process.exit(1); }
}
const sqlite = new DatabaseSync(path.join(DATA, 'noor.db'));
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;' + SCHEMA);
const cache = new Map();
const prep = (sql) => { let s = cache.get(sql); if (!s) { if (cache.size > 500) cache.clear(); cache.set(sql, s = sqlite.prepare(sql)); } return s; };
const db = {
  all: (sql, ...a) => prep(sql).all(...a).map((r) => ({ ...r })),
  get: (sql, ...a) => { const r = prep(sql).get(...a); return r && { ...r }; },
  run: (sql, ...a) => prep(sql).run(...a),
};
migrate(db);

// ---- live updates (server-sent events) ----
const live = new Map();
// A call being set up is kept for a moment, so a phone that opens because of its notification still receives it.
const ringing = new Map(); // user -> { id, lines, until }
function holdCall(user, message) {
  if (message[0] !== '{') return;
  const m = JSON.parse(message), h = ringing.get(user);
  if (m.t === 'offer' || m.t === 'party') { if (!h || h.until < Date.now() || h.from === m.from.id) ringing.set(user, { id: m.id, from: m.from.id, lines: [message], until: Date.now() + 45000 }); }
  else if (h?.id === m.id) { if (m.t === 'ice') { if (h.lines.length < 60) h.lines.push(message); } else ringing.delete(user); }
}
const callAnswered = (user, id) => { if (ringing.get(user)?.id === id) ringing.delete(user); };
const heldCall = (user) => { const h = ringing.get(user); if (h && h.until < Date.now()) { ringing.delete(user); return []; } return h?.lines ?? []; };
const emit = (user, message) => { holdCall(user, message); const set = live.get(user) ?? new Set(); for (const res of set) res.write(`data: ${message}\n\n`); return set.size; };
setInterval(() => { for (const set of live.values()) for (const res of set) res.write(':\n\n'); }, 25000).unref();

// STUN helps two phones find each other. Some mobile networks also need a TURN relay (paid, or your own).
const iceServers = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
if (process.env.TURN_URL) iceServers.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USERNAME, credential: process.env.TURN_PASSWORD });

// ---- notifications on the phone ----
let sendPush = null, pushError = '';
// The key the admin sent from the app wins over the one in the settings of the host.
const pushKeys = () => [db.get("SELECT value FROM config WHERE name='firebase'")?.value, process.env.FIREBASE_KEY].filter(Boolean);
for (const key of pushKeys()) try { sendPush = openPush({ key, api: process.env.FIREBASE_API }); pushError = ''; break; } catch (e) { pushError = e.message; console.error('The notification key is not usable:', e.message); }
function push(user, { kind, name, ref, tag }) {
  if (!sendPush) return false;
  const list = db.all('SELECT d.token FROM devices d JOIN sessions s ON s.token=d.session WHERE d.user=? AND s.expires>?', user, Date.now());
  for (const { token } of list) sendPush(token, { kind, name, ref: String(ref), tag }, ['call', 'video', 'hangup'].includes(kind) ? 45 : 86400)
    .then((ok) => { if (ok) pushError = ''; else db.run('DELETE FROM devices WHERE token=?', token); }).catch((e) => { pushError = e.message.slice(0, 200); console.error(e.message); });
  return list.length > 0;
}
const core = createCore(db, { daily: process.env.APP_POSTS !== '0', iceServers, emit, push, dropMedia: (id) => { fs.rm(path.join(UPLOADS, id), { force: true }, () => {}); keep?.dropMedia(id).catch((e) => console.error('delete:', e.message)); } });
await keep?.attach(sqlite);

const videos = openVideos({ db, api: process.env.YOUTUBE_API }), videoKey = () => db.get("SELECT value FROM config WHERE name='youtube'")?.value;

// One database copy a day, kept for a week, in data/backup.
const BACKUP = path.join(DATA, 'backup'); fs.mkdirSync(BACKUP, { recursive: true });
function backup() {
  const file = path.join(BACKUP, `noor-${new Date().getUTCDay()}.db`), made = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (Date.now() - made < 2 * 86400000) return; // today's copy exists; last week's is older
  fs.rmSync(file + '.new', { force: true });
  sqlite.prepare('VACUUM INTO ?').run(file + '.new'); fs.renameSync(file + '.new', file);
}
const upkeep = () => { try { core.cleanup(); backup(); } catch (e) { console.error(new Date().toISOString(), 'upkeep', e); } };
upkeep(); setInterval(upkeep, 3600000).unref();

// ---- passwords and sessions ----
const scrypt = promisify(crypto.scrypt);
export async function hashPassword(pw, salt = crypto.randomBytes(16)) { return salt.toString('hex') + ':' + (await scrypt(pw, salt, 32)).toString('hex'); }
const DUMMY = await hashPassword('x');
async function checkPassword(pw, stored) {
  const [salt, hash] = (stored || DUMMY).split(':');
  const ok = crypto.timingSafeEqual(await scrypt(String(pw ?? ''), Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
  return ok && !!stored;
}
const goodPassword = (pw) => { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new AppError(400, 'كلمة السر 8 حروف على الأقل'); return pw; };
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const cookieOf = (req) => /(?:^|;\s*)noor=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
const isHttps = (req) => PROXY && (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
const setCookie = (req, res, value, age) => res.setHeader('Set-Cookie', `noor=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${isHttps(req) ? '; Secure' : ''}`);
function startSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.run('INSERT INTO sessions(token,user,expires) VALUES(?,?,?)', sha(token), user, Date.now() + MONTH);
  setCookie(req, res, token, MONTH / 1000);
}
function whoIs(req) {
  const t = cookieOf(req);
  return t ? db.get('SELECT s.user FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.expires>? AND u.banned=0', sha(t), Date.now())?.user : undefined;
}

// ---- rate limits (in memory) ----
const hits = new Map();
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.until < t) hits.delete(k); }, 60000).unref();
function limit(key, max, ms) {
  const t = Date.now(); let h = hits.get(key);
  if (!h || h.until < t) hits.set(key, h = { n: 0, until: t + ms });
  if (++h.n > max) throw new AppError(429, 'محاولات كتير، استنى شوية وجرّب تاني');
}
// Visitors of the second address (edge/worker.js) all arrive from one Cloudflare address, so the worker says who they are.
// Cloudflare itself writes both headers checked here, and only our own worker is believed.
const DOOR = process.env.DOOR ?? (ON_RENDER ? 'ahmed-2010122.workers.dev' : ''), viaDoor = (h) => DOOR && h['cf-worker'] === DOOR && h['cf-connecting-ip'] === '2a06:98c0:3600::103';
const ipOf = (req) => (PROXY && ((viaDoor(req.headers) && req.headers['x-noor-ip']) || (req.headers[IP_HEADER] || '').split(',').pop().trim())) || req.socket.remoteAddress;

// ---- email: confirming an address and getting back a forgotten password ----
// Sent through Brevo's web API, because free hosts block ordinary mail ports.
const MAIL = process.env.BREVO_API_KEY && process.env.MAIL_FROM ? { key: process.env.BREVO_API_KEY.trim(), from: process.env.MAIL_FROM.trim(), url: process.env.MAIL_API || 'https://api.brevo.com/v3/smtp/email' } : null;
// With mail working, a new account opens only after its email is confirmed, so nobody can lose it. REQUIRE_EMAIL=0 turns this off.
const MUST = !!MAIL && process.env.REQUIRE_EMAIL !== '0';
const isPending = (me) => MUST && !!db.get('SELECT 1 x FROM pending WHERE user=?', me);
const needConfirmed = (me) => { if (me && isPending(me)) throw new AppError(403, 'أكّد إيميلك الأول'); };
async function sendMail(to, subject, lines) {
  const res = await fetch(MAIL.url, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'api-key': MAIL.key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'نور لايت', email: MAIL.from }, to: [{ email: to }], subject, htmlContent: `<html><body dir="rtl" style="font:17px/1.8 sans-serif;color:#10302C">${lines.map((l) => `<p>${l}</p>`).join('')}</body></html>` }) });
  if (!res.ok) throw new Error(`mail ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
const digits = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
function cleanEmail(v) {
  v = String(v ?? '').trim().toLowerCase();
  if (v && (v.length > 120 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(v))) throw new AppError(400, 'الإيميل مكتوب غلط');
  return v;
}
function cleanPhone(v) {
  v = digits(v).replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (v && !/^\+?\d{8,15}$/.test(v)) throw new AppError(400, 'رقم الجوال مكتوب غلط');
  // One written form for each number, so 0501234567 and +966 50 123 4567 are the same (Saudi Arabia and Egypt).
  return v.replace(/^\+/, '').replace(/^(?:9660?)?(?=5\d{8}$)/, '0').replace(/^200?(?=1[0125]\d{8}$)/, '0');
}
for (const c of db.all("SELECT user, phone FROM contacts WHERE phone<>''")) { const p = cleanPhone(c.phone); if (p !== c.phone) db.run('UPDATE contacts SET phone=? WHERE user=?', p, c.user); }
const freePhone = (phone, me = 0) => { if (phone && db.get('SELECT 1 x FROM contacts WHERE phone=? AND user<>?', phone, me)) throw new AppError(409, 'رقم الجوال ده مستخدم في حساب تاني'); };
// People sign in with a username, a confirmed email or a phone number. Numbers are not confirmed, so codes never depend on them.
function findLogin(v) {
  v = String(v ?? '').trim().toLowerCase().slice(0, 120);
  let id = db.get('SELECT id FROM users WHERE username=?', v)?.id ?? db.get('SELECT user FROM contacts WHERE email=? AND confirmed=1', v)?.user;
  if (!id) { let p = ''; try { p = cleanPhone(v); } catch {} if (p) id = db.get('SELECT user FROM contacts WHERE phone=? ORDER BY user LIMIT 1', p)?.user; }
  return id;
}
const contactOf = (id) => db.get('SELECT email, confirmed, phone FROM contacts WHERE user=?', id) ?? { email: '', confirmed: 0, phone: '' };
const saveContact = (id, c) => db.run('INSERT OR REPLACE INTO contacts(user,email,confirmed,phone) VALUES(?,?,?,?)', id, c.email, c.confirmed, c.phone);
const codeHash = (user, kind, code) => sha(`${user}:${kind}:${code}`);
function newCode(user, kind) {
  const code = String(crypto.randomInt(1000000)).padStart(6, '0');
  db.run('INSERT OR REPLACE INTO codes(user,kind,hash,tries,expires) VALUES(?,?,?,0,?)', user, kind, codeHash(user, kind, code), Date.now() + 900000);
  return code;
}
function useCode(user, kind, code) { // right once, within 15 minutes, in at most 5 tries
  const wrong = new AppError(400, 'الكود غلط أو وقته خلص'), row = user && db.get('SELECT * FROM codes WHERE user=? AND kind=? AND expires>?', user, kind, Date.now());
  if (!row || row.tries >= 5) throw wrong;
  db.run('UPDATE codes SET tries=tries+1 WHERE user=? AND kind=?', user, kind);
  if (!crypto.timingSafeEqual(Buffer.from(row.hash), Buffer.from(codeHash(user, kind, digits(code).replace(/\D/g, ''))))) throw wrong;
  db.run('DELETE FROM codes WHERE user=? AND kind=?', user, kind);
}
async function sendConfirm(user, email) {
  limit('mail:' + user, 5, 3600000); limit('mail:' + email, 5, 3600000); limit('mail:all', 200, 86400000);
  const code = newCode(user, 'confirm');
  try { await sendMail(email, 'كود تأكيد الإيميل في نور لايت', ['كود تأكيد إيميلك:', `<b style="font-size:30px;letter-spacing:4px" dir="ltr">${code}</b>`, 'الكود شغال 15 دقيقة. لو مش إنت اللي طلبته، تجاهل الرسالة.']); }
  catch (e) {
    console.error(e.message);
    const admin = db.get('SELECT admin FROM users WHERE id=?', user)?.admin; // the owner needs the reason, others do not
    throw new AppError(502, 'مقدرناش نبعت الإيميل، جرّب بعد شوية' + (admin ? ` (${e.message.slice(0, 200)})` : ''));
  }
}
// The code always goes to the confirmed email, whatever they typed.
const byLogin = (v) => db.get('SELECT u.id, c.email FROM users u JOIN contacts c ON c.user=u.id WHERE c.confirmed=1 AND u.banned=0 AND u.id=?', findLogin(v) ?? 0);
const needMail = () => { if (!MAIL) throw new AppError(503, 'استرجاع كلمة السر لسه مش متفعّل. كلّم المشرف'); };

const auth = {
  account(req, res, a, me) { if (!me) throw new AppError(401, 'سجّل دخولك الأول'); return { ...contactOf(me), mail: !!MAIL }; },
  async contact(req, res, a, me) {
    const email = cleanEmail(a.email), phone = cleanPhone(a.phone);
    if (!email && me && isPending(me)) throw new AppError(400, 'اكتب إيميلك');
    await confirm(me, a.password); // so an open phone is not enough to take the account
    const old = contactOf(me), changed = email !== old.email;
    if (phone !== old.phone) freePhone(phone, me);
    saveContact(me, { email, phone, confirmed: changed ? 0 : old.confirmed });
    if (changed) db.run('DELETE FROM codes WHERE user=?', me);
    if (changed && old.confirmed && MAIL) sendMail(old.email, 'إيميل حسابك في نور لايت اتغير', ['إيميل حسابك اتغير أو اتشال. لو مش إنت، غيّر كلمة السر على طول.']).catch((e) => console.error(e.message));
    if (!email || !MAIL || contactOf(me).confirmed) return {};
    try { await sendConfirm(me, email); return { mail: 'sent' }; } catch (e) { if (!(e instanceof AppError)) throw e; return { mail: e.message }; } // saved either way
  },
  async sendConfirm(req, res, a, me) { if (!me) throw new AppError(401, 'سجّل دخولك الأول'); needMail(); const c = contactOf(me); if (!c.email || c.confirmed) throw new AppError(400, 'مفيش إيميل محتاج تأكيد'); await sendConfirm(me, c.email); },
  confirmEmail(req, res, a, me) {
    if (!me) throw new AppError(401, 'سجّل دخولك الأول');
    useCode(me, 'confirm', a.code); const c = contactOf(me);
    if (db.get('SELECT 1 x FROM contacts WHERE email=? AND confirmed=1 AND user<>?', c.email, me)) throw new AppError(409, 'الإيميل ده متأكد على حساب تاني');
    saveContact(me, { ...c, confirmed: 1 }); db.run('DELETE FROM pending WHERE user=?', me);
  },
  // Always answers the same way, so nobody can use it to find out who has an account.
  forgot(req, res, a) {
    needMail(); limit('forgot:' + ipOf(req), 10, 3600000);
    const u = byLogin(a.login); if (!u) return;
    try { limit('mail:' + u.id, 5, 3600000); limit('mail:all', 200, 86400000); } catch { return; }
    const code = newCode(u.id, 'reset');
    sendMail(u.email, 'كود استرجاع كلمة السر في نور لايت', ['كود استرجاع كلمة السر:', `<b style="font-size:30px;letter-spacing:4px" dir="ltr">${code}</b>`, 'الكود شغال 15 دقيقة، ومتديهوش لحد. لو مش إنت اللي طلبته، تجاهل الرسالة وكلمة السر هتفضل زي ما هي.']).catch((e) => console.error(e.message));
  },
  async reset(req, res, a) {
    limit('reset:' + ipOf(req), 20, 3600000);
    goodPassword(a.password); const u = byLogin(a.login);
    useCode(u?.id, 'reset', a.code);
    const pass = await hashPassword(a.password);
    db.run('UPDATE users SET pass=? WHERE id=?', pass, u.id); db.run('DELETE FROM sessions WHERE user=?', u.id);
    startSession(req, res, u.id);
  },
  async signup(req, res, a) {
    limit('signup:' + ipOf(req), 10, 3600000);
    const username = cleanUsername(a.username), email = cleanEmail(a.email), phone = cleanPhone(a.phone), pass = await hashPassword(goodPassword(a.password));
    if (/^\d{8,}$/.test(username)) throw new AppError(400, 'اسم المستخدم لازم يكون فيه حروف'); // would pass for someone's phone number
    if (MUST && !email) throw new AppError(400, 'اكتب إيميلك عشان تقدر ترجّع حسابك لو نسيت كلمة السر');
    freePhone(phone);
    const id = core.createUser({ name: a.name, username, pass, admin: ADMIN && username === ADMIN });
    if (email || phone) saveContact(id, { email, phone, confirmed: 0 });
    startSession(req, res, id);
    if (MUST) db.run('INSERT INTO pending(user) VALUES(?)', id);
    if (!email || !MAIL) return {};
    try { await sendConfirm(id, email); return { mail: 'sent' }; } catch (e) { return { mail: e.message }; } // can be sent again
  },
  async login(req, res, a) {
    const id = findLogin(a.username) ?? 0;
    limit('login:' + ipOf(req), 40, 900000); limit('login:' + ipOf(req) + ':' + (id || String(a.username ?? '').slice(0, 120)), 8, 900000);
    const u = db.get('SELECT id, pass, banned FROM users WHERE id=?', id);
    if (!(await checkPassword(a.password, u?.pass))) throw new AppError(401, 'بيانات الدخول أو كلمة السر غلط');
    if (u.banned) throw new AppError(403, 'الحساب ده موقوف');
    startSession(req, res, u.id);
  },
  // The app on the phone gives its notification address. It leaves with the session.
  device(req, res, a, me) {
    if (!me) throw new AppError(401, 'سجّل دخولك الأول');
    const token = String(a.token ?? ''); if (!/^[\w:.-]{20,400}$/.test(token)) throw new AppError(400, 'طلب غير صحيح');
    db.run('INSERT OR REPLACE INTO devices(token,session,user) VALUES(?,?,?)', token, sha(cookieOf(req)), me);
  },
  // The admin hands over the Firebase key file. It is checked with Google, kept, and never shown again.
  async pushKey(req, res, a, me) {
    if (!me || !db.get('SELECT admin FROM users WHERE id=?', me)?.admin) throw new AppError(403, 'ده للمشرف بس');
    limit('pushkey:' + me, 10, 600000); await confirm(me, a.password);
    let next; try { next = openPush({ key: String(a.key ?? '').slice(0, 20000), api: process.env.FIREBASE_API }); } catch (e) { throw new AppError(400, e.message); }
    try { await next.check(); } catch (e) { console.error(e.message); throw new AppError(400, /sign-in 4/.test(e.message) ? 'جوجل رفض المفتاح ده. اعمل مفتاح جديد من Firebase وارفعه' : 'مقدرناش نوصل لجوجل. جرّب بعد دقيقة'); }
    db.run("INSERT OR REPLACE INTO config(name,value) VALUES('firebase',?)", String(a.key)); sendPush = next; pushError = '';
  },
  async videos(req, res, a, me) {
    if (!me) throw new AppError(401, 'سجّل دخولك الأول'); needConfirmed(me);
    const q = String(a.q ?? '').trim().slice(0, 100); if (q.length < 2) throw new AppError(400, 'اكتب كلمتين على الأقل');
    const key = videoKey(); if (!key) return { state: 'off', list: [] };
    limit('videos:' + me, 15, 600000);
    try { return { state: 'ok', list: await videos.search(q, key) }; } catch (e) { console.error(e.message); return { state: e.kind === 'full' ? 'full' : 'down', list: [] }; }
  },
  async videoKey(req, res, a, me) {
    if (!me || !db.get('SELECT admin FROM users WHERE id=?', me)?.admin) throw new AppError(403, 'ده للمشرف بس');
    limit('videokey:' + me, 10, 600000); await confirm(me, a.password);
    const key = String(a.key ?? '').trim(); if (!/^AIza[\w-]{30,60}$/.test(key)) throw new AppError(400, 'ده مش مفتاح يوتيوب. المفتاح بيبدأ بـ AIza');
    try { await videos.check(key); } catch (e) { console.error(e.message); throw new AppError(400, { key: 'جوجل بيقول المفتاح غلط. انسخه تاني', off: 'لازم تضغط Enable في صفحة YouTube Data API الأول، وتستنى دقيقة', blocked: 'المفتاح متقيّد. اعمل مفتاح جديد من غير قيود تطبيقات', full: 'الحد اليومي خلص، جرّب بكرة' }[e.kind] ?? 'مقدرناش نوصل لجوجل. جرّب بعد دقيقة'); }
    db.run("INSERT OR REPLACE INTO config(name,value) VALUES('youtube',?)", key);
  },
  // A trial notification to my own phone, after ten seconds, so there is time to close the app.
  pushTest(req, res, a, me) {
    if (!me) throw new AppError(401, 'سجّل دخولك الأول'); limit('pushtest:' + me, 6, 600000);
    if (!sendPush) return { state: 'off' };
    if (!db.get('SELECT 1 x FROM devices WHERE user=?', me)) return { state: 'phone' };
    setTimeout(() => push(me, { kind: 'test', name: 'نور لايت: الإشعارات شغالة', ref: 0, tag: 'test' }), Number(process.env.PUSH_TEST_MS) || 10000).unref();
    return { state: 'sent' };
  },
  logout(req, res) { const t = cookieOf(req); if (t) db.run('DELETE FROM sessions WHERE token=?', sha(t)); setCookie(req, res, '', 0); },
  async password(req, res, a, me) {
    await confirm(me, a.old);
    const pass = await hashPassword(goodPassword(a.password));
    db.run('UPDATE users SET pass=? WHERE id=?', pass, me);
    db.run('DELETE FROM sessions WHERE user=?', me); // signs out every other device
    startSession(req, res, me);
  },
  async deleteAccount(req, res, a, me) { await confirm(me, a.password); core.deleteUser(me); setCookie(req, res, '', 0); },
};
async function confirm(me, pw) {
  if (!me) throw new AppError(401, 'سجّل دخولك الأول');
  limit('confirm:' + me, 8, 900000);
  if (!(await checkPassword(pw, db.get('SELECT pass FROM users WHERE id=?', me)?.pass))) throw new AppError(403, 'كلمة السر غلط');
}

// ---- requests ----
async function body(req, max) {
  const parts = []; let size = 0;
  for await (const c of req) { if ((size += c.length) > max) throw new AppError(413, 'الحجم أكبر من المسموح'); parts.push(c); }
  return Buffer.concat(parts);
}
// The type comes from the file's first bytes, never from what the browser claims.
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('latin1', 4, 8) === 'ftyp') return /^(heic|heix|mif1|avif)/.test(b.toString('latin1', 8, 12)) ? null : 'video/mp4';
  if (b.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex'))) return 'video/webm';
  return null;
}
async function upload(req, me) {
  limit('upload:' + me, 60, 3600000);
  const data = await body(req, MAX_VIDEO), mime = sniff(data);
  if (!mime) throw new AppError(415, 'نوع الملف مش مدعوم');
  if (mime.startsWith('image/') && data.length > MAX_IMAGE) throw new AppError(413, 'الصورة أكبر من 8 ميجا');
  if (keep && data.length > 15 << 20) throw new AppError(413, 'الفيديو أكبر من 15 ميجا');
  if (keep && !(await keep.room(data.length))) throw new AppError(507, 'مساحة الصور والفيديوهات خلصت');
  const id = crypto.randomBytes(16).toString('hex');
  await keep?.putMedia(id, data);
  await fs.promises.writeFile(path.join(UPLOADS, id), data);
  db.run('INSERT INTO media(id,user,mime,created) VALUES(?,?,?,?)', id, me, mime, Date.now());
  return { id };
}
async function sendMedia(req, res, id) {
  const m = db.get('SELECT mime FROM media WHERE id=?', id), file = path.join(UPLOADS, id);
  if (m && keep && !fs.existsSync(file)) { // first request since this copy started
    const body = await keep.getMedia(id);
    if (body) { const part = file + '.' + crypto.randomBytes(4).toString('hex'); await fs.promises.writeFile(part, body); await fs.promises.rename(part, file); }
  }
  const size = m && (await fs.promises.stat(file).catch(() => null))?.size;
  if (!size) return res.writeHead(404).end();
  const head = { 'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable' };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // phones ask for video in ranges
  let start = 0, end = size - 1;
  if (r && (r[1] || r[2])) {
    if (r[1]) { start = +r[1]; if (r[2]) end = Math.min(+r[2], end); } else start = Math.max(0, size - +r[2]);
    if (start > end) return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
  } else res.writeHead(200, { ...head, 'Content-Length': size });
  if (req.method === 'HEAD') return res.end();
  await pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {});
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.apk': 'application/vnd.android.package-archive', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const files = new Map(fs.readdirSync(PUBLIC).map((f) => ['/' + f, path.join(PUBLIC, f)]));
// Changes whenever a page file changes, so open apps know to load the new version.
const VERSION = [...files.values()].sort().reduce((h, f) => h.update(fs.readFileSync(f)), crypto.createHash('sha256')).digest('hex').slice(0, 12);
// Page files live in memory, already compressed. Under /v/<version>/ a phone keeps them for good, because a new version has a new address.
const PACKED = new Map(), pack = (file) => { let p = PACKED.get(file); if (!p) { const raw = fs.readFileSync(file), type = TYPES[path.extname(file)] || 'application/octet-stream', small = /^(text|application\/(manifest|xml)|image\/svg)/.test(type); p = { raw, type, tag: '"' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16) + '"', br: small ? zlib.brotliCompressSync(raw) : null, gzip: small ? zlib.gzipSync(raw) : null }; PACKED.set(file, p); } return p; };
const HOME = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replace(/(src|href)="((?:app|theme|backend|calls|party|more|social|stories|faith|useful|levels)\.js|style\.css)"/g, `$1="v/${VERSION}/$2"`);
files.set('/', path.join(PUBLIC, 'index.html'));
files.set('/app', path.join(PUBLIC, 'install.html')); // the short address people share
// The privacy and terms pages carry the owner's name and contact from the settings.
const html = (v) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const legal = new Map(['/privacy.html', '/terms.html', '/safety.html', '/delete.html'].map((u) => [u, fs.readFileSync(files.get(u), 'utf8')
  .replaceAll('{{OWNER}}', () => html(process.env.OWNER_NAME || 'إدارة نور لايت')).replaceAll('{{CONTACT}}', () => html(process.env.CONTACT_EMAIL || 'من جوه التطبيق، القائمة، وبعدها «راسل الإدارة»'))]));

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data: https://i.ytimg.com; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  const url = new URL(req.url, 'http://x').pathname;
  const json = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  try {
    if (url === '/health') return json(200, { ok: true, notices: !!sendPush, videos: !!videoKey(), door: !!viaDoor(req.headers) });
    if (url === '/handover' && req.method === 'POST' && keep) return json(await keep.handover(req.headers['x-handover']) ? 200 : 403, {});
    if (url.startsWith('/api/')) {
      const name = url.slice(5), me = whoIs(req);
      if (name === 'events' && req.method === 'GET') {
        if (!me) return json(401, { error: 'سجّل دخولك الأول' });
        needConfirmed(me);
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.write(`data: version:${VERSION}\n\n`);
        if (!live.has(me)) live.set(me, new Set());
        live.get(me).add(res);
        for (const line of heldCall(me)) res.write(`data: ${line}\n\n`);
        return void req.on('close', () => { const s = live.get(me); s?.delete(res); if (!s?.size) live.delete(me); });
      }
      if (req.method !== 'POST') return json(405, { error: 'طلب غير صحيح' });
      // Another website cannot send this header without permission, so it cannot act as a signed-in person.
      if (req.headers['x-noor'] !== '1') return json(403, { error: 'طلب غير صحيح' });
      if (keep?.frozen) throw new AppError(503, 'التطبيق بيتحدّث، جرّب بعد ثواني');
      if (name === 'upload') { if (!me) throw new AppError(401, 'سجّل دخولك الأول'); needConfirmed(me); return json(200, await upload(req, me)); }
      if (me) limit('api:' + me, 600, 60000);
      let args; try { args = JSON.parse((await body(req, 100000)).toString() || '{}'); } catch (e) { if (e instanceof AppError) throw e; throw new AppError(400, 'طلب غير صحيح'); }
      if (!args || typeof args !== 'object') throw new AppError(400, 'طلب غير صحيح');
      if (Object.hasOwn(auth, name)) return json(200, (await auth[name](req, res, args, me)) ?? { ok: true });
      if (name !== 'me') needConfirmed(me);
      let out;
      try { out = core.call(name, me, args); } catch (e) { if (name === 'signal' && args.t === 'offer') callAnswered(args.user, args.id); throw e; } // nobody was reached, so nothing waits
      if (name === 'signal' && ['answer', 'busy', 'reject'].includes(args.t)) callAnswered(me, args.id);
      if (name === 'partyJoin') callAnswered(me, out.id);
      if (name === 'stats') out.push = { set: pushKeys().length > 0, on: !!sendPush, phones: db.get('SELECT COUNT(DISTINCT user) n FROM devices').n, error: pushError };
      if (name === 'stats') out.videos = !!videoKey();
      if (name === 'stats' && keep) out.space = { used: await keep.used(), limit: keep.limit };
      if (name === 'me' && MAIL) out.mail = isPending(me) ? 'must' : contactOf(me).confirmed ? '' : 'add';
      return json(200, out);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    if (url.startsWith('/media/')) {
      const me = whoIs(req); if (!me || isPending(me)) return res.writeHead(401).end();
      return core.mayOpen(me, url.slice(7)) ? await sendMedia(req, res, url.slice(7)) : res.writeHead(404).end();
    }
    if (legal.has(url)) { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(legal.get(url)); }
    if (url === '/' || url === '/index.html') { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }); return res.end(TRIAL || !MUST ? HOME.replace('<body>', `<body${TRIAL ? ' data-trial' : ''}${MUST ? '' : ' data-nomail'}>`) : HOME); }
    const lasting = /^\/v\/([0-9a-f]{12})(\/[\w.-]+)$/.exec(url), file = files.get(lasting?.[2] ?? url);
    if (!file) return res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('الصفحة مش موجودة');
    const p = pack(file), ok = String(req.headers['accept-encoding'] ?? ''), how = p.br && /\bbr\b/.test(ok) ? 'br' : p.gzip && /\bgzip\b/.test(ok) ? 'gzip' : null;
    const head = { ETag: p.tag, 'Cache-Control': lasting?.[1] === VERSION || file.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'no-cache', ...(p.br ? { Vary: 'Accept-Encoding' } : {}) };
    if (String(req.headers['if-none-match'] ?? '').replace(/^W\//, '') === p.tag) return res.writeHead(304, head).end();
    const out = how ? p[how] : p.raw; res.writeHead(200, { 'Content-Type': p.type, 'Content-Length': out.length, ...head, ...(how ? { 'Content-Encoding': how } : {}) });
    res.end(req.method === 'HEAD' ? undefined : out);
  } catch (e) {
    if (!(e instanceof AppError)) console.error(new Date().toISOString(), url, e);
    if (!res.headersSent) json(e instanceof AppError ? e.status : 500, { error: e instanceof AppError ? e.message : 'حصل خطأ، جرّب تاني' });
    else res.destroy();
  }
});
server.listen(PORT, () => console.log(`Noor Light: http://localhost:${PORT}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => {
  setTimeout(() => process.exit(1), 20000).unref();
  try { await keep?.close(); } catch (e) { console.error('last save:', e.message); }
  sqlite.close(); process.exit(0);
});

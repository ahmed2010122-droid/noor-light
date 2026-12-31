import { readFileSync } from 'node:fs';
// Runs the real server on a temporary folder and checks accounts, privacy and safety: `npm test`
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const PORT = 3977, base = `http://127.0.0.1:${PORT}/`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-'));
let server; const mails = []; let mailer, google; const pushes = [];
const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
let tube; const tubeAsked = [];
before(async () => {
  mailer = http.createServer(async (q, s) => { let t = ''; for await (const c of q) t += c; mails.push({ key: q.headers['api-key'], ...JSON.parse(t) }); s.writeHead(201).end('{}'); }).listen(3978);
  google = http.createServer(async (q, s) => { // stands in for Google
    let b = ''; for await (const c of q) b += c;
    if (q.url === '/token') { const [h, p, g] = new URLSearchParams(b).get('assertion').split('.'); return s.writeHead(crypto.verify('sha256', Buffer.from(h + '.' + p), keys.publicKey, Buffer.from(g, 'base64url')) ? 200 : 400).end('{"access_token":"good"}'); }
    const m = JSON.parse(b).message; pushes.push({ url: q.url, auth: q.headers.authorization, ...m });
    s.writeHead(m.token.startsWith('gone') ? 404 : 200).end('{}');
  }).listen(3976);
  tube = http.createServer((q, s) => { // stands in for YouTube
    tubeAsked.push(q.url); if (q.headers['x-goog-api-key'] !== 'AIza' + 'k'.repeat(35)) return s.writeHead(400).end('{"error":{"message":"API key not valid"}}'); if (q.url.includes('q=quota')) return s.writeHead(403).end('{"error":{"message":"quotaExceeded"}}');
    s.writeHead(200).end(JSON.stringify({ items: [{ id: { videoId: 'abcdefghijk' }, snippet: { title: 'A &amp; <b>B', channelTitle: 'C', publishedAt: '2026-01-01T00:00:00Z' } }, { id: { videoId: 'bad"id' }, snippet: { title: 'x', channelTitle: 'y' } }] }));
  }).listen(3975);
  server = spawn(process.execPath, ['server.js'], { cwd: import.meta.dirname, env: { ...process.env, PORT, DATA_DIR: dir, ADMIN_USERNAME: 'boss', TRUST_PROXY: '1', IP_HEADER: 'cf-connecting-ip', OWNER_NAME: '<b>x', CONTACT_EMAIL: 'a@b.c', FIREBASE_KEY: Buffer.from(JSON.stringify({ project_id: 'noor-light', client_email: 'x@noor-light.iam.gserviceaccount.com', private_key: keys.privateKey })).toString('base64'), FIREBASE_API: 'http://127.0.0.1:3976', YOUTUBE_API: 'http://127.0.0.1:3975', APP_POSTS: '0', PUSH_TEST_MS: '20', REQUIRE_EMAIL: '0', BREVO_API_KEY: 'k', MAIL_FROM: 'from@x.com', MAIL_API: 'http://127.0.0.1:3978/' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(base + 'health'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('server did not start');
});
after(() => { mailer.close(); google.close(); tube.close(); server.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

class Person {
  async raw(name, body, headers = {}) {
    const r = await fetch((this.base ?? base) + 'api/' + name, { method: 'POST', body, headers: { 'X-Noor': '1', cookie: this.cookie ?? '', ...headers } });
    const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0];
    return { status: r.status, data: await r.json() };
  }
  async do(name, args = {}) { const r = await this.raw(name, JSON.stringify(args)); if (r.status !== 200) throw Object.assign(new Error(r.data.error), { status: r.status }); return r.data; }
  no(status, name, args) { return assert.rejects(this.do(name, args), (e) => { assert.equal(e.status, status, `${name}: ${e.message}`); return true; }); }
}
let joined = 0;
async function join(username) { const p = new Person(); assert.equal((await p.raw('signup', JSON.stringify({ username, name: username, password: 'password-1' }), { 'cf-connecting-ip': '198.51.100.' + ++joined })).status, 200); p.id = (await p.do('me')).id; return p; }
const befriend = async (a, b) => { await a.do('befriend', { user: b.id, act: 'add' }); await b.do('befriend', { user: a.id, act: 'add' }); };
const sees = async (p, id) => { try { await p.do('post', { id }); return true; } catch (e) { assert.equal(e.status, 404); return false; } };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let a, b, c, boss;


test('the pages have no syntax errors', () => { for (const f of ['app.js', 'calls.js', 'party.js', 'social.js', 'backend.js', 'more.js', 'stories.js', 'useful.js', 'faith.js', 'levels.js']) assert.equal(spawnSync(process.execPath, ['--check', path.join(import.meta.dirname, 'public', f)]).status, 0, f); });

test('accounts', async () => {
  a = await join('aaa'); b = await join('bbb'); c = await join('ccc'); boss = await join('boss');
  const x = new Person();
  await x.no(409, 'signup', { username: 'AAA', name: 'x', password: 'password-1' });
  await x.no(400, 'signup', { username: 'short', name: 'x', password: '123' });
  await x.no(401, 'login', { username: 'aaa', password: 'wrong-pass' });
  await x.no(401, 'login', { username: 'nobody', password: 'wrong-pass' });
  await x.no(401, 'feed');
  assert.equal((await x.raw('feed', '{}', { 'X-Noor': '' })).status, 403);
  await x.do('login', { username: 'aaa', password: 'password-1' }); assert.equal((await x.do('me')).id, a.id);
  await a.do('password', { old: 'password-1', password: 'password-2' });
  await x.no(401, 'me'); await a.do('me');
  assert.equal((await b.do('me')).admin, 0); assert.equal((await boss.do('me')).admin, 1);
  assert.ok(!JSON.stringify(await b.do('profile', { id: a.id })).includes('pass'));
});

test('who sees a post', async () => {
  const mk = async (audience) => (await a.do('createPost', { text: audience, audience })).id;
  await befriend(a, b);
  const pub = await mk('public'), fr = await mk('friends'), uni = await mk('uni');
  assert.deepEqual([await sees(b, pub), await sees(b, fr), await sees(b, uni)], [true, true, false]);
  assert.deepEqual([await sees(c, pub), await sees(c, fr), await sees(c, uni)], [true, false, false]);
  await a.do('setCircle', { user: b.id, circle: 'uni' });
  assert.ok(await sees(b, uni));
  assert.ok(!(await c.do('feed')).some((p) => p.id === fr || p.id === uni));
  await c.no(404, 'like', { id: fr }); await c.no(404, 'comment', { post: fr, text: 'x' }); await c.no(404, 'comments', { post: fr });
  await b.no(403, 'deletePost', { id: fr });
  assert.equal((await b.do('like', { id: fr })).likes, 1); assert.equal((await b.do('like', { id: fr })).likes, 0);
  // A one-sided request does not open anything.
  await c.do('befriend', { user: a.id, act: 'add' }); assert.ok(!(await sees(c, fr)));
  assert.equal((await c.do('profile', { id: a.id })).relation, 'sent');
});

test('private groups and pages', async () => {
  const { id } = await a.do('createSpace', { kind: 'group', name: 'سر', private: true });
  const p = await a.do('createPost', { text: 'جوه', space: id });
  await b.no(403, 'createPost', { text: 'x', space: id }); assert.ok(!(await sees(b, p.id)));
  assert.equal((await b.do('joinSpace', { id })).status, 'pending');
  assert.deepEqual((await b.do('space', { id })).posts, []); assert.ok(!(await sees(b, p.id)));
  await b.no(403, 'approve', { space: id, user: b.id, ok: true });
  await a.do('approve', { space: id, user: b.id, ok: true }); assert.ok(await sees(b, p.id));
  await b.no(403, 'deleteSpace', { id });
  const page = await a.do('createSpace', { kind: 'page', name: 'صفحة' });
  await b.do('joinSpace', { id: page.id }); await b.no(403, 'createPost', { text: 'x', space: page.id });
});

test('browse shows only what is open to everyone', async () => {
  const mk = async (t, x) => (await a.do('createPost', { text: 'تصفح ' + t, ...x })).id;
  const pub = await mk('عام', { audience: 'public' }), fr = await mk('أصحاب', { audience: 'friends' });
  const priv = await a.do('createSpace', { kind: 'group', name: 'مقفول', private: true }), open = await a.do('createSpace', { kind: 'group', name: 'مفتوح' });
  const inPriv = await mk('جوه', { space: priv.id }), inOpen = await mk('بره', { space: open.id });
  for (const who of [a, b, c]) for (const sort of ['new', 'top']) { const ids = (await who.do('browse', { q: 'تصفح', sort })).map((p) => p.id); assert.ok(ids.includes(pub) && ids.includes(inOpen)); assert.ok(!ids.includes(fr) && !ids.includes(inPriv)); }
  await b.do('like', { id: pub }); assert.equal((await c.do('browse', { q: 'تصفح', sort: 'top' }))[0].id, pub);
  assert.deepEqual(await c.do('browse', { q: "%' OR 1=1 --" }), []); await c.no(400, 'browse', { sort: 'x' });
});

test('chat', async () => {
  await c.no(403, 'send', { user: b.id, text: 'hi' });
  await a.do('send', { user: b.id, text: 'أهلا' });
  assert.equal((await b.do('me')).chats, 1);
  assert.equal((await b.do('chat', { user: a.id })).messages[0].text, 'أهلا');
  assert.equal((await b.do('me')).chats, 0);
  assert.deepEqual((await c.do('chat', { user: a.id })).messages, []); assert.deepEqual(await c.do('chats'), []);
});

test('live updates reach the other person', async () => {
  const stop = new AbortController();
  const r = await fetch(base + 'api/events', { headers: { cookie: b.cookie }, signal: stop.signal });
  const reader = r.body.getReader(); let got = '';
  await a.do('send', { user: b.id, text: 'live' });
  while (!got.includes('message')) got += new TextDecoder().decode((await reader.read()).value);
  stop.abort();
});

test('calls are for friends', async () => {
  const id = 'call-1', sdp = 'v=0';
  await c.no(403, 'signal', { user: b.id, id, t: 'offer', sdp });
  await assert.rejects(a.do('signal', { user: b.id, id, t: 'offer', sdp }), { status: 409 }); // b has no open screen
  assert.ok((await b.do('notes')).some((n) => n.kind === 'missed'));
  const stop = new AbortController(), r = await fetch(base + 'api/events', { headers: { cookie: b.cookie }, signal: stop.signal }), reader = r.body.getReader(); let got = '';
  await a.do('signal', { user: b.id, id, t: 'offer', sdp: 'v=0\r\n\r\ndata: x', video: true });
  while (!got.includes('"offer"')) got += new TextDecoder().decode((await reader.read()).value);
  const m = JSON.parse(got.split('\n').find((l) => l.startsWith('data: {')).slice(6));
  assert.equal(m.from.id, a.id); assert.equal(m.video, true); assert.equal(m.sdp, 'v=0\r\n\r\ndata: x'); assert.ok(!('pass' in m.from));
  await a.no(400, 'signal', { user: b.id, id, t: 'message' }); stop.abort();
  assert.ok(Array.isArray(await a.do('ice')));
});

test('uploads', async () => {
  assert.equal((await a.raw('upload', '<script>alert(1)</script>')).status, 415);
  const { data } = await a.raw('upload', PNG);
  await b.no(400, 'createPost', { text: 'x', media: data.id }); // not b's file
  const p = await a.do('createPost', { text: '', media: data.id, audience: 'friends' });
  await a.no(400, 'createPost', { text: 'again', media: data.id }); // one use only
  await a.no(400, 'createPost', { kind: 'reel', media: (await a.raw('upload', PNG)).data.id });
  const url = base + 'media/' + data.id, get = (h) => fetch(url, { headers: h });
  assert.equal((await get({})).status, 401);
  const part = await get({ cookie: b.cookie, range: 'bytes=0-7' });
  assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 8);
  await a.do('deletePost', { id: p.id }); assert.equal((await get({ cookie: a.cookie })).status, 404);
  assert.equal((await fetch(base + 'media/..%2f..%2fnoor.db', { headers: { cookie: a.cookie } })).status, 404);
  assert.equal((await fetch(base + '%2e%2e/server.js')).status, 404);
});

test('stories are for friends', async () => {
  await a.do('createStory', { text: 'صباح' });
  const s = (await b.do('stories')).find((x) => x.user === a.id);
  await b.do('viewStory', { id: s.items[0].id }); await c.no(404, 'viewStory', { id: s.items[0].id });
  assert.equal((await a.do('stories'))[0].items[0].views, 1); assert.ok(!(await c.do('stories')).length);
  await b.no(404, 'deleteStory', { id: s.items[0].id });
});

test('writing to the admins opens a chat with them', async () => {
  const p = new Person(), o = new Person(), admin = (await boss.do('me')).id; await p.do('signup', { username: 'helpme', name: 'h', password: 'password-1' }); await o.do('signup', { username: 'helpno', name: 'n', password: 'password-1' });
  p.id = (await p.do('me')).id; o.id = (await o.do('me')).id; await boss.no(403, 'send', { user: p.id, text: 'x' }); await p.no(400, 'help', { text: ' ' }); await p.do('help', { text: 'question' });
  const r = (await boss.do('reports')).find((x) => x.kind === 'help'); assert.deepEqual([r.ref, r.reason], [p.id, 'question']);
  await boss.do('send', { user: p.id, text: 'answer' }); await p.do('send', { user: admin, text: 'thanks' }); await o.no(403, 'send', { user: admin, text: 'x' }); await o.no(403, 'send', { user: p.id, text: 'x' });
  await boss.do('resolve', { id: r.id, remove: true }); await p.do('me'); assert.ok(!(await boss.do('reports')).some((x) => x.kind === 'help'));
});
test('block, report, moderate', async () => {
  const p = await c.do('createPost', { text: 'spam', audience: 'public' });
  await b.do('report', { kind: 'post', ref: p.id, reason: 'spam' }); await b.no(403, 'reports'); await b.no(403, 'resolve', { id: 1, remove: true });
  const r = (await boss.do('reports'))[0]; assert.equal(r.target.text, 'spam');
  await boss.do('resolve', { id: r.id, remove: true }); assert.ok(!(await sees(c, p.id)));
  const q = await c.do('createPost', { text: 'hey', audience: 'public' });
  await a.do('block', { user: c.id, on: true });
  assert.ok(!(await sees(a, q.id))); await c.no(404, 'profile', { id: a.id }); await c.no(404, 'send', { user: a.id, text: 'x' });
  assert.ok(!(await c.do('people', { q: 'aaa' })).length);
  await b.do('report', { kind: 'user', ref: c.id }); await boss.do('resolve', { id: (await boss.do('reports'))[0].id, remove: true });
  await c.no(401, 'feed'); await new Person().no(403, 'login', { username: 'ccc', password: 'password-1' });
});

test('bad input never crashes the server', async () => {
  for (const body of ['', 'null', '[]', '{', '"x"']) assert.ok((await a.raw('feed', body)).status < 500);
  for (const args of [{ id: "1 OR 1=1" }, { id: {} }, { id: -1 }, { id: 1e99 }]) await a.no(400, 'post', args);
  await a.no(400, 'feed', { circle: "x' OR 1" }); await a.no(404, 'constructor'); await a.no(400, 'createPost', { text: 'x'.repeat(3001) });
  await a.do('people', { q: "%' OR 1=1 --" });
});

test('password reset and account deletion', async () => {
  const r = spawnSync(process.execPath, ['reset-password.js', 'aaa'], { cwd: import.meta.dirname, env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' });
  const password = r.stdout.trim().split(' ').at(-1);
  await a.no(401, 'me'); await a.do('login', { username: 'aaa', password });
  await a.no(403, 'deleteAccount', { password: 'nope' }); await a.do('deleteAccount', { password });
  await a.no(401, 'me'); await b.no(404, 'profile', { id: a.id }); assert.deepEqual(await b.do('chats'), []);
});

const mailTo = async (to, n) => { for (let i = 0; i < 40; i++) { const m = mails.filter((x) => x.to[0].email === to); if (m.length >= n) return /\d{6}/.exec(m[n - 1].htmlContent)?.[0]; await new Promise((r) => setTimeout(r, 50)); } throw new Error('no mail'); };
const wrongOf = (code) => String((Number(code) + 1) % 1000000).padStart(6, '0');
test('email, phone and forgotten password', async () => {
  const d = new Person(), x = new Person(), ip = { 'cf-connecting-ip': '203.0.113.50' };
  d.raw = ((raw) => (n, b2, h) => raw.call(d, n, b2, { ...ip, ...h }))(Person.prototype.raw); x.raw = ((raw) => (n, b2, h) => raw.call(x, n, b2, { ...ip, ...h }))(Person.prototype.raw);
  await d.no(400, 'signup', { username: 'ddd', name: 'd', password: 'password-1', email: 'bad' });
  await d.no(400, 'signup', { username: 'ddd', name: 'd', password: 'password-1', phone: '12' });
  await d.do('signup', { username: 'ddd', name: 'd', password: 'password-1', email: ' D@Mail.com ', phone: '٠٥٠ ١٢٣ ٤٥٦٧' });
  const id = (await d.do('me')).id; let acc = await d.do('account');
  assert.deepEqual([acc.email, acc.confirmed, acc.phone], ['d@mail.com', 0, '0501234567']);
  for (const seen of [await b.do('profile', { id }), await b.do('people', { q: 'ddd' }), await d.do('me')]) assert.ok(!/mail\.com|0501234567/.test(JSON.stringify(seen)));
  // An address nobody confirmed cannot reset anything, and the answer gives nothing away.
  const c1 = await mailTo('d@mail.com', 1), sent = mails.length;
  assert.deepEqual(await x.do('forgot', { login: 'ddd' }), await x.do('forgot', { login: 'no-such-user' })); assert.equal(mails.length, sent);
  await d.no(400, 'confirmEmail', { code: wrongOf(c1) }); await d.do('confirmEmail', { code: c1 }); assert.equal((await d.do('account')).confirmed, 1);
  await b.do('contact', { email: 'd@mail.com', phone: '', password: 'password-1' }); await b.no(409, 'confirmEmail', { code: await mailTo('d@mail.com', 2) });
  // Saving the same unconfirmed address again must send a code too, not only say that it was saved.
  assert.equal((await b.do('contact', { email: 'd@mail.com', phone: '', password: 'password-1' })).mail, 'sent'); await mailTo('d@mail.com', 3);
  await b.do('contact', { email: '', phone: '', password: 'password-1' }); await b.no(403, 'contact', { email: 'z@z.com', password: 'nope' });
  await x.do('forgot', { login: 'D@mail.com' }); const c2 = await mailTo('d@mail.com', 4);
  await x.no(400, 'reset', { login: 'ddd', code: wrongOf(c2), password: 'password-9' }); await x.no(400, 'reset', { login: 'bbb', code: c2, password: 'password-9' }); await x.no(400, 'reset', { login: 'ddd', code: c2, password: 'short' });
  await x.do('reset', { login: 'ddd', code: c2.slice(0, 3) + ' ' + c2.slice(3), password: 'password-9' }); assert.equal((await x.do('me')).id, id);
  await d.no(401, 'me'); await d.no(400, 'reset', { login: 'ddd', code: c2, password: 'password-8' }); await d.do('login', { username: 'ddd', password: 'password-9' });
  // Five wrong tries end a code.
  await x.do('forgot', { login: 'ddd' }); const c3 = await mailTo('d@mail.com', 4);
  for (let i = 0; i < 5; i++) await x.no(400, 'reset', { login: 'ddd', code: wrongOf(c3), password: 'password-7' });
  await x.no(400, 'reset', { login: 'ddd', code: c3, password: 'password-7' });
  // Changing the address needs confirming again, and tells the old one.
  await d.do('contact', { email: 'new@mail.com', phone: '', password: 'password-9' }); assert.equal((await d.do('account')).confirmed, 0);
  await mailTo('d@mail.com', 5); assert.ok(mails.every((m) => m.key === 'k' && m.sender.email === 'from@x.com'));
});

test('sign in with a phone number or email', async () => {
  const p = new Person(), q = new Person(), x = new Person();
  await p.do('signup', { username: 'ppp', name: 'p', password: 'password-1', phone: '+966 57 111 2222', email: 'p@mail.com' });
  assert.equal((await p.do('account')).phone, '0571112222'); const id = (await p.do('me')).id;
  for (const username of ['0571112222', '٠٥٧١١١٢٢٢٢', '+966571112222', '00966 57 111 2222', '571112222']) { await x.do('login', { username, password: 'password-1' }); assert.equal((await x.do('me')).id, id); await x.do('logout'); }
  await x.no(401, 'login', { username: '0571112222', password: 'wrong-pass' }); await x.no(401, 'login', { username: '0579999999', password: 'password-1' });
  await x.no(401, 'login', { username: 'p@mail.com', password: 'password-1' }); // not confirmed yet
  await p.do('confirmEmail', { code: await mailTo('p@mail.com', 1) }); await x.do('login', { username: 'P@mail.com', password: 'password-1' });
  // One number, one account, and nobody takes a number as a username.
  await q.no(409, 'signup', { username: 'qqq', name: 'q', password: 'password-1', phone: '0571112222' }); await q.no(400, 'signup', { username: '0573334444', name: 'q', password: 'password-1' });
  await q.do('signup', { username: 'qqq', name: 'q', password: 'password-1', phone: '01012345678' }); await q.no(409, 'contact', { email: '', phone: '00966571112222', password: 'password-1' });
  await x.do('login', { username: '+201012345678', password: 'password-1' }); assert.equal((await x.do('me')).name, 'q');
  await p.do('contact', { email: 'p@mail.com', phone: '0571112222', password: 'password-1' }); assert.equal((await p.do('account')).confirmed, 1);
  // Forgetting the password by number sends the code to the confirmed email only.
  await x.do('forgot', { login: '0571112222' }); await x.do('reset', { login: '0571112222', code: await mailTo('p@mail.com', 2), password: 'password-2' }); assert.equal((await x.do('me')).id, id);
});

test('a new account opens only after its email is confirmed', async () => {
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'noor-')), at = 'http://127.0.0.1:3979/', env = { ...process.env, PORT: 3979, APP_POSTS: '0', DATA_DIR: dir2, BREVO_API_KEY: 'k', MAIL_FROM: 'from@x.com', MAIL_API: 'http://127.0.0.1:3978/' };
  const start = async (extra) => { const s = spawn(process.execPath, ['server.js'], { cwd: import.meta.dirname, env: { ...env, ...extra }, stdio: ['ignore', 'ignore', 'inherit'] }); for (let i = 0; i < 50; i++) { try { await fetch(at + 'health'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } } return s; };
  const stop = (s) => new Promise((r) => { s.on('exit', r); s.kill(); }), who = () => Object.assign(new Person(), { base: at });
  let s = await start({ REQUIRE_EMAIL: '0' });
  try {
    const old = who(), n = who(); await old.do('signup', { username: 'old', name: 'old', password: 'password-1' }); await stop(s); s = await start({});
    await old.do('feed'); assert.equal((await old.do('me')).mail, 'add'); // accounts from before keep working
    await n.no(400, 'signup', { username: 'new', name: 'new', password: 'password-1' });
    assert.equal((await n.do('signup', { username: 'new', name: 'new', password: 'password-1', email: 'typo@mail.com' })).mail, 'sent');
    assert.equal((await n.do('me')).mail, 'must'); await n.no(403, 'feed'); await n.no(403, 'createPost', { text: 'x', audience: 'public' }); assert.equal((await n.raw('upload', PNG)).status, 403);
    assert.equal((await fetch(at + 'api/events', { headers: { cookie: n.cookie } })).status, 403);
    assert.equal((await old.do('people', { q: 'new' })).length, 0);
    await n.no(400, 'contact', { email: '', password: 'password-1' }); await n.do('contact', { email: 'right@mail.com', phone: '', password: 'password-1' });
    await n.do('confirmEmail', { code: await mailTo('right@mail.com', 1) }); await n.do('feed'); assert.equal((await n.do('me')).mail, ''); assert.equal((await old.do('people', { q: 'new' })).length, 1);
  } finally { await stop(s); fs.rmSync(dir2, { recursive: true, force: true }); }
});

test('photos and voice in chat, reactions and replies', async () => {
  const p = await join('mm1'), q = await join('mm2'), z = await join('mm3'); await befriend(p, q);
  const up = async (who, b) => (await who.raw('upload', b)).data.id, get = async (who, id) => (await fetch(base + 'media/' + id, { headers: { cookie: who.cookie } }));
  const WEBM = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(40)]);
  const pic = await up(p, PNG), voice = await up(p, WEBM);
  await p.no(400, 'send', { user: q.id, type: 'voice', media: pic, secs: 3 }); await p.no(400, 'send', { user: q.id, type: 'image' }); await p.no(400, 'send', { user: q.id, text: ' ' });
  await p.do('send', { user: q.id, type: 'image', media: pic }); await p.do('send', { user: q.id, type: 'voice', media: voice, secs: 7 });
  await p.no(400, 'send', { user: q.id, type: 'image', media: pic }); await z.no(403, 'send', { user: q.id, type: 'image', media: await up(z, PNG) });
  const m = (await q.do('chat', { user: p.id })).messages; assert.deepEqual(m.map((x) => [x.type, x.secs, x.media]), [['image', 0, pic], ['voice', 7, voice]]);
  assert.equal((await q.do('chats'))[0].type, 'voice');
  for (const id of [pic, voice]) { assert.equal((await get(p, id)).status, 200); assert.equal((await get(q, id)).status, 200); assert.equal((await get(z, id)).status, 404); }
  assert.equal((await get(q, voice)).headers.get('content-type'), 'audio/webm');
  // Reactions
  const post = await p.do('createPost', { text: 'hi', audience: 'public' });
  assert.equal((await q.do('like', { id: post.id })).liked, 'light'); let r = await q.do('like', { id: post.id, kind: 'laugh' }); assert.deepEqual([r.liked, r.likes, r.kinds], ['laugh', 1, 'laugh']);
  r = await z.do('like', { id: post.id, kind: 'love' }); assert.equal(r.likes, 2); assert.equal((await p.do('reactions', { id: post.id })).length, 2);
  r = await q.do('like', { id: post.id }); assert.deepEqual([r.liked, r.likes], [null, 1]); await q.no(400, 'like', { id: post.id, kind: 'angry' });
  // Replies
  await q.do('comment', { post: post.id, text: 'c1' }); const c1 = (await p.do('comments', { post: post.id }))[0];
  await z.do('comment', { post: post.id, text: 'r1', parent: c1.id }); const r1 = (await p.do('comments', { post: post.id }))[1]; assert.equal(r1.parent, c1.id);
  await p.do('comment', { post: post.id, text: 'r2', parent: r1.id }); assert.equal((await p.do('comments', { post: post.id }))[2].parent, c1.id);
  assert.ok((await q.do('notes')).some((n) => n.kind === 'reply' && n.ref === post.id)); assert.ok((await z.do('notes')).some((n) => n.kind === 'reply'));
  const other = await p.do('createPost', { text: 'x', audience: 'public' }); await q.no(404, 'comment', { post: other.id, text: 'no', parent: c1.id });
  await q.do('deleteComment', { id: c1.id }); assert.equal((await p.do('comments', { post: post.id })).length, 0);
  // Files leave with the account of either person
  await q.do('deleteAccount', { password: 'password-1' }); assert.equal((await get(p, pic)).status, 404);
});

test('a reported message shows the admin that message only', async () => {
  const p = await join('rr1'), q = await join('rr2'), z = await join('rr3'); await befriend(p, q);
  const pic = (await p.raw('upload', PNG)).data.id, open = async () => (await fetch(base + 'media/' + pic, { headers: { cookie: boss.cookie } })).status;
  await p.do('send', { user: q.id, text: 'keep this private' }); await p.do('send', { user: q.id, type: 'image', media: pic, text: 'bad one' });
  const [first, bad] = (await q.do('chat', { user: p.id })).messages; assert.equal(await open(), 404);
  await z.no(404, 'report', { kind: 'message', ref: bad.id }); await p.no(404, 'report', { kind: 'message', ref: bad.id }); await q.do('report', { kind: 'message', ref: bad.id, reason: 'why' });
  const list = await boss.do('reports'), r = list.find((x) => x.kind === 'message'); assert.deepEqual([r.target.name, r.target.text, r.target.media], ['rr1', 'bad one', pic]); assert.ok(!JSON.stringify(list).includes('keep this private')); assert.equal(await open(), 200);
  await z.no(403, 'resolve', { id: r.id, remove: true }); await boss.do('resolve', { id: r.id, remove: true }); assert.equal(await open(), 404); assert.deepEqual((await q.do('chat', { user: p.id })).messages.map((m) => m.id), [first.id]);
  await q.do('report', { kind: 'message', ref: first.id }); await boss.do('resolve', { id: (await boss.do('reports')).find((x) => x.kind === 'message').id, stop: true }); await p.no(401, 'me');
});

test('taking back a message, and a stopped account coming back', async () => {
  const p = await join('dd1'), q = await join('dd2'); await befriend(p, q); const get = async (who, id) => (await fetch(base + 'media/' + id, { headers: { cookie: who.cookie } })).status;
  const pic = (await p.raw('upload', PNG)).data.id, pic2 = (await p.raw('upload', PNG)).data.id;
  await p.do('send', { user: q.id, text: 'one' }); await p.do('send', { user: q.id, type: 'image', media: pic }); await p.do('send', { user: q.id, type: 'image', media: pic2 });
  const [m1, m2, m3] = (await p.do('chat', { user: q.id })).messages; await q.no(404, 'deleteMessage', { id: m2.id });
  await p.do('deleteMessage', { id: m2.id }); assert.equal(await get(q, pic), 404); assert.equal((await q.do('me')).chats, 1);
  await q.do('report', { kind: 'message', ref: m3.id }); assert.ok((await boss.do('notes')).some((n) => n.kind === 'report' && n.actor === q.id));
  await p.do('deleteMessage', { id: m3.id }); assert.deepEqual((await q.do('chat', { user: p.id })).messages.map((m) => m.id), [m1.id]); assert.equal((await q.do('chats'))[0].text, 'one');
  assert.deepEqual([await get(p, pic2), await get(q, pic2), await get(boss, pic2)], [404, 404, 200]); // the evidence waits for the admin
  const r = (await boss.do('reports')).find((x) => x.kind === 'message' && x.ref === m3.id); assert.ok(r.target); await boss.do('resolve', { id: r.id }); assert.equal(await get(boss, pic2), 404);
  await q.do('report', { kind: 'user', ref: p.id }); await boss.do('resolve', { id: (await boss.do('reports')).find((x) => x.kind === 'user' && x.ref === p.id).id, remove: true }); await p.no(401, 'me');
  await q.no(403, 'stopped'); await q.no(403, 'restore', { user: p.id }); assert.ok((await boss.do('stopped')).some((u) => u.id === p.id)); await boss.do('restore', { user: p.id });
  await p.do('login', { username: 'dd1', password: 'password-1' }); assert.equal((await p.do('me')).id, p.id);
});

test('group chats', async () => {
  const p = await join('gg1'), q = await join('gg2'), z = await join('gg3'), out = await join('gg4'); await befriend(p, q); await befriend(p, z); const get = async (who, id) => (await fetch(base + 'media/' + id, { headers: { cookie: who.cookie } })).status;
  await p.no(403, 'createRoom', { name: 'g', users: [q.id, out.id] }); await p.no(400, 'createRoom', { name: 'g', users: [] }); const { id } = await p.do('createRoom', { name: 'g', users: [q.id] });
  await p.do('roomSend', { room: id, text: 'before z' }); await p.do('roomAdd', { id, users: [z.id] }); await q.no(403, 'roomAdd', { id, users: [z.id] });
  assert.equal((await q.do('rooms'))[0].unread, 1); assert.equal((await q.do('me')).chats, 1); assert.equal((await z.do('rooms'))[0].unread, 0);
  for (const [n, x] of [['room', { id }], ['roomSend', { room: id, text: 'x' }], ['roomAdd', { id, users: [] }], ['roomName', { id, name: 'x' }], ['roomRemove', { id }]]) await out.no(404, n, x);
  const pic = (await q.raw('upload', PNG)).data.id; await q.do('roomSend', { room: id, type: 'image', media: pic }); assert.deepEqual([await get(p, pic), await get(z, pic), await get(out, pic), await get(boss, pic)], [200, 200, 404, 404]);
  let r = await z.do('room', { id }); assert.deepEqual([r.people.length, r.messages.length, r.mine], [3, 2, false]); assert.equal((await z.do('me')).chats, 0);
  // Reports, taking back, blocking
  const m = r.messages[1]; await q.no(404, 'report', { kind: 'room', ref: m.id }); await out.no(404, 'report', { kind: 'room', ref: m.id }); await z.do('report', { kind: 'room', ref: m.id }); assert.equal(await get(boss, pic), 200);
  await z.no(404, 'deleteRoomMessage', { id: m.id }); await q.do('deleteRoomMessage', { id: m.id }); assert.equal((await z.do('room', { id })).messages.length, 1); assert.equal(await get(z, pic), 404);
  const rep = (await boss.do('reports')).find((x) => x.kind === 'room'); assert.equal(rep.target.name, 'gg2'); await boss.do('resolve', { id: rep.id }); assert.equal(await get(boss, pic), 404);
  await z.do('block', { user: p.id, on: true }); assert.equal((await z.do('room', { id })).messages.length, 0); await z.do('block', { user: p.id, on: false });
  // The owner leaves with the account, and the group goes on
  await q.no(403, 'roomRemove', { id, user: z.id }); await p.do('deleteAccount', { password: 'password-1' }); r = await q.do('room', { id }); assert.deepEqual([r.mine, r.people.length], [true, 2]);
  await q.do('roomRemove', { id, user: z.id }); await z.no(404, 'room', { id }); await q.do('roomRemove', { id }); assert.equal((await q.do('rooms')).length, 0);
});

test('polls, question of the day and birthdays', async () => {
  const p = await join('pp1'), q = await join('pp2'), z = await join('pp3'); await befriend(p, q);
  await p.no(400, 'createPost', { text: 'q', poll: ['one'] }); await p.no(400, 'createPost', { text: '', poll: ['a', 'b'] }); const x = await p.do('createPost', { text: 'when?', audience: 'friends', poll: ['Thu', ' Fri ', ''] });
  assert.deepEqual(x.options.map((o) => [o.text, o.votes]), [['Thu', 0], ['Fri', 0]]); await z.no(404, 'vote', { post: x.id, option: x.options[0].id });
  await q.do('vote', { post: x.id, option: x.options[0].id }); const v = await q.do('vote', { post: x.id, option: x.options[1].id }); assert.deepEqual([v.options.map((o) => o.votes), v.voted], [[0, 1], x.options[1].id]);
  const other = await p.do('createPost', { text: 'o', poll: ['a', 'b'], audience: 'public' }); await q.no(404, 'vote', { post: other.id, option: x.options[0].id });
  let t = await q.do('today'); assert.deepEqual([t.answered, t.answers, t.birthdays.length], [false, 0, 0]);
  const ans = await p.do('createPost', { text: 'koshary', audience: 'friends', question: true }); assert.equal(ans.ask, t.question); await p.no(400, 'createPost', { text: 'again', question: true });
  assert.equal((await q.do('answers')).posts.length, 1); assert.equal((await z.do('today')).answers, 0);
  const now = new Date(Date.now() + 3 * 3600000).toISOString().slice(5, 10); await p.no(400, 'setBirth', { birth: '02-31' }); await p.no(400, 'setBirth', { birth: 'x' }); await p.do('setBirth', { birth: now });
  t = await q.do('today'); assert.deepEqual([t.birthdays[0].id, !!t.birthdays[0].wished], [p.id, false]); await q.do('send', { user: p.id, text: 'happy 🎂' }); assert.ok((await q.do('today')).birthdays[0].wished);
  assert.equal((await z.do('today')).birthdays.length, 0); assert.equal((await z.do('profile', { id: p.id })).birth, ''); assert.equal((await q.do('profile', { id: p.id })).birth, now);
});

test("the app's own account posts, and is never a person", async () => {
  const { DatabaseSync } = await import('node:sqlite'), { SCHEMA, migrate, createCore } = await import('./core.js'), s = new DatabaseSync(':memory:'); s.exec('PRAGMA foreign_keys=ON;' + SCHEMA);
  const d = { all: (q, ...x) => s.prepare(q).all(...x), get: (q, ...x) => s.prepare(q).get(...x), run: (q, ...x) => s.prepare(q).run(...x) }; migrate(d); let t = Date.UTC(2027, 2, 5, 5, 30);
  const core = createCore(d, { now: () => t, daily: true }), one = core.createUser({ name: 'one', username: 'one', admin: 1 }), count = () => d.get('SELECT COUNT(*) n FROM posts').n; assert.throws(() => core.createUser({ name: 'x', username: 'noor-light' }));
  core.cleanup(); assert.equal(count(), 6); core.cleanup(); assert.equal(count(), 6); const feed = core.call('feed', one, {}); assert.equal(feed.length, 6); assert.ok(feed[0].text.includes('مش شخص')); assert.ok(feed.some((p) => p.options)); const host = feed[0].user;
  t += 5 * 3600000; core.cleanup(); core.cleanup(); assert.equal(count(), 7); t += 86400000 * 3; core.cleanup(); assert.equal(count(), 8);
  assert.equal(core.call('people', one, {}).length, 0); assert.throws(() => core.call('befriend', one, { user: host, act: 'add' })); assert.deepEqual([core.call('stats', one).users, core.call('stats', one).posts.week], [1, 0]);
  core.call('like', one, { id: feed[0].id }); core.call('comment', one, { post: feed[0].id, text: 'hi' }); assert.equal(d.get('SELECT COUNT(*) n FROM notes').n, 0);
  core.call('report', one, { kind: 'user', ref: host }); core.call('resolve', one, { id: core.call('reports', one)[0].id, remove: true }); t += 86400000; core.cleanup(); assert.equal(count(), 8); assert.equal(core.call('feed', one, {}).length, 0);
});

test('the notification key survives copying on a phone', async () => {
  const { readKey } = await import('./push.js'), c = await import('node:crypto'), pem = c.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
  const good = JSON.stringify({ type: 'service_account', project_id: 'noor-light', private_key_id: 'ab12', private_key: pem, client_email: 'firebase-adminsdk-x1@noor-light.iam.gserviceaccount.com', client_id: '1' }, null, 2), same = c.createPrivateKey(pem).export({ type: 'pkcs8', format: 'pem' });
  for (const x of [good, good.slice(1, -1), good.replace(/\\n/g, '\n'), JSON.stringify(good), Buffer.from(good).toString('base64'), good.replace(/\n/g, ' ')]) { const k = readKey(x); assert.deepEqual([k.project_id, k.client_email, k.secret.export({ type: 'pkcs8', format: 'pem' })], ['noor-light', 'firebase-adminsdk-x1@noor-light.iam.gserviceaccount.com', same]); }
  for (const [x, say] of [['{"project_info":{}}', /google-services/], [good.slice(0, 900), /ناقص/], ['noor-light-firebase.json', /قصير/], [good.replace(/(MII.{40}).{30}/, '$1'), /حروف/]]) assert.throws(() => readKey(x), (e) => say.test(e.message) && !e.message.includes('MII'));
});

test('taking back a friend request', async () => {
  const a = await join('tb1'), b = await join('tb2'); await a.do('befriend', { user: b.id, act: 'add' });
  assert.deepEqual((await a.do('sentRequests')).map((u) => u.id), [b.id]); assert.equal((await b.do('sentRequests')).length, 0); assert.equal((await b.do('requests')).length, 1);
  assert.deepEqual([(await b.do('me')).asks, (await a.do('me')).asks, (await b.do('notes'))[0].waiting], [1, 0, 1]);
  await a.do('befriend', { user: b.id, act: 'remove' });
  assert.equal((await a.do('sentRequests')).length, 0); assert.equal((await b.do('requests')).length, 0); assert.ok(!(await b.do('notes')).some((n) => n.kind === 'friendAsk'));
});

test('videos play inside the app, from YouTube only', async () => {
  assert.match((await fetch(base)).headers.get('content-security-policy'), /frame-src https:\/\/www\.youtube-nocookie\.com;/);
  const s = readFileSync('public/more.js', 'utf8'), ids = [...s.matchAll(/'(UC[^']+)'/g)].map((m) => m[1]); assert.ok(ids.length > 5); for (const i of ids) assert.match(i, /^UC[\w-]{22}$/); assert.ok(!s.includes('shorouknews'));
  const { DUAS, LISTEN } = await import('./public/faith.js'); for (const [, , id] of Object.values(LISTEN).flat()) assert.match(id, /^(UC[\w-]{22}|PL[\w-]{32}|[\w-]{11})$/); for (const [, l] of DUAS) for (const d of l) assert.ok(d.length === 3 && d.every(Boolean));
  const { FILMS } = await import('./public/stories.js'); assert.equal(FILMS.length, 20);
});

test('searching for videos', async () => {
  const p = await join('vv1'), key = 'AIza' + 'k'.repeat(35), password = 'password-1'; assert.equal((await p.do('videos', { q: 'adel' })).state, 'off'); await p.no(403, 'videoKey', { key, password }); await boss.no(400, 'videoKey', { key: 'x', password }); await boss.no(400, 'videoKey', { key: 'AIza' + 'z'.repeat(35), password }); await boss.do('videoKey', { key, password });
  tubeAsked.length = 0; const r = await p.do('videos', { q: 'عادل إمام' }); assert.deepEqual(r.list, [{ id: 'abcdefghijk', title: 'A & <b>B', channel: 'C', at: Date.UTC(2026, 0, 1) }]);
  await boss.do('videos', { q: ' عادل  امام ' }); assert.equal(tubeAsked.length, 1); assert.ok(tubeAsked[0].includes('safeSearch=strict') && tubeAsked[0].includes('videoEmbeddable=true') && !tubeAsked[0].includes('AIza'));
  assert.equal((await p.do('videos', { q: 'quota' })).state, 'full'); await p.no(400, 'videos', { q: 'a' }); assert.ok(!JSON.stringify(await boss.do('stats')).includes('AIza'));
});

test('removing a message from my own view', async () => {
  const p = await join('hh1'), q = await join('hh2'), z = await join('hh3'); await befriend(p, q); await p.do('send', { user: q.id, text: 'one' }); await p.do('send', { user: q.id, text: 'two' });
  const [m1, m2] = (await q.do('chat', { user: p.id })).messages; await z.no(404, 'hideMessage', { id: m2.id }); await q.do('hideMessage', { id: m2.id }); await q.do('hideMessage', { id: m2.id });
  assert.deepEqual((await q.do('chat', { user: p.id })).messages.map((m) => m.text), ['one']); assert.equal((await q.do('chats'))[0].text, 'one'); assert.equal((await p.do('chat', { user: q.id })).messages.length, 2);
  await q.do('hideMessage', { id: m1.id }); assert.equal((await q.do('chats')).length, 0); await p.do('deleteMessage', { id: m2.id }); await p.do('send', { user: q.id, text: 'three' }); assert.deepEqual((await q.do('chat', { user: p.id })).messages.map((m) => m.text), ['three']);
  const r = await p.do('createRoom', { name: 'g', users: [q.id] }); await p.do('roomSend', { room: r.id, text: 'hi' }); const g = (await q.do('room', { id: r.id })).messages[0]; await z.no(404, 'hideRoomMessage', { id: g.id }); await q.do('hideRoomMessage', { id: g.id });
  assert.equal((await q.do('room', { id: r.id })).messages.length, 0); assert.equal((await p.do('room', { id: r.id })).messages.length, 1);
});

test('a message from the admin', async () => {
  const p = await join('an1'); await p.no(403, 'setNotice', { text: 'x' }); assert.equal((await p.do('today')).notice, null); await boss.do('setNotice', { text: ' hello all ' }); assert.equal((await p.do('today')).notice.text, 'hello all');
  await p.no(403, 'setNotice', { text: '' }); await boss.no(400, 'setNotice', { text: 'x'.repeat(501) }); await boss.do('setNotice', { text: '' }); assert.equal((await p.do('today')).notice, null);
});

test('group calls', async () => {
  const p = await join('gc1'), q = await join('gc2'), z = await join('gc3'), o = await join('gc4'); for (const x of [q, z]) await befriend(p, x); const r = (await p.do('createRoom', { name: 'fam', users: [q.id, z.id] })).id;
  await o.no(404, 'partyJoin', { room: r, sess: 's' }); const first = await p.do('partyJoin', { room: r, sess: 'sp' }); assert.deepEqual(first.people, []); assert.deepEqual((await q.do('room', { id: r })).party.people, ['gc1']);
  await q.no(404, 'partySignal', { room: r, sess: 'x', user: p.id, to: 'sp', t: 'ice', candidate: 'c' }); const j = await q.do('partyJoin', { room: r, sess: 'sq' }); assert.deepEqual([j.id, j.people.map((x) => [x.id, x.sess])], [first.id, [[p.id, 'sp']]]);
  await q.do('partySignal', { room: r, sess: 'sq', user: p.id, to: 'sp', t: 'offer', sdp: 'v=0' }); await q.no(404, 'partySignal', { room: r, sess: 'sq', user: z.id, to: 'sz', t: 'offer', sdp: 'v=0' }); await q.no(404, 'partyPing', { room: r, sess: 'other' }); assert.equal((await q.do('partyPing', { room: r, sess: 'sq' })).people.length, 1);
  await z.do('block', { user: q.id, on: true }); await z.no(403, 'partyJoin', { room: r, sess: 'sz' }); await p.do('partyLeave', { room: r, sess: 'sp' }); assert.deepEqual((await p.do('room', { id: r })).party.people, ['gc2']); await q.do('roomRemove', { id: r, user: q.id }); assert.equal((await p.do('room', { id: r })).party, null);
  const ms = (await p.do('room', { id: r })).messages; assert.equal(ms.filter((m) => m.text.startsWith('📞')).length, 1);
});

test('replies, reactions and shared posts in chat', async () => {
  const p = await join('sc1'), q = await join('sc2'), z = await join('sc3'); await befriend(p, q); await befriend(q, z); await p.do('send', { user: q.id, text: 'one' }); await z.do('send', { user: q.id, text: 'secret' });
  const [m] = (await q.do('chat', { user: p.id })).messages, [s] = (await q.do('chat', { user: z.id })).messages; await q.do('send', { user: p.id, text: 'two', re: m.id }); await p.do('send', { user: q.id, text: 'three', re: s.id });
  let c = (await p.do('chat', { user: q.id })).messages; assert.deepEqual([c[1].re.text, c[1].re.name, c[2].re], ['one', '', null]); await q.do('markMessage', { id: m.id, kind: 'love' }); await z.no(404, 'markMessage', { id: m.id, kind: 'love' }); await q.no(400, 'markMessage', { id: m.id, kind: 'x' });
  c = (await p.do('chat', { user: q.id })).messages; assert.deepEqual(c[0].marks, [{ kind: 'love', n: 1, mine: 0 }]); await q.do('markMessage', { id: m.id, kind: 'love' }); await p.do('deleteMessage', { id: m.id }); c = (await p.do('chat', { user: q.id })).messages; assert.equal(c[0].re, null);
  const mine = await p.do('createPost', { text: 'only my friends', audience: 'friends' }); await p.do('send', { user: q.id, type: 'post', post: mine.id }); await z.no(404, 'send', { user: q.id, type: 'post', post: mine.id }); assert.equal((await q.do('chat', { user: p.id })).messages.at(-1).post.text, 'only my friends');
  await q.do('send', { user: z.id, type: 'post', post: mine.id }); assert.equal((await z.do('chat', { user: q.id })).messages.at(-1).post, null); // z is not p's friend
  const r = (await q.do('createRoom', { name: 'g', users: [p.id, z.id] })).id; await p.do('roomSend', { room: r, text: 'hi' }); const g = (await z.do('room', { id: r })).messages[0]; await z.do('roomSend', { room: r, text: 'yo', re: g.id }); await z.do('markRoomMessage', { id: g.id, kind: 'ok' });
  const l = (await q.do('room', { id: r })).messages; assert.deepEqual([l[1].re.name, l[0].marks[0].kind], ['sc1', 'ok']);
});

test('saving, editing, more photos and names in posts', async () => {
  const p = await join('sv1'), q = await join('sv2'), z = await join('sv3'); await befriend(p, q); const up = async () => (await p.raw('upload', PNG)).data.id;
  const x = await p.do('createPost', { text: 'hi @sv2 and @sv3 and mail a@sv2.com', media: await up(), shots: [await up(), await up()], audience: 'friends' }); assert.equal(x.shots.split(',').length, 2);
  assert.equal((await q.do('notes')).filter((n) => n.kind === 'mention').length, 1); assert.equal((await z.do('notes')).length, 0); await z.no(404, 'savePost', { id: x.id }); assert.equal((await q.do('savePost', { id: x.id })).saved, 1); assert.deepEqual((await q.do('saved')).map((i) => i.id), [x.id]);
  await q.no(403, 'editPost', { id: x.id, text: 'no' }); const e = await p.do('editPost', { id: x.id, text: 'new words @sv2' }); assert.ok(e.edited > 0 && e.text.startsWith('new')); assert.equal((await q.do('byName', { name: 'SV1' })).id, p.id); await q.no(404, 'byName', { name: 'nobody.here' });
  await q.do('comment', { post: x.id, text: 'look @sv1' }); assert.deepEqual((await p.do('notes')).map((n) => n.kind).filter((k) => k !== 'friendOk' && k !== 'friendAsk'), ['comment']);
  await p.do('deletePost', { id: x.id }); assert.equal((await q.do('saved')).length, 0);
});

test('who is here, and hiding it', async () => {
  const p = await join('on1'), q = await join('on2'), z = await join('on3'); await befriend(p, q); await p.do('presence', { here: true }); assert.deepEqual((await q.do('presence', { here: true })).on, [p.id]); assert.deepEqual((await z.do('presence', { here: true })).on, []); assert.equal((await q.do('chat', { user: p.id })).here, true);
  await p.do('setQuiet', { on: true }); assert.deepEqual((await q.do('presence', { here: true })).on, []); assert.deepEqual((await p.do('presence', { here: true })).on, []); await p.do('setQuiet', { on: false }); await p.do('presence', { here: false }); assert.deepEqual((await q.do('presence', { here: true })).on, []); await z.do('typing', { user: p.id }); await z.no(404, 'typing', { room: 99999 });
});

test('games', async () => {
  const p = await join('gm1'), q = await join('gm2'), z = await join('gm3'); await befriend(p, q); await z.no(403, 'newGame', { user: p.id }); const g = await p.do('newGame', { user: q.id }); assert.equal((await q.do('newGame', { user: p.id })).id, g.id); await z.no(404, 'game', { id: g.id }); await q.no(400, 'play', { id: g.id, cell: 0 });
  for (const [w, c] of [[p, 0], [q, 3], [p, 1], [q, 4]]) await w.do('play', { id: g.id, cell: c }); await p.no(400, 'play', { id: g.id, cell: 4 }); const end = await p.do('play', { id: g.id, cell: 2 }); assert.deepEqual([end.over, end.won], [true, true]); await q.no(400, 'play', { id: g.id, cell: 8 }); assert.equal((await q.do('games')).board[0].wins, 1);
  let right = 0; for (let n = 0; n < 5; n++) { const s = await p.do('quiz'); assert.equal(s.question.options.length, 4); assert.ok(!('right' in s.question)); const a = await p.do('answerQuiz', { n, choice: 0 }); right += a.ok; await p.no(n < 4 ? 409 : 400, 'answerQuiz', { n, choice: 1 }); } assert.equal((await p.do('quiz')).question, null); assert.equal((await q.do('games')).board.find((u) => u.id === p.id)?.score, right);
  const { QUIZ } = await import('./quiz.js'); for (const s of QUIZ) { assert.equal(s.length, 5); assert.equal(new Set(s.slice(1)).size, 4, s[0]); }
});

test('news and stories by subject', async () => {
  const p = await join('tt1'), z = await join('tt2'); await p.no(400, 'createPost', { text: 'x', topic: 'politics' }); const x = await p.do('createPost', { text: 'goal', topic: 'sport', audience: 'public' }), y = await p.do('createPost', { text: 'mine', topic: 'sport', audience: 'friends' });
  assert.deepEqual((await z.do('topic', { topic: 'sport' })).map((i) => i.id), [x.id]); assert.deepEqual((await p.do('topic', { topic: 'sport' })).map((i) => i.id), [y.id, x.id]); assert.equal((await z.do('topic', { topic: 'art' })).length, 0); await z.no(400, 'topic', { topic: '' });
});

test('events and the market', async () => {
  const p = await join('ee1'), q = await join('ee2'), z = await join('ee3'); await befriend(p, q); const at = Date.now() + 7200000;
  await p.no(400, 'createEvent', { title: 'm', place: 'x', at: Date.now() - 1000 }); const { id } = await p.do('createEvent', { title: 'match', place: 'riyadh', at });
  await z.no(404, 'event', { id }); assert.ok(!(await z.do('events')).some((e) => e.id === id)); await q.do('goEvent', { id, answer: 'yes' }); await q.no(400, 'goEvent', { id, answer: 'x' });
  const e = await p.do('event', { id }); assert.deepEqual([e.coming, e.people.length, e.mine], [2, 2, true]); assert.equal((await q.do('today')).events[0].id, id); await q.no(403, 'deleteEvent', { id }); await p.do('deleteEvent', { id }); await q.no(404, 'event', { id });
  const pic = (await p.raw('upload', PNG)).data.id; for (const price of [-1, 1.5, '5', null]) await p.no(400, 'createItem', { title: 't', city: 'c', price });
  const item = await p.do('createItem', { title: 'phone', city: 'riyadh', price: 500, media: pic }); assert.ok((await z.do('items', { q: 'RIYADH' })).some((i) => i.id === item.id)); await p.no(400, 'askSeller', { id: item.id });
  // A buyer who is not a friend can talk about the item only here, and a block ends it.
  await z.no(403, 'send', { user: p.id, text: 'hi' }); const r = await z.do('askSeller', { id: item.id }); assert.equal((await z.do('askSeller', { id: item.id })).id, r.id); await z.do('roomSend', { room: r.id, text: 'price?' }); assert.equal((await p.do('rooms'))[0].unread, 1);
  await q.no(404, 'room', { id: r.id }); await z.no(403, 'roomAdd', { id: r.id, users: [] }); await z.no(403, 'roomRemove', { id: r.id, user: p.id });
  await p.do('block', { user: z.id, on: true }); await z.no(403, 'roomSend', { room: r.id, text: 'again' }); await z.no(404, 'item', { id: item.id }); await p.do('block', { user: z.id, on: false });
  await z.no(403, 'soldItem', { id: item.id, sold: true }); await p.do('soldItem', { id: item.id, sold: true }); assert.ok(!(await z.do('items', {})).some((i) => i.id === item.id)); assert.ok((await p.do('items', { mine: true })).some((i) => i.id === item.id));
  await z.do('report', { kind: 'item', ref: item.id }); await boss.do('resolve', { id: (await boss.do('reports')).find((x) => x.kind === 'item').id, remove: true }); await p.no(404, 'item', { id: item.id }); assert.equal((await fetch(base + 'media/' + pic, { headers: { cookie: p.cookie } })).status, 404);
});

test('daily work: birthdays, reminders and old items', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { SCHEMA, migrate, createCore } = await import('./core.js'), s = new DatabaseSync(':memory:'); s.exec('PRAGMA foreign_keys=ON;' + SCHEMA);
  const d = { all: (q, ...x) => s.prepare(q).all(...x), get: (q, ...x) => s.prepare(q).get(...x), run: (q, ...x) => s.prepare(q).run(...x) }; migrate(d); let t = Date.UTC(2027, 2, 5, 12);
  const core = createCore(d, { now: () => t }), one = core.createUser({ name: 'one', username: 'one' }), two = core.createUser({ name: 'two', username: 'two' }); core.call('befriend', one, { user: two, act: 'add' }); core.call('befriend', two, { user: one, act: 'add' });
  core.call('setBirth', one, { birth: '03-05' }); core.call('createItem', one, { title: 'x', city: 'y', price: 1 }); const e = core.call('createEvent', one, { title: 'm', place: 'p', at: t + 7200000 }); core.call('goEvent', two, { id: e.id, answer: 'yes' });
  core.cleanup(); core.cleanup(); assert.deepEqual(core.call('notes', two, {}).map((n) => n.kind).filter((k) => ['birthday', 'soon'].includes(k)).sort(), ['birthday', 'soon']);
  t += 91 * 86400000; core.cleanup(); assert.equal(core.call('items', two, {}).length, 0); assert.equal(d.get('SELECT COUNT(*) n FROM events').n, 0);
});

test('numbers for the admin', async () => {
  const p = await join('ss1'); await p.no(403, 'stats'); const s0 = await boss.do('stats');
  await p.do('visit'); await p.do('visit'); await p.do('createPost', { text: 'x', audience: 'friends' }); const s = await boss.do('stats');
  assert.deepEqual([s.open.today - s0.open.today, s.open.month - s0.open.month, s.posts.today - s0.posts.today, s.days.length, s.days[13].n], [1, 1, 1, 14, s.open.today]);
  assert.ok(s.users > 5 && s.joined.today === s.users); assert.ok(!JSON.stringify(s).includes('ss1'));
});

test('notifications on the phone', async () => {
  const p = await join('nn1'), q = await join('nn2'); const wait = async (n) => { for (let i = 0; i < 60 && pushes.length < n; i++) await new Promise((r) => setTimeout(r, 25)); return pushes.splice(0); };
  const T = 'token-of-the-phone-of-q-1234567890'; await new Person().no(401, 'device', { token: T }); await q.no(400, 'device', { token: 'x' }); await q.do('device', { token: T });
  assert.equal((await p.do('pushTest')).state, 'phone'); assert.equal((await q.do('pushTest')).state, 'sent'); assert.equal((await wait(1))[0].data.kind, 'test');
  const good = JSON.stringify({ project_id: 'noor-light', client_email: 'y@noor-light.iam.gserviceaccount.com', private_key: keys.privateKey }), other = JSON.stringify({ project_id: 'noor-light', client_email: 'y@noor-light.iam.gserviceaccount.com', private_key: crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }).privateKey });
  await p.no(403, 'pushKey', { key: good, password: 'password-1' }); await boss.no(403, 'pushKey', { key: good, password: 'wrong-pass' }); await boss.no(400, 'pushKey', { key: '{"project_info":1}', password: 'password-1' }); await boss.no(400, 'pushKey', { key: other, password: 'password-1' }); await boss.do('pushKey', { key: good, password: 'password-1' });
  const st = await boss.do('stats'); assert.deepEqual([st.push.on, st.push.phones, st.push.error], [true, 1, '']);
  await p.do('befriend', { user: q.id, act: 'add' }); let got = await wait(1);
  assert.deepEqual([got.length, got[0].token, got[0].data.kind, got[0].data.name, got[0].data.ref, got[0].auth, got[0].url], [1, T, 'friendAsk', 'nn1', String(p.id), 'Bearer good', '/v1/projects/noor-light/messages:send']);
  await q.do('befriend', { user: p.id, act: 'add' }); await p.do('send', { user: q.id, text: 'a private secret' }); got = await wait(1);
  assert.equal(got[0].data.kind, 'message'); assert.ok(!JSON.stringify(got).includes('secret'));
  // A call to a closed app rings the phone, waits for it, and stops when the caller gives up.
  await p.do('signal', { user: q.id, id: 'call-1', t: 'offer', sdp: 'v=0 offer' }); await p.do('signal', { user: q.id, id: 'call-1', t: 'ice', candidate: 'cand-1' }); got = await wait(1); assert.equal(got[0].data.kind, 'call');
  const listen = async (who, ms = 250) => { const stop = new AbortController(), r = await fetch(base + 'api/events', { headers: { cookie: who.cookie }, signal: stop.signal }); let s = ''; setTimeout(() => stop.abort(), ms); try { for await (const c of r.body) s += Buffer.from(c); } catch {} return s; };
  let s = await listen(q); assert.ok(s.includes('v=0 offer') && s.indexOf('offer') < s.indexOf('cand-1'));
  await p.do('signal', { user: q.id, id: 'call-1', t: 'missed' }); got = await wait(2); assert.deepEqual(got.map((x) => x.data.kind).sort(), ['hangup', 'missed']); assert.ok(!(await listen(q)).includes('offer'));
  await p.do('signal', { user: q.id, id: 'call-2', t: 'offer', sdp: 'v=0' }); await wait(1); await q.do('signal', { user: p.id, id: 'call-2', t: 'answer', sdp: 'v=0' }); assert.ok(!(await listen(q)).includes('offer')); await wait(1);
  await q.no(409, 'signal', { user: p.id, id: 'call-3', t: 'offer', sdp: 'v=0' }); // p has no phone registered and no open screen
  // Signing out, or a phone without the app, ends it.
  await p.do('device', { token: 'gone-phone-1234567890-abcdef' }); await q.do('send', { user: p.id, text: 'x' }); await wait(1); await new Promise((r) => setTimeout(r, 100)); await q.do('send', { user: p.id, text: 'y' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(pushes.splice(0).length, 0);
  await q.do('logout'); await p.do('send', { user: q.id, text: 'z' }); await new Promise((r) => setTimeout(r, 150)); assert.equal(pushes.length, 0);
});

test('a database from an older version gains the new columns', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { SCHEMA, migrate } = await import('./core.js'), s = new DatabaseSync(':memory:'); s.exec(SCHEMA);
  const d = { get: (q, ...a) => s.prepare(q).get(...a), run: (q, ...a) => s.prepare(q).run(...a) };
  s.exec("INSERT INTO users(id,username,name,created) VALUES(1,'a','a',1); INSERT INTO posts(id,user,kind,audience,created) VALUES(1,1,'post','public',1); INSERT INTO likes(post,user) VALUES(1,1); INSERT INTO messages(a,b,text,created) VALUES(1,1,'hi',1)");
  migrate(d); migrate(d); assert.equal(d.get('SELECT kind FROM likes').kind, 'light'); assert.equal(d.get('SELECT type FROM messages').type, '');
});

test('login is limited', async () => {
  const x = new Person(); let last;
  for (let i = 0; i < 10; i++) last = (await x.raw('login', JSON.stringify({ username: 'bbb', password: 'guess' + i }))).status;
  assert.equal(last, 429);
  // Behind a host, one visitor's limit must not lock out everyone else.
  assert.equal((await x.raw('login', JSON.stringify({ username: 'bbb', password: 'guess' }), { 'cf-connecting-ip': '203.0.113.9' })).status, 401);
});

test('download page', async () => {
  assert.ok((await (await fetch(base + 'app')).text()).includes('noor-light.apk'));
  const r = await fetch(base + 'noor-light.apk'); assert.equal(r.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.equal(Buffer.from(await r.arrayBuffer()).toString('latin1', 0, 2), 'PK');
});

test('legal pages and backup', async () => {
  for (const f of ['privacy.html', 'terms.html']) { const t = await (await fetch(base + f)).text(); assert.ok(t.includes('&#60;b&#62;x') && t.includes('a@b.c') && !t.includes('{{')); }
  assert.ok(fs.readdirSync(path.join(dir, 'backup')).some((f) => /^noor-\d\.db$/.test(f)));
});
test('finding, pinning and correcting messages', async () => {
  const a = await join('find_a'), b = await join('find_b'), c = await join('find_c'); await befriend(a, b);
  for (let i = 0; i < 60; i++) await a.do('send', { user: b.id, text: i === 2 ? 'المفتاح 100% تحت الباب' : `كلام ${i}` });
  const got = await b.do('findMessages', { user: a.id, q: 'المفتاح' }); assert.equal(got.length, 1); assert.equal((await b.do('findMessages', { user: a.id, q: '0% ت' })).length, 1); assert.equal((await b.do('findMessages', { user: a.id, q: '%%' })).length, 0); assert.deepEqual(await c.do('findMessages', { user: a.id, q: 'المفتاح' }), []); const id = got[0].id;
  let page = await b.do('chat', { user: a.id }); assert.equal(page.messages.length, 50); assert.ok(page.older && !page.newer); assert.ok(!page.messages.some((m) => m.id === id)); const old = await b.do('chat', { user: a.id, before: page.messages[0].id }); assert.equal(old.messages.length, 10); assert.ok(!old.older); page = await b.do('chat', { user: a.id, at: id }); assert.ok(page.newer && page.messages.some((m) => m.id === id));
  await b.do('pinMessage', { id }); assert.equal((await a.do('chat', { user: b.id })).pin.id, id); await c.no(404, 'pinMessage', { id }); await b.no(404, 'editMessage', { id, text: 'x' });
  await a.do('editMessage', { id, text: 'المفتاح مع الحارس' }); const now = (await b.do('chat', { user: a.id, at: id })).messages.find((m) => m.id === id); assert.equal(now.text, 'المفتاح مع الحارس'); assert.ok(now.edited); await b.do('hideMessage', { id }); assert.equal((await b.do('chat', { user: a.id })).pin, null); assert.equal((await b.do('findMessages', { user: a.id, q: 'المفتاح' })).length, 0); assert.ok((await a.do('chat', { user: b.id })).pin);
  await a.do('deleteMessage', { id }); assert.equal((await a.do('chat', { user: b.id })).pin, null);
  await a.do('send', { user: b.id, text: 'كلام وحش' }); const bad = (await b.do('chat', { user: a.id })).messages.at(-1).id; await b.do('report', { kind: 'message', ref: bad }); await a.no(400, 'editMessage', { id: bad, text: 'كلام حلو' });
  const { id: room } = await a.do('createRoom', { name: 'ش', users: [b.id] }); await b.do('roomSend', { room, text: 'الميعاد الجمعة' }); const m = (await a.do('room', { id: room })).messages[0].id; await a.do('pinMessage', { id: m, room: true }); assert.equal((await b.do('room', { id: room })).pin.id, m); assert.equal((await a.do('findMessages', { room, q: 'الجمعة' })).length, 1); await c.no(404, 'findMessages', { room, q: 'الجمعة' }); await c.no(404, 'pinMessage', { id: m, room: true }); await a.no(404, 'editMessage', { id: m, room: true, text: 'x' }); await b.do('deleteRoomMessage', { id: m }); assert.equal((await a.do('room', { id: room })).pin, null);
});
test('points have a daily limit and only friends see the ranking', async () => {
  const a = await join('lev_a'), b = await join('lev_b'), c = await join('lev_c'); await befriend(a, b); const p0 = (await a.do('me')).points; assert.equal(p0, 5);
  for (let i = 0; i < 5; i++) await a.do('createPost', { text: 'x' + i, audience: 'public' }); assert.equal((await a.do('me')).points, p0 + 30);
  const post = (await a.do('profile', { id: a.id })).posts[0].id; await a.do('like', { id: post }); assert.equal((await a.do('me')).points, p0 + 30); await b.do('like', { id: post }); assert.equal((await a.do('me')).points, p0 + 31); await b.do('visit'); await b.do('visit'); assert.equal((await b.do('me')).points, 10);
  const r = await b.do('levels'); assert.deepEqual(r.board.map((u) => u.id), [a.id, b.id]); assert.equal(r.level.name, 'شرارة'); assert.ok(!(await c.do('levels')).board.some((u) => u.id === a.id)); const seen = await c.do('profile', { id: a.id }); assert.equal(seen.level.n, 1); assert.equal(seen.points, undefined);
});
test('page files are compressed and kept by the phone until a new version', async () => {
  const home = await (await fetch(base)).text(), src = /src="(v\/[0-9a-f]{12}\/app\.js)"/.exec(home)[1], r = await fetch(base + src, { headers: { 'accept-encoding': 'br' } }); assert.equal(r.headers.get('content-encoding'), 'br'); assert.match(r.headers.get('cache-control'), /immutable/); assert.match(await r.text(), /createLevelsUI/);
  const old = await fetch(base + src.replace(/[0-9a-f]{12}/, '0'.repeat(12))); assert.equal(old.headers.get('cache-control'), 'no-cache'); const again = await fetch(base + 'app.js', { headers: { 'if-none-match': r.headers.get('etag') } }); assert.equal(again.status, 304); assert.equal((await fetch(base + 'v/' + '0'.repeat(12) + '/../server.js')).status, 404);
});

// The books. Money is whole halalas, quantities are thousandths. Every document posts journal lines that add up to zero;
// nothing posted is ever edited or deleted: a mistake is undone by a second, opposite set of lines.
import { CHART } from './chart.js';
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, perms TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, type TEXT NOT NULL, parent TEXT, head INTEGER NOT NULL DEFAULT 0, money INTEGER NOT NULL DEFAULT 0, own INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS parties(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', vatno TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL, party INTEGER, value INTEGER NOT NULL DEFAULT 0, budget INTEGER NOT NULL DEFAULT 0, start TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'project');
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, low INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 0, worth INTEGER NOT NULL DEFAULT 0, code TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, no INTEGER NOT NULL, date TEXT NOT NULL, party INTEGER, project INTEGER, center INTEGER, emp INTEGER, net INTEGER NOT NULL DEFAULT 0, vat INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0, ref INTEGER, ext TEXT NOT NULL DEFAULT '', pay TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '{}', user INTEGER NOT NULL, at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0, key TEXT NOT NULL UNIQUE, UNIQUE(kind, no));
CREATE INDEX IF NOT EXISTS docs_date ON docs(date);
CREATE INDEX IF NOT EXISTS docs_ref ON docs(ref);
CREATE INDEX IF NOT EXISTS docs_party ON docs(party);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, date TEXT NOT NULL, acc TEXT NOT NULL, amt INTEGER NOT NULL, party INTEGER, project INTEGER, center INTEGER, emp INTEGER, note TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0, ref TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', dead INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS journal_doc ON journal(doc);
CREATE INDEX IF NOT EXISTS journal_acc ON journal(acc, date);
CREATE TABLE IF NOT EXISTS moves(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, item INTEGER NOT NULL, qty INTEGER NOT NULL, worth INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS moves_item ON moves(item);
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '', salary INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, gosi INTEGER NOT NULL DEFAULT 0, gosico INTEGER NOT NULL DEFAULT 0, start TEXT NOT NULL DEFAULT '', idno TEXT NOT NULL DEFAULT '', idend TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS days(emp INTEGER NOT NULL, date TEXT NOT NULL, state TEXT NOT NULL, project INTEGER, PRIMARY KEY(emp, date));
CREATE TABLE IF NOT EXISTS punches(id INTEGER PRIMARY KEY, emp INTEGER NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, date TEXT NOT NULL, lat REAL, lng REAL, acc INTEGER, photo TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY, name TEXT NOT NULL, date TEXT NOT NULL, cost INTEGER NOT NULL, scrap INTEGER NOT NULL DEFAULT 0, months INTEGER NOT NULL, dep INTEGER NOT NULL DEFAULT 0, first INTEGER NOT NULL DEFAULT 0, doc INTEGER NOT NULL DEFAULT 0, sold TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, data TEXT NOT NULL, user INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS files_doc ON files(doc);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user TEXT NOT NULL, what TEXT NOT NULL);
`;
export class Bad extends Error { constructor(m, code = 400) { super(m); this.code = code; } }
const bad = (m, c) => { throw new Bad(m, c); };
const TABLES = ['settings', 'users', 'accounts', 'parties', 'projects', 'items', 'docs', 'journal', 'moves', 'people', 'days', 'punches', 'assets', 'audit'];
const WITH = { ar: 'client', ret_in: 'client', ap: 'supplier', ret_out: 'supplier' }, BY_EMP = ['adv', 'wages'], CLOSED = ['stock', 'fa', 'fa_dep']; // kept in step with the store and the asset list, so no hand entries
const DUES = ['vat_due', 'gosi', 'accrued', 'loans'], sum = (l, k) => l.reduce((n, x) => n + x[k], 0);
const monthEnd = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10), monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

// What the owner can open to an accountant. An empty list in the users table means everything.
export const PERMS = ['sale', 'buy', 'cost', 'stock', 'hr', 'job', 'book', 'view', 'undo'];
const KIND_AR = { quote: 'عرض سعر', invoice: 'فاتورة مبيعات', credit: 'إشعار دائن', receipt: 'تحصيل', bill: 'فاتورة مشتريات', return: 'مرتجع', payment: 'دفعة لمورد', expense: 'مصروف', entry: 'قيد يومية', move: 'تحويل', payroll: 'مرتب', advance: 'سلفة' };
const KIND_OF = { quote: 'sale', invoice: 'sale', credit: 'sale', receipt: 'sale', bill: 'buy', return: 'buy', payment: 'buy', expense: 'cost', move: 'cost', other: 'cost', dues: 'cost', use: 'stock', count: 'stock', advance: 'hr', payroll: 'hr', eos: 'hr', wage: 'hr', entry: 'book', vat: 'book', close: 'book', depreciate: 'book', asset: 'book', sell: 'book', debt: 'book', owner: 'book' };
// Every action needs one of these; '*' does its own check, and an action missing here is refused.
export const NEEDS = { quote: 'sale', invoice: 'sale', credit: 'sale', receipt: 'sale', bill: 'buy', return: 'buy', payment: 'buy', release: '*', expense: 'cost', move: 'cost', other: 'cost', dues: 'cost', debt: 'book', use: 'stock', count: 'stock', item: 'stock', card: 'stock', advance: 'hr', payroll: 'hr', eos: 'hr', wage: 'hr', person: 'hr', attend: 'hr', day: 'hr', month: 'hr', empToken: 'hr', empUntoken: 'hr', punches: 'hr', punchPhoto: 'hr', project: 'job', projectInfo: 'job', jobs: 'job', entry: 'book', entryAt: 'book', amend: 'book', account: 'book', vat: 'book', asset: 'book', assets: 'book', depreciate: 'book', sell: 'book', seen: 'book', report: 'view', trend: 'view', ledger: 'view', journal: 'view', aging: 'view', party: '*', statement: '*', cancel: '*', importRows: '*', dropParty: '*', base: '*', home: '*', docs: '*', doc: '*', file: '*', attach: '*' };
export const can = (me, ...p) => me.role === 'owner' || (me.role === 'accountant' && (!me.perms || p.some((x) => me.perms.includes(x))));
export function openBook(db, { now = () => Date.now() } = {}) {
  const all = db.all, run = db.run, get = (q, ...a) => all(q, ...a)[0];
  { const c = all("SELECT name FROM pragma_table_info('journal')").map((x) => x.name); for (const [n, t] of [['ref', "TEXT NOT NULL DEFAULT ''"], ['memo', "TEXT NOT NULL DEFAULT ''"], ['dead', 'INTEGER NOT NULL DEFAULT 0']]) if (!c.includes(n)) run(`ALTER TABLE journal ADD COLUMN ${n} ${t}`); } // books opened before these existed
  if (!get("SELECT 1 x FROM pragma_table_info('users') WHERE name='perms'")) run("ALTER TABLE users ADD COLUMN perms TEXT NOT NULL DEFAULT ''");
  if (!get("SELECT 1 x FROM pragma_table_info('items') WHERE name='code'")) run("ALTER TABLE items ADD COLUMN code TEXT NOT NULL DEFAULT ''"); // barcode, for point of sale
  if (!get("SELECT 1 x FROM pragma_table_info('projects') WHERE name='kind'")) run("ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'project'"); // project | center (cost centre: branch/department)
  if (!get("SELECT 1 x FROM pragma_table_info('projects') WHERE name='parent'")) run('ALTER TABLE projects ADD COLUMN parent INTEGER'); // a cost centre can sit under another (car → fuel/parts/service)
  if (!get("SELECT 1 x FROM pragma_table_info('docs') WHERE name='center'")) run('ALTER TABLE docs ADD COLUMN center INTEGER'); // cost centre, independent of project
  if (!get("SELECT 1 x FROM pragma_table_info('journal') WHERE name='center'")) run('ALTER TABLE journal ADD COLUMN center INTEGER');
  if (!get("SELECT 1 x FROM pragma_table_info('people') WHERE name='token'")) run("ALTER TABLE people ADD COLUMN token TEXT NOT NULL DEFAULT ''"); // per-employee self check-in link
  if (!get('SELECT 1 x FROM accounts')) for (const a of CHART) run('INSERT INTO accounts(key,code,name,type,parent,head,money) VALUES(?,?,?,?,?,?,?)', a.key, a.code, a.name, a.type, a.parent, a.head, a.money);
  const today = () => new Date(now() + 10800000).toISOString().slice(0, 10);
  const str = (v, max, what, need) => { const s = String(v ?? '').trim().replace(/[\u202a-\u202e\u2066-\u2069]/g, ''); if (need && !s) bad(`اكتب ${what}`); if (s.length > max) bad(`${what} طويل زيادة`); return s; };
  const money = (v, what, { zero = false } = {}) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0 || n > 1e13 || (!zero && n === 0)) bad(`${what} مش مظبوط`); return n; }, some = (v, what) => money(v ?? 0, what, { zero: true });
  const date = (v, what = 'التاريخ') => { const s = String(v || today()); if (!/^\d{4}-\d\d-\d\d$/.test(s) || Number.isNaN(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) bad(`${what} مش مظبوط`); return s; }, month = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : bad('الشهر مش مظبوط');
  const row = (t, id, what, more = '') => { const r = Number.isInteger(Number(id)) && Number(id) > 0 ? get(`SELECT * FROM ${t} WHERE id=? ${more}`, Number(id)) : null; return r ?? bad(`${what} مش موجود`, 404); }, opt = (t, id, what) => id == null || id === '' || Number(id) === 0 ? null : row(t, id, what).id;
  const client = (id) => row('parties', id, 'العميل', "AND kind='client'"), supplier = (id) => row('parties', id, 'المورد', "AND kind='supplier'");
  const conf = () => ({ name: '', vatno: '', address: '', phone: '', tax: 'none', rate: 15, lock: '', closed: '', terms: '', ...Object.fromEntries(all("SELECT k,v FROM settings WHERE k<>'code'").map((r) => [r.k, r.v])) }), set = (k, v) => run('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)', k, v);
  const rate = () => { const c = conf(); return c.tax === 'none' ? 0 : Number(c.rate); };
  const acc = (k, what = 'الحساب', more = '') => get(`SELECT * FROM accounts WHERE key=? AND head=0 AND active=1 ${more}`, String(k ?? '')) ?? bad(`اختار ${what}`), pay = (v) => acc(v, 'الخزنة أو البنك', 'AND money=1').key;
  const under = (k, top) => { for (; k; k = get('SELECT * FROM accounts WHERE key=?', k.parent)) if (k.key === top) return true; return false; };
  const spend = (k) => { const a = acc(k, 'نوع المصروف', "AND type='X'"); if (['cost', 'salary', 'eos_x', 'dep_x'].includes(a.key)) bad('اختار نوع المصروف'); return a.key; };
  const open = (d) => { const l = conf().lock; if (l && d <= l) bad(`الفترة لحد ${l} مقفولة. اختار تاريخ بعدها`); if (d > today()) bad('التاريخ لسه مجاش'); return d; };
  const balance = (a, where = '', ...v) => get(`SELECT COALESCE(SUM(amt),0) n FROM journal WHERE acc=? ${where}`, a, ...v).n;
  const log = (who, what) => run('INSERT INTO audit(at,user,what) VALUES(?,?,?)', now(), who, String(what).slice(0, 300));
  const newToken = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const geo = (v, lim) => { const n = Number(v); return Number.isFinite(n) && Math.abs(n) <= lim ? n : null; };
  const selfie = (v) => { const s = String(v ?? ''); if (!s) return ''; if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > 400000) bad('الصورة مش مناسبة'); return s; };
  const empByToken = (t) => { const tok = String(t ?? ''); const e = tok && get('SELECT * FROM people WHERE token=? AND active=1', tok); if (!e) bad('رابط الحضور مش صحيح أو الموظف موقوف', 404); return e; };

  function post(me, d, lines, moves = []) {
    const key = str(d.key, 60, 'المفتاح', true), no = get('SELECT COALESCE(MAX(no),0)+1 n FROM docs WHERE kind=?', d.kind).n;
    const { id } = get('INSERT INTO docs(kind,no,date,party,project,center,emp,net,vat,total,held,ref,ext,pay,note,body,user,at,key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id',
      d.kind, no, d.date, d.party ?? null, d.project ?? null, d.center ?? null, d.emp ?? null, d.net ?? 0, d.vat ?? 0, d.total ?? 0, d.held ?? 0, d.ref ?? null, d.ext ?? '', d.pay ?? '', d.note ?? '', JSON.stringify(d.body ?? {}), me.id, now(), key);
    write(id, d, lines); for (const m of moves) run('INSERT INTO moves(doc,item,qty,worth) VALUES(?,?,?,?)', id, m.item, m.qty, m.worth); return id;
  }
  function write(id, d, lines) {
    if (lines.reduce((n, l) => n + l[1], 0) !== 0) throw new Error('unbalanced ' + d.kind);
    for (const [a, amt, x = {}] of lines) if (amt) run('INSERT INTO journal(doc,date,acc,amt,party,project,center,emp,note,ref,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, d.date, a, amt, x.party ?? null, x.project ?? null, x.center ?? d.center ?? null, x.emp ?? null, x.note ?? '', x.ref ?? '', x.memo ?? '');
  }
  // Stock is valued at its running average. Taking the last piece takes whatever value is left, so no halala stays behind.
  function take(item, qty) {
    const i = row('items', item, 'الصنف'); if (qty > i.qty) bad(`المخزن فيه ${i.qty / 1000} ${i.unit} بس من ${i.name}`);
    const worth = qty === i.qty ? i.worth : Math.round(i.worth * (qty / i.qty)); run('UPDATE items SET qty=qty-?, worth=worth-? WHERE id=?', qty, worth, i.id); return { item: i.id, qty: -qty, worth: -worth };
  }
  const put = (item, qty, worth) => { run('UPDATE items SET qty=qty+?, worth=worth+? WHERE id=?', qty, worth, item); return { item, qty, worth }; };
  function lines(list) {
    if (!Array.isArray(list) || !list.length) bad('ضيف بند واحد على الأقل'); if (list.length > 60) bad('البنود كتير زيادة');
    return list.map((l) => { const i = l.item ? row('items', l.item, 'الصنف') : null, qty = money(l.qty, 'الكمية'), price = some(l.price, 'السعر'); return { item: i?.id ?? null, name: str(l.name, 200, 'وصف البند', !i) || i.name, unit: i ? i.unit : str(l.unit, 20, 'الوحدة'), qty, price, net: Math.round((qty * price) / 1000) }; });
  }
  function entryLines(a) {
    const list = (Array.isArray(a.lines) ? a.lines : []).filter((l) => l.acc || Number(l.dr) || Number(l.cr)); if (list.length < 2) bad('القيد محتاج سطرين على الأقل'); if (list.length > 200) bad('السطور كتير زيادة');
    const j = list.map((l, i) => { const k = acc(l.acc, `رمز الحساب في سطر ${i + 1}`), dr = some(l.dr, `المدين في سطر ${i + 1}`), cr = some(l.cr, `الدائن في سطر ${i + 1}`); if (dr && cr) bad(`سطر ${i + 1}: اكتب مدين أو دائن، مش الاتنين`); if (!dr && !cr) bad(`سطر ${i + 1}: اكتب المبلغ`); if (CLOSED.includes(k.key)) bad(`${k.name}: الحساب ده بيتحرك من صفحته، مش بقيد يدوي`); const x = { project: opt('projects', l.project, 'مركز التكلفة'), note: str(l.note, 200, 'التعريف'), ref: str(l.ref, 60, 'رقم المرجع'), memo: str(l.memo, 300, 'الملاحظات') };
      if (WITH[k.key]) { const p = row('parties', l.party, `اسم ${WITH[k.key] === 'client' ? 'العميل' : 'المورد'} في سطر ${i + 1}`); if (p.kind !== WITH[k.key]) bad(`${k.name}: الاسم مش من النوع الصح`); x.party = p.id; } if (BY_EMP.includes(k.key)) x.emp = row('people', l.emp, `الموظف في سطر ${i + 1}`).id; return [k.key, dr - cr, x]; });
    const total = j.reduce((n, l) => n + Math.max(0, l[1]), 0), off = j.reduce((n, l) => n + l[1], 0); if (off) bad(`القيد مش متوازن، الفرق ${Math.abs(off) / 100}`); return { lines: j, total, note: str(a.note, 500, 'بيان القيد') || j.map((l) => l[2].note).find(Boolean) || '' };
  }
  const NO = 'صاحب الشغل مش فاتحلك دي', need = (me, ...p) => { if (!can(me, ...p)) bad(NO, 403); }, trade = (kind) => (kind === 'client' ? 'sale' : 'buy');
  const reads = (me, d) => { if (me.role === 'staff') { if (d.user !== me.id) bad('مش مسموحلك', 403); return; } need(me, 'view', ...(d.kind === 'release' ? ['sale', 'buy'] : [KIND_OF[d.kind]])); };
  const once = (a) => { const d = get('SELECT id FROM docs WHERE key=?', String(a.key ?? '')); return d && { id: d.id, again: true }; }; // the same tap sent twice is one document
  const kept = (a, net) => { const p = some(a.ret, 'نسبة الضمان'); if (p > 5000) bad('نسبة الضمان أكبر من المعقول'); return Math.round((net * p) / 10000); };
  const refs = (id, kinds, col = 'total') => get(`SELECT COALESCE(SUM(${col}),0) n FROM docs WHERE ref=? AND off=0 AND kind IN (${kinds.map(() => '?').join()})`, id, ...kinds).n;
  const held = (d) => d.held - refs(d.id, ['release', 'credit', 'return'], "CASE WHEN kind='release' THEN total ELSE held END");
  // What is still open on each invoice. Money paid without naming an invoice, and hand entries, go to the oldest first; the parts always add up to the ledger.
  function openItems(p) {
    const c = p.kind === 'client', s = c ? 1 : -1, list = all(`SELECT d.id,d.kind,d.no,d.date,d.ext,d.total,d.held,json_extract(d.body,'$.due') due,d.project, d.total-CASE WHEN d.kind='debt' THEN 0 ELSE d.held END+COALESCE((SELECT SUM(CASE r.kind WHEN 'release' THEN r.total WHEN 'credit' THEN r.held-r.total WHEN 'return' THEN r.held-r.total ELSE -r.total END) FROM docs r WHERE r.ref=d.id AND r.off=0),0) AS "left" FROM docs d WHERE d.party=? AND d.off=0 AND d.kind IN (?,'debt') ORDER BY d.date,d.id`, p.id, c ? 'invoice' : 'bill');
    const bal = s * balance(c ? 'ar' : 'ap', 'AND party=?', p.id) + 0; let pool = sum(list, 'left') - bal; for (const x of list) if (x.left < 0) { pool -= x.left; x.left = 0; }
    if (pool > 0) for (const x of list) { const n = Math.min(pool, x.left); x.left -= n; pool -= n; } return { list: list.filter((x) => x.left > 0), bal, spare: pool + 0 };
  }
  const left = (d) => d.off ? 0 : openItems(row('parties', d.party, 'الاسم')).list.find((x) => x.id === d.id)?.left ?? 0;
  const vatLine = (vat) => conf().tax !== 'none' ? vat : 0; // without a VAT number the tax is part of the cost

  const actions = {
    // ---- documents ----
    quote(me, a) { const l = lines(a.lines), net = sum(l, 'net'), p = client(a.party); if (!net) bad('الإجمالي صفر'); const vat = Math.round((net * rate()) / 100); return { id: post(me, { key: a.key, kind: 'quote', date: date(a.date), party: p.id, project: opt('projects', a.project, 'المشروع'), center: opt('projects', a.center, 'مركز التكلفة'), net, vat, total: net + vat, note: str(a.note, 500, 'الملاحظة'), body: { lines: l, rate: rate(), ...stamp(p.id) } }, []) }; },
    invoice(me, a) {
      const c = conf(), l = lines(a.lines), d = open(date(a.date)), p = client(a.party), project = opt('projects', a.project, 'المشروع'), center = opt('projects', a.center, 'مركز التكلفة'), net = sum(l, 'net'); if (!net) bad('إجمالي الفاتورة صفر');
      const vat = Math.round((net * rate()) / 100), total = net + vat, hold = kept(a, net), ext = str(a.ext, 60, 'رقم الفاتورة'), due = a.due ? date(a.due) : ''; if (c.tax === 'outside' && !ext) bad('اكتب رقم الفاتورة من البرنامج المعتمد'); if (due && due < d) bad('ميعاد الدفع قبل تاريخ الفاتورة');
      const moves = l.filter((x) => x.item).map((x) => take(x.item, x.qty)), worth = -sum(moves, 'worth');
      const id = post(me, { key: a.key, kind: 'invoice', date: d, party: p.id, project, center, net, vat, total, held: hold, ext, note: str(a.note, 500, 'الملاحظة'), body: { lines: l, rate: rate(), due, ...stamp(p.id) } },
        [['ar', total - hold, { party: p.id, project }], ['ret_in', hold, { party: p.id, project }], ['income', -net, { project }], ['vat_out', -vat], ['cost', worth, { project }], ['stock', -worth]], moves);
      if (a.now) post(me, { key: a.key + '-r', kind: 'receipt', date: d, party: p.id, project, center, total: total - hold, ref: id, pay: pay(a.now) }, [[a.now, total - hold], ['ar', hold - total, { party: p.id, project }]]); return { id };
    },
    // A sent invoice is never changed. A credit note takes back all of it or an amount of it.
    credit(me, a) {
      const inv = row('docs', a.ref, 'الفاتورة', "AND kind='invoice'"), had = refs(inv.id, ['credit']), rest = inv.total - had, d = open(date(a.date)); if (d < inv.date) bad('التاريخ قبل تاريخ الفاتورة'); if (!rest) bad('الفاتورة دي اترجعت كلها');
      const total = a.amount ? money(a.amount, 'المبلغ') : rest; if (total > rest) bad('المبلغ أكبر من الباقي في الفاتورة'); const reason = str(a.note, 300, 'سبب الإشعار', true), vat = total === rest ? inv.vat - refs(inv.id, ['credit'], 'vat') : Math.round((inv.vat * total) / inv.total), net = total - vat, h = held(inv), hold = total === rest ? h : Math.round((h * total) / rest);
      const back = a.stock ? had ? bad('البضاعة بترجع للمخزن مع أول إشعار بالمبلغ كله بس') : total === inv.total ? all('SELECT * FROM moves WHERE doc=?', inv.id).map((m) => put(m.item, -m.qty, -m.worth)) : bad('البضاعة بترجع للمخزن لو الإشعار بالمبلغ كله') : [], worth = sum(back, 'worth'), x = { party: inv.party, project: inv.project };
      return { id: post(me, { key: a.key, kind: 'credit', date: d, ...x, net, vat, total, held: hold, ref: inv.id, ext: str(a.ext, 60, 'الرقم'), note: reason, body: { rate: JSON.parse(inv.body).rate, ...stamp(inv.party) } }, [['ar', hold - total, x], ['ret_in', -hold, x], ['income', net, { project: inv.project }], ['vat_out', vat], ['stock', worth], ['cost', -worth, { project: inv.project }]], back) };
    },
    receipt(me, a) {
      const inv = a.ref ? row('docs', a.ref, 'الفاتورة', "AND kind='invoice'") : null, party = inv ? inv.party : client(a.party).id, n = money(a.amount, 'المبلغ'), d = open(date(a.date)), w = pay(a.pay); if (inv && n > left(inv)) bad('المبلغ أكبر من الباقي في الفاتورة');
      return { id: post(me, { key: a.key, kind: 'receipt', date: d, party, project: inv?.project, total: n, ref: inv?.id, pay: w, ext: str(a.ext, 60, 'رقم الشيك'), note: str(a.note, 300, 'الملاحظة') }, [[w, n], ['ar', -n, { party, project: inv?.project }]]) };
    },
    bill(me, a) {
      const l = lines(a.lines), d = open(date(a.date)), p = supplier(a.party), project = opt('projects', a.project, 'المشروع'), center = opt('projects', a.center, 'مركز التكلفة'), net = sum(l, 'net'); if (!net) bad('إجمالي الفاتورة صفر'); const to = a.acc ? spend(a.acc) : 'cost', due = a.due ? date(a.due) : ''; if (due && due < d) bad('ميعاد الدفع قبل تاريخ الفاتورة');
      const vat = some(a.vat, 'الضريبة'); if (vat > net) bad('الضريبة أكبر من المبلغ'); const claim = vatLine(vat), load = vat - claim, hold = kept(a, net), total = net + vat; let spread = 0; const moves = [], j = [];
      l.forEach((x, i) => { const extra = i === l.length - 1 ? load - spread : Math.round((load * x.net) / net); spread += extra; const w = x.net + extra; if (x.item) { moves.push(put(x.item, x.qty, w)); j.push(['stock', w]); } else j.push([to, w, { project }]); });
      const id = post(me, { key: a.key, kind: 'bill', date: d, party: p.id, project, center, net, vat, total, held: hold, ext: str(a.ext, 60, 'رقم الفاتورة'), note: str(a.note, 500, 'الملاحظة'), body: { lines: l, claim, due, to } }, [...j, ['vat_in', claim], ['ap', hold - total, { party: p.id, project }], ['ret_out', -hold, { party: p.id, project }]], moves);
      if (a.now) post(me, { key: a.key + '-p', kind: 'payment', date: d, party: p.id, project, center, total: total - hold, ref: id, pay: pay(a.now) }, [['ap', total - hold, { party: p.id, project }], [a.now, hold - total]]); return { id };
    },
    return(me, a) { // goods or money back from a supplier
      const b = row('docs', a.ref, 'الفاتورة', "AND kind='bill' AND off=0"), body = JSON.parse(b.body), rest = b.total - refs(b.id, ['return']), d = open(date(a.date)); if (d < b.date) bad('التاريخ قبل تاريخ الفاتورة'); if (!rest) bad('الفاتورة دي اترجعت كلها'); const x = { party: b.party, project: b.project }, moves = [];
      let total = 0; const items = (Array.isArray(a.lines) ? a.lines : []).filter((l) => Number(l.qty)); if (items.length) { let net = 0; for (const l of items) { const o = body.lines[Number(l.i)] ?? bad('البند مش موجود'), q = money(l.qty, 'الكمية'), was = all("SELECT body FROM docs WHERE ref=? AND kind='return' AND off=0", b.id).reduce((n, r) => n + (JSON.parse(r.body).lines ?? []).filter((y) => y.i === Number(l.i)).reduce((m, y) => m + y.qty, 0), 0); if (q > o.qty - was) bad(`الكمية أكبر من اللي في الفاتورة: ${o.name}`); l.i = Number(l.i); l.net = Math.round((q * o.price) / 1000); l.name = o.name; l.qty = q; l.unit = o.unit; net += l.net; if (o.item) moves.push(take(o.item, q)); } total = Math.min(rest, Math.round((net * b.total) / b.net)); } else total = a.amount ? money(a.amount, 'المبلغ') : bad('اكتب الكمية أو المبلغ'); if (total > rest) bad('المبلغ أكبر من الباقي في الفاتورة'); if (!total) bad('المبلغ صفر');
      const vat = total === rest ? b.vat - refs(b.id, ['return'], 'vat') : Math.round((b.vat * total) / b.total), claim = vatLine(vat) && body.claim ? vat : 0, h = held(b), hold = total === rest ? h : Math.round((h * total) / rest), worth = -sum(moves, 'worth');
      return { id: post(me, { key: a.key, kind: 'return', date: d, ...x, net: total - vat, vat, total, held: hold, ref: b.id, note: str(a.note, 300, 'سبب المرتجع', true), body: { lines: items.map(({ i, qty, net, name, unit }) => ({ i, qty, net, name, unit })), claim } }, [['ap', total - hold, x], ['ret_out', hold, x], ['vat_in', -claim], ['stock', -worth], [body.to ?? 'cost', worth - (total - claim), { project: b.project }]], moves) };
    },
    payment(me, a) {
      const b = a.ref ? row('docs', a.ref, 'الفاتورة', "AND kind='bill' AND off=0") : null, party = b ? b.party : supplier(a.party).id, n = money(a.amount, 'المبلغ'), d = open(date(a.date)), w = pay(a.pay), x = { party, project: b?.project }; if (b && n > left(b)) bad('المبلغ أكبر من الباقي في الفاتورة');
      return { id: post(me, { key: a.key, kind: 'payment', date: d, ...x, total: n, ref: b?.id, pay: w, ext: str(a.ext, 60, 'رقم الشيك'), note: str(a.note, 300, 'الملاحظة') }, [['ap', n, x], [w, -n]]) };
    },
    release(me, a) { // the held part becomes due
      const f = row('docs', a.ref, 'الفاتورة', "AND kind IN ('invoice','bill') AND off=0"), h = (need(me, KIND_OF[f.kind]), held(f)), n = a.amount ? money(a.amount, 'المبلغ') : h, d = open(date(a.date)), x = { party: f.party, project: f.project }; if (!n || n > h) bad('المبلغ أكبر من الضمان الباقي'); if (d < f.date) bad('التاريخ قبل تاريخ الفاتورة');
      return { id: post(me, { key: a.key, kind: 'release', date: d, ...x, total: n, ref: f.id, note: str(a.note, 300, 'الملاحظة') }, f.kind === 'invoice' ? [['ar', n, x], ['ret_in', -n, x]] : [['ap', -n, x], ['ret_out', n, x]]) };
    },
    expense(me, a) {
      const cat = spend(a.cat), total = money(a.amount, 'المبلغ'), vat = some(a.vat, 'الضريبة'), d = open(date(a.date)), w = me.role === 'staff' ? 'cash' : pay(a.pay), project = opt('projects', a.project, 'المشروع'), center = opt('projects', a.center, 'مركز التكلفة'), claim = vatLine(vat); if (vat * 2 > total) bad('الضريبة أكبر من المعقول');
      return { id: post(me, { key: a.key, kind: 'expense', date: d, project, center, net: total - vat, vat, total, pay: w, ext: str(a.ext, 60, 'رقم الفاتورة'), note: str(a.note, 300, 'الملاحظة'), body: { cat, claim } }, [[cat, total - claim, { project }], ['vat_in', claim], [w, -total]]) };
    },
    use(me, a) { // material leaves the store for a project
      const l = (Array.isArray(a.lines) && a.lines.length ? a.lines : bad('اختار الصنف')).slice(0, 60), d = open(date(a.date)), project = row('projects', a.project, 'المشروع').id, center = opt('projects', a.center, 'مركز التكلفة'), body = l.map((x) => { const i = row('items', x.item, 'الصنف'); return { item: i.id, name: i.name, unit: i.unit, qty: money(x.qty, 'الكمية') }; }), moves = body.map((x) => take(x.item, x.qty)), worth = -sum(moves, 'worth');
      return { id: post(me, { key: a.key, kind: 'use', date: d, project, center, total: worth, note: str(a.note, 300, 'الملاحظة'), body: { lines: body } }, [['cost', worth, { project }], ['stock', -worth]], moves) };
    },
    count(me, a) { // what is really on the shelf
      const i = row('items', a.item, 'الصنف'), qty = some(a.qty, 'الكمية'), d = open(date(a.date)), diff = qty - i.qty; if (!diff) bad('الكمية زي ما هي');
      const each = i.qty ? i.worth / i.qty : money(a.cost ?? 0, 'تكلفة الوحدة') / 1000, m = diff < 0 ? take(i.id, -diff) : put(i.id, diff, Math.round(each * diff));
      return { id: post(me, { key: a.key, kind: 'count', date: d, total: Math.abs(m.worth), note: str(a.note, 300, 'السبب', true), body: { item: i.id, name: i.name, unit: i.unit, was: i.qty, qty } }, [['stock', m.worth], [a.first ? 'opening' : 'cost', -m.worth]], [m]) };
    },
    owner(me, a) { const w = pay(a.pay), n = money(a.amount, 'المبلغ'), out = a.way === 'out', to = out ? 'draw' : a.way === 'first' ? 'opening' : 'capital', s = out ? -1 : 1; return { id: post(me, { key: a.key, kind: 'owner', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { way: out ? 'out' : a.way === 'first' ? 'first' : 'in' } }, [[w, s * n], [to, -s * n]]) }; },
    move(me, a) { const w = pay(a.pay), to = pay(a.to), n = money(a.amount, 'المبلغ'); if (w === to) bad('اختار حسابين مختلفين'); return { id: post(me, { key: a.key, kind: 'move', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { to } }, [[to, n], [w, -n]]) }; },
    debt(me, a) { const p = row('parties', a.party, 'الاسم'), n = money(a.amount, 'المبلغ'), c = p.kind === 'client'; return { id: post(me, { key: a.key, kind: 'debt', date: open(date(a.date)), party: p.id, total: n, note: str(a.note, 300, 'الملاحظة') || 'رصيد قديم' }, [[c ? 'ar' : 'ap', c ? n : -n, { party: p.id }], ['opening', c ? -n : n]]) }; }, // owed before the books began
    other(me, a) { const w = pay(a.pay), to = acc(a.acc), n = money(a.amount, 'المبلغ'); if (!['R', 'L'].includes(to.type) || to.money || WITH[to.key] || BY_EMP.includes(to.key) || ['income', 'vat_out', 'vat_due', 'fa_gain'].includes(to.key)) bad('الحساب ده مينفعش هنا'); return { id: post(me, { key: a.key, kind: 'other', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { acc: to.key } }, [[w, n], [to.key, -n]]) }; },
    dues(me, a) { const w = pay(a.pay), k = DUES.includes(a.acc) ? a.acc : bad('اختار بتسدد إيه'), n = money(a.amount, 'المبلغ'); if (n > -balance(k)) bad('المبلغ أكبر من المستحق'); return { id: post(me, { key: a.key, kind: 'dues', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { acc: k } }, [[k, n], [w, -n]]) }; },

    // ---- hand entries, tax and year end ----
    entry(me, a) { const e = entryLines(a), d = open(date(a.date)); return { id: post(me, { key: a.key, kind: 'entry', date: d, total: e.total, note: e.note, body: { first: a.first ? 1 : 0 } }, e.lines) }; },
    // Changing an entry keeps its number. The old lines stay in the book with their opposites, out of sight, and the entry remembers what it said.
    amend(me, a) {
      const d = row('docs', a.id, 'القيد', "AND kind='entry'"), body = JSON.parse(d.body); if (d.off) bad('القيد ده ملغي'); open(d.date); const e = entryLines(a), on = open(date(a.date)), old = all('SELECT * FROM journal WHERE doc=? AND dead=0', d.id);
      write(d.id, d, old.map((x) => [x.acc, -x.amt, x])); run('UPDATE journal SET dead=1 WHERE doc=?', d.id); write(d.id, { ...d, date: on }, e.lines);
      (body.edits ??= []).push({ by: me.name, at: now(), date: d.date, note: d.note, lines: old.map(({ acc, amt, party, project, emp, note, ref, memo }) => ({ acc, amt, party, project, emp, note, ref, memo })) }); if (body.edits.length > 50) bad('القيد ده اتعدل كتير. الغيه واعمل واحد جديد'); run('UPDATE docs SET date=?,total=?,note=?,body=? WHERE id=?', on, e.total, e.note, JSON.stringify(body), d.id); log(me.name, `عدّل قيد يومية رقم ${d.no}`); return { id: d.id };
    },
    vat(me, a) { // moves a period's tax into one amount owed, or owed back
      const to = open(date(a.to)), out = -balance('vat_out', 'AND date<=?', to), inn = balance('vat_in', 'AND date<=?', to); if (!out && !inn) bad('مفيش ضريبة لحد التاريخ ده'); return { id: post(me, { key: a.key, kind: 'vat', date: to, total: Math.abs(out - inn), note: str(a.note, 300, 'الملاحظة') || `إقفال ضريبة لحد ${to}`, body: { out, in: inn } }, [['vat_out', out], ['vat_in', -inn], ['vat_due', inn - out]]) };
    },
    close(me, a) {
      const y = String(a.year ?? ''), end = y + '-12-31'; if (!/^20\d\d$/.test(y) || end >= today()) bad('السنة لسه مخلصتش'); const c = conf(); if (c.closed && end <= c.closed) bad('السنة دي مقفولة قبل كده'); const first = get('SELECT MIN(date) d FROM journal').d; if (!first || first > end) bad('مفيش عمليات في السنة دي');
      if (get("SELECT 1 x FROM journal j JOIN accounts k ON k.key=j.acc WHERE k.type IN ('R','X') AND j.date<? GROUP BY k.key HAVING SUM(j.amt)<>0", y + '-01-01')) bad(`اقفل سنة ${+y - 1} الأول`);
      const l = all("SELECT j.acc, SUM(j.amt) n FROM journal j JOIN accounts k ON k.key=j.acc WHERE k.type IN ('R','X') AND j.date<=? GROUP BY j.acc HAVING n<>0", end), net = -sum(l, 'n'); if (!l.length) bad('مفيش إيرادات أو مصروفات في السنة دي'); const id = post(me, { key: a.key, kind: 'close', date: end, total: Math.abs(net), note: `إقفال سنة ${y}`, body: { year: y, net, lock: c.lock } }, [...l.map((x) => [x.acc, -x.n]), ['retained', -net]]); set('closed', end); if (!c.lock || c.lock < end) set('lock', end); return { id };
    },

    // ---- fixed assets ----
    asset(me, a) {
      const name = str(a.name, 120, 'اسم الأصل', true), d = date(a.date), cost = money(a.cost, 'التكلفة'), vat = some(a.vat, 'الضريبة'), scrap = some(a.scrap, 'القيمة في الآخر'), months = money(a.months, 'عمر الأصل'), first = a.first ? 1 : 0, had = first ? some(a.had, 'الإهلاك القديم') : 0; if (months > 600) bad('عمر الأصل أكبر من المعقول'); if (d > today()) bad('التاريخ لسه مجاش'); if (scrap >= cost || had > cost - scrap) bad('القيمة أكبر من التكلفة'); if (vat > cost) bad('الضريبة أكبر من المبلغ');
      const on = first ? open(today()) : open(d), claim = first ? 0 : vatLine(vat), w = first ? null : a.party ? null : pay(a.pay), p = !first && a.party ? supplier(a.party).id : null, full = first ? cost : cost + vat - claim, x = get('INSERT INTO assets(name,date,cost,scrap,months,dep,first) VALUES(?,?,?,?,?,?,?) RETURNING id', name, d, full, scrap, months, had, had);
      const id = post(me, { key: a.key, kind: 'asset', date: on, party: p, net: cost, vat: first ? 0 : vat, total: first ? cost : cost + vat, pay: w ?? '', note: str(a.note, 300, 'الملاحظة'), body: { asset: x.id, name, first, claim } }, first ? [['fa', full], ['fa_dep', -had], ['opening', had - full]] : [['fa', full], ['vat_in', claim], p ? ['ap', -(cost + vat), { party: p }] : [w, -(cost + vat)]]); run('UPDATE assets SET doc=? WHERE id=?', id, x.id); return { id };
    },
    depreciate(me, a) {
      const m = month(a.month); if (m > today().slice(0, 7)) bad('الشهر لسه مجاش'); const end = monthEnd(m), d = open(end > today() ? today() : end), l = [];
      for (const x of all("SELECT * FROM assets WHERE sold='' AND dep<cost-scrap")) { const n = monthsBetween(x.date, m) + 1; if (n <= 0) continue; const amt = Math.min(x.cost - x.scrap, Math.round(((x.cost - x.scrap) * n) / x.months)) - x.dep; if (amt > 0) l.push({ asset: x.id, name: x.name, amt }); } if (!l.length) bad('مفيش إهلاك جديد لحد الشهر ده');
      for (const x of l) run('UPDATE assets SET dep=dep+? WHERE id=?', x.amt, x.asset); const n = sum(l, 'amt'); return { id: post(me, { key: a.key, kind: 'depreciate', date: d, total: n, note: `إهلاك لحد ${m}`, body: { month: m, assets: l } }, [['dep_x', n], ['fa_dep', -n]]) };
    },
    sell(me, a) { const x = row('assets', a.asset, 'الأصل'), d = open(date(a.date)), n = some(a.amount, 'المبلغ'), vat = some(a.vat, 'الضريبة'), w = n ? pay(a.pay) : 'cash'; if (x.sold) bad('الأصل ده اتباع'); if (d < x.date) bad('التاريخ قبل الشرا'); if (vat && conf().tax === 'none') bad('إنت مش مسجل في الضريبة'); if (vat * 2 > n) bad('الضريبة أكبر من المعقول'); run('UPDATE assets SET sold=? WHERE id=?', d, x.id); return { id: post(me, { key: a.key, kind: 'sell', date: d, net: n - vat, vat, total: n, pay: n ? w : '', note: str(a.note, 300, 'الملاحظة'), body: { asset: x.id, name: x.name } }, [[w, n], ['fa_dep', x.dep], ['fa', -x.cost], ['vat_out', -vat], ['fa_gain', x.cost - x.dep - (n - vat)]]) }; },

    // ---- people ----
    advance(me, a) { const e = row('people', a.emp, 'الموظف'), n = money(a.amount, 'المبلغ'), w = pay(a.pay); return { id: post(me, { key: a.key, kind: 'advance', date: open(date(a.date)), emp: e.id, total: n, pay: w, note: str(a.note, 300, 'الملاحظة') }, [['adv', n, { emp: e.id }], [w, -n]]) }; },
    // A month's pay. Its cost goes to the projects the person worked on, by days.
    payroll(me, a) {
      const e = row('people', a.emp, 'الموظف'), m = month(a.month); if (m > today().slice(0, 7)) bad('الشهر لسه مجاش'); if (get("SELECT 1 x FROM docs WHERE kind='payroll' AND emp=? AND off=0 AND json_extract(body,'$.month')=?", e.id, m)) bad(`مرتب ${e.name} عن الشهر ده اتسجل قبل كده`);
      const plus = some(a.plus, 'الزيادة'), less = some(a.less, 'الخصم'), back = some(a.back, 'سداد السلفة'), base = e.salary + e.extra, cost = base + plus - less, net = cost - back - e.gosi; if (cost <= 0 || net < 0) bad('الخصم أكبر من المرتب'); if (back > balance('adv', 'AND emp=?', e.id)) bad('المبلغ أكبر من السلفة الباقية');
      const last = monthEnd(m), d = open(last > today() ? today() : last), days = all("SELECT project, COUNT(*) n FROM days WHERE emp=? AND substr(date,1,7)=? AND state='here' GROUP BY project ORDER BY project", e.id, m), n = sum(days, 'n');
      const split = (k, amt) => { let rest = amt; return n ? days.map((x, i) => { const part = i === days.length - 1 ? rest : Math.round((amt * x.n) / n); rest -= part; return [k, part, { project: x.project, emp: e.id }]; }) : [[k, amt, { emp: e.id }]]; };
      return { id: post(me, { key: a.key, kind: 'payroll', date: d, emp: e.id, net: cost, total: net, note: str(a.note, 300, 'الملاحظة'), body: { month: m, salary: e.salary, extra: e.extra, plus, less, back, gosi: e.gosi, gosico: e.gosico, here: n } }, [...split('salary', cost), ...split('gosi_x', e.gosico), ['gosi', -e.gosi - e.gosico], ['adv', -back, { emp: e.id }], ['wages', -net, { emp: e.id }]]) };
    },
    eos(me, a) { const e = row('people', a.emp, 'الموظف'), n = money(a.amount, 'المبلغ'); return { id: post(me, { key: a.key, kind: 'eos', date: open(date(a.date)), emp: e.id, total: n, note: str(a.note, 300, 'الملاحظة') }, [['eos_x', n, { emp: e.id }], ['wages', -n, { emp: e.id }]]) }; },
    wage(me, a) { const e = row('people', a.emp, 'الموظف'), n = money(a.amount, 'المبلغ'), w = pay(a.pay); if (n > -balance('wages', 'AND emp=?', e.id)) bad('المبلغ أكبر من المستحق'); return { id: post(me, { key: a.key, kind: 'wage', date: open(date(a.date)), emp: e.id, total: n, pay: w, note: str(a.note, 300, 'الملاحظة') }, [['wages', n, { emp: e.id }], [w, -n]]) }; },
    cancel(me, a) { const d = row('docs', a.id, 'العملية'); need(me, 'undo'); reads(me, d); undo(me, d, a.why); return { id: d.id }; },
    // Takes an operation out of every list, with whatever hangs on it. Its lines stay in the file, cancelled out on their own day, and the log says who did it. The number is never given again.
    wipe(me, a) {
      const top = row('docs', a.id, 'العملية', 'AND off<2'), chain = [], walk = (d) => { for (const x of all('SELECT * FROM docs WHERE ref=? AND off<2 ORDER BY id DESC', d.id)) walk(x); chain.push(d); }; walk(top);
      for (const d of chain) {
        if (d.kind === 'close') bad('إقفال السنة بيتلغي من زر الإلغاء'); if (['invoice', 'credit'].includes(d.kind) && JSON.parse(d.body).tax === 'here' && !a.trial) bad('الفاتورة الضريبية اللي اتسلمت للعميل مبتتحذفش. اعمل إشعار دائن'); for (const x of [d.date, ...all('SELECT DISTINCT date FROM journal WHERE doc=?', d.id).map((y) => y.date)]) open(x);
        if (d.kind !== 'vat' && get("SELECT 1 x FROM journal WHERE doc=? AND acc IN ('vat_in','vat_out')", d.id) && get("SELECT 1 x FROM docs WHERE kind='vat' AND off=0 AND date>=?", d.date)) bad('ضريبة الفترة دي اتقفلت. الغي إقفال الضريبة الأول');
        if (!d.off) undo(me, d, 'حذف', true); run('UPDATE journal SET dead=1, date=? WHERE doc=?', d.date, d.id); run('UPDATE docs SET off=2 WHERE id=?', d.id); log(me.name, `حذف ${KIND_AR[d.kind] ?? d.kind} رقم ${d.no} بتاريخ ${d.date} بمبلغ ${d.total / 100}`);
      } return { n: chain.length };
    },

    // ---- lists ----
    account(me, a) {
      const name = str(a.name, 80, 'اسم الحساب', true); if (a.acc) { const k = get('SELECT * FROM accounts WHERE key=?', String(a.acc)) ?? bad('الحساب مش موجود', 404), off = a.off ? 1 : 0; if (off && !k.own) bad('ده حساب أساسي، البرنامج محتاجه'); if (off && k.head && get('SELECT 1 x FROM accounts WHERE parent=? AND active=1', k.key)) bad('المجموعة فيها حسابات شغالة. وقّفها الأول'); if (off && balance(k.key)) bad('الحساب فيه رصيد. صفّيه الأول'); if (get('SELECT 1 x FROM accounts WHERE name=? AND key<>?', name, k.key)) bad('فيه حساب بالاسم ده'); run('UPDATE accounts SET name=?, active=? WHERE key=?', name, off ? 0 : 1, k.key); log(me.name, `عدّل حساب ${k.code} ${name}`); return { key: k.key }; }
      const p = get('SELECT * FROM accounts WHERE key=? AND head=1', String(a.parent ?? '')) ?? bad('اختار الحساب الرئيسي'); if (get('SELECT 1 x FROM accounts WHERE name=?', name)) bad('فيه حساب بالاسم ده'); if (!p.active) bad('المجموعة دي موقوفة'); if (!p.parent && !a.group) { if (all('SELECT 1 x FROM accounts WHERE parent=? AND head=1', p.key).length) bad('اختار مجموعة أدق جوه القسم ده'); }
      const kids = all('SELECT code FROM accounts WHERE parent=?', p.key).map((c) => Number(c.code)); let code = String(kids.length ? Math.max(...kids) + 1 : p.code + '1'); if (!code.startsWith(p.code) || get('SELECT 1 x FROM accounts WHERE code=?', code)) { code = p.code + '01'; while (get('SELECT 1 x FROM accounts WHERE code=?', code)) code = String(Number(code) + 1); } const n = get("SELECT COUNT(*)+1 n FROM accounts WHERE own=1").n;
      run('INSERT INTO accounts(key,code,name,type,parent,head,money,own) VALUES(?,?,?,?,?,?,?,1)', 'a' + n, code, name, p.type, p.key, a.group ? 1 : 0, !a.group && under(p, 'h111') ? 1 : 0); log(me.name, `ضاف ${a.group ? 'مجموعة' : 'حساب'} ${code} ${name}`); return { key: 'a' + n };
    },
    importRows(me, a) {
      const kind = a.kind, rows = Array.isArray(a.rows) ? a.rows.slice(0, 5000) : []; let n = 0;
      if (kind === 'client' || kind === 'supplier') { need(me, trade(kind)); for (const r of rows) { const name = str(r.name, 120, 'الاسم'); if (!name) continue; get('INSERT INTO parties(kind,name,phone,vatno,address) VALUES(?,?,?,?,?) RETURNING id', kind, name, str(r.phone, 30, 'الجوال'), vatno(r.vatno), str(r.address, 200, 'العنوان')); n++; } }
      else if (kind === 'item') { need(me, 'stock'); for (const r of rows) { const name = str(r.name, 120, 'اسم الصنف'); if (!name) continue; run('INSERT INTO items(name,unit,price,low,code) VALUES(?,?,?,?,?)', name, str(r.unit, 20, 'الوحدة'), some(r.price, 'السعر'), some(r.low, 'الحد'), str(r.code, 40, 'الباركود')); n++; } }
      else bad('النوع مش مظبوط');
      log(me.name, `استورد ${n} سطر (${kind})`); return { n };
    },
    party(me, a) { const kind = ['client', 'supplier'].includes(a.kind) ? a.kind : bad('النوع مش مظبوط'); need(me, trade(a.id ? row('parties', a.id, 'الاسم').kind : kind)); const v = [str(a.name, 120, 'الاسم', true), str(a.phone, 30, 'الجوال'), vatno(a.vatno), str(a.address, 200, 'العنوان')]; if (a.id) { run('UPDATE parties SET name=?,phone=?,vatno=?,address=? WHERE id=?', ...v, row('parties', a.id, 'الاسم').id); log(me.name, `عدّل بيانات ${v[0]}`); return { id: Number(a.id) }; } return get('INSERT INTO parties(kind,name,phone,vatno,address) VALUES(?,?,?,?,?) RETURNING id', kind, ...v); },
    dropParty(me, a) { const p = row('parties', a.id, 'الاسم'); if (get('SELECT 1 x FROM journal WHERE party=? LIMIT 1', p.id) || get('SELECT 1 x FROM docs WHERE party=? LIMIT 1', p.id) || get('SELECT 1 x FROM projects WHERE party=? LIMIT 1', p.id)) bad('الاسم ده عليه عمليات، مينفعش يتحذف. تقدر تعدّل بياناته بس'); run('DELETE FROM parties WHERE id=?', p.id); log(me.name, `حذف ${p.kind === 'client' ? 'العميل' : 'المورد'} ${p.name}`); return {}; },
    project(me, a) {
      const center = a.kind === 'center' || (a.id && row('projects', a.id, 'المشروع').kind === 'center'), parent = center && a.parent ? row('projects', a.parent, 'المركز', "AND kind='center'").id : null;
      const v = [str(a.name, 120, 'الاسم', true), a.party ? client(a.party).id : null, some(a.value, 'قيمة العقد'), some(a.budget, 'التكلفة المتوقعة'), a.start ? date(a.start) : '', str(a.note, 500, 'الملاحظة'), a.done ? 1 : 0];
      if (a.id) { if (parent === Number(a.id)) bad('المركز مينفعش يبقى تحت نفسه'); run('UPDATE projects SET name=?,party=?,value=?,budget=?,start=?,note=?,done=?,parent=? WHERE id=?', ...v, parent, row('projects', a.id, 'المشروع').id); log(me.name, `عدّل ${v[0]}`); return { id: Number(a.id) }; }
      const { id } = get('INSERT INTO projects(name,party,value,budget,start,note,done,kind,parent) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id', ...v, center ? 'center' : 'project', parent);
      if (center && Array.isArray(a.kids)) for (const k of a.kids.slice(0, 50)) { const nm = str(k, 120, 'المركز الفرعي'); if (nm) run("INSERT INTO projects(name,kind,parent) VALUES(?,'center',?)", nm, id); }
      return { id };
    },
    item(me, a) { const v = [str(a.name, 120, 'اسم الصنف', true), str(a.unit, 20, 'الوحدة'), some(a.price, 'سعر البيع'), some(a.low, 'حد التنبيه'), str(a.code, 40, 'الباركود')]; if (a.id) { run('UPDATE items SET name=?,unit=?,price=?,low=?,code=? WHERE id=?', ...v, row('items', a.id, 'الصنف').id); return { id: Number(a.id) }; } return get('INSERT INTO items(name,unit,price,low,code) VALUES(?,?,?,?,?) RETURNING id', ...v); },
    person(me, a) { const v = [str(a.name, 120, 'الاسم', true), str(a.phone, 30, 'الجوال'), str(a.job, 60, 'الوظيفة'), some(a.salary, 'المرتب'), some(a.extra, 'البدلات'), some(a.gosi, 'التأمينات'), some(a.gosico, 'التأمينات'), a.start ? date(a.start) : '', str(a.idno, 30, 'رقم الإقامة'), a.idend ? date(a.idend) : '', a.active === false || a.active === 0 ? 0 : 1]; if (a.id) { run('UPDATE people SET name=?,phone=?,job=?,salary=?,extra=?,gosi=?,gosico=?,start=?,idno=?,idend=?,active=? WHERE id=?', ...v, row('people', a.id, 'الموظف').id); log(me.name, `عدّل بيانات الموظف ${v[0]}`); return { id: Number(a.id) }; } return get('INSERT INTO people(name,phone,job,salary,extra,gosi,gosico,start,idno,idend,active) VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING id', ...v); },
    attend(me, a) { const d = open(date(a.date)); for (const x of Array.isArray(a.list) ? a.list.slice(0, 500) : []) { const e = row('people', x.emp, 'الموظف'); if (!x.state) run('DELETE FROM days WHERE emp=? AND date=?', e.id, d); else run('INSERT OR REPLACE INTO days(emp,date,state,project) VALUES(?,?,?,?)', e.id, d, ['here', 'away', 'leave'].includes(x.state) ? x.state : bad('الحالة مش مظبوطة'), x.state === 'here' ? opt('projects', x.project, 'المشروع') : null); } return {}; },
    seen(me, a) { for (const x of Array.isArray(a.list) ? a.list.slice(0, 1000) : []) run('UPDATE journal SET seen=? WHERE id=? AND acc IN (SELECT key FROM accounts WHERE money=1)', x.on ? 1 : 0, Number(x.id)); return {}; }, // lines found on the bank's own statement
    attach(me, a) { const d = row('docs', a.id, 'العملية'), s = String(a.data ?? ''); reads(me, d); if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > 900000) bad('الصورة مش مناسبة'); if (get('SELECT COUNT(*) n FROM files WHERE doc=?', d.id).n >= 5) bad('5 صور بالكتير للعملية'); run('INSERT INTO files(doc,data,user,at) VALUES(?,?,?,?)', d.id, s, me.id, now()); return {}; },
    settings(me, a) {
      const tax = ['none', 'here', 'outside'].includes(a.tax) ? a.tax : bad('اختار حالة الضريبة'), no = vatno(a.vatno); if (tax !== 'none' && !no) bad('اكتب الرقم الضريبي'); const name = str(a.name, 80, 'اسم الشركة', true); if (tax === 'here' && !String(a.address ?? '').trim()) bad('اكتب عنوان الشركة، لازم يظهر في الفاتورة الضريبية');
      const lock = a.lock ? date(a.lock) : '', c = conf(); if (lock && lock >= today()) bad('اقفل لحد يوم فات'); if (c.closed && lock < c.closed) bad(`السنة مقفولة لحد ${c.closed}. عشان تفتحها الغي قيد الإقفال`); for (const [k, v] of Object.entries({ name, vatno: no, address: str(a.address, 200, 'العنوان'), phone: str(a.phone, 30, 'الجوال'), terms: str(a.terms, 500, 'الشروط'), tax, lock })) set(k, v); log(me.name, 'عدّل بيانات الشركة'); return {};
    },

    // ---- reading ----
    base(me) {
      const staff = me.role === 'staff', c = conf(), who = all('SELECT id,name,job,active,idend FROM people ORDER BY active DESC, name'), ac = all(`SELECT key,code,name,type,parent,head,money,own,active FROM accounts ORDER BY code`);
      const o = { me: { id: me.id, name: me.name, role: me.role, perms: me.role === 'accountant' && me.perms ? me.perms : null }, features: c.features ? c.features.split(',') : null, seats: Number(c.seats || 0), until: Number(c.until || 0), conf: staff ? { name: c.name, tax: c.tax } : { ...c, rate: rate() }, today: today(), accounts: staff ? ac.filter((x) => x.type === 'X' && !x.head) : ac, projects: all(`SELECT id,name,done,kind,parent${staff ? '' : ',party,value,budget,start,note'} FROM projects ORDER BY done, id DESC`), items: all(`SELECT id,name,unit,qty,low,code${staff ? '' : ',price,worth'} FROM items ORDER BY name`), people: staff ? who.filter((p) => p.active).map(({ id, name, job }) => ({ id, name, job })) : who };
      if (!staff) { if (!can(me, 'job', 'view')) for (const p of o.projects) { delete p.value; delete p.budget; delete p.note; } if (!can(me, 'stock', 'view')) for (const i of o.items) delete i.worth; if (!can(me, 'hr')) for (const p of o.people) delete p.idend; }
      return staff ? o : { ...o, parties: all("SELECT p.*, COALESCE((SELECT SUM(amt) FROM journal j WHERE j.party=p.id AND j.acc IN ('ar','ap')),0) bal, COALESCE((SELECT SUM(amt) FROM journal j WHERE j.party=p.id AND j.acc IN ('ret_in','ret_out')),0) held FROM parties p ORDER BY p.name").filter((p) => can(me, 'view', 'book', trade(p.kind), ...(p.kind === 'client' ? ['job'] : []))).map((p) => { if (!can(me, 'view', trade(p.kind))) { delete p.bal; delete p.held; } return p; }) };
    },
    jobs() { return projects(); },
    home(me) {
      const m = today().slice(0, 7), soon = new Date(now() + 45 * 86400000).toISOString().slice(0, 10), late = all("SELECT * FROM parties WHERE kind='client'").flatMap((p) => openItems(p).list.filter((x) => x.due && x.due < today()).map((x) => ({ id: x.id, no: x.no, kind: x.kind, due: x.due, left: x.left, name: p.name }))).sort((a, b) => a.due < b.due ? -1 : 1);
      const all_ = { purse: all('SELECT a.key,a.name,COALESCE(SUM(j.amt),0) n FROM accounts a LEFT JOIN journal j ON j.acc=a.key WHERE a.money=1 AND a.active=1 GROUP BY a.key ORDER BY a.code'), ar: balance('ar'), ap: -balance('ap'), held: balance('ret_in'), wages: -balance('wages'), vat: -balance('vat_out') - balance('vat_in') - balance('vat_due'), month: profit(m + '-01', today()), projects: projects().filter((p) => !p.done), late: late.slice(0, 5), low: all('SELECT id,name,unit,qty FROM items WHERE low>0 AND qty<=low ORDER BY name'), ids: all("SELECT id,name,idend FROM people WHERE active=1 AND idend<>'' AND idend<=? ORDER BY idend", soon) }, show = { purse: ['view'], ar: ['view', 'sale'], ap: ['view', 'buy'], held: ['view', 'sale'], wages: ['view', 'hr'], vat: ['view'], month: ['view'], projects: ['job'], late: ['view', 'sale'], low: ['stock'], ids: ['hr'] };
      return Object.fromEntries(Object.entries(all_).filter(([k]) => can(me, ...show[k])));
    },
    docs(me, a) {
      const w = ['d.off<2'], v = []; if (me.role === 'staff') { w.push('d.user=?'); v.push(me.id); } else if (!can(me, 'view')) { const mine = Object.keys(KIND_OF).filter((k) => can(me, KIND_OF[k])); if (can(me, 'sale', 'buy')) mine.push('release'); w.push(mine.length ? `d.kind IN (${mine.map(() => '?').join()})` : '0'); v.push(...mine); } const kinds = String(a.kinds ?? '').split(',').filter((k) => /^[a-z]+$/.test(k)); if (kinds.length) { w.push(`d.kind IN (${kinds.map(() => '?').join()})`); v.push(...kinds); }
      for (const k of ['party', 'project', 'center', 'emp']) if (a[k]) { w.push(`d.${k}=?`); v.push(Number(a[k])); } if (a.before) { w.push('d.id<?'); v.push(Number(a.before)); } const q = str(a.q, 60, 'البحث'); if (q) { w.push("(instr(COALESCE(p.name,''),?)>0 OR instr(COALESCE(j.name,''),?)>0 OR instr(COALESCE(e.name,''),?)>0 OR instr(d.note,?)>0 OR d.ext=? OR CAST(d.no AS TEXT)=? OR d.total=? OR d.date=?)"); const n = Math.round(Number(q) * 100); v.push(q, q, q, q, q, q, Number.isFinite(n) ? n : -1, q); }
      return all(`SELECT d.id,d.kind,d.no,d.date,d.net,d.vat,d.total,d.ext,d.pay,d.note,d.off,d.body,p.name party,j.name project,e.name emp,u.name user FROM docs d LEFT JOIN parties p ON p.id=d.party LEFT JOIN projects j ON j.id=d.project LEFT JOIN people e ON e.id=d.emp LEFT JOIN users u ON u.id=d.user ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.id DESC LIMIT 50`, ...v).map(({ body, ...d }) => { const b = JSON.parse(body); return { ...d, cat: b.cat ?? b.acc, month: b.month, way: b.way, item: b.name }; });
    },
    doc(me, a) {
      const d = row('docs', a.id, 'العملية'), staff = me.role === 'staff'; reads(me, d); if (d.off === 2) bad('العملية دي اتحذفت', 404);
      return { ...d, body: JSON.parse(d.body), party: d.party ? get('SELECT * FROM parties WHERE id=?', d.party) : null, project: d.project ? get('SELECT id,name FROM projects WHERE id=?', d.project) : null, emp: d.emp ? get('SELECT id,name,job FROM people WHERE id=?', d.emp) : null, user: get('SELECT name FROM users WHERE id=?', d.user)?.name, refs: all('SELECT id,kind,no,date,total,pay,off FROM docs WHERE ref=? AND off<2 ORDER BY id', d.id), src: d.ref ? get('SELECT id,kind,no,date,ext FROM docs WHERE id=?', d.ref) : null, left: ['invoice', 'bill'].includes(d.kind) ? left(d) : 0, keep: ['invoice', 'bill'].includes(d.kind) && !d.off ? held(d) : 0, files: all('SELECT id FROM files WHERE doc=?', d.id).map((f) => f.id), lines: staff ? [] : all('SELECT j.id,j.date,j.acc,j.amt,j.note,j.ref,j.memo,j.party partyId,j.project projectId,j.emp empId,p.name party,r.name project,e.name emp FROM journal j LEFT JOIN parties p ON p.id=j.party LEFT JOIN projects r ON r.id=j.project LEFT JOIN people e ON e.id=j.emp WHERE j.doc=? AND j.dead=0 ORDER BY j.id', d.id) };
    },
    file(me, a) { const f = get('SELECT f.data, d.user, d.kind FROM files f JOIN docs d ON d.id=f.doc WHERE f.id=?', Number(a.id)) ?? bad('الصورة مش موجودة', 404); reads(me, f); return { data: f.data }; },
    statement(me, a) { const p = row('parties', a.id, 'الاسم'); need(me, 'view', trade(p.kind)); let bal = 0; const list = all("SELECT j.id,j.date,j.amt,d.id doc,d.kind,d.no,d.ext,d.off FROM journal j JOIN docs d ON d.id=j.doc WHERE j.party=? AND j.dead=0 AND j.acc IN ('ar','ap') ORDER BY j.date, j.id", p.id).map((x) => ({ ...x, bal: bal += x.amt })); return { party: p, list, bal, held: balance(p.kind === 'client' ? 'ret_in' : 'ret_out', 'AND party=?', p.id), open: openItems(p) }; },
    aging(me, a) { const s = a.kind === 'supplier' ? 'supplier' : 'client'; return all('SELECT * FROM parties WHERE kind=? ORDER BY name', s).map((p) => { const o = openItems(p), b = [0, 0, 0, 0, 0]; for (const x of o.list) { const n = Math.floor((Date.parse(today()) - Date.parse(x.due || x.date)) / 86400000); b[x.due && n <= 0 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : n <= 90 ? 3 : 4] += x.left; } if (o.spare < 0) b[4] -= o.spare; return { id: p.id, name: p.name, b, spare: Math.max(0, o.spare), bal: o.bal }; }).filter((p) => p.bal || p.b.some(Boolean)); },
    trend(me, a) {
      need(me, 'view'); const n = Math.min(24, Math.max(3, Number(a.n) || 12)); let [y, m] = (a.to ? date(a.to) : today()).slice(0, 7).split('-').map(Number); const months = [];
      for (let i = 0; i < n; i++) { months.unshift(`${y}-${String(m).padStart(2, '0')}`); if (--m < 1) { m = 12; y--; } }
      const rows = all("SELECT substr(j.date,1,7) mm, k.type t, SUM(j.amt) s FROM journal j JOIN accounts k ON k.key=j.acc JOIN docs d ON d.id=j.doc WHERE k.type IN ('R','X') AND d.kind<>'close' AND j.date>=? GROUP BY mm, k.type", months[0] + '-01');
      const map = Object.fromEntries(months.map((mm) => [mm, { month: mm, income: 0, spent: 0 }]));
      for (const r of rows) if (map[r.mm]) { if (r.t === 'R') map[r.mm].income += -r.s; else map[r.mm].spent += r.s; }
      return months.map((mm) => ({ ...map[mm], net: map[mm].income - map[mm].spent }));
    },
    projectInfo(me, a) {
      const r0 = row('projects', a.id, 'المشروع');
      if (r0.kind === 'center') {
        const cs = all("SELECT id,name,parent FROM projects WHERE kind='center'"), kids = (pid) => cs.filter((x) => x.parent === pid), tree = (pid) => [pid, ...kids(pid).flatMap((c) => tree(c.id))];
        const spanOf = (ids) => { const q = ids.map(() => '?').join(); return get(`SELECT COALESCE(-SUM(CASE WHEN k.type='R' THEN j.amt END),0) billed, COALESCE(SUM(CASE WHEN k.type='X' THEN j.amt END),0) spent FROM journal j JOIN accounts k ON k.key=j.acc WHERE j.center IN (${q})`, ...ids); };
        const ids = tree(r0.id), q = ids.map(() => '?').join(), g = spanOf(ids);
        return { ...r0, billed: g.billed, spent: g.spent, due: 0, held: 0, days: 0, costs: all(`SELECT j.acc, SUM(j.amt) n FROM journal j JOIN accounts k ON k.key=j.acc WHERE j.center IN (${q}) AND k.type='X' GROUP BY j.acc HAVING n<>0 ORDER BY n DESC`, ...ids), kids: kids(r0.id).map((c) => ({ id: c.id, name: c.name, ...spanOf(tree(c.id)) })) };
      }
      const p = projects(r0.id)[0]; return { ...p, costs: all("SELECT j.acc, SUM(j.amt) n FROM journal j JOIN accounts k ON k.key=j.acc WHERE j.project=? AND k.type='X' GROUP BY j.acc HAVING n<>0 ORDER BY n DESC", p.id), days: get("SELECT COUNT(*) n FROM days WHERE project=? AND state='here'", p.id).n };
    },
    card(me, a) { const i = row('items', a.id, 'الصنف'); let q = 0; return { item: i, list: all('SELECT m.id,m.qty,m.worth,d.id doc,d.kind,d.no,d.date,r.name project,p.name party FROM moves m JOIN docs d ON d.id=m.doc LEFT JOIN projects r ON r.id=d.project LEFT JOIN parties p ON p.id=d.party WHERE m.item=? AND d.off<2 ORDER BY m.id', i.id).map((x) => ({ ...x, left: q += x.qty })) }; },
    entryAt(me, a) { const n = Number(a.no) || 0, w = { first: 'ORDER BY no', last: 'ORDER BY no DESC', prev: 'AND no<?1 ORDER BY no DESC', next: 'AND no>?1 ORDER BY no' }[a.go] ?? 'AND no=?1'; const d = get(`SELECT id FROM docs WHERE kind='entry' AND off<2 ${w} LIMIT 1`, ...(w.includes('?1') ? [n] : [])); return d ?? bad(a.go === 'prev' ? 'ده أول قيد' : a.go === 'next' ? 'ده آخر قيد' : 'مفيش قيد بالرقم ده', 404); },
    day(me, a) { const d = date(a.date); return { date: d, list: all('SELECT emp,state,project FROM days WHERE date=?', d) }; },
    empToken(me, a) { const e = row('people', a.id, 'الموظف'); let t = e.token; if (!t) { t = newToken(); run('UPDATE people SET token=? WHERE id=?', t, e.id); log(me.name, `أنشأ رابط حضور لـ ${e.name}`); } return { id: e.id, name: e.name, token: t }; },
    empUntoken(me, a) { const e = row('people', a.id, 'الموظف'); run("UPDATE people SET token='' WHERE id=?", e.id); log(me.name, `أوقف رابط حضور ${e.name}`); return { id: e.id }; },
    punches(me, a) { const d = a.date ? date(a.date) : today(); return { date: d, list: all("SELECT p.id,p.emp,e.name,p.kind,p.at,p.lat,p.lng,p.acc,CASE WHEN p.photo<>'' THEN 1 ELSE 0 END pic FROM punches p JOIN people e ON e.id=p.emp WHERE p.date=? ORDER BY p.at", d) }; },
    punchPhoto(me, a) { const r = get('SELECT photo FROM punches WHERE id=?', Number(a.id)) ?? bad('مش موجود', 404); return { photo: r.photo }; },
    month(me, a) {
      const m = a.month ? month(a.month) : today().slice(0, 7); return { month: m, list: all(`SELECT p.*, (SELECT COUNT(*) FROM days WHERE emp=p.id AND substr(date,1,7)=? AND state='here') here, (SELECT COUNT(*) FROM days WHERE emp=p.id AND substr(date,1,7)=? AND state='away') away, COALESCE((SELECT SUM(amt) FROM journal WHERE acc='adv' AND emp=p.id),0) adv, -COALESCE((SELECT SUM(amt) FROM journal WHERE acc='wages' AND emp=p.id),0) due,
        (SELECT id FROM docs WHERE kind='payroll' AND emp=p.id AND off=0 AND json_extract(body,'$.month')=?) doc FROM people p WHERE p.active=1 OR due<>0 OR adv<>0 ORDER BY p.name`, m, m, m) };
    },
    assets() { return all('SELECT * FROM assets ORDER BY id DESC'); },
    report(me, a) {
      const from = date(a.from), to = date(a.to); if (from > to) bad('أول المدة بعد آخرها'); const v = (k) => get("SELECT COALESCE(SUM(j.amt),0) n FROM journal j JOIN docs d ON d.id=j.doc WHERE j.acc=? AND d.kind<>'vat' AND j.date BETWEEN ? AND ?", k, from, to).n, base = (k) => get('SELECT COALESCE(SUM(net),0) n FROM docs WHERE kind=? AND date BETWEEN ? AND ? AND off=0 AND vat>0', k, from, to).n;
      const trial = all('SELECT acc, SUM(CASE WHEN date<? THEN amt ELSE 0 END) was, SUM(CASE WHEN date>=? AND amt>0 THEN amt ELSE 0 END) dr, -SUM(CASE WHEN date>=? AND amt<0 THEN amt ELSE 0 END) cr, SUM(amt) n FROM journal WHERE dead=0 AND date<=? GROUP BY acc', from, from, from, to), pl = new Set(all("SELECT key FROM accounts WHERE type IN ('R','X')").map((x) => x.key));
      return { from, to, profit: profit(from, to), vat: { out: -v('vat_out'), in: v('vat_in'), sales: base('invoice') - base('credit') + base('sell'), buys: base('bill') - base('return') + base('expense') + base('asset'), open: -balance('vat_out', 'AND date<=?', to) - balance('vat_in', 'AND date<=?', to), due: -balance('vat_due') }, trial, year: 0 - sum(trial.filter((t) => pl.has(t.acc)), 'n'), projects: projects(),
        cash: all("SELECT d.kind, SUM(CASE WHEN j.amt>0 THEN j.amt ELSE 0 END) inn, -SUM(CASE WHEN j.amt<0 THEN j.amt ELSE 0 END) out FROM journal j JOIN docs d ON d.id=j.doc JOIN accounts k ON k.key=j.acc WHERE k.money=1 AND j.dead=0 AND d.kind<>'move' AND j.date BETWEEN ? AND ? GROUP BY d.kind", from, to), cashWas: get('SELECT COALESCE(SUM(j.amt),0) n FROM journal j JOIN accounts k ON k.key=j.acc WHERE k.money=1 AND j.date<?', from).n };
    },
    ledger(me, a) {
      const k = get('SELECT * FROM accounts WHERE key=?', String(a.acc ?? '')) ?? bad('الحساب مش موجود', 404), from = date(a.from), to = date(a.to), keys = [k.key]; for (let i = 0; i < keys.length; i++) keys.push(...all('SELECT key FROM accounts WHERE parent=?', keys[i]).map((x) => x.key)); const q = keys.map(() => '?').join(); let bal = get(`SELECT COALESCE(SUM(amt),0) n FROM journal WHERE acc IN (${q}) AND date<?`, ...keys, from).n; const was = bal;
      const list = all(`SELECT j.id,j.date,j.acc,j.amt,j.seen,j.note lnote,d.id doc,d.kind,d.no,d.note,p.name party,r.name project,e.name emp FROM journal j JOIN docs d ON d.id=j.doc LEFT JOIN parties p ON p.id=j.party LEFT JOIN projects r ON r.id=j.project LEFT JOIN people e ON e.id=j.emp WHERE j.dead=0 AND j.acc IN (${q}) AND j.date BETWEEN ? AND ? ORDER BY j.date, j.id LIMIT 3000`, ...keys, from, to).map((x) => ({ ...x, bal: bal += x.amt })); return { acc: k, from, to, was, list, bal, seen: k.money ? balance(k.key, 'AND seen=1') : 0, now: k.money ? balance(k.key) : 0 };
    },
    journal(me, a) { return all(`SELECT j.id,j.doc,j.date,j.acc,j.amt,d.kind,d.no,p.name party,r.name project,e.name emp,CASE WHEN j.note<>'' THEN j.note ELSE d.note END note FROM journal j JOIN docs d ON d.id=j.doc LEFT JOIN parties p ON p.id=j.party LEFT JOIN projects r ON r.id=j.project LEFT JOIN people e ON e.id=j.emp WHERE j.dead=0 AND j.date BETWEEN ? AND ? ORDER BY j.date, j.doc, j.id LIMIT 20000`, date(a.from), date(a.to)); },
    log() { return all('SELECT at,user,what FROM audit ORDER BY id DESC LIMIT 200'); },
  };
  function undo(me, d, reason, wiping = false) {
      const body = JSON.parse(d.body), k = d.kind; if (d.off) bad('العملية دي ملغية'); if (!wiping && ['invoice', 'credit'].includes(k)) bad('الفاتورة مبتتلغيش. اعمل إشعار دائن بدلها'); if (k === 'quote') { run('UPDATE docs SET off=1 WHERE id=?', d.id); return; }
      if (get('SELECT 1 x FROM docs WHERE ref=? AND off=0', d.id)) bad('الغي العمليات اللي على الفاتورة دي الأول'); if (['payroll', 'eos'].includes(k) && -balance('wages', 'AND emp=?', d.emp) < d.total) bad('المرتب ده اتدفع. الغي الدفعة الأول'); if (k === 'advance' && balance('adv', 'AND emp=?', d.emp) < d.total) bad('جزء من السلفة اتخصم من مرتب. الغي المرتب الأول');
      const why = str(reason, 200, 'سبب الإلغاء', true); let on = wiping ? d.date : today();
      if (k === 'close') { if (me.role !== 'owner') bad('مش مسموحلك', 403); if (conf().closed !== d.date) bad('افتح آخر سنة مقفولة الأول'); on = d.date; set('closed', get("SELECT MAX(date) d FROM docs WHERE kind='close' AND off=0 AND id<>?", d.id).d ?? ''); set('lock', body.lock ?? ''); } else open(on);
      if (k === 'vat') { on = open(d.date); if (get("SELECT 1 x FROM docs WHERE kind='vat' AND off=0 AND id>?", d.id)) bad('الغي آخر إقفال ضريبة الأول'); if (body.out > body.in && -balance('vat_due') < d.total) bad('الضريبة دي اتدفعت. الغي الدفعة الأول'); }
      if (k === 'depreciate') { if (get("SELECT 1 x FROM docs WHERE kind='depreciate' AND off=0 AND id>?", d.id)) bad('الغي آخر إهلاك الأول'); for (const x of body.assets) { if (row('assets', x.asset, 'الأصل').sold) bad(`${x.name} اتباع بعد الإهلاك`); run('UPDATE assets SET dep=dep-? WHERE id=?', x.amt, x.asset); } }
      if (k === 'asset') { const x = row('assets', body.asset, 'الأصل'); if (x.sold || x.dep !== x.first) bad('الأصل ده عليه إهلاك أو اتباع. الغيهم الأول'); run('DELETE FROM assets WHERE id=?', x.id); } if (k === 'sell') run("UPDATE assets SET sold='' WHERE id=?", body.asset);
      for (const m of all('SELECT * FROM moves WHERE doc=? ORDER BY id DESC', d.id)) { const i = row('items', m.item, 'الصنف'); if (i.qty - m.qty < 0 || i.worth - m.worth < 0 || (i.qty - m.qty === 0 && i.worth !== m.worth)) bad(`${i.name} اتصرف منه بعد كده. اعمل جرد للصنف بدل الإلغاء`); run('UPDATE items SET qty=qty-?, worth=worth-? WHERE id=?', m.qty, m.worth, m.item); run('INSERT INTO moves(doc,item,qty,worth) VALUES(?,?,?,?)', d.id, m.item, -m.qty, -m.worth); }
      write(d.id, { ...d, date: on }, all('SELECT * FROM journal WHERE doc=? AND dead=0', d.id).map((x) => [x.acc, -x.amt, x])); run("UPDATE docs SET off=1, body=json_set(body, '$.why', ?, '$.offBy', ?, '$.offOn', ?) WHERE id=?", why, me.name, on, d.id); if (!wiping) log(me.name, `ألغى ${k} رقم ${d.no}: ${why}`);
  }
  function vatno(v) { const s = str(v, 20, 'الرقم الضريبي'); if (s && !/^3\d{13}3$/.test(s)) bad('الرقم الضريبي 15 رقم، أوله 3 وآخره 3'); return s; }
  // Names and numbers as they were on the day, so an old invoice prints the same after a change.
  function stamp(party) { const c = conf(), p = row('parties', party, 'الاسم'); return { tax: c.tax, seller: { name: c.name, vatno: c.vatno, address: c.address, phone: c.phone, terms: c.terms }, buyer: { name: p.name, vatno: p.vatno, address: p.address, phone: p.phone } }; }
  function profit(from, to) { const l = all("SELECT j.acc, k.type, k.parent, SUM(j.amt) n FROM journal j JOIN accounts k ON k.key=j.acc JOIN docs d ON d.id=j.doc WHERE j.date BETWEEN ? AND ? AND k.type IN ('R','X') AND d.kind<>'close' GROUP BY j.acc HAVING n<>0 ORDER BY k.code", from, to), inn = l.filter((x) => x.type === 'R').map((x) => [x.acc, -x.n]), costs = l.filter((x) => x.type === 'X').map((x) => [x.acc, x.n, x.parent]), a = inn.reduce((n, x) => n + x[1], 0), b = costs.reduce((n, x) => n + x[1], 0); return { inn, costs, income: a, spent: b, net: a - b }; }
  function projects(id) { return all(`SELECT p.*, c.name client, COALESCE(-SUM(CASE WHEN k.type='R' THEN j.amt END),0) billed, COALESCE(SUM(CASE WHEN k.type='X' THEN j.amt END),0) spent, COALESCE(SUM(CASE WHEN j.acc='ar' THEN j.amt END),0) due, COALESCE(SUM(CASE WHEN j.acc='ret_in' THEN j.amt END),0) held FROM projects p LEFT JOIN journal j ON ((p.kind<>'center' AND j.project=p.id) OR (p.kind='center' AND j.center=p.id)) LEFT JOIN accounts k ON k.key=j.acc LEFT JOIN parties c ON c.id=p.party ${id ? 'WHERE p.id=?' : ''} GROUP BY p.id ORDER BY p.done, p.id DESC`, ...(id ? [id] : [])); }

  const STAFF = ['base', 'docs', 'doc', 'expense', 'use', 'attend', 'day', 'attach', 'file'], OWNER = ['settings', 'owner', 'close', 'log', 'wipe', 'dropParty'], KEYED = ['quote', 'invoice', 'credit', 'receipt', 'bill', 'return', 'payment', 'release', 'expense', 'use', 'count', 'owner', 'move', 'debt', 'other', 'dues', 'entry', 'vat', 'close', 'asset', 'depreciate', 'sell', 'advance', 'payroll', 'eos', 'wage'];
  return {
    today, conf, log,
    // public self check-in (token-based, no login) — called directly by the worker
    punchInfo(t) { const e = empByToken(t); const d = today(); const last = get('SELECT kind, at FROM punches WHERE emp=? ORDER BY id DESC LIMIT 1', e.id); return { company: conf().name, name: e.name, state: last?.kind === 'in' ? 'in' : 'out', today: all('SELECT kind, at FROM punches WHERE emp=? AND date=? ORDER BY id', e.id, d) }; },
    punch(t, a) {
      return db.tx(() => {
        const e = empByToken(t), kind = a.kind === 'out' ? 'out' : 'in', at = now(), d = today();
        const last = get('SELECT kind, at FROM punches WHERE emp=? ORDER BY id DESC LIMIT 1', e.id);
        if (last && last.kind === kind && at - Number(last.at) < 120000) bad(`سجّلت ${kind === 'in' ? 'حضور' : 'انصراف'} للتو`);
        run('INSERT INTO punches(emp,kind,at,date,lat,lng,acc,photo) VALUES(?,?,?,?,?,?,?,?)', e.id, kind, at, d, geo(a.lat, 90), geo(a.lng, 180), Math.round(Number(a.acc)) || null, selfie(a.photo));
        if (kind === 'in' && !get('SELECT 1 x FROM days WHERE emp=? AND date=?', e.id, d)) run("INSERT INTO days(emp,date,state,project) VALUES(?,?,'here',NULL)", e.id, d);
        log(e.name, `سجّل ${kind === 'in' ? 'حضور' : 'انصراف'} بنفسه`);
        return { ok: true, kind, at, name: e.name };
      });
    },
    call(me, name, a = {}) { if (!Object.hasOwn(actions, name)) bad('طلب مش معروف', 404); if ((me.role === 'staff' && !STAFF.includes(name)) || (me.role !== 'owner' && OWNER.includes(name))) bad('مش مسموحلك', 403); { const F = NEEDS[name], ff = conf().features; if (F && F !== '*' && ff && !ff.split(',').includes(F)) bad('الميزة دي مش مفتوحة في حسابك. كلّم مزوّد البرنامج', 403); } if (me.role === 'accountant') { const n = NEEDS[name]; if (!n) bad(NO, 403); if (n !== '*') need(me, n); if (['amend', 'credit'].includes(name)) need(me, 'undo'); } return db.tx(() => (KEYED.includes(name) && once(a)) || actions[name](me, a)); },
    dump: () => ({ app: 'hesab', v: 2, at: now(), tables: Object.fromEntries(TABLES.map((t) => [t, all(`SELECT * FROM ${t}`)])) }), // pictures are left out: they would make the file too big to open again
    load(b) {
      if (b?.app !== 'hesab' || b.v !== 2) bad('الملف ده مش نسخة احتياطية من البرنامج'); if (get('SELECT 1 x FROM users')) bad('البرنامج فيه بيانات');
      db.tx(() => { run('DELETE FROM accounts'); for (const t of TABLES) { const cols = all(`SELECT name FROM pragma_table_info('${t}')`).map((c) => c.name); for (const r of b.tables[t] ?? []) { const k = Object.keys(r); if (k.some((c) => !cols.includes(c))) bad('الملف فيه بيانات مش معروفة'); run(`INSERT INTO ${t}(${k.join()}) VALUES(${k.map(() => '?').join()})`, ...k.map((c) => r[c])); } } if (get('SELECT COALESCE(SUM(amt),0) n FROM journal').n !== 0 || get('SELECT 1 x FROM journal WHERE acc NOT IN (SELECT key FROM accounts)') || !get("SELECT 1 x FROM users WHERE role='owner'")) bad('الملف ناقص'); });
    },
  };
}

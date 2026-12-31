// The books. Money is whole halalas, quantities are thousandths. Every document posts journal lines that add up to zero;
// nothing posted is ever edited or deleted: a mistake is undone by a second, opposite set of lines.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS parties(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', vatno TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL, party INTEGER, value INTEGER NOT NULL DEFAULT 0, start TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, low INTEGER NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 0, worth INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, no INTEGER NOT NULL, date TEXT NOT NULL, party INTEGER, project INTEGER, emp INTEGER, net INTEGER NOT NULL DEFAULT 0, vat INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, ref INTEGER, ext TEXT NOT NULL DEFAULT '', pay TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '{}', user INTEGER NOT NULL, at INTEGER NOT NULL, off INTEGER NOT NULL DEFAULT 0, key TEXT NOT NULL UNIQUE, UNIQUE(kind, no));
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, date TEXT NOT NULL, acc TEXT NOT NULL, amt INTEGER NOT NULL, party INTEGER, project INTEGER, emp INTEGER);
CREATE INDEX IF NOT EXISTS journal_doc ON journal(doc);
CREATE INDEX IF NOT EXISTS journal_acc ON journal(acc, date);
CREATE INDEX IF NOT EXISTS docs_date ON docs(date);
CREATE TABLE IF NOT EXISTS moves(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, item INTEGER NOT NULL, qty INTEGER NOT NULL, worth INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS moves_item ON moves(item);
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '', salary INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, start TEXT NOT NULL DEFAULT '', idno TEXT NOT NULL DEFAULT '', idend TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS days(emp INTEGER NOT NULL, date TEXT NOT NULL, state TEXT NOT NULL, project INTEGER, PRIMARY KEY(emp, date));
`;
export const EXPENSES = { fuel: 'بنزين ومواصلات', rent: 'إيجار', tools: 'عدة ومعدات', hire: 'مقاول باطن وعمالة خارجية', bills: 'كهربا ومية وجوال', gov: 'رسوم حكومية وإقامات', fix: 'صيانة', other: 'مصاريف تانية' };
export const ACCOUNTS = { cash: 'الخزنة', bank: 'البنك', ar: 'ديون على العملاء', stock: 'المخزن', vat_in: 'ضريبة المشتريات', adv: 'سلف الموظفين', ap: 'ديون للموردين', vat_out: 'ضريبة المبيعات', wages: 'مرتبات مستحقة', capital: 'فلوس صاحب الشغل', income: 'المبيعات', cost: 'بضاعة ومواد اتصرفت', salary: 'المرتبات', ...Object.fromEntries(Object.entries(EXPENSES).map(([k, v]) => ['x_' + k, v])) };
const PL = ['income', 'cost', 'salary', ...Object.keys(EXPENSES).map((k) => 'x_' + k)];
export class Bad extends Error { constructor(m, code = 400) { super(m); this.code = code; } }
const bad = (m, c) => { throw new Bad(m, c); };
const TABLES = ['settings', 'users', 'parties', 'projects', 'items', 'docs', 'journal', 'moves', 'people', 'days'];

export function openBook(db, { now = () => Date.now() } = {}) {
  const today = () => new Date(now() + 10800000).toISOString().slice(0, 10);
  const get = (q, ...a) => db.all(q, ...a)[0], all = db.all, run = db.run;
  const str = (v, max, what, need) => { const s = String(v ?? '').trim().replace(/[\u202a-\u202e\u2066-\u2069]/g, ''); if (need && !s) bad(`اكتب ${what}`); if (s.length > max) bad(`${what} طويل زيادة`); return s; };
  const money = (v, what, { zero = false } = {}) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0 || n > 1e13 || (!zero && n === 0)) bad(`${what} مش مظبوط`); return n; };
  const date = (v, what = 'التاريخ') => { const s = String(v || today()); if (!/^\d{4}-\d\d-\d\d$/.test(s) || Number.isNaN(Date.parse(s)) || new Date(s).toISOString().slice(0, 10) !== s) bad(`${what} مش مظبوط`); return s; };
  const row = (t, id, what, more = '') => { const r = Number.isInteger(Number(id)) && Number(id) > 0 ? get(`SELECT * FROM ${t} WHERE id=? ${more}`, Number(id)) : null; return r ?? bad(`${what} مش موجود`, 404); };
  const opt = (t, id, what) => id == null || id === '' || Number(id) === 0 ? null : row(t, id, what).id;
  const conf = () => ({ name: '', vatno: '', address: '', phone: '', tax: 'none', rate: 15, lock: '', terms: '', ...Object.fromEntries(all('SELECT k,v FROM settings').map((r) => [r.k, r.v])) });
  const rate = () => { const c = conf(); return c.tax === 'none' ? 0 : Number(c.rate); };
  const pay = (v) => ['cash', 'bank'].includes(v) ? v : bad('اختار الخزنة أو البنك');
  const open = (d) => { const l = conf().lock; if (l && d <= l) bad(`الفترة لحد ${l} مقفولة. اختار تاريخ بعدها`); if (d > today()) bad('التاريخ لسه مجاش'); return d; };
  const balance = (acc, where = '', ...a) => get(`SELECT COALESCE(SUM(amt),0) n FROM journal WHERE acc=? ${where}`, acc, ...a).n;

  function post(me, d, lines, moves = []) {
    const key = str(d.key, 60, 'المفتاح', true), no = get('SELECT COALESCE(MAX(no),0)+1 n FROM docs WHERE kind=?', d.kind).n;
    const { id } = get('INSERT INTO docs(kind,no,date,party,project,emp,net,vat,total,ref,ext,pay,note,body,user,at,key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id',
      d.kind, no, d.date, d.party ?? null, d.project ?? null, d.emp ?? null, d.net ?? 0, d.vat ?? 0, d.total ?? 0, d.ref ?? null, d.ext ?? '', d.pay ?? '', d.note ?? '', JSON.stringify(d.body ?? {}), me.id, now(), key);
    write(id, d, lines); for (const m of moves) run('INSERT INTO moves(doc,item,qty,worth) VALUES(?,?,?,?)', id, m.item, m.qty, m.worth);
    return id;
  }
  function write(id, d, lines) {
    if (lines.reduce((n, l) => n + l[1], 0) !== 0) throw new Error('unbalanced ' + d.kind);
    for (const [acc, amt, x = {}] of lines) if (amt) run('INSERT INTO journal(doc,date,acc,amt,party,project,emp) VALUES(?,?,?,?,?,?,?)', id, d.date, acc, amt, x.party ?? null, x.project ?? null, x.emp ?? null);
  }
  // Stock is valued at its running average. Taking the last piece takes whatever value is left, so no halala stays behind.
  function take(item, qty) {
    const i = row('items', item, 'الصنف'); if (qty > i.qty) bad(`المخزن فيه ${i.qty / 1000} ${i.unit} بس من ${i.name}`);
    const worth = qty === i.qty ? i.worth : Math.round(i.worth * (qty / i.qty)); run('UPDATE items SET qty=qty-?, worth=worth-? WHERE id=?', qty, worth, i.id); return { item: i.id, qty: -qty, worth: -worth };
  }
  const put = (item, qty, worth) => { run('UPDATE items SET qty=qty+?, worth=worth+? WHERE id=?', qty, worth, item); return { item, qty, worth }; };
  function lines(list) {
    if (!Array.isArray(list) || !list.length) bad('ضيف بند واحد على الأقل'); if (list.length > 60) bad('البنود كتير زيادة');
    return list.map((l) => { const item = opt('items', l.item, 'الصنف'), qty = money(l.qty, 'الكمية'), price = money(l.price, 'السعر', { zero: true }); return { item, name: str(l.name, 200, 'وصف البند', !item) || row('items', item, 'الصنف').name, unit: item ? row('items', item, 'الصنف').unit : str(l.unit, 20, 'الوحدة'), qty, price, net: Math.round((qty * price) / 1000) }; });
  }
  const sum = (l, k) => l.reduce((n, x) => n + x[k], 0);
  const once = (a) => { const d = get('SELECT id FROM docs WHERE key=?', String(a.key ?? '')); return d && { id: d.id, again: true }; }; // the same tap sent twice is one document
  const paid = (inv) => inv.total - get("SELECT COALESCE(SUM(total),0) n FROM docs WHERE ref=? AND off=0 AND kind IN ('receipt','credit','payment','return')", inv.id).n;

  const actions = {
    // ---- documents ----
    quote(me, a) {
      const l = lines(a.lines), d = date(a.date), net = sum(l, 'net'); if (!net) bad('الإجمالي صفر'); const vat = Math.round((net * rate()) / 100);
      return { id: post(me, { key: a.key, kind: 'quote', date: d, party: row('parties', a.party, 'العميل', "AND kind='client'").id, project: opt('projects', a.project, 'المشروع'), net, vat, total: net + vat, note: str(a.note, 500, 'الملاحظة'), body: { lines: l, rate: rate(), ...stamp(a.party) } }, []) };
    },
    invoice(me, a) {
      const c = conf(), l = lines(a.lines), d = open(date(a.date)), p = row('parties', a.party, 'العميل', "AND kind='client'"), project = opt('projects', a.project, 'المشروع'), net = sum(l, 'net'); if (!net) bad('إجمالي الفاتورة صفر');
      const vat = Math.round((net * rate()) / 100), ext = str(a.ext, 60, 'رقم الفاتورة'); if (c.tax === 'outside' && !ext) bad('اكتب رقم الفاتورة من البرنامج المعتمد');
      const moves = l.filter((x) => x.item).map((x) => take(x.item, x.qty)), worth = -sum(moves, 'worth');
      const id = post(me, { key: a.key, kind: 'invoice', date: d, party: p.id, project, net, vat, total: net + vat, ext, note: str(a.note, 500, 'الملاحظة'), body: { lines: l, rate: rate(), ...stamp(p.id) } },
        [['ar', net + vat, { party: p.id, project }], ['income', -net, { project }], ['vat_out', -vat], ['cost', worth, { project }], ['stock', -worth]], moves);
      if (a.now) actions.receipt(me, { key: a.key + '-r', ref: id, amount: net + vat, pay: a.now, date: d }); return { id };
    },
    // A sent invoice is never changed. A credit note takes back all of it or an amount of it.
    credit(me, a) {
      const inv = row('docs', a.ref, 'الفاتورة', "AND kind='invoice'"), had = get("SELECT COALESCE(SUM(total),0) n FROM docs WHERE ref=? AND kind='credit' AND off=0", inv.id).n, left = inv.total - had, d = open(date(a.date)); if (d < inv.date) bad('التاريخ قبل تاريخ الفاتورة'); if (!left) bad('الفاتورة دي اترجعت كلها');
      const total = a.amount ? money(a.amount, 'المبلغ') : left; if (total > left) bad('المبلغ أكبر من الباقي في الفاتورة'); const reason = str(a.note, 300, 'سبب الإشعار', true);
      const before = get("SELECT COALESCE(SUM(vat),0) n FROM docs WHERE ref=? AND kind='credit' AND off=0", inv.id).n, vat = total === left ? inv.vat - before : Math.round((inv.vat * total) / inv.total), net = total - vat;
      const back = a.stock ? had ? bad('البضاعة بترجع للمخزن مع أول إشعار بالمبلغ كله بس') : total === inv.total ? all('SELECT * FROM moves WHERE doc=?', inv.id).map((m) => put(m.item, -m.qty, -m.worth)) : bad('البضاعة بترجع للمخزن لو الإشعار بالمبلغ كله') : [], worth = sum(back, 'worth');
      return { id: post(me, { key: a.key, kind: 'credit', date: d, party: inv.party, project: inv.project, net, vat, total, ref: inv.id, ext: str(a.ext, 60, 'الرقم'), note: reason, body: { rate: JSON.parse(inv.body).rate, ...stamp(inv.party) } }, [['ar', -total, { party: inv.party, project: inv.project }], ['income', net, { project: inv.project }], ['vat_out', vat], ['stock', worth], ['cost', -worth, { project: inv.project }]], back) };
    },
    receipt(me, a) {
      const inv = a.ref ? row('docs', a.ref, 'الفاتورة', "AND kind='invoice'") : null, party = inv ? inv.party : row('parties', a.party, 'العميل', "AND kind='client'").id, n = money(a.amount, 'المبلغ'), d = open(date(a.date)), w = pay(a.pay); if (inv && n > paid(inv)) bad('المبلغ أكبر من الباقي في الفاتورة');
      return { id: post(me, { key: a.key, kind: 'receipt', date: d, party, project: inv?.project, total: n, ref: inv?.id, pay: w, note: str(a.note, 300, 'الملاحظة') }, [[w, n], ['ar', -n, { party, project: inv?.project }]]) };
    },
    bill(me, a) {
      const l = lines(a.lines), d = open(date(a.date)), p = row('parties', a.party, 'المورد', "AND kind='supplier'"), project = opt('projects', a.project, 'المشروع'), net = sum(l, 'net'); if (!net) bad('إجمالي الفاتورة صفر');
      const vat = money(a.vat ?? 0, 'الضريبة', { zero: true }); if (vat > net) bad('الضريبة أكبر من المبلغ'); const claim = conf().tax !== 'none' ? vat : 0, load = vat - claim; // without a VAT number the tax is part of the cost
      let spread = 0; const moves = [], j = []; l.forEach((x, i) => { const extra = i === l.length - 1 ? load - spread : Math.round((load * x.net) / net); spread += extra; const w = x.net + extra; if (x.item) { moves.push(put(x.item, x.qty, w)); j.push(['stock', w]); } else j.push(['cost', w, { project }]); });
      const id = post(me, { key: a.key, kind: 'bill', date: d, party: p.id, project, net, vat, total: net + vat, ext: str(a.ext, 60, 'رقم الفاتورة'), note: str(a.note, 500, 'الملاحظة'), body: { lines: l, claim } }, [...j, ['vat_in', claim], ['ap', -(net + vat), { party: p.id }]], moves);
      if (a.now) actions.payment(me, { key: a.key + '-p', ref: id, amount: net + vat, pay: a.now, date: d }); return { id };
    },
    payment(me, a) {
      const b = a.ref ? row('docs', a.ref, 'الفاتورة', "AND kind='bill' AND off=0") : null, party = b ? b.party : row('parties', a.party, 'المورد', "AND kind='supplier'").id, n = money(a.amount, 'المبلغ'), d = open(date(a.date)), w = pay(a.pay); if (b && n > paid(b)) bad('المبلغ أكبر من الباقي في الفاتورة');
      return { id: post(me, { key: a.key, kind: 'payment', date: d, party, total: n, ref: b?.id, pay: w, note: str(a.note, 300, 'الملاحظة') }, [['ap', n, { party }], [w, -n]]) };
    },
    expense(me, a) {
      const cat = Object.hasOwn(EXPENSES, a.cat) ? a.cat : bad('اختار نوع المصروف'), total = money(a.amount, 'المبلغ'), vat = money(a.vat ?? 0, 'الضريبة', { zero: true }), d = open(date(a.date)), w = pay(me.role === 'staff' ? 'cash' : a.pay), project = opt('projects', a.project, 'المشروع'); if (vat * 2 > total) bad('الضريبة أكبر من المعقول');
      const claim = conf().tax !== 'none' ? vat : 0;
      return { id: post(me, { key: a.key, kind: 'expense', date: d, project, net: total - vat, vat, total, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { cat, claim } }, [['x_' + cat, total - claim, { project }], ['vat_in', claim], [w, -total]]) };
    },
    use(me, a) { // material leaves the store for a project
      const l = (Array.isArray(a.lines) && a.lines.length ? a.lines : bad('اختار الصنف')).slice(0, 60), d = open(date(a.date)), project = row('projects', a.project, 'المشروع').id;
      const body = l.map((x) => ({ item: row('items', x.item, 'الصنف').id, name: row('items', x.item, 'الصنف').name, unit: row('items', x.item, 'الصنف').unit, qty: money(x.qty, 'الكمية') })), moves = body.map((x) => take(x.item, x.qty)), worth = -sum(moves, 'worth');
      return { id: post(me, { key: a.key, kind: 'use', date: d, project, total: worth, note: str(a.note, 300, 'الملاحظة'), body: { lines: body } }, [['cost', worth, { project }], ['stock', -worth]], moves) };
    },
    count(me, a) { // what is really on the shelf
      const i = row('items', a.item, 'الصنف'), qty = money(a.qty, 'الكمية', { zero: true }), d = open(date(a.date)), diff = qty - i.qty; if (!diff) bad('الكمية زي ما هي');
      const each = i.qty ? i.worth / i.qty : money(a.cost ?? 0, 'تكلفة الوحدة') / 1000, m = diff < 0 ? take(i.id, -diff) : put(i.id, diff, Math.round(each * diff));
      return { id: post(me, { key: a.key, kind: 'count', date: d, total: Math.abs(m.worth), note: str(a.note, 300, 'السبب', true), body: { item: i.id, name: i.name, unit: i.unit, was: i.qty, qty } }, [['stock', m.worth], [a.first ? 'capital' : 'cost', -m.worth]], [m]) };
    },
    owner(me, a) { const w = pay(a.pay), n = money(a.amount, 'المبلغ'), way = a.way === 'out' ? -1 : 1; return { id: post(me, { key: a.key, kind: 'owner', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة'), body: { way: way > 0 ? 'in' : 'out' } }, [[w, way * n], ['capital', -way * n]]) }; },
    move(me, a) { const w = pay(a.pay), to = w === 'cash' ? 'bank' : 'cash', n = money(a.amount, 'المبلغ'); return { id: post(me, { key: a.key, kind: 'move', date: open(date(a.date)), total: n, pay: w, note: str(a.note, 300, 'الملاحظة') }, [[to, n], [w, -n]]) }; },
    debt(me, a) { // what was owed before the books began
      const p = row('parties', a.party, 'الاسم'), n = money(a.amount, 'المبلغ'), c = p.kind === 'client'; return { id: post(me, { key: a.key, kind: 'debt', date: open(date(a.date)), party: p.id, total: n, note: str(a.note, 300, 'الملاحظة') || 'رصيد قديم' }, [[c ? 'ar' : 'ap', c ? n : -n, { party: p.id }], ['capital', c ? -n : n]]) };
    },
    advance(me, a) { const e = row('people', a.emp, 'الموظف'), n = money(a.amount, 'المبلغ'), w = pay(a.pay); return { id: post(me, { key: a.key, kind: 'advance', date: open(date(a.date)), emp: e.id, total: n, pay: w, note: str(a.note, 300, 'الملاحظة') }, [['adv', n, { emp: e.id }], [w, -n]]) }; },
    // A month's pay. Its cost goes to the projects the person worked on, by days.
    payroll(me, a) {
      const e = row('people', a.emp, 'الموظف'), month = /^\d{4}-(0[1-9]|1[0-2])$/.test(a.month) ? a.month : bad('الشهر مش مظبوط'); if (month > today().slice(0, 7)) bad('الشهر لسه مجاش'); if (get("SELECT 1 x FROM docs WHERE kind='payroll' AND emp=? AND off=0 AND json_extract(body,'$.month')=?", e.id, month)) bad(`مرتب ${e.name} عن الشهر ده اتسجل قبل كده`);
      const plus = money(a.plus ?? 0, 'الزيادة', { zero: true }), less = money(a.less ?? 0, 'الخصم', { zero: true }), back = money(a.back ?? 0, 'سداد السلفة', { zero: true }), base = e.salary + e.extra, cost = base + plus - less, net = cost - back; if (cost <= 0 || net < 0) bad('الخصم أكبر من المرتب'); if (back > balance('adv', 'AND emp=?', e.id)) bad('المبلغ أكبر من السلفة الباقية');
      const last = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10), d = open(last > today() ? today() : last), days = all("SELECT project, COUNT(*) n FROM days WHERE emp=? AND substr(date,1,7)=? AND state='here' GROUP BY project ORDER BY project", e.id, month), n = days.reduce((s, x) => s + x.n, 0);
      let left = cost; const split = n ? days.map((x, i) => { const part = i === days.length - 1 ? left : Math.round((cost * x.n) / n); left -= part; return ['salary', part, { project: x.project, emp: e.id }]; }) : [['salary', cost, { emp: e.id }]];
      return { id: post(me, { key: a.key, kind: 'payroll', date: d, emp: e.id, net: cost, total: net, note: str(a.note, 300, 'الملاحظة'), body: { month, salary: e.salary, extra: e.extra, plus, less, back } }, [...split, ['adv', -back, { emp: e.id }], ['wages', -net, { emp: e.id }]]) };
    },
    wage(me, a) { const e = row('people', a.emp, 'الموظف'), n = money(a.amount, 'المبلغ'), w = pay(a.pay); if (n > -balance('wages', 'AND emp=?', e.id)) bad('المبلغ أكبر من المستحق'); return { id: post(me, { key: a.key, kind: 'wage', date: open(date(a.date)), emp: e.id, total: n, pay: w, note: str(a.note, 300, 'الملاحظة') }, [['wages', n, { emp: e.id }], [w, -n]]) }; },
    cancel(me, a) {
      const d = row('docs', a.id, 'العملية'); if (d.off) bad('العملية دي ملغية'); if (['invoice', 'credit'].includes(d.kind)) bad('الفاتورة مبتتلغيش. اعمل إشعار دائن بدلها'); if (d.kind === 'quote') { run('UPDATE docs SET off=1 WHERE id=?', d.id); return { id: d.id }; }
      if (get("SELECT 1 x FROM docs WHERE ref=? AND off=0", d.id)) bad('الغي الدفعات اللي على الفاتورة دي الأول'); if (d.kind === 'payroll' && -balance('wages', 'AND emp=?', d.emp) < d.total) bad('المرتب ده اتدفع. الغي الدفعة الأول'); if (d.kind === 'advance' && balance('adv', 'AND emp=?', d.emp) < d.total) bad('جزء من السلفة اتخصم من مرتب. الغي المرتب الأول');
      const why = str(a.why, 200, 'سبب الإلغاء', true), on = today(); open(on);
      for (const m of all('SELECT * FROM moves WHERE doc=? ORDER BY id DESC', d.id)) { const i = row('items', m.item, 'الصنف'); if (i.qty - m.qty < 0 || i.worth - m.worth < 0 || (i.qty - m.qty === 0 && i.worth !== m.worth)) bad(`${i.name} اتصرف منه بعد كده. اعمل جرد للصنف بدل الإلغاء`); run('UPDATE items SET qty=qty-?, worth=worth-? WHERE id=?', m.qty, m.worth, m.item); run('INSERT INTO moves(doc,item,qty,worth) VALUES(?,?,?,?)', d.id, m.item, -m.qty, -m.worth); }
      write(d.id, { ...d, date: on }, all('SELECT * FROM journal WHERE doc=?', d.id).map((x) => [x.acc, -x.amt, x])); run('UPDATE docs SET off=1, body=json_set(body, \'$.why\', ?, \'$.offBy\', ?, \'$.offOn\', ?) WHERE id=?', why, me.name, on, d.id); return { id: d.id };
    },

    // ---- lists ----
    party(me, a) { const kind = ['client', 'supplier'].includes(a.kind) ? a.kind : bad('النوع مش مظبوط'), v = [str(a.name, 120, 'الاسم', true), str(a.phone, 30, 'الجوال'), vatno(a.vatno), str(a.address, 200, 'العنوان')]; if (a.id) { run('UPDATE parties SET name=?,phone=?,vatno=?,address=? WHERE id=?', ...v, row('parties', a.id, 'الاسم').id); return { id: Number(a.id) }; } return get('INSERT INTO parties(kind,name,phone,vatno,address) VALUES(?,?,?,?,?) RETURNING id', kind, ...v); },
    project(me, a) { const v = [str(a.name, 120, 'اسم المشروع', true), opt('parties', a.party, 'العميل'), money(a.value ?? 0, 'قيمة العقد', { zero: true }), a.start ? date(a.start) : '', str(a.note, 500, 'الملاحظة'), a.done ? 1 : 0]; if (a.id) { run('UPDATE projects SET name=?,party=?,value=?,start=?,note=?,done=? WHERE id=?', ...v, row('projects', a.id, 'المشروع').id); return { id: Number(a.id) }; } return get('INSERT INTO projects(name,party,value,start,note,done) VALUES(?,?,?,?,?,?) RETURNING id', ...v); },
    item(me, a) { const v = [str(a.name, 120, 'اسم الصنف', true), str(a.unit, 20, 'الوحدة'), money(a.price ?? 0, 'سعر البيع', { zero: true }), money(a.low ?? 0, 'حد التنبيه', { zero: true })]; if (a.id) { run('UPDATE items SET name=?,unit=?,price=?,low=? WHERE id=?', ...v, row('items', a.id, 'الصنف').id); return { id: Number(a.id) }; } return get('INSERT INTO items(name,unit,price,low) VALUES(?,?,?,?) RETURNING id', ...v); },
    person(me, a) { const v = [str(a.name, 120, 'الاسم', true), str(a.phone, 30, 'الجوال'), str(a.job, 60, 'الوظيفة'), money(a.salary ?? 0, 'المرتب', { zero: true }), money(a.extra ?? 0, 'البدلات', { zero: true }), a.start ? date(a.start) : '', str(a.idno, 30, 'رقم الإقامة'), a.idend ? date(a.idend) : '', a.active === false || a.active === 0 ? 0 : 1]; if (a.id) { run('UPDATE people SET name=?,phone=?,job=?,salary=?,extra=?,start=?,idno=?,idend=?,active=? WHERE id=?', ...v, row('people', a.id, 'الموظف').id); return { id: Number(a.id) }; } return get('INSERT INTO people(name,phone,job,salary,extra,start,idno,idend,active) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id', ...v); },
    attend(me, a) { const d = open(date(a.date)); for (const x of Array.isArray(a.list) ? a.list.slice(0, 500) : []) { const e = row('people', x.emp, 'الموظف'); if (!x.state) run('DELETE FROM days WHERE emp=? AND date=?', e.id, d); else run('INSERT OR REPLACE INTO days(emp,date,state,project) VALUES(?,?,?,?)', e.id, d, ['here', 'away', 'leave'].includes(x.state) ? x.state : bad('الحالة مش مظبوطة'), x.state === 'here' ? opt('projects', x.project, 'المشروع') : null); } return {}; },
    settings(me, a) {
      const tax = ['none', 'here', 'outside'].includes(a.tax) ? a.tax : bad('اختار حالة الضريبة'), no = vatno(a.vatno); if (tax !== 'none' && !no) bad('اكتب الرقم الضريبي'); const name = str(a.name, 80, 'اسم الشركة', true); if (tax === 'here' && !String(a.address ?? '').trim()) bad('اكتب عنوان الشركة، لازم يظهر في الفاتورة الضريبية');
      const lock = a.lock ? date(a.lock) : ''; if (lock && lock >= today()) bad('اقفل لحد يوم فات');
      for (const [k, v] of Object.entries({ name, vatno: no, address: str(a.address, 200, 'العنوان'), phone: str(a.phone, 30, 'الجوال'), terms: str(a.terms, 500, 'الشروط'), tax, lock })) run('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)', k, v); return {};
    },

    // ---- reading ----
    base(me) {
      const staff = me.role === 'staff', c = conf(), who = all("SELECT id,name,job,active,idend FROM people ORDER BY active DESC, name");
      const o = { me: { id: me.id, name: me.name, role: me.role }, conf: staff ? { name: c.name, tax: c.tax } : { ...c, rate: rate() }, today: today(), expenses: EXPENSES, accounts: ACCOUNTS, projects: all(`SELECT id,name,done${staff ? '' : ',party,value,start,note'} FROM projects ORDER BY done, id DESC`), items: all(`SELECT id,name,unit,qty,low${staff ? '' : ',price,worth'} FROM items ORDER BY name`), people: staff ? who.filter((p) => p.active).map(({ id, name, job }) => ({ id, name, job })) : who };
      return staff ? o : { ...o, parties: all("SELECT p.*, COALESCE((SELECT SUM(amt) FROM journal j WHERE j.party=p.id AND j.acc IN ('ar','ap')),0) bal FROM parties p ORDER BY p.name") };
    },
    home() {
      const m = today().slice(0, 7), t = profit(m + '-01', today()), soon = new Date(now() + 45 * 86400000).toISOString().slice(0, 10);
      return { cash: balance('cash'), bank: balance('bank'), ar: balance('ar'), ap: -balance('ap'), stock: balance('stock'), wages: -balance('wages'), month: t, projects: projects().filter((p) => !p.done), low: all('SELECT id,name,unit,qty FROM items WHERE low>0 AND qty<=low ORDER BY name'), ids: all("SELECT id,name,idend FROM people WHERE active=1 AND idend<>'' AND idend<=? ORDER BY idend", soon) };
    },
    docs(me, a) {
      const w = [], v = []; if (me.role === 'staff') { w.push('d.user=?'); v.push(me.id); }
      const kinds = String(a.kinds ?? '').split(',').filter((k) => /^[a-z]+$/.test(k)); if (kinds.length) { w.push(`d.kind IN (${kinds.map(() => '?').join()})`); v.push(...kinds); }
      for (const k of ['party', 'project', 'emp']) if (a[k]) { w.push(`d.${k}=?`); v.push(Number(a[k])); } if (a.before) { w.push('d.id<?'); v.push(Number(a.before)); }
      return all(`SELECT d.id,d.kind,d.no,d.date,d.net,d.vat,d.total,d.ext,d.pay,d.note,d.off,d.body,p.name party,j.name project,e.name emp,u.name user FROM docs d LEFT JOIN parties p ON p.id=d.party LEFT JOIN projects j ON j.id=d.project LEFT JOIN people e ON e.id=d.emp LEFT JOIN users u ON u.id=d.user ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.id DESC LIMIT 50`, ...v).map(({ body, ...d }) => { const b = JSON.parse(body); return { ...d, cat: b.cat, month: b.month, way: b.way, item: b.name }; });
    },
    doc(me, a) {
      const d = row('docs', a.id, 'العملية'); if (me.role === 'staff' && d.user !== me.id) bad('مش مسموحلك', 403); const refs = all('SELECT id,kind,no,date,total,pay,off FROM docs WHERE ref=? ORDER BY id', d.id), src = d.ref ? get('SELECT id,kind,no,date,ext FROM docs WHERE id=?', d.ref) : null;
      return { ...d, body: JSON.parse(d.body), party: d.party ? get('SELECT * FROM parties WHERE id=?', d.party) : null, project: d.project ? get('SELECT id,name FROM projects WHERE id=?', d.project) : null, emp: d.emp ? get('SELECT id,name FROM people WHERE id=?', d.emp) : null, user: get('SELECT name FROM users WHERE id=?', d.user)?.name, refs, src, left: ['invoice', 'bill'].includes(d.kind) ? paid(d) : 0 };
    },
    account(me, a) { // a customer's or supplier's statement
      const p = row('parties', a.id, 'الاسم'); let bal = 0; const list = all("SELECT j.id,j.date,j.amt,d.id doc,d.kind,d.no,d.ext,d.off FROM journal j JOIN docs d ON d.id=j.doc WHERE j.party=? AND j.acc IN ('ar','ap') ORDER BY j.date, j.id", p.id).map((x) => ({ ...x, bal: bal += x.amt })); return { party: p, list, bal };
    },
    projectInfo(me, a) { const p = projects(row('projects', a.id, 'المشروع').id)[0]; return { ...p, costs: all(`SELECT acc, SUM(amt) n FROM journal WHERE project=? AND acc NOT IN ('income','ar') GROUP BY acc ORDER BY n DESC`, p.id), days: get("SELECT COUNT(*) n FROM days WHERE project=? AND state='here'", p.id).n }; },
    day(me, a) { const d = date(a.date); return { date: d, list: all('SELECT emp,state,project FROM days WHERE date=?', d) }; },
    month(me, a) {
      const m = /^\d{4}-\d\d$/.test(a.month) ? a.month : today().slice(0, 7);
      return { month: m, list: all(`SELECT p.*, (SELECT COUNT(*) FROM days WHERE emp=p.id AND substr(date,1,7)=? AND state='here') here, (SELECT COUNT(*) FROM days WHERE emp=p.id AND substr(date,1,7)=? AND state='away') away, COALESCE((SELECT SUM(amt) FROM journal WHERE acc='adv' AND emp=p.id),0) adv, -COALESCE((SELECT SUM(amt) FROM journal WHERE acc='wages' AND emp=p.id),0) due,
        (SELECT id FROM docs WHERE kind='payroll' AND emp=p.id AND off=0 AND json_extract(body,'$.month')=?) doc FROM people p WHERE p.active=1 OR due<>0 ORDER BY p.name`, m, m, m) };
    },
    report(me, a) {
      const from = date(a.from), to = date(a.to); if (from > to) bad('أول المدة بعد آخرها');
      const v = (acc) => get('SELECT COALESCE(SUM(amt),0) n FROM journal WHERE acc=? AND date BETWEEN ? AND ?', acc, from, to).n, base = (k) => get(`SELECT COALESCE(SUM(net),0) n FROM docs WHERE kind=? AND date BETWEEN ? AND ? AND off=0`, k, from, to).n;
      return { from, to, profit: profit(from, to), vat: { out: -v('vat_out'), in: v('vat_in'), sales: base('invoice') - base('credit') }, trial: all('SELECT acc, SUM(amt) n FROM journal WHERE date<=? GROUP BY acc', to), projects: projects() };
    },
    journal(me, a) { return all(`SELECT j.id,j.date,j.acc,j.amt,d.kind,d.no,p.name party,r.name project,e.name emp,d.note FROM journal j JOIN docs d ON d.id=j.doc LEFT JOIN parties p ON p.id=j.party LEFT JOIN projects r ON r.id=j.project LEFT JOIN people e ON e.id=j.emp WHERE j.date BETWEEN ? AND ? ORDER BY j.id`, date(a.from), date(a.to)); },
  };
  function vatno(v) { const s = str(v, 20, 'الرقم الضريبي'); if (s && !/^3\d{13}3$/.test(s)) bad('الرقم الضريبي 15 رقم، أوله 3 وآخره 3'); return s; }
  // Names and numbers as they were on the day, so an old invoice prints the same after a change.
  function stamp(party) { const c = conf(), p = row('parties', party, 'الاسم'); return { tax: c.tax, seller: { name: c.name, vatno: c.vatno, address: c.address, phone: c.phone, terms: c.terms }, buyer: { name: p.name, vatno: p.vatno, address: p.address, phone: p.phone } }; }
  function profit(from, to) { const r = Object.fromEntries(all(`SELECT acc, SUM(amt) n FROM journal WHERE date BETWEEN ? AND ? AND acc IN (${PL.map(() => '?').join()}) GROUP BY acc`, from, to, ...PL).map((x) => [x.acc, x.n])), income = -(r.income ?? 0), costs = PL.slice(1).map((k) => [k, r[k] ?? 0]).filter((x) => x[1]); return { income, costs, spent: costs.reduce((n, x) => n + x[1], 0), net: income - costs.reduce((n, x) => n + x[1], 0) }; }
  function projects(id) { return all(`SELECT p.*, c.name client, COALESCE(-SUM(CASE WHEN j.acc='income' THEN j.amt END),0) billed, COALESCE(SUM(CASE WHEN j.acc NOT IN ('income','ar') THEN j.amt END),0) spent, COALESCE(SUM(CASE WHEN j.acc='ar' THEN j.amt END),0) due FROM projects p LEFT JOIN journal j ON j.project=p.id LEFT JOIN parties c ON c.id=p.party ${id ? 'WHERE p.id=?' : ''} GROUP BY p.id ORDER BY p.done, p.id DESC`, ...(id ? [id] : [])); }

  const MONEY = ['quote', 'invoice', 'credit', 'receipt', 'bill', 'payment', 'expense', 'use', 'count', 'owner', 'move', 'debt', 'advance', 'payroll', 'wage'];
  const STAFF = ['base', 'docs', 'doc', 'expense', 'use', 'attend', 'day'], OWNER = ['settings', 'owner'];
  return {
    today, conf,
    call(me, name, a = {}) {
      if (!Object.hasOwn(actions, name)) bad('طلب مش معروف', 404); if ((me.role === 'staff' && !STAFF.includes(name)) || (me.role !== 'owner' && OWNER.includes(name))) bad('مش مسموحلك', 403);
      return db.tx(() => (MONEY.includes(name) && once(a)) || actions[name](me, a));
    },
    dump: () => ({ app: 'hesab', v: 1, at: now(), tables: Object.fromEntries(TABLES.map((t) => [t, all(`SELECT * FROM ${t}`)])) }),
    load(b) {
      if (b?.app !== 'hesab' || b.v !== 1) bad('الملف ده مش نسخة احتياطية من البرنامج'); if (get('SELECT 1 x FROM users')) bad('البرنامج فيه بيانات');
      db.tx(() => { for (const t of TABLES) { const cols = all(`SELECT name FROM pragma_table_info('${t}')`).map((c) => c.name); for (const r of b.tables[t] ?? []) { const k = Object.keys(r); if (k.some((c) => !cols.includes(c))) bad('الملف فيه بيانات مش معروفة'); run(`INSERT INTO ${t}(${k.join()}) VALUES(${k.map(() => '?').join()})`, ...k.map((c) => r[c])); } } if (get('SELECT COALESCE(SUM(amt),0) n FROM journal').n !== 0 || !get("SELECT 1 x FROM users WHERE role='owner'")) bad('الملف ناقص'); });
    },
  };
}

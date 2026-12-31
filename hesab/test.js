import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite'; import { openBook, SCHEMA } from './src/core.js';
const NOW = Date.parse('2026-12-31T09:00:00Z');
function book() {
  const s = new DatabaseSync(':memory:'); s.exec(SCHEMA); const all = (q, ...a) => s.prepare(q).all(...a).map((r) => ({ ...r })); let deep = 0;
  const db = { all, run: (q, ...a) => { s.prepare(q).run(...a); }, tx: (f) => { if (deep) return f(); deep++; s.exec('BEGIN'); try { const r = f(); s.exec('COMMIT'); return r; } catch (e) { s.exec('ROLLBACK'); throw e; } finally { deep--; } } };
  const b = openBook(db, { now: () => NOW }); all("INSERT INTO users(name,username,pass,role) VALUES('o','o','x','owner'),('c','c','x','staff') RETURNING id"); let k = 0;
  const as = (role, id = 1) => (n, a = {}) => b.call({ id, name: 'أحمد', role }, n, { key: 'k' + ++k, ...a }), o = as('owner');
  const bal = (acc, w = '') => all(`SELECT COALESCE(SUM(amt),0) n FROM journal WHERE acc='${acc}' ${w}`)[0].n, sound = () => { assert.equal(all('SELECT COALESCE(SUM(amt),0) n FROM journal')[0].n, 0); assert.deepEqual(all('SELECT doc FROM journal GROUP BY doc HAVING SUM(amt)<>0'), []); assert.equal(all('SELECT COALESCE(SUM(worth),0) n FROM items')[0].n, bal('stock')); assert.deepEqual(all('SELECT i.id FROM items i WHERE qty<>COALESCE((SELECT SUM(qty) FROM moves WHERE item=i.id),0) OR worth<>COALESCE((SELECT SUM(worth) FROM moves WHERE item=i.id),0) OR qty<0 OR worth<0'), []); };
  return { b, o, as, all, bal, sound };
}
const L = (name, qty, price, item) => ({ name, qty: qty * 1000, price: price * 100, item });
const setup = (x, tax = 'here') => { x.o('settings', { name: 'شركة', vatno: tax === 'none' ? '' : '300000000000003', address: 'الرياض', tax }); return { c: x.o('party', { kind: 'client', name: 'عميل' }).id, s: x.o('party', { kind: 'supplier', name: 'مورد' }).id, i: x.o('item', { name: 'أسمنت', unit: 'كيس' }).id }; };

test('a whole job: buy, use, bill, collect, pay people', () => {
  const x = book(), { o, bal, sound } = x, { c, s, i } = setup(x), p = o('project', { name: 'فيلا', party: c, value: 5000000 }).id, q = o('project', { name: 'محل' }).id;
  o('owner', { amount: 1000000, pay: 'bank' });
  const b = o('bill', { party: s, lines: [L('', 100, 20, i)], vat: 30000 }).id; assert.deepEqual([bal('stock'), bal('vat_in'), bal('ap')], [200000, 30000, -230000]);
  o('payment', { ref: b, amount: 100000, pay: 'bank' }); assert.throws(() => o('payment', { ref: b, amount: 130001, pay: 'bank' }), /أكبر/);
  o('use', { project: p, lines: [{ item: i, qty: 30000 }] }); assert.equal(bal('cost'), 60000); assert.throws(() => o('use', { project: p, lines: [{ item: i, qty: 70001 }] }), /المخزن فيه 70/);
  const v = o('invoice', { party: c, project: p, lines: [L('أعمال', 1, 10000), L('', 10, 25, i)] }).id; assert.deepEqual([bal('ar'), bal('income'), bal('vat_out'), bal('cost')], [1178750, -1025000, -153750, 80000]);
  o('receipt', { ref: v, amount: 500000, pay: 'cash' }); assert.equal(o('doc', { id: v }).left, 678750); assert.throws(() => o('receipt', { ref: v, amount: 678751, pay: 'cash' }), /أكبر/);
  o('expense', { cat: 'fuel', amount: 11500, vat: 1500, pay: 'cash', project: p }); assert.equal(bal('x_fuel'), 10000);
  const e = o('person', { name: 'سعد', salary: 300000, extra: 30000 }).id; o('advance', { emp: e, amount: 50000, pay: 'cash' });
  for (const d of ['01', '02']) o('attend', { date: '2026-12-' + d, list: [{ emp: e, state: 'here', project: p }] }); o('attend', { date: '2026-12-03', list: [{ emp: e, state: 'here', project: q }] }); o('attend', { date: '2026-12-04', list: [{ emp: e, state: 'away' }] });
  o('payroll', { emp: e, month: '2026-12', less: 11000, back: 20000 }); assert.throws(() => o('payroll', { emp: e, month: '2026-12' }), /قبل كده/); assert.deepEqual([bal('salary'), bal('wages'), bal('adv')], [319000, -299000, 30000]); assert.equal(bal('salary', `AND project=${p}`), 212667); assert.equal(bal('salary', `AND project=${q}`), 106333);
  assert.throws(() => o('wage', { emp: e, amount: 299001, pay: 'cash' }), /المستحق/); o('wage', { emp: e, amount: 299000, pay: 'cash' }); sound();
  const r = o('report', { from: '2026-12-01', to: '2026-12-31' }); assert.equal(r.profit.net, 1025000 - 80000 - 10000 - 319000); assert.deepEqual(r.vat, { out: 153750, in: 31500, sales: 1025000 });
  const f = o('projectInfo', { id: p }); assert.deepEqual([f.billed, f.spent, f.due], [1025000, 80000 + 10000 + 212667, 678750]); assert.equal(o('account', { id: c }).bal, 678750); assert.equal(o('home').ids.length, 0);
});
test('invoices are corrected by credit notes only', () => {
  const x = book(), { o, bal, sound } = x, { c, s, i } = setup(x); o('bill', { party: s, lines: [L('', 3, 3.33, i)] }); const v = o('invoice', { party: c, lines: [L('', 3, 9, i)] }).id;
  assert.throws(() => o('cancel', { id: v, why: 'x' }), /إشعار/); assert.throws(() => o('credit', { ref: v, amount: 100, stock: true, note: 'a' }), /كله/); o('credit', { ref: v, amount: 1000, note: 'خصم' }); o('credit', { ref: v, note: 'الباقي' }); assert.deepEqual([bal('ar'), bal('income'), bal('vat_out')], [0, 0, 0]); assert.throws(() => o('credit', { ref: v, note: 'z' }), /كلها/);
  sound(); assert.throws(() => o('receipt', { ref: v, amount: 1, pay: 'cash' }), /أكبر/);
  const w = o('bill', { party: s, lines: [L('', 2, 5, i)] }).id, y = o('invoice', { party: c, lines: [L('', 2, 9, i)] }).id; o('credit', { ref: y, stock: true, note: 'رجع' }); assert.equal(x.all('SELECT qty FROM items')[0].qty, 2000); o('cancel', { id: w, why: 'غلط' }); sound(); assert.equal(bal('stock'), 0);
});
test('cancelling puts everything back, in order', () => {
  const x = book(), { o, bal, sound } = x, { s, i } = setup(x), p = o('project', { name: 'أ' }).id, b = o('bill', { party: s, lines: [L('', 10, 7, i)], now: 'cash' }).id; assert.equal(bal('ap'), 0); assert.throws(() => o('cancel', { id: b, why: 'x' }), /الدفعات/);
  o('cancel', { id: o('doc', { id: b }).refs[0].id, why: 'x' }); const u = o('use', { project: p, lines: [{ item: i, qty: 1000 }] }).id; assert.throws(() => o('cancel', { id: b, why: 'x' }), /جرد/); o('cancel', { id: u, why: 'x' }); o('cancel', { id: b, why: 'x' }); for (const a of ['cash', 'ap', 'stock', 'cost', 'vat_in']) assert.equal(bal(a), 0); assert.throws(() => o('cancel', { id: b, why: 'x' }), /ملغية/); sound();
  const e = o('person', { name: 'س', salary: 100000 }).id, a = o('advance', { emp: e, amount: 5000, pay: 'cash' }).id, r = o('payroll', { emp: e, month: '2026-11', back: 5000 }).id; assert.throws(() => o('cancel', { id: a, why: 'x' }), /السلفة/); const w = o('wage', { emp: e, amount: 95000, pay: 'cash' }).id; assert.throws(() => o('cancel', { id: r, why: 'x' }), /اتدفع/); o('cancel', { id: w, why: 'x' }); o('cancel', { id: r, why: 'x' }); o('cancel', { id: a, why: 'x' }); o('payroll', { emp: e, month: '2026-11' }); sound();
});
test('without a VAT number the tax is a cost, and nothing is charged', () => {
  const x = book(), { o, bal, sound } = x, { c, s, i } = setup(x, 'none'); o('bill', { party: s, lines: [L('', 3, 10, i), L('نقل', 1, 5)], vat: 525 }); assert.deepEqual([bal('vat_in'), bal('stock') + bal('cost')], [0, 4025]); const v = o('invoice', { party: c, lines: [L('شغل', 1, 100)] }).id; assert.equal(o('doc', { id: v }).total, 10000); sound();
  setup(x, 'outside'); assert.throws(() => o('invoice', { party: c, lines: [L('شغل', 1, 100)] }), /المعتمد/); assert.equal(o('doc', { id: o('invoice', { party: c, ext: 'INV-9', lines: [L('شغل', 1, 100)] }).id }).vat, 1500);
});
test('who may do what, double taps, closed periods, bad input', () => {
  const x = book(), { o, as, bal } = x, { c } = setup(x), w = as('staff', 2), k = as('accountant', 3);
  for (const n of ['home', 'invoice', 'report', 'party', 'payroll', 'account', 'journal', 'month', 'projectInfo', 'settings', 'cancel']) assert.throws(() => w(n), /مسموح/, n); for (const n of ['settings', 'owner']) assert.throws(() => k(n), /مسموح/); assert.ok(!('parties' in w('base')) && !('price' in (w('base').items[0])));
  const a = o('expense', { cat: 'rent', amount: 100, pay: 'bank' }).id; assert.throws(() => w('doc', { id: a }), /مسموح/); w('expense', { cat: 'fuel', amount: 200, pay: 'bank' }); assert.equal(bal('cash'), -200); assert.equal(w('docs').length, 1);
  assert.equal(o('receipt', { key: 'same', party: c, amount: 5, pay: 'cash' }).id, o('receipt', { key: 'same', party: c, amount: 5, pay: 'cash' }).id); assert.equal(bal('ar'), -5);
  o('settings', { name: 'ش', vatno: '300000000000003', address: 'a', tax: 'here', lock: '2026-11-30' }); assert.throws(() => o('expense', { cat: 'rent', amount: 1, pay: 'cash', date: '2026-11-30' }), /مقفولة/);
  for (const amount of [-1, 0, 1.5, NaN, '1e99', null, 'x']) assert.throws(() => o('expense', { cat: 'rent', amount, pay: 'cash' }), /مش مظبوط/); for (const d of ['2027-01-01', '2026-02-30', 'x']) assert.throws(() => o('expense', { cat: 'rent', amount: 1, pay: 'cash', date: d })); assert.throws(() => o('expense', { cat: 'toString', amount: 1, pay: 'cash' }), /نوع/); assert.throws(() => o('constructor'), /معروف/);
});
test('a backup opens in an empty book, whole', () => { const x = book(), { c } = setup(x); x.o('invoice', { party: c, lines: [L('a', 1, 5)], now: 'cash' }); const d = JSON.parse(JSON.stringify(x.b.dump())), s = new DatabaseSync(':memory:'); s.exec(SCHEMA); const db = { all: (q, ...a) => s.prepare(q).all(...a).map((r) => ({ ...r })), run: (q, ...a) => { s.prepare(q).run(...a); }, tx: (f) => f() }, y = openBook(db, { now: () => NOW }); y.load(d); assert.deepEqual(y.dump(), d); assert.throws(() => y.load(d), /بيانات/); });
test('a thousand random days stay balanced', () => {
  const x = book(), { o, sound } = x, { c, s, i } = setup(x), p = o('project', { name: 'أ' }).id, ids = []; let r = 7; const n = (m) => (r = (r * 48271) % 2147483647) % m;
  for (let k = 0; k < 1000; k++) try { const w = n(7); ids.push(w === 0 ? o('bill', { party: s, project: p, lines: [{ item: i, qty: 1 + n(9000), price: 1 + n(9999) }], vat: n(50) }).id : w === 1 ? o('use', { project: p, lines: [{ item: i, qty: 1 + n(5000) }] }).id : w === 2 ? o('invoice', { party: c, lines: [{ item: i, qty: 1 + n(3000), price: n(9999) }, { name: 'x', qty: 1000, price: 1 + n(9) }] }).id : w === 3 ? o('credit', { ref: ids[n(ids.length)], amount: 1 + n(5000), note: 'x' }).id : w === 4 ? o('cancel', { id: ids[n(ids.length)], why: 'x' }).id : w === 5 ? o('count', { item: i, qty: n(9000), cost: 500, note: 'x' }).id : o('receipt', { ref: ids[n(ids.length)], amount: 1 + n(900), pay: 'cash' }).id); } catch (e) { if (!e.code) throw e; }
  assert.ok(ids.length > 400); sound();
});

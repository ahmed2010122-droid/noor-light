// متجري — محرك المتجر والمنتجات. كل متجر كيان مستقل ببياناته.
export class Bad extends Error { constructor(m, code = 400) { super(m); this.code = code; } }

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'owner', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0, descr TEXT NOT NULL DEFAULT '', cat TEXT NOT NULL DEFAULT '', img TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT NOT NULL, what TEXT NOT NULL, at INTEGER NOT NULL);`;

// store-level settings with safe defaults
const SKEYS = ['name', 'about', 'phone', 'whatsapp', 'color', 'logo', 'currency', 'address', 'hours', 'delivery'];

export function openShop(db, clock = {}) {
  const now = () => clock.now ? clock.now() : Date.now();
  const all = (q, ...a) => db.all(q, ...a), one = (q, ...a) => db.all(q, ...a)[0], run = (q, ...a) => db.run(q, ...a);
  const bad = (m, c) => { throw new Bad(m, c); };
  const get = (k) => one('SELECT v FROM settings WHERE k=?', k)?.v;
  const set = (k, v) => run('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)', k, String(v ?? ''));
  const log = (who, what) => run('INSERT INTO logs(who,what,at) VALUES(?,?,?)', who, what, now());

  const str = (v, max, what, need) => { const s = String(v ?? '').trim().replace(/[\u202a-\u202e\u2066-\u2069]/g, ''); if (need && !s) bad(`اكتب ${what}`); if (s.length > max) bad(`${what} طويل زيادة`); return s; };
  const money = (v, what) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0 || n > 1e11) bad(`${what} مش مظبوط`); return n; };
  const phone = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[^\d+]/g, '').slice(0, 20);
  const img = (v) => { const s = String(v ?? ''); if (!s) return ''; if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) || s.length > 900000) bad('الصورة مش مناسبة، جرّب صورة أصغر'); return s; };
  const product = (id) => one('SELECT * FROM products WHERE id=?', Number(id)) ?? bad('المنتج مش موجود', 404);

  const conf = () => { const o = {}; for (const k of SKEYS) o[k] = get(k) ?? ''; if (!o.currency) o.currency = 'ريال'; return o; };
  const pubProduct = (p) => ({ id: p.id, name: p.name, price: p.price, descr: p.descr, cat: p.cat, img: p.img });

  const actions = {
    // ---- merchant dashboard ----
    base(me) { return { me: { name: me.name }, store: conf(), products: all('SELECT id,name,price,descr,cat,img,active,sort FROM products ORDER BY sort, id') }; },
    settings(me, a) {
      const name = str(a.name, 80, 'اسم المتجر', true);
      for (const [k, v] of Object.entries({ name, about: str(a.about, 600, 'الوصف'), whatsapp: phone(a.whatsapp), phone: phone(a.phone), color: /^#[0-9a-fA-F]{6}$/.test(a.color ?? '') ? a.color : (get('color') || '#0e7c66'), currency: str(a.currency, 10, 'العملة') || 'ريال', address: str(a.address, 200, 'العنوان'), hours: str(a.hours, 120, 'المواعيد'), delivery: str(a.delivery, 200, 'التوصيل') }))
        set(k, v);
      if ('logo' in a) set('logo', img(a.logo));
      log(me.name, 'عدّل بيانات المتجر'); return {};
    },
    product(me, a) {
      const v = [str(a.name, 120, 'اسم المنتج', true), money(a.price, 'السعر'), str(a.descr, 1000, 'الوصف'), str(a.cat, 60, 'التصنيف'), img(a.img), a.active === false || a.active === 0 ? 0 : 1, money(a.sort ?? 0, 'الترتيب')];
      if (a.id) { run('UPDATE products SET name=?,price=?,descr=?,cat=?,img=?,active=?,sort=? WHERE id=?', ...v, product(a.id).id); log(me.name, `عدّل المنتج ${v[0]}`); return { id: Number(a.id) }; }
      const { id } = one('INSERT INTO products(name,price,descr,cat,img,active,sort,created) VALUES(?,?,?,?,?,?,?,?) RETURNING id', ...v, now()); log(me.name, `ضاف المنتج ${v[0]}`); return { id };
    },
    dropProduct(me, a) { const p = product(a.id); run('DELETE FROM products WHERE id=?', p.id); log(me.name, `حذف المنتج ${p.name}`); return {}; },
    toggleProduct(me, a) { const p = product(a.id); run('UPDATE products SET active=? WHERE id=?', p.active ? 0 : 1, p.id); return { active: p.active ? 0 : 1 }; },
    log() { return all('SELECT who,what,at FROM logs ORDER BY id DESC LIMIT 50'); },
  };

  return {
    call(me, name, a = {}) { if (!Object.hasOwn(actions, name)) bad('طلب مش معروف', 404); return db.tx(() => actions[name](me, a)); },
    // public storefront data (no login)
    shop() { const c = conf(); const cats = [...new Set(all("SELECT cat FROM products WHERE active=1 AND cat<>'' ORDER BY sort,id").map((r) => r.cat))]; return { name: c.name, about: c.about, whatsapp: c.whatsapp, phone: c.phone, color: c.color || '#0e7c66', logo: c.logo, currency: c.currency || 'ريال', address: c.address, hours: c.hours, delivery: c.delivery, cats, products: all('SELECT id,name,price,descr,cat,img FROM products WHERE active=1 ORDER BY sort, id').map(pubProduct) }; },
    dump() { const o = { v: 1 }; for (const t of ['settings', 'users', 'products', 'logs']) o[t] = all(`SELECT * FROM ${t}`); return o; },
    load(d) { if (!d || typeof d !== 'object') bad('النسخة مش مظبوطة'); if (one('SELECT 1 x FROM products') || one('SELECT 1 x FROM users')) bad('فيه بيانات بالفعل'); db.tx(() => { for (const t of ['settings', 'users', 'products', 'logs']) for (const row of d[t] ?? []) { const ks = Object.keys(row); run(`INSERT INTO ${t}(${ks.join(',')}) VALUES(${ks.map(() => '?').join(',')})`, ...ks.map((k) => row[k])); } }); },
    log,
  };
}

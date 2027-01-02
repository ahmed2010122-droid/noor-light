// متجري — لوحة التاجر (إدارة المنتجات والإعدادات)
import { qrcode } from './qr.js';
const app = document.getElementById('app'), modal = document.getElementById('modal');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ST = (() => { const q = new URLSearchParams(location.search).get('s'); if (q && /^[A-Za-z0-9-]{8,20}$/.test(q)) { try { localStorage.setItem('st', q.toUpperCase()); } catch { /**/ } history.replaceState(null, '', location.pathname + location.hash); } try { return localStorage.getItem('st') || ''; } catch { return ''; } })();
let B = null, live = {};
let tt; const toast = (m, bad) => { const t = $('#toast'); t.textContent = m; t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', bad ? 4500 : 2500); };

async function call(name, body) {
  const r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1', 'X-Store': ST }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({ error: 'حصلت مشكلة. جرّب تاني' })); if (r.status === 401 && B) { B = null; gate(); } if (!r.ok) throw new Error(j.error || 'حصلت مشكلة. جرّب تاني'); return j;
}
const money = (n) => (n / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 });
const toHalalas = (v) => { const s = String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[,\s]/g, ''); if (!s) return 0; const m = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(s); if (!m) throw new Error('السعر مش مظبوط'); return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')); };
const plain = (n) => n ? String(n / 100) : '';
const guard = async (el, f) => { if (el?.disabled) return; if (el) el.disabled = true; try { await f(); } catch (e) { toast(e.message, true); } finally { if (el?.isConnected) el.disabled = false; } };
const cur = () => B?.store.currency || 'ريال';
const storeURL = () => `${location.origin}/?s=${ST}`;

function ask(title, html, ok = 'تمام', danger) {
  return new Promise((res) => { modal.innerHTML = `<div class="sheet"><h3>${esc(title)}</h3>${html}<div class="mbtns"><button class="btn line" data-no>إلغاء</button><button class="btn ${danger ? 'bad' : 'go'}" data-yes>${esc(ok)}</button></div></div>`; modal.className = 'on';
    const done = (v) => { modal.className = ''; modal.innerHTML = ''; res(v); };
    modal.onclick = (e) => { if (e.target === modal || e.target.closest('[data-no]')) done(false); if (e.target.closest('[data-yes]')) done(true); }; });
}
async function compress(file) {
  const i = await createImageBitmap(file).catch(() => { throw new Error('الملف ده مش صورة'); });
  const k = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement('canvas');
  c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
  let q = 0.8, d = c.toDataURL('image/jpeg', q); while (d.length > 800000 && q > 0.3) d = c.toDataURL('image/jpeg', q -= 0.15); return d;
}

// ---------- gate ----------
function gate(kind = 'login') {
  B = null;
  const pw = (l, n = 'password', a = 'new-password') => `<label>${l}<input type="password" name="${n}" dir="ltr" required minlength="8" autocomplete="${a}"></label>`;
  const user = `<label>اسم الدخول بالإنجليزي<input name="username" dir="ltr" autocapitalize="none" required placeholder="store1"></label>`;
  const G = {
    login: ['متجري', 'لوحة إدارة متجرك. ادخل بحسابك.', user + pw('كلمة السر', 'password', 'current-password'), 'دخول', '<button class="link" data-gate="recover">نسيت البيانات؟</button>'],
    recover: ['رجوع الحساب', 'اكتب كود الاسترجاع اللي ظهرلك أول مرة.', `<label>كود الاسترجاع<input name="code" dir="ltr" required></label>` + pw('كلمة سر جديدة'), 'رجّع الحساب', '<button class="link" data-gate="login">رجوع للدخول</button>'],
    setup: ['متجري', 'أول مرة؟ اعمل متجرك وحساب صاحبه.', `<label>اسم المتجر<input name="store" required maxlength="80" placeholder="متجر ...">` + `</label>` + `<label>اسمك<input name="name" required maxlength="60"></label>` + user + pw('كلمة السر، 8 حروف أو أكتر'), 'ابدأ', ''],
  }[kind];
  app.className = 'gated';
  app.innerHTML = `<div class="gate"><h1>${G[0]}</h1><p>${G[1]}</p><form data-g="${kind}">${G[2]}<button class="btn go">${G[3]}</button></form>${G[4]}</div>`;
}

// ---------- pages ----------
function nav(cur) { return `<nav>${[['products', '🛍️', 'المنتجات'], ['share', '🔗', 'مشاركة'], ['settings', '⚙️', 'الإعدادات'], ['account', '👤', 'الحساب']].map(([k, i, l]) => `<button data-go="${k}" class="${cur === k ? 'on' : ''}">${i}<span>${l}</span></button>`).join('')}</nav>`; }
function header(title, back) { return `<header>${back ? `<button class="ico" data-go="${back}">→</button>` : ''}<h1>${esc(title)}</h1></header>`; }

const pages = {
  products() {
    const list = B.products;
    const rows = list.length ? list.map((p) => `<div class="prow ${p.active ? '' : 'off'}">${p.img ? `<img src="${esc(p.img)}">` : '<div class="thumb">🛍️</div>'}<button class="pmain" data-go="edit/${p.id}"><b>${esc(p.name)}</b><span>${p.price ? money(p.price) + ' ' + esc(cur()) : 'السعر عند الطلب'}${p.cat ? ' · ' + esc(p.cat) : ''}</span></button><button class="tg" data-tog="${p.id}" title="إظهار/إخفاء">${p.active ? '👁️' : '🚫'}</button></div>`).join('') : '<p class="empty">لسه مفيش منتجات. دوس «منتج جديد» وابدأ.</p>';
    return `${header(B.store.name || 'المنتجات')}<main><div class="row"><button class="btn go" data-go="edit">➕ منتج جديد</button><a class="btn line" href="${storeURL()}" target="_blank">👁️ عاين المتجر</a></div><p class="count">${list.length} منتج</p>${rows}</main>${nav('products')}`;
  },
  edit(id) {
    const p = id ? B.products.find((x) => x.id === Number(id)) : null;
    live.img = p ? p.img : '';
    const cats = [...new Set(B.products.map((x) => x.cat).filter(Boolean))];
    return `${header(p ? 'تعديل منتج' : 'منتج جديد', 'products')}<main><form data-f="product" data-id="${id || ''}">
      <div class="imgbox" id="imgbox">${live.img ? `<img src="${esc(live.img)}"><button type="button" class="rm" data-rmimg>حذف الصورة</button>` : '<span>📷 اضغط لإضافة صورة</span>'}<input type="file" accept="image/*" data-img hidden></div>
      <label>اسم المنتج<input name="name" required maxlength="120" value="${esc(p?.name ?? '')}"></label>
      <label>السعر (اتركه فاضي لو «عند الطلب»)<input name="price" inputmode="decimal" dir="ltr" value="${p ? plain(p.price) : ''}"></label>
      <label>التصنيف (اختياري)<input name="cat" maxlength="60" list="cats" value="${esc(p?.cat ?? '')}" placeholder="مثلاً: مشروبات"></label><datalist id="cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <label>الوصف (اختياري)<textarea name="descr" rows="3" maxlength="1000">${esc(p?.descr ?? '')}</textarea></label>
      <label class="tick"><input type="checkbox" name="active" ${!p || p.active ? 'checked' : ''}> ظاهر في المتجر</label>
      <button class="btn go">احفظ المنتج</button>${id ? `<button type="button" class="btn bad" data-drop="${id}">احذف المنتج</button>` : ''}</form></main>`;
  },
  settings() {
    const s = B.store;
    return `${header('إعدادات المتجر', 'products')}<main><form data-f="settings">
      <div class="imgbox small" id="imgbox">${s.logo ? `<img src="${esc(s.logo)}"><button type="button" class="rm" data-rmimg>حذف الشعار</button>` : '<span>🖼️ شعار المتجر (اختياري)</span>'}<input type="file" accept="image/*" data-img hidden></div>
      <label>اسم المتجر<input name="name" required maxlength="80" value="${esc(s.name)}"></label>
      <label>نبذة قصيرة<textarea name="about" rows="2" maxlength="600">${esc(s.about)}</textarea></label>
      <label>رقم واتساب (بصيغة دولية، مثال 9665xxxxxxxx)<input name="whatsapp" dir="ltr" inputmode="tel" value="${esc(s.whatsapp)}" placeholder="9665xxxxxxxx"></label>
      <label>العملة<input name="currency" maxlength="10" value="${esc(s.currency)}"></label>
      <label>لون المتجر<input type="color" name="color" value="${/^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : '#0e7c66'}"></label>
      <label>العنوان (اختياري)<input name="address" maxlength="200" value="${esc(s.address)}"></label>
      <label>مواعيد العمل (اختياري)<input name="hours" maxlength="120" value="${esc(s.hours)}" placeholder="يوميًا 9ص - 11م"></label>
      <label>التوصيل (اختياري)<input name="delivery" maxlength="200" value="${esc(s.delivery)}" placeholder="توصيل داخل المدينة 15 ريال"></label>
      <button class="btn go">احفظ</button></form></main>${nav('settings')}`;
  },
  share() {
    const url = storeURL(); const c = qrcode(0, 'M'); c.addData(url); c.make(); const n = c.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
    const svg = `<svg class="qr" viewBox="0 0 ${n + 4} ${n + 4}"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path d="${d}"/></svg>`;
    return `${header('مشاركة المتجر', 'products')}<main><p class="lead">ده رابط متجرك. حطّه في البايو (إنستجرام/سناب/تيك توك) أو ابعته للزباين.</p>
      <div class="linkbox"><code dir="ltr">${esc(url)}</code></div>
      <div class="row"><button class="btn go" data-copy="${esc(url)}">📋 انسخ الرابط</button><a class="btn line" href="${url}" target="_blank">👁️ افتح المتجر</a></div>
      <div class="qrwrap">${svg}<p>امسح الكود للوصول للمتجر</p></div>
      <button class="btn line" data-share="${esc(url)}">📤 مشاركة عبر واتساب</button></main>${nav('share')}`;
  },
  account() {
    return `${header('الحساب', 'products')}<main><form data-f="password"><h3>اسم الدخول وكلمة المرور</h3>
      <label>اسم الدخول<input name="username" dir="ltr" autocapitalize="none" required value="${esc(live.username ?? '')}"></label>
      <label>كلمة سر جديدة (اتركها فاضية لو مش هتتغير)<input type="password" name="password" dir="ltr" minlength="8" autocomplete="new-password"></label>
      <label>كلمة المرور الحالية<input type="password" name="old" dir="ltr" required autocomplete="current-password"></label>
      <button class="btn go">احفظ التغيير</button></form>
      <button class="btn line" data-code>🔑 اطلب كود استرجاع جديد</button>
      <button class="btn bad" data-logout>تسجيل خروج</button></main>${nav('account')}`;
  },
};

// ---------- actions ----------
const send = {
  async login(v) { await call('login', v); await enter(); },
  async setup(v) { const r = await call('setup', v); await showCode(r.code); await enter(); },
  async recover(v) { const r = await call('recover', v); await ask('اسم الدخول', `<p class="code" dir="ltr">${esc(r.username)}</p>`, 'تمام'); await showCode(r.code); await enter(); },
  async product(v, f) {
    const id = f.dataset.id || null;
    const body = { id: id ? Number(id) : undefined, name: v.name, price: toHalalas(v.price), cat: v.cat, descr: v.descr, active: f.querySelector('[name=active]').checked, img: live.img ?? '' };
    await call('product', body); B = await call('base'); toast('المنتج اتحفظ'); location.hash = 'products';
  },
  async settings(v) { await call('settings', { ...v, logo: live.img ?? B.store.logo }); B = await call('base'); toast('البيانات اتحفظت'); draw(); },
  async password(v) { const r = await call('password', v); live.username = r.username; if (r.code) await showCode(r.code); toast('اتغيّرت البيانات'); draw(); },
};
async function showCode(code) { if (code) await ask('احفظ كود الاسترجاع', `<p>لو نسيت كلمة السر ده طريقك الوحيد ترجع. اكتبه عندك.</p><p class="code" dir="ltr">${esc(code)}</p>`, 'كتبته'); }

document.addEventListener('submit', (e) => { const f = e.target.closest('[data-f],[data-g]'); if (!f) return; e.preventDefault(); const kind = f.dataset.f || f.dataset.g; guard($('button.go', f), () => send[kind](Object.fromEntries(new FormData(f)), f)); });
document.addEventListener('click', (e) => {
  const t = e.target;
  const g = t.closest('[data-go]'); if (g && !g.href) { location.hash = g.dataset.go; return; }
  const gt = t.closest('[data-gate]'); if (gt) return gate(gt.dataset.gate);
  const ib = t.closest('#imgbox'); if (ib && !t.closest('[data-rmimg]')) return $('[data-img]', ib).click();
  if (t.closest('[data-rmimg]')) { e.stopPropagation(); live.img = ''; const bx = $('#imgbox'); bx.innerHTML = bx.classList.contains('small') ? '<span>🖼️ شعار المتجر (اختياري)</span>' : '<span>📷 اضغط لإضافة صورة</span>'; bx.insertAdjacentHTML('beforeend', '<input type="file" accept="image/*" data-img hidden>'); return; }
  const tog = t.closest('[data-tog]'); if (tog) return guard(null, async () => { await call('toggleProduct', { id: Number(tog.dataset.tog) }); B = await call('base'); draw(); });
  const dr = t.closest('[data-drop]'); if (dr) return guard(null, async () => { if (!await ask('حذف المنتج', '<p>متأكد تحذف المنتج ده نهائيًا؟</p>', 'احذف', true)) return; await call('dropProduct', { id: Number(dr.dataset.drop) }); B = await call('base'); toast('اتحذف'); location.hash = 'products'; });
  const cp = t.closest('[data-copy]'); if (cp) return navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast('اتنسخ'), () => toast('انسخه يدوي', true));
  const sh = t.closest('[data-share]'); if (sh) return window.open(`https://wa.me/?text=${encodeURIComponent('تفضّل متجرنا: ' + sh.dataset.share)}`, '_blank');
  if (t.closest('[data-code]')) return guard(null, async () => { const r = await call('newCode'); await showCode(r.code); });
  if (t.closest('[data-logout]')) return guard(null, async () => { if (!await ask('خروج', '<p>هتحتاج بياناتك عشان تدخل تاني.</p>', 'اخرج', true)) return; await call('logout'); gate(); });
});
document.addEventListener('change', (e) => { const inp = e.target.closest('[data-img]'); if (inp && inp.files[0]) guard(null, async () => { live.img = await compress(inp.files[0]); const bx = $('#imgbox'); bx.innerHTML = `<img src="${live.img}"><button type="button" class="rm" data-rmimg>حذف الصورة</button><input type="file" accept="image/*" data-img hidden>`; }); });
addEventListener('hashchange', draw);

function draw() {
  if (!B) return;
  const [p, id] = (location.hash.slice(1) || 'products').split('/');
  const fn = pages[p] || pages.products; app.className = ''; app.innerHTML = fn(id); scrollTo(0, 0);
}
async function enter() { B = await call('base'); try { live.username = (await call('self')).username; } catch { /**/ } draw(); }

(async () => {
  if (!ST) { app.className = 'gated'; app.innerHTML = '<div class="gate"><h1>متجري</h1><p>افتح لوحة المتجر من الرابط اللي وصلك.</p></div>'; return; }
  try { const s = await call('state'); if (s.empty) gate('setup'); else if (s.in) await enter(); else gate('login'); }
  catch (e) { app.className = 'gated'; app.innerHTML = `<div class="gate"><p>${esc(e.message)}</p></div>`; }
})();

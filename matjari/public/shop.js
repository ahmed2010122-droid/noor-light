// متجري — صفحة المتجر للزبون (عامة، من غير تسجيل دخول)
const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ST = (() => { const q = new URLSearchParams(location.search).get('s'); if (q && /^[A-Za-z0-9-]{8,20}$/.test(q)) { try { localStorage.setItem('st', q.toUpperCase()); } catch { /**/ } history.replaceState(null, '', location.pathname); } try { return localStorage.getItem('st') || ''; } catch { return ''; } })();
let S = null, cart = [], cat = '', view = 'grid';
let tt; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', 2500); };

async function call(name, body) {
  const r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1', 'X-Store': ST }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({ error: 'حصلت مشكلة' })); if (!r.ok) throw new Error(j.error || 'حصلت مشكلة'); return j;
}
const money = (n) => (n / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 });
const price = (n) => n > 0 ? `${money(n)} <span class="cur">${esc(S.currency)}</span>` : '<span class="ask">السعر عند الطلب</span>';
const count = () => cart.reduce((n, l) => n + l.qty, 0);
const total = () => cart.reduce((n, l) => n + l.qty * l.price, 0);
const save = () => { try { localStorage.setItem('cart_' + ST, JSON.stringify(cart)); } catch { /**/ } };
const loadCart = () => { try { cart = JSON.parse(localStorage.getItem('cart_' + ST) || '[]'); } catch { cart = []; } };

function add(id) { const p = S.products.find((x) => x.id === id); if (!p) return; const l = cart.find((x) => x.id === id); if (l) l.qty++; else cart.push({ id, name: p.name, price: p.price, qty: 1 }); save(); toast('اتضاف للسلة'); paintBar(); }
function setQty(id, d) { const l = cart.find((x) => x.id === id); if (!l) return; l.qty += d; if (l.qty <= 0) cart = cart.filter((x) => x.id !== id); save(); if (view === 'cart') drawCart(); paintBar(); }

function head() {
  return `<header class="shophead" style="--brand:${esc(S.color)}">
    <div class="hwrap">${S.logo ? `<img class="logo" src="${esc(S.logo)}" alt="">` : `<div class="logo ph">${esc((S.name || 'م').slice(0, 1))}</div>`}
    <div class="htext"><h1>${esc(S.name)}</h1>${S.about ? `<p>${esc(S.about)}</p>` : ''}</div></div>
    ${(S.address || S.hours || S.delivery) ? `<div class="meta">${S.address ? `<span>📍 ${esc(S.address)}</span>` : ''}${S.hours ? `<span>🕑 ${esc(S.hours)}</span>` : ''}${S.delivery ? `<span>🚚 ${esc(S.delivery)}</span>` : ''}</div>` : ''}</header>`;
}

function grid() {
  view = 'grid';
  const list = cat ? S.products.filter((p) => p.cat === cat) : S.products;
  const chips = S.cats.length ? `<div class="chips"><button class="${cat ? '' : 'on'}" data-cat="">الكل</button>${S.cats.map((c) => `<button class="${c === cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : '';
  const cards = list.length ? list.map((p) => `<button class="card" data-p="${p.id}">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : '<div class="noimg">🛍️</div>'}<div class="cinfo"><b>${esc(p.name)}</b><span class="pr">${price(p.price)}</span></div></button>`).join('') : '<p class="empty">لسه مفيش منتجات.</p>';
  app.className = '';
  app.innerHTML = `${head()}${chips}<div class="grid">${cards}</div>${bar()}`;
}

function detail(id) {
  const p = S.products.find((x) => x.id === id); if (!p) return grid();
  view = 'detail';
  app.innerHTML = `${head()}<div class="detail"><button class="back" data-back>→ رجوع</button>${p.img ? `<img class="big" src="${esc(p.img)}" alt="">` : '<div class="big noimg">🛍️</div>'}<div class="dinfo"><h2>${esc(p.name)}</h2><div class="pr big">${price(p.price)}</div>${p.descr ? `<p class="descr">${esc(p.descr)}</p>` : ''}<button class="addbtn" data-add="${p.id}">➕ أضف للسلة</button></div></div>${bar()}`;
}

function bar() { const n = count(); return `<div class="barwrap">${n ? `<button class="cartbar" data-cart><span>🛒 السلة (${n})</span><span>${money(total())} ${esc(S.currency)}</span></button>` : ''}</div>`; }
function paintBar() { const w = $('.barwrap'); if (w) w.outerHTML = bar(); }

function drawCart() {
  view = 'cart';
  if (!cart.length) return grid();
  const lines = cart.map((l) => `<div class="cline"><span class="cn">${esc(l.name)}<br><small>${price(l.price)}</small></span><span class="step"><button data-minus="${l.id}">−</button><b>${l.qty}</b><button data-plus="${l.id}">+</button></span><span class="lt">${l.price ? money(l.qty * l.price) : '—'}</span></div>`).join('');
  app.innerHTML = `${head()}<div class="cartpage"><button class="back" data-back>→ كمّل تسوّق</button><h2>سلة الطلب</h2>${lines}<div class="ctotal"><span>الإجمالي</span><b>${money(total())} ${esc(S.currency)}</b></div>
    <label>اسمك<input id="cname" maxlength="60" placeholder="اكتب اسمك"></label>
    <label>العنوان أو ملاحظات<textarea id="caddr" rows="2" maxlength="300" placeholder="الحي، الشارع، أقرب علامة... أو أي ملاحظة"></textarea></label>
    <button class="order" data-order>📲 اطلب على واتساب</button>
    <p class="hint">هيتفتح واتساب برسالة الطلب جاهزة، تبعتها للمتجر.</p></div>`;
}

function order() {
  if (!S.whatsapp) { toast('المتجر ما حطّش رقم واتساب'); return; }
  const name = $('#cname')?.value.trim() || '', addr = $('#caddr')?.value.trim() || '';
  let msg = `🛍️ طلب جديد من ${S.name}\n`;
  msg += '━━━━━━━━━━\n';
  for (const l of cart) msg += `• ${l.qty}× ${l.name}${l.price ? ` — ${money(l.qty * l.price)} ${S.currency}` : ''}\n`;
  msg += '━━━━━━━━━━\n';
  if (total()) msg += `الإجمالي: ${money(total())} ${S.currency}\n`;
  if (name) msg += `الاسم: ${name}\n`;
  if (addr) msg += `العنوان/ملاحظات: ${addr}\n`;
  const url = `https://wa.me/${S.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

document.addEventListener('click', (e) => {
  const t = e.target;
  const c = t.closest('[data-p]'); if (c) return detail(Number(c.dataset.p));
  if (t.closest('[data-back]')) return grid();
  if (t.closest('[data-cart]')) return drawCart();
  const ad = t.closest('[data-add]'); if (ad) return add(Number(ad.dataset.add));
  const ch = t.closest('[data-cat]'); if (ch) { cat = ch.dataset.cat; return grid(); }
  const mi = t.closest('[data-minus]'); if (mi) return setQty(Number(mi.dataset.minus), -1);
  const pl = t.closest('[data-plus]'); if (pl) return setQty(Number(pl.dataset.plus), 1);
  if (t.closest('[data-order]')) return order();
});

(async () => {
  if (!ST) { app.className = ''; app.innerHTML = '<div class="msg"><h1>متجري</h1><p>افتح المتجر من الرابط اللي وصلك.</p></div>'; return; }
  try { S = await call('shop'); document.title = S.name || 'متجري'; if (S.color) { document.documentElement.style.setProperty('--brand', S.color); document.querySelector('meta[name=theme-color]').setAttribute('content', S.color); } loadCart(); grid(); }
  catch (e) { app.className = ''; app.innerHTML = `<div class="msg"><h1>متجري</h1><p>${esc(e.message)}</p></div>`; }
})();

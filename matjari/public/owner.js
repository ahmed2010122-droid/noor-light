// متجري — لوحة المالك (البيع وتفعيل المتاجر)
const $ = (q, r = document) => r.querySelector(q), app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (t) => t ? new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
let me = null;

async function call(name, a = {}) {
  let r; try { r = await fetch('/api/hub/' + name, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(a) }); } catch { throw new Error('مفيش نت. اتأكد من الاتصال وجرّب تاني'); }
  const j = await r.json().catch(() => ({ error: 'حصلت مشكلة. جرّب تاني' })); if (!r.ok) throw new Error(j.error || 'حصلت مشكلة'); return j;
}
let tt; const toast = (s, bad) => { const t = $('#toast'); t.textContent = s; t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', bad ? 5000 : 2800); };
window.toast = toast;
const link = (code) => location.origin + '/manage.html?s=' + code; // المتجر يفتح لوحته من الرابط ده
const inp = (label, n, v = '', more = '') => `<label>${label}<input name="${n}" value="${esc(v)}" autocomplete="off" ${more}></label>`;
const pw = (label, n = 'password', a = 'new-password') => `<label>${label}<input name="${n}" type="password" dir="ltr" required minlength="8" autocomplete="${a}"></label>`;
const user = inp('اسم الدخول بالإنجليزي', 'username', '', 'required dir="ltr" autocapitalize="none"');

const ask = (title, body, yes, bad) => new Promise((ok) => { const d = document.createElement('dialog'); d.innerHTML = `<form class="col" method="dialog"><h2>${title}</h2>${body}<div class="row"><button value="no" class="btn line">إلغاء</button><button value="yes" class="btn ${bad ? 'bad' : 'go'}">${yes}</button></div></form>`; document.body.append(d); d.onclose = () => { ok(d.returnValue === 'yes' ? Object.fromEntries(new FormData($('form', d))) : null); d.remove(); }; d.showModal(); });
async function showCode(code) { await ask('كود الاسترجاع — احفظه', `<p>ده الكود اللي بيرجّعلك حسابك لو نسيت كلمة السر. اكتبه في مكان أمان، ومش هيظهر تاني.</p><p class="code" dir="ltr">${esc(code)}</p>`, 'كتبته في مكان أمان'); }

function gate(kind = 'login') {
  const G = {
    login: ['متجري — لوحة المالك', 'ادخل بحسابك عشان تدير المتاجر.', user + pw('كلمة السر', 'password', 'current-password'), 'دخول', '<button class="link" data-a="gate" data-id="recover">نسيت اليوزر أو كلمة السر؟</button>'],
    setup: ['متجري — لوحة المالك', 'أول مرة؟ اعمل حساب المالك (إنت). بعدها إنت اللي بتفتح المتاجر وتديهم روابطهم.', inp('اسمك', 'name', '', 'required maxlength="60"') + user + pw('كلمة السر'), 'ابدأ', ''],
    recover: ['رجوع حسابك', 'اكتب كود الاسترجاع اللي ظهرلك أول مرة، والبرنامج هيقولك اليوزر.', inp('كود الاسترجاع', 'code', '', 'required dir="ltr"') + pw('كلمة سر جديدة'), 'رجّع الحساب', '<button class="link" data-a="gate" data-id="login">رجوع للدخول</button>'],
  }[kind];
  app.innerHTML = `<div class="gate"><h1>${G[0]}</h1><p>${G[1]}</p><form class="col" data-form="${kind}">${G[2]}<button class="btn go">${G[3]}</button></form>${G[4]}</div>`;
}

async function dashboard() {
  const list = await call('stores');
  app.innerHTML = `<header><h1>المتاجر</h1><span class="who">${esc(me.username)}<button data-a="logout">تسجيل خروج</button></span></header>
    <main><div class="list"><div class="row wrap"><button class="btn go" data-a="newStore">+ متجر جديد</button><button class="btn line" data-a="backupAll">نسخة احتياطية</button><button class="btn line" data-a="account">حسابي</button></div>
    ${list.length ? list.map((c) => card(c)).join('') : '<p class="none">لسه مفيش متاجر. دوس «متجر جديد» عشان تبدأ.</p>'}</div></main>`;
}
const MONTHS = [[0, 'من غير حد (اشتراك مفتوح)'], [1, 'شهر'], [3, '3 شهور'], [6, '6 شهور'], [12, 'سنة']];
const subSelect = (def = 1) => `<label>مدة الاشتراك<select name="months">${MONTHS.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
const expired = (c) => c.until && Date.now() > c.until;
const card = (c) => `<div class="card col ${c.active && !expired(c) ? '' : 'off'}" data-code="${c.code}" data-until="${c.until || 0}">
  <div class="row"><b class="grow">${esc(c.name)}</b>${!c.active ? '<span class="tag bad">موقوف</span>' : expired(c) ? '<span class="tag bad">انتهى الاشتراك</span>' : c.setup ? '<span class="tag ok">شغّال</span>' : '<span class="tag">بانتظار التسجيل</span>'}</div>
  <p class="soft">الكود <bdi>${esc(c.code)}</bdi>${c.setup ? ` · ${c.products} منتج${c.seen ? ` · آخر دخول ${day(c.seen)}` : ''}` : ''} · ${c.until ? 'الاشتراك لحد ' + day(c.until) : 'اشتراك مفتوح'}</p>
  <div class="row wrap"><button class="btn line" data-a="copy">نسخ رابط الإدارة</button><button class="btn line" data-a="shop">رابط المتجر للزباين</button><button class="btn line" data-a="renew">تجديد الاشتراك</button><button class="btn line" data-a="rename">تغيير الاسم</button><button class="btn line" data-a="toggle">${c.active ? 'قفل' : 'فتح'}</button><button class="btn line bad" data-a="del">حذف</button></div></div>`;

const A = {
  async newStore() {
    const a = await ask('متجر جديد', `${inp('اسم المتجر', 'name', '', 'required maxlength="80" placeholder="متجر فلان"')}${subSelect(1)}<p class="soft">هيطلع رابط خاص بالمتجر، تبعته لصاحبه، وهو يعمل حسابه ويضيف منتجاته.</p>`, 'اعمل المتجر');
    if (!a) return; const r = await call('createStore', { name: a.name, months: Number(a.months) || 0 }); await share(r.code, a.name, true); dashboard();
  },
  async backupAll() {
    toast('بنجهّز النسخة، استنى شوية...'); const r = await call('backupAll'); const text = JSON.stringify(r), fname = 'matjari-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    if (window.Admin && Admin.save) { Admin.save(fname, text); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('النسخة نزلت، احفظها في مكان آمن');
  },
  async renew(c) {
    const now = Number(c.until) || 0, a = await ask('تجديد الاشتراك', `<p class="soft">${now && now > Date.now() ? 'الاشتراك الحالي لحد ' + day(now) + '. التجديد بيضيف فوقه.' : 'المتجر ' + (now ? 'اشتراكه انتهى' : 'من غير اشتراك محدد دلوقتي') + '.'}</p>${subSelect(1)}`, 'جدّد'); if (!a) return;
    const r = await call('renew', { code: c.code, months: Number(a.months) || 0 }); toast(r.until ? 'اتجدّد لحد ' + day(r.until) : 'بقى اشتراك مفتوح'); dashboard();
  },
  async copy(c) { await share(c.code, name(c)); },
  async shop(c) { const url = location.origin + '/?s=' + c.code; let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch { /**/ } await ask('رابط المتجر للزباين', `<p class="soft">ده الرابط اللي التاجر يحطّه في البايو للزباين. التاجر كمان يلاقيه جوه لوحته في «مشاركة».</p><p class="code" dir="ltr" style="word-break:break-all">${esc(url)}</p>${ok ? '<p class="green">اتنسخ خلاص.</p>' : ''}`, 'تمام'); },
  async rename(c) { const a = await ask('تغيير اسم المتجر', inp('الاسم', 'name', name(c), 'required maxlength="80"'), 'احفظ'); if (!a) return; await call('renameStore', { code: c.code, name: a.name }); toast('الاسم اتغير'); dashboard(); },
  async toggle(c) { const on = c.classList.contains('off'); if (!on && !await ask('قفل المتجر', '<p>مش هيقدر يدخل لحد ما تفتحه تاني، والمتجر مش هيظهر للزباين. البيانات بتفضل محفوظة.</p>', 'اقفل', true)) return; await call('setActive', { code: c.code, active: on }); toast(on ? 'اتفتح' : 'اتقفل'); dashboard(); },
  async del(c) { const a = await ask('حذف المتجر', `<p>ده بيمسح المتجر <b>${esc(name(c))}</b> وكل منتجاته نهائيًا، ومش هيرجع. اكتب <b>حذف</b> للتأكيد.</p>${inp('', 'ok', '', 'required placeholder="حذف"')}`, 'احذف نهائي', true); if (!a) return; if (a.ok.trim() !== 'حذف') return toast('مكتبتش «حذف»', true); await call('deleteStore', { code: c.code }); toast('اتحذف'); dashboard(); },
  async account() {
    const { username } = await call('self');
    const a = await ask('حسابي', `${inp('اسم الدخول', 'username', username, 'required dir="ltr" autocapitalize="none"')}<label>كلمة مرور جديدة (سيبها فاضية لو مش هتتغير)<input name="password" type="password" dir="ltr" minlength="8" autocomplete="new-password"></label><label>كلمة المرور الحالية<input name="old" type="password" dir="ltr" required autocomplete="current-password"></label>`, 'احفظ');
    if (!a) return; const r = await call('password', a); if (r.code) { await ask('اليوزر اتغير', `<p>اليوزر الجديد:</p><p class="code" dir="ltr">${esc(r.username)}</p>`, 'تمام'); await showCode(r.code); } me.username = r.username ?? me.username; toast('اتحفظ'); dashboard();
  },
  async logout() { if (!await ask('تسجيل خروج', '<p>هتحتاج اليوزر وكلمة المرور عشان تدخل تاني.</p>', 'اخرج', true)) return; await call('logout'); me = null; gate(); },
};
const name = (c) => c.querySelector('b').textContent;
async function share(code, nm, fresh) {
  const url = link(code); let copied = false; try { await navigator.clipboard.writeText(url); copied = true; } catch { /**/ }
  await ask(fresh ? 'المتجر اتعمل ✅' : 'رابط إدارة المتجر', `<p>${esc(nm)}</p><p class="soft">ده رابط إدارة المتجر. ابعته لصاحبه، وهو يفتحه ويعمل حسابه ويضيف منتجاته، وبعدين يشارك رابط المتجر مع زباينه. أي حد معاه الرابط يقدر يعمل الحساب الأول، فابعته للشخص الصح بس.</p><p class="code" dir="ltr" style="word-break:break-all">${esc(url)}</p>${copied ? '<p class="green">اتنسخ خلاص، تقدر تلزقه في واتساب.</p>' : '<p class="soft">انسخه بإيدك من فوق.</p>'}`, 'تمام');
}

document.addEventListener('submit', async (e) => {
  const kind = e.target.dataset.form; if (!kind) return; e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); const btn = $('.go', e.target); btn.disabled = true;
  try {
    if (kind === 'setup') { const r = await call('setup', v); await showCode(r.code); me = { username: v.username }; dashboard(); }
    else if (kind === 'login') { await call('login', v); me = await call('self'); dashboard(); }
    else if (kind === 'recover') { const r = await call('recover', v); await ask('اليوزر بتاعك', `<p class="code" dir="ltr">${esc(r.username)}</p>`, 'كتبته'); await showCode(r.code); me = { username: r.username }; dashboard(); }
  } catch (err) { toast(err.message, true); btn.disabled = false; }
});
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-a=gate]'); if (g) return gate(g.dataset.id);
  const b = e.target.closest('[data-a]'); if (!b || !A[b.dataset.a]) return; const cardEl = b.closest('[data-code]');
  A[b.dataset.a]({ ...(cardEl ? { code: cardEl.dataset.code, until: Number(cardEl.dataset.until) || 0, classList: cardEl.classList, querySelector: (s) => cardEl.querySelector(s) } : {}) }).catch((err) => toast(err.message, true));
});

try { const s = await call('state'); if (s.empty) gate('setup'); else if (s.in) { me = await call('self'); dashboard(); } else gate(); }
catch (e) { app.innerHTML = `<p class="none">${esc(e.message)}</p>`; }

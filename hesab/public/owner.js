// The reseller's control panel: the super-admin account, and the list of companies.
const $ = (q, r = document) => r.querySelector(q), app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (t) => t ? new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
let me = null;

async function call(name, a = {}) {
  let r; try { r = await fetch('/api/hub/' + name, { method: 'POST', headers: { 'X-App': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(a) }); } catch { throw new Error('مفيش نت. اتأكد من الاتصال وجرّب تاني'); }
  const j = await r.json().catch(() => ({ error: 'حصلت مشكلة. جرّب تاني' })); if (!r.ok) throw new Error(j.error || 'حصلت مشكلة'); return j;
}
let tt; const toast = (s, bad) => { const t = $('#toast'); t.textContent = s; t.className = bad ? 'on bad' : 'on'; clearTimeout(tt); tt = setTimeout(() => t.className = '', bad ? 5000 : 2800); };
window.toast = toast; // so the Android wrapper can show a message after saving a backup
const link = (code) => location.origin + '/?c=' + code;
const inp = (label, n, v = '', more = '') => `<label>${label}<input name="${n}" value="${esc(v)}" autocomplete="off" ${more}></label>`;
const pw = (label, n = 'password', a = 'new-password') => `<label>${label}<input name="${n}" type="password" dir="ltr" required minlength="8" autocomplete="${a}"></label>`;
const user = inp('اسم الدخول بالإنجليزي', 'username', '', 'required dir="ltr" autocapitalize="none"');

const ask = (title, body, yes, bad) => new Promise((ok) => { const d = document.createElement('dialog'); d.innerHTML = `<form class="col" method="dialog"><h2>${title}</h2>${body}<div class="row"><button value="no" class="btn line">إلغاء</button><button value="yes" class="btn ${bad ? 'bad' : 'go'}">${yes}</button></div></form>`; document.body.append(d); d.onclose = () => { ok(d.returnValue === 'yes' ? Object.fromEntries(new FormData($('form', d))) : null); d.remove(); }; d.showModal(); });

async function showCode(code) { await ask('كود الاسترجاع — احفظه', `<p>ده الكود اللي بيرجّعلك حسابك لو نسيت كلمة السر. اكتبه في مكان أمان، ومش هيظهر تاني.</p><p class="code" dir="ltr">${esc(code)}</p>`, 'كتبته في مكان أمان'); }

function gate(kind = 'login') {
  const G = {
    login: ['Mr Account — لوحة المالك', 'ادخل بحسابك عشان تدير الشركات.', user + pw('كلمة السر', 'password', 'current-password'), 'دخول', '<button class="link" data-a="gate" data-id="recover">نسيت اليوزر أو كلمة السر؟</button>'],
    setup: ['Mr Account — لوحة المالك', 'أول مرة؟ اعمل حساب المالك (إنت). بعدها إنت اللي بتفتح الشركات وتديهم روابطهم.', inp('اسمك', 'name', '', 'required maxlength="60"') + user + pw('كلمة السر'), 'ابدأ', ''],
    recover: ['رجوع حسابك', 'اكتب كود الاسترجاع اللي ظهرلك أول مرة، والبرنامج هيقولك اليوزر.', inp('كود الاسترجاع', 'code', '', 'required dir="ltr"') + pw('كلمة سر جديدة'), 'رجّع الحساب', '<button class="link" data-a="gate" data-id="login">رجوع للدخول</button>'],
  }[kind];
  app.innerHTML = `<div class="gate"><h1>${G[0]}</h1><p>${G[1]}</p><form class="col" data-form="${kind}">${G[2]}<button class="btn go">${G[3]}</button></form>${G[4]}</div>`;
}

async function dashboard() {
  const list = await call('companies');
  app.innerHTML = `<header><h1>الشركات</h1><span class="who">${esc(me.username)}<button data-a="logout">تسجيل خروج</button></span></header>
    <main><div class="list"><div class="row wrap"><button class="btn go" data-a="newCompany">+ شركة جديدة</button><button class="btn line" data-a="backupAll">نسخة احتياطية</button><button class="btn line" data-a="account">حسابي</button></div>
    ${list.length ? list.map((c) => card(c)).join('') : '<p class="none">لسه مفيش شركات. دوس «شركة جديدة» عشان تبدأ.</p>'}</div></main>`;
}
const FEAT = [['sale', 'الفواتير والمبيعات'], ['pos', 'نقطة البيع'], ['buy', 'المشتريات والموردين'], ['stock', 'المخزن'], ['hr', 'الموظفين والمرتبات'], ['job', 'المشاريع'], ['cost', 'المصاريف'], ['book', 'القيود والمحاسبة'], ['view', 'التقارير والقوائم']];
const ALLFEAT = FEAT.map(([k]) => k);
const MONTHS = [[0, 'من غير حد (اشتراك مفتوح)'], [1, 'شهر'], [3, '3 شهور'], [6, '6 شهور'], [12, 'سنة']];
const planBox = (on, seats) => `<fieldset class="perms"><legend>المزايا المفتوحة للشركة</legend>${FEAT.map(([k, l]) => `<label class="tick"><input type="checkbox" name="f_${k}" ${on.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}<p class="soft">اللي تشيل علامته الشركة متشوفوش. «نقطة البيع» بتحتاج «الفواتير والمبيعات».</p></fieldset><label>عدد المستخدمين المسموح (0 = من غير حد)<input name="seats" type="number" min="0" max="1000" inputmode="numeric" value="${Number(seats) || 0}"></label>`;
const subSelect = (def = 1) => `<label>مدة الاشتراك<select name="months">${MONTHS.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
const readFeats = (v) => ALLFEAT.filter((k) => v['f_' + k]);
const expired = (c) => c.until && Date.now() > c.until;
const card = (c) => `<div class="card col ${c.active && !expired(c) ? '' : 'off'}" data-code="${c.code}" data-features="${esc(c.features ?? '')}" data-seats="${c.seats || 0}" data-until="${c.until || 0}">
  <div class="row"><b class="grow">${esc(c.name)}</b>${!c.active ? '<span class="tag bad">موقوفة</span>' : expired(c) ? '<span class="tag bad">انتهى الاشتراك</span>' : c.setup ? '<span class="tag ok">شغّالة</span>' : '<span class="tag">بانتظار التسجيل</span>'}</div>
  <p class="soft">الكود <bdi>${esc(c.code)}</bdi>${c.setup ? ` · ${c.users}${c.seats ? '/' + c.seats : ''} مستخدم${c.seen ? ` · آخر دخول ${day(c.seen)}` : ''}` : ''} · ${c.features ? c.features.split(',').length + ' ميزة' : 'كل المزايا'} · ${c.until ? 'الاشتراك لحد ' + day(c.until) : 'اشتراك مفتوح'}</p>
  <div class="row wrap"><button class="btn line" data-a="copy">نسخ الرابط</button><button class="btn line" data-a="renew">تجديد الاشتراك</button><button class="btn line" data-a="editFeats">المزايا والمستخدمين</button><button class="btn line" data-a="rename">تغيير الاسم</button><button class="btn line" data-a="toggle">${c.active ? 'قفل' : 'فتح'}</button><button class="btn line bad" data-a="del">حذف</button></div></div>`;

const A = {
  async newCompany() {
    const a = await ask('شركة جديدة', `${inp('اسم الشركة', 'name', '', 'required maxlength="80" placeholder="شركة فلان للمقاولات"')}${planBox(ALLFEAT, 0)}${subSelect(1)}<p class="soft">هيطلع رابط خاص بالشركة، تبعته لصاحبها، وهو يعمل حسابه ويدخل بياناته.</p>`, 'اعمل الشركة');
    if (!a) return; const feats = readFeats(a); if (!feats.length) return toast('اختار ميزة واحدة على الأقل', true); const r = await call('createCompany', { name: a.name, features: feats, seats: Number(a.seats) || 0, months: Number(a.months) || 0 }); await share(r.code, a.name, true); dashboard();
  },
  async editFeats(c) {
    const cur = String(c.feats ?? '').split(',').filter(Boolean); const a = await ask('المزايا والمستخدمين', planBox(cur.length ? cur : ALLFEAT, c.seats), 'احفظ'); if (!a) return;
    const feats = readFeats(a); if (!feats.length) return toast('اختار ميزة واحدة على الأقل', true); await call('setPlan', { code: c.code, features: feats, seats: Number(a.seats) || 0 }); toast('اتحدّثت'); dashboard();
  },
  async backupAll() {
    toast('بنجهّز النسخة، استنى شوية...'); const r = await call('backupAll'); const text = JSON.stringify(r), fname = 'mr-account-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    if (window.Admin && Admin.save) { Admin.save(fname, text); return; } // the app saves or shares it
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('النسخة نزلت، احفظها في مكان آمن');
  },
  async renew(c) {
    const now = Number(c.until) || 0, a = await ask('تجديد الاشتراك', `<p class="soft">${now && now > Date.now() ? 'الاشتراك الحالي لحد ' + day(now) + '. التجديد بيضيف فوقه.' : 'الشركة ' + (now ? 'اشتراكها انتهى' : 'من غير اشتراك محدد دلوقتي') + '.'}</p>${subSelect(1)}`, 'جدّد'); if (!a) return;
    const r = await call('renew', { code: c.code, months: Number(a.months) || 0 }); toast(r.until ? 'اتجدّد لحد ' + day(r.until) : 'بقى اشتراك مفتوح'); dashboard();
  },
  async copy(c) { await share(c.code, name(c)); },
  async rename(c) { const a = await ask('تغيير اسم الشركة', inp('الاسم', 'name', name(c), 'required maxlength="80"'), 'احفظ'); if (!a) return; await call('renameCompany', { code: c.code, name: a.name }); toast('الاسم اتغير'); dashboard(); },
  async toggle(c) { const on = c.classList.contains('off'); if (!on && !await ask('قفل الشركة', '<p>مش هيقدروا يدخلوا لحد ما تفتحها تاني. بياناتهم بتفضل محفوظة.</p>', 'اقفل', true)) return; await call('setActive', { code: c.code, active: on }); toast(on ? 'اتفتحت' : 'اتقفلت'); dashboard(); },
  async del(c) { const a = await ask('حذف الشركة', `<p>ده بيمسح الشركة <b>${esc(name(c))}</b> وكل بياناتها نهائيًا، ومش هترجع. اكتب <b>حذف</b> للتأكيد.</p>${inp('', 'ok', '', 'required placeholder="حذف"')}`, 'احذف نهائي', true); if (!a) return; if (a.ok.trim() !== 'حذف') return toast('مكتبتش «حذف»', true); await call('deleteCompany', { code: c.code }); toast('اتحذفت'); dashboard(); },
  async account() {
    const { username } = await call('self');
    const a = await ask('حسابي', `${inp('اسم الدخول', 'username', username, 'required dir="ltr" autocapitalize="none"')}<label>كلمة مرور جديدة (سيبها فاضية لو مش هتتغير)<input name="password" type="password" dir="ltr" minlength="8" autocomplete="new-password"></label><label>كلمة المرور الحالية<input name="old" type="password" dir="ltr" required autocomplete="current-password"></label>`, 'احفظ');
    if (!a) return; const r = await call('password', a); if (r.code) { await ask('اليوزر اتغير', `<p>اليوزر الجديد:</p><p class="code" dir="ltr">${esc(r.username)}</p>`, 'تمام'); await showCode(r.code); } me.username = r.username ?? me.username; toast('اتحفظ'); dashboard();
  },
  async logout() { if (!await ask('تسجيل خروج', '<p>هتحتاج اليوزر وكلمة المرور عشان تدخل تاني.</p>', 'اخرج', true)) return; await call('logout'); me = null; gate(); },
};
const name = (c) => c.querySelector('b').textContent;
async function share(code, nm, fresh) {
  const url = link(code);
  let copied = false; try { await navigator.clipboard.writeText(url); copied = true; } catch { /* no clipboard */ }
  await ask(fresh ? 'الشركة اتعملت ✅' : 'رابط الشركة', `<p>${esc(nm)}</p><p class="soft">ده رابط الشركة. ابعته لصاحبها، وهو يفتحه ويعمل حسابه ويدخل بياناته. أي حد معاه الرابط يقدر يعمل الحساب الأول، فابعته للشخص الصح بس.</p><p class="code" dir="ltr" style="word-break:break-all">${esc(url)}</p>${copied ? '<p class="green">اتنسخ خلاص، تقدر تلزقه في واتساب.</p>' : '<p class="soft">انسخه بإيدك من فوق.</p>'}`, 'تمام');
}

document.addEventListener('submit', async (e) => {
  const kind = e.target.dataset.form; if (!kind) return; e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); const btn = $('.go', e.target); btn.disabled = true;
  try {
    if (kind === 'setup') { const r = await call('setup', v); await showCode(r.code); me = { username: v.username }; dashboard(); }
    else if (kind === 'login') { await call('login', v); me = await call('self').then((x) => x); dashboard(); }
    else if (kind === 'recover') { const r = await call('recover', v); await ask('اليوزر بتاعك', `<p class="code" dir="ltr">${esc(r.username)}</p>`, 'كتبته'); await showCode(r.code); me = { username: r.username }; dashboard(); }
  } catch (err) { toast(err.message, true); btn.disabled = false; }
});
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-a=gate]'); if (g) return gate(g.dataset.id);
  const b = e.target.closest('[data-a]'); if (!b || !A[b.dataset.a]) return; const cardEl = b.closest('[data-code]');
  A[b.dataset.a]({ ...(cardEl ? { code: cardEl.dataset.code, feats: cardEl.dataset.features, seats: Number(cardEl.dataset.seats) || 0, until: Number(cardEl.dataset.until) || 0, classList: cardEl.classList, querySelector: (s) => cardEl.querySelector(s) } : {}) }).catch((err) => toast(err.message, true));
});

try { const s = await call('state'); if (s.empty) gate('setup'); else if (s.in) { me = await call('self'); dashboard(); } else gate(); }
catch (e) { app.innerHTML = `<p class="none">${esc(e.message)}</p>`; }

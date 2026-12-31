import { backend } from './backend.js';
import { createCalls } from './calls.js';
import { createParty } from './party.js';
import { createMoreUI } from './more.js';
import { createSocialUI } from './social.js';
import { createLevelsUI } from './levels.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const { call } = backend;
let me = null, stack = [{ name: 'home' }], ticket = 0;
const peers = new Map();
const memo = { circle: 'all', tab: 'group', q: '', find: '', sort: 'new', feed: new Map() };

// Everything people typed goes through esc() before it joins the page.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Web addresses people type become links. Runs after esc(), so nothing else in the text turns into markup.
const rich = (v) => esc(v).replace(/https?:\/\/[^\s<]+|(^|[^\w@/.&#;])@([a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_])/gi, (u, gap, name) => {
  if (name) return `${gap}<button type="button" class="at" data-a="at" data-id="${name.toLowerCase()}">@${name}</button>`;
  const end = /(?:&#(?:34|39|62);|[.,،؛:!؟?)\]])+$/.exec(u)?.[0] ?? '', url = u.slice(0, u.length - end.length); return `<a href="${url}" target="_blank" rel="noopener nofollow ugc" dir="ltr">${url}</a>${end}`;
});
const num = (n) => Number(n).toLocaleString('ar-EG');
const CIRCLES = { uni: 'الجامعة', work: 'الشغل', hobby: 'هواياتي' };
const AUDIENCE = { friends: 'أصحابي', public: 'كل الناس', ...Object.fromEntries(Object.entries(CIRCLES).map(([k, v]) => [k, 'دايرة ' + v])) };

const PATHS = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', reels: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  groups: '<circle cx="9" cy="8" r="4"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 4.500a4 4 0 0 1 0 7M19 14.500c2 1 3 3 3 5.500"/>',
  chat: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3-7 8-7s8 3 8 7"/>',
  lamp: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c.7.700 1 1.500 1 2.500h6c0-1 .3-1.800 1-2.500A6 6 0 0 0 12 3z"/>',
  browse: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
  back: '<path d="M5 12h14M13 6l6 6-6 6"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.500"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  photo: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15" cy="9.500" r="1"/>', send: '<path d="M20 4L3 11l7 3 3 7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14.500a4.500 4.500 0 0 0 8 0M9 9.500h.01M15 9.500h.01"/>', poll: '<path d="M5 20v-7M12 20V4M19 20v-10"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  phone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>', video: '<rect x="3" y="6" width="12" height="12" rx="3"/><path d="M15 11l6-4v10l-6-4z"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', flip: '<path d="M4 11a8 8 0 0 1 14-5l2 2M20 4v4h-4M20 13a8 8 0 0 1-14 5l-2-2M4 20v-4h4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', friends: '<circle cx="9" cy="8" r="4"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6"/>', mark: '<path d="M7 4h10v16l-5-4-5 4z"/>', share: '<path d="M13 5l7 6-7 6v-4c-5 0-8 1-10 5 0-6 4-9 10-9z"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;
const LOGO = '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><path d="M9 29V18a7 7 0 0 1 14 0v11z" fill="#FFC93C"/><path d="M16 3v4M6 7l3 3M26 7l-3 3M2 17h3M27 17h3" stroke="#fff" stroke-width="2.500" stroke-linecap="round" fill="none"/></svg>';
const TINT = ['#F6D98A', '#BFD9D3', '#EBC3AC', '#D5DDA9', '#C5D3EA'];
const av = (u, cls = '', id = u.id) => `<span class="av ${cls}" style="background:${TINT[Number(id) % 5] || TINT[0]}" aria-hidden="true">${u.username === 'noor-light' ? LOGO : u.avatar ? `<img src="${esc(backend.media(u.avatar))}" alt="">` : esc([...String(u.name || '؟')][0])}</span>`;
function ago(t) {
  const s = (Date.now() - t) / 1000, rtf = new Intl.RelativeTimeFormat('ar-EG'), f = { format: (n, unit) => rtf.format(n, unit).replace(/^قبل/, 'من') };
  if (s < 60) return 'دلوقتي'; if (s < 3600) return f.format(-Math.floor(s / 60), 'minute'); if (s < 86400) return f.format(-Math.floor(s / 3600), 'hour');
  if (s < 604800) return f.format(-Math.floor(s / 86400), 'day');
  return new Date(t).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
}
const clock = (t) => new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
let toastTimer;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); }

const one = createCalls({ call, media: backend.media, esc, icon, toast, busy: () => party.active() });
const party = createParty({ call, media: backend.media, esc, icon, toast, busy: () => one.active(), ring: one.ring, stopRing: one.stopRing });
const calls = { start: one.start, active: () => one.active() || party.active(), stop() { one.stop(); party.stop(); }, receive: (m) => (m.t.startsWith('party') ? party : one).receive(m) };

// ---- dialogs ----
function modal(html, cls = '') {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html;
  document.body.append(d); d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.showModal(); return d;
}
const ask = (q, yes, input) => new Promise((done) => {
  const d = modal(`<form method="dialog" class="col"><h2>${esc(q)}</h2>${input ? `<label>${esc(input.label)}<input name="v" type="${input.type || 'text'}" maxlength="300" autocomplete="${input.type ? 'current-password' : 'off'}"></label>` : ''}
    <div class="row"><button class="btn ${input && !input.type ? '' : 'bad'} grow" value="yes">${esc(yes)}</button><button class="btn soft grow" value="no" formnovalidate>إلغاء</button></div></form>`);
  d.addEventListener('close', () => done(d.returnValue === 'yes' ? (input ? $('input', d).value : true) : null));
});
const menu = (items) => new Promise((done) => {
  const list = items.filter(Boolean);
  const d = modal(`<form method="dialog" class="col" style="gap:2px">${list.map(([k, l]) => `<button class="item" value="${k}">${esc(l)}</button>`).join('')}<button class="item mute" value="">إلغاء</button></form>`);
  d.addEventListener('close', () => done(d.returnValue || null));
});

// ---- photos and videos ----
async function shrink(file, max = 1440) { // smaller, and drops the location a phone hides in photos
  let img; try { img = await createImageBitmap(file); } catch { throw new Error('الصورة دي مش مدعومة، جرّب JPG أو PNG'); }
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.84));
}
const picks = new WeakMap(); // form -> chosen file
function preview(form, file) {
  picks.set(form, file); const box = $('.pick', form);
  const old = $('img,video', box); if (old) URL.revokeObjectURL(old.src);
  if (!file) return void (box.innerHTML = '');
  const src = URL.createObjectURL(file);
  box.innerHTML = `${file.type.startsWith('video/') ? '<video muted playsinline controls></video>' : '<img alt="الصورة المختارة">'}<button type="button" class="ico" data-a="unpick" aria-label="شيل الملف">${icon('close')}</button>`;
  $('img,video', box).src = src;
}
async function uploadPick(form) {
  const f = picks.get(form); if (!f) return null;
  if (f.type.startsWith('video/')) { if (f.size > 40 << 20) throw new Error('الفيديو أكبر من 40 ميجا'); return backend.upload(f); }
  return backend.upload(await shrink(f));
}
// A post may carry up to five more photos after the first.
const extra = new WeakMap();
function previewAll(form, files) { preview(form, files[0]); extra.set(form, files.slice(1, 6)); const n = Math.min(files.length, 6); if (n > 1) $('.pick', form).insertAdjacentHTML('beforeend', `<span class="count">${num(n)} صور</span>`); if (files.length > 6) toast('أقصى حاجة 6 صور'); }
async function uploadShots(form) { const ids = []; for (const f of picks.get(form) ? extra.get(form) ?? [] : []) ids.push(await backend.upload(await shrink(f))); return ids; }
const photoButton = (label = 'صورة', many = false) => `<label class="ico" title="${label}" style="background:var(--bg)">${icon('photo')}<input type="file" accept="image/*" data-pick ${many ? 'multiple' : ''} aria-label="${label}"></label>`;

// ---- pieces ----
const REACT = { light: ['💡', 'نوّر'], love: ['❤️', 'بحبه'], laugh: ['😂', 'ضحكني'], wow: ['😮', 'واو'], sad: ['😢', 'زعّلني'] };
const likeMark = (p) => `${p.liked && p.liked !== 'light' ? `<span class="emo" aria-hidden="true">${REACT[p.liked][0]}</span>` : icon('lamp')}${p.likes ? num(p.likes) : ''}`;
const comMark = (n) => `${icon('chat')}${n ? num(n) : ''}`;
const likeSum = (p) => p.likes ? `<span class="emo" aria-hidden="true">${(p.kinds ?? 'light').split(',').map((k) => REACT[k]?.[0]).join('')}</span> ${p.fan ? `<b>${esc(p.fan)}</b>${p.likes > 1 ? ` و${num(p.likes - 1)} كمان` : ''}` : p.liked && p.likes === 1 ? 'إنت' : `المتفاعلين: ${num(p.likes)}`}` : '';
// Posts hidden with the X stay hidden on this phone only.
const hid = () => { try { return JSON.parse(localStorage.getItem('hid:' + me.id)) ?? []; } catch { return []; } };
const setHid = (list) => { try { localStorage.setItem('hid:' + me.id, JSON.stringify(list.slice(-300))); } catch { /* storage is off */ } };
const place = (p) => p.space ? esc(p.spaceName) : esc(AUDIENCE[p.audience]);
function card(p) {
  return `<article class="card post" data-post="${p.id}"><div class="row">
    <button data-a="profile" data-id="${p.user}" aria-label="حساب ${esc(p.name)}">${av(p, '', p.user)}</button>
    <div class="grow"><button class="who" data-a="${p.spaceKind === 'page' ? 'space' : 'profile'}" data-id="${p.spaceKind === 'page' ? p.space : p.user}">${esc(p.spaceKind === 'page' ? p.spaceName : p.name)}</button>
    <div class="mute">${p.space && p.spaceKind === 'group' ? `<button data-a="space" data-id="${p.space}" style="text-decoration:underline">${place(p)}</button>` : p.space ? 'صفحة' : p.username === 'noor-light' ? 'حساب التطبيق' : place(p)}${more.tag(p)}، ${ago(p.created)}${p.edited ? '، اتعدل' : ''}</div></div>
    <button class="ico" data-a="postMenu" data-id="${p.id}" aria-label="خيارات المنشور">${icon('more')}</button>${stack.length === 1 && stack[0].name === 'home' && p.user !== me.id ? `<button class="ico" data-a="hidePost" data-id="${p.id}" aria-label="إخفاء المنشور">${icon('close')}</button>` : ''}</div>
    ${more.asked(p)}${p.text ? `<p class="text">${rich(p.text)}</p>` : ''}${more.poll(p)}
    ${p.media ? (p.kind === 'reel' ? `<video src="${esc(backend.media(p.media))}" controls playsinline preload="metadata"></video>` : `<img src="${esc(backend.media(p.media))}" alt="صورة من ${esc(p.name)}" loading="lazy">`) : ''}${social.shots(p)}
    <div class="acts"><button data-a="like" data-id="${p.id}" aria-pressed="${!!p.liked}" aria-label="نوّر">${likeMark(p)}</button><button data-a="react" data-id="${p.id}" aria-label="تفاعل تاني">${icon('smile')}</button>
    <button data-a="comments" data-id="${p.id}" aria-expanded="false" aria-label="التعليقات">${comMark(p.comments)}</button>${social.acts(p)}</div>
    <button class="sum" data-a="who" data-id="${p.id}" ${p.likes ? '' : 'hidden'}>${likeSum(p)}</button><div class="coms" hidden></div></article>`;
}
const older = (list) => list.length >= 15 ? `<button class="btn soft" data-a="older" data-before="${list.at(-1).id}">منشورات أقدم</button>` : '';
function posts(list, empty, more = true) {
  list.forEach((p) => memo.feed.set(p.id, p));
  return list.length ? list.map(card).join('') + (more ? older(list) : '') : `<p class="empty">${empty}</p>`;
}
const composer = (space) => `<form class="card composer" data-f="post" ${space ? `data-space="${space}"` : ''}>
  <textarea name="text" rows="2" maxlength="3000" aria-label="منشور جديد" placeholder="بتفكر في إيه؟"></textarea><div class="pick"></div>
  <div class="row">${photoButton('صور', true)}${backend.demo ? '' : `<button type="button" class="ico" style="background:var(--bg)" data-a="newPoll" ${space ? `data-id="${space}"` : ''} aria-label="استطلاع رأي">${icon('poll')}</button>`}${space ? '<span class="grow"></span>' : `<select name="audience" aria-label="مين يشوف المنشور">${Object.entries(AUDIENCE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>`}<button class="btn">انشر</button></div></form>`;
const person = (u, right) => `<div class="card row"><button data-a="profile" data-id="${u.id}" class="row grow" style="text-align:start">${av(u)}<span class="grow"><b class="who">${esc(u.name)}</b><br><bdi class="mute">@${esc(u.username)}</bdi></span></button>${right}</div>`;
const relation = (u) => ({
  friend: `<button class="btn soft" data-a="friend" data-id="${u.id}" data-act="remove">أصحاب</button>`,
  sent: `<button class="btn soft" data-a="friend" data-id="${u.id}" data-act="remove">إلغاء الطلب</button>`,
  got: `<button class="btn" data-a="friend" data-id="${u.id}" data-act="add">اقبل</button><button class="btn soft" data-a="friend" data-id="${u.id}" data-act="remove">ارفض</button>`,
  none: `<button class="btn" data-a="friend" data-id="${u.id}" data-act="add">إضافة صديق</button>`,
}[u.relation]);
const searchBox = (value, placeholder) => `<input type="search" data-search value="${esc(value)}" placeholder="${placeholder}" aria-label="${placeholder}">`;

// ---- screens: each returns { title, html, ... } ----
const screens = {
  async home() {
    const [feed, st, now] = await Promise.all([call('feed', { circle: memo.circle }), call('stories'), backend.demo || memo.circle !== 'all' ? null : call('today')]);
    const mine = st.find((s) => s.user === me.id), off = hid(), list = feed.filter((p) => !off.includes(p.id)), part = (a, b) => list.length > a ? posts(list.slice(a, b), '', false) : '';
    const tale = (s) => { const x = s.items.find((k) => !k.seen) ?? s.items[0]; return `<button class="tale-card ${x.media ? '' : 'bg' + Number(x.bg)} ${s.items.every((k) => k.seen) || s === mine ? 'seen' : ''}" data-a="story" data-id="${s.user}">${x.media ? `<img src="${esc(backend.media(x.media))}" alt="">` : `<span class="words">${esc(x.text)}</span>`}${av(s, '', s.user)}<b>${s === mine ? 'قصتك' : esc(s.name)}</b></button>`; };
    return { root: true, brand: true, html: `<div class="feed"><div class="card ask"><button data-a="nav" data-id="profile" aria-label="حسابي">${av(me)}</button><button class="pill grow" data-a="compose">بتفكر في إيه؟</button><button class="ico" data-a="compose" data-photo="1" aria-label="منشور بصورة">${icon('photo')}</button></div>
      <div class="card tales" tabindex="0" aria-label="القصص"><button class="tale-card add" data-a="newStory">${me.avatar ? `<img src="${esc(backend.media(me.avatar))}" alt="">` : av(me, 'big')}<i aria-hidden="true">${icon('plus')}</i><b>ضيف قصة</b></button>${st.map(tale).join('')}${now ? more.dailyCards() : ''}</div>
      <div class="card slim"><div class="tabs" role="group" aria-label="الدواير">${Object.entries({ all: 'الكل', ...CIRCLES }).map(([k, v]) => `<button data-a="circle" data-id="${k}" aria-pressed="${memo.circle === k}">${v}</button>`).join('')}</div></div>
      ${/; wv\)/.test(navigator.userAgent) && !window.NoorPhone ? '<p class="card"><b>فيه نسخة جديدة بالإشعارات</b><br><span class="mute">افتح <bdi dir="ltr">noor-light.ahmed-2010122.workers.dev/app</bdi> من Chrome، ونزّلها فوق النسخة دي. حسابك مش هيتمسح.</span></p>' : ''}${me.mail === 'add' ? '<button class="card" data-a="settings" style="text-align:start"><b>أكّد إيميلك</b><br><span class="mute">من غيره مش هتقدر ترجّع حسابك لو نسيت كلمة السر. اضغط هنا، دقيقة واحدة.</span></button>' : ''}${now ? more.notice(now.notice) : ''}
      <div class="feed" id="posts">${feed.length ? '' : `<p class="empty">${memo.circle === 'all' ? 'لسه مفيش منشورات. اكتب أول منشور، أو دوّر على أصحابك من علامة البحث.' : 'مفيش منشورات في الدايرة دي. افتح حساب أي صاحب ليك وحطه في الدايرة.'}</p>`}${part(0, 1)}${now ? `<div class="card">${more.doors}</div>` : ''}${part(1, 3)}${now ? more.today(now) : ''}${part(3, 5)}${now ? more.extras(now) : ''}${part(5)}${older(feed)}</div></div>` };
  },
  // Everything that is not one of the icons at the top.
  async menu() {
    const line = (a, i, l) => `<button class="card row" data-a="${a}" style="text-align:start"><span class="ico">${icon(i)}</span><b class="grow">${l}</b></button>`;
    return { title: 'القائمة', html: `<div class="list"><button class="card row" data-a="profile" data-id="${me.id}" style="text-align:start">${av(me)}<span class="grow"><b class="who">${esc(me.name)}</b><br><span class="mute">افتح حسابي</span></span></button>
      ${backend.demo ? '' : `<div class="doorgrid">${more.doorsList}</div>`}${line('spaces', 'groups', 'الجروبات والصفحات')}${line('browse', 'browse', 'تصفح منشورات وناس')}${backend.demo ? '' : line('levels', 'lamp', `نقاطي ومستواي${me.level ? `<span class="lv">${me.level.icon} ${esc(me.level.name)}، ${num(me.points)}</span>` : ''}`) + line('saved', 'mark', 'المحفوظات') + line('invite', 'share', 'ادعي أصحابك')}${line('settings', 'gear', 'الإعدادات')}<a class="card row callme" href="about.html"><span class="ico">${icon('lamp')}</span><b class="grow">عن نور لايت وإزاي تستخدمه</b></a>${backend.demo || me.admin ? '' : line('help', 'send', 'راسل الإدارة')}${backend.demo ? '' : '<button class="btn soft" data-a="logout">تسجيل الخروج</button>'}</div>` };
  },
  async browse() {
    return { root: true, title: 'تصفح', html: `<div class="list">${backend.demo ? '' : more.shortcuts}${searchBox(memo.find, 'دوّر على ناس وجروبات ومنشورات')}<div class="col" id="results">${await results.browse(memo.find)}</div></div>` };
  },
  async reels() {
    const list = await call('reels'); list.forEach((p) => memo.feed.set(p.id, p)); memo.reel ??= backend.demo ? 'people' : 'mix';
    const chips = backend.demo ? '' : `<div class="chips" role="group" aria-label="مصدر الفيديوهات">${[['mix', '🎲 منوع'], ['people', 'الناس'], ...more.SHORTS.map(([l], n) => [String(n), l])].map(([k, l]) => `<button data-a="reelTab" data-id="${k}" aria-pressed="${memo.reel === k}">${l}</button>`).join('')}</div>`;
    const body = memo.reel !== 'people' ? more.shorts(memo.reel) : list.length ? `<div class="reels" tabindex="0" aria-label="الفيديوهات">${list.map(reel).join('')}</div>` : '<p class="empty">لسه محدش نزّل لمحة. انزّل أول فيديو قصير، أو اتفرج على القنوات من فوق.</p>';
    return { root: true, title: 'لمحات', right: `<button class="btn" data-a="newReel">${icon('plus')}لمحة</button>`, after: () => { playReels(); more.runShorts(); }, html: `<div class="reelpage">${chips}${body}</div>` };
  },
  async spaces() {
    return { root: true, title: 'الجروبات والصفحات', right: `<button class="btn" data-a="newSpace">${icon('plus')}جديد</button>`,
      html: `<div class="list"><div class="tabs"><button data-a="tab" data-id="group" aria-pressed="${memo.tab === 'group'}">جروبات</button><button data-a="tab" data-id="page" aria-pressed="${memo.tab === 'page'}">صفحات</button></div>${searchBox(memo.q, 'دوّر بالاسم')}<div class="col" id="results">${await results.spaces(memo.q)}</div></div>` };
  },
  async space({ id }) {
    const s = await call('space', { id });
    return { title: s.name, right: s.mine ? `<button class="ico" data-a="deleteSpace" data-id="${s.id}" aria-label="خيارات">${icon('more')}</button>` : '', html: `<div class="hero">${av(s, 'mid')}<h1>${esc(s.name)}</h1>${s.about ? `<p class="text">${esc(s.about)}</p>` : ''}
      <p class="mute">${s.kind === 'group' ? (s.private ? 'جروب خاص' : 'جروب عام') : 'صفحة'}، ${s.kind === 'group' ? 'الأعضاء' : 'المتابعين'}: ${num(s.members)}</p>${s.mine ? '' : `<button class="btn ${s.status ? 'soft' : ''}" data-a="join" data-id="${s.id}" data-stay="1">${joinLabel(s)}</button>`}</div>
      <div class="list">${s.requests.length ? `<h2>طلبات الانضمام</h2>${s.requests.map((u) => person(u, `<button class="btn" data-a="approve" data-id="${u.id}" data-space="${s.id}" data-ok="1">اقبل</button><button class="btn soft" data-a="approve" data-id="${u.id}" data-space="${s.id}">ارفض</button>`)).join('')}` : ''}
      ${s.canPost ? composer(s.id) : ''}<div class="col" id="posts">${s.locked ? '<p class="empty">الجروب ده خاص. المنشورات بتظهر للأعضاء بس.</p>' : posts(s.posts, 'لسه مفيش منشورات هنا.')}</div></div>` };
  },
  async chats() {
    const [direct, rooms] = await Promise.all([call('chats'), backend.demo ? [] : call('rooms')]), list = [...direct, ...rooms.map((r) => ({ ...r, room: true }))].sort((a, b) => b.created - a.created);
    me.chats = list.filter((c) => c.unread).length;
    return { root: true, title: 'المحادثات', right: `${backend.demo ? '' : '<button class="btn" data-a="newRoom">جروب</button>'}<button class="btn" data-a="friends">محادثة</button>`, html: list.length ? `<div>${list.map((c) => `<button class="chatrow ${c.unread ? 'new' : ''}" data-a="${c.room ? 'room' : 'chat'}" data-id="${c.id}"><span class="face">${av(c)}${c.room ? '' : social.dot(c.id)}</span><span class="grow"><b>${esc(c.name)}</b>${c.room ? `<span class="mute"> ${c.item ? 'إعلان' : 'جروب'}</span>` : ''}<p>${c.mine ? 'إنت: ' : c.who ? esc(c.who) + ': ' : ''}${esc(c.text || { image: 'صورة', voice: 'رسالة صوتية', post: 'منشور' }[c.type] || (c.room ? 'لسه مفيش رسايل' : ''))}</p></span><span style="text-align:end"><span class="mute">${ago(c.created)}</span>${c.unread ? `<br><span class="count" style="display:inline-block">${num(c.unread)}</span>` : ''}</span></button>`).join('')}</div>` : '<p class="empty">لسه مفيش محادثات. اختار صاحب وابدأ الكلام.</p>' };
  },
  async chat(route) {
    const { id } = route, c = await call('chat', { user: id, ...(route.at ? { at: route.at } : {}) });
    return { title: c.user.name, left: av(c.user), titleTo: id, state: c.canSend ? id : 0, here: c.here, bottom: !route.at, right: (backend.demo ? '' : lv.finder) + ((c.friend ?? c.canSend) && !backend.demo ? `<button class="ico" data-a="ring" data-id="${id}" aria-label="مكالمة صوتية">${icon('phone')}</button><button class="ico" data-a="ring" data-id="${id}" data-video="1" aria-label="مكالمة فيديو">${icon('video')}</button>` : ''), after: () => { peers.set(id, c.user); lv.lit(route); }, html: lv.talk(route, c, 'ابدأ المحادثة برسالة.'),
      bar: c.canSend ? chatBar(`data-id="${id}"`) : '<p class="mute" style="text-align:center">الرسايل بين الأصحاب بس.</p>' };
  },
  async profile({ id }) {
    const u = await call('profile', { id: id ?? me.id });
    return { root: !id, title: u.mine ? 'حسابي' : u.name, right: u.mine ? `<button class="ico" data-a="settings" aria-label="الإعدادات">${icon('gear')}</button>` : `<button class="ico" data-a="userMenu" data-id="${u.id}" aria-label="خيارات">${icon('more')}</button>`,
      html: `<div class="hero">${av(u, 'big')}<h1>${esc(u.name)}</h1><bdi class="mute">@${esc(u.username)}</bdi>${lv.medal(u.level)}${u.bio ? `<p class="text">${esc(u.bio)}</p>` : ''}${u.birth ? `<p class="mute">🎂 ${more.birthText(u.birth)}</p>` : ''}
        <div class="row">${u.mine ? `<button class="btn" data-a="editProfile">تعديل الحساب</button><button class="btn soft" data-a="friends">أصحابي ${num(u.friends)}</button>${backend.demo ? '' : '<button class="btn soft" data-a="saved">المحفوظات</button><button class="btn soft" data-a="invite">ادعي أصحابك</button>'}` : `${u.username === 'noor-light' ? '' : relation(u)}${u.relation === 'friend' ? `<button class="btn" data-a="chat" data-id="${u.id}">رسالة</button>` : ''}`}</div></div>
      <div class="list">${u.relation === 'friend' ? `<label class="card">${esc(u.name)} في دايرة<select data-circle="${u.id}">${Object.entries({ '': 'من غير دايرة', ...CIRCLES }).map(([k, v]) => `<option value="${k}" ${u.circle === k ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="mute">الدايرة بتحدد مين يشوف منشوراتك، والاختيار ده مش بيظهر لحد غيرك.</span></label>` : ''}
      <div class="col" id="posts">${posts(u.posts, u.mine ? 'لسه منشرتش حاجة.' : 'مفيش منشورات متاحة ليك.')}</div></div>` };
  },
  async friends() {
    const [req, list, sent] = await Promise.all([call('requests'), call('friends'), backend.demo ? [] : call('sentRequests')]);
    return { title: 'أصحابي', right: `<button class="ico" data-a="search" aria-label="بحث عن ناس">${icon('search')}</button>`, html: `<div class="list">${backend.demo ? '' : '<button class="btn" data-a="invite">ادعي أصحابك</button>'}${req.length ? `<h2>طلبات صداقة</h2>${req.map((u) => person(u, relation({ ...u, relation: 'got' }))).join('')}` : ''}${sent.length ? `<h2>طلبات بعتها</h2>${sent.map((u) => person(u, relation({ ...u, relation: 'sent' }))).join('')}` : ''}${req.length || sent.length ? '<h2>أصحابي</h2>' : ''}
      ${list.length ? list.map((u) => person(u, `${u.circle ? `<span class="mute">${CIRCLES[u.circle]}</span>` : ''}<button class="btn" data-a="chat" data-id="${u.id}">رسالة</button>`)).join('') : '<p class="empty">لسه مضفتش أصحاب. دوّر عليهم من علامة البحث.</p>'}</div>` };
  },
  async search() { return { title: 'بحث', html: `<div class="list"><form class="row" data-f="find"><span class="grow">${searchBox(memo.look ?? '', 'اكتب أي حاجة')}</span><button class="btn">بحث</button></form><div class="col" id="results">${await results.search(memo.look ?? '')}</div></div>` }; },
  async post({ id }) { return { title: 'المنشور', html: `<div class="list">${posts([await call('post', { id })], '')}</div>`, after: () => H.comments($('[data-a=comments]')) }; },
  async notes() {
    const list = await call('notes'); me.notes = 0;
    const say = { like: 'تفاعل مع منشورك', comment: 'علّق على منشورك', reply: 'رد على تعليقك', friendAsk: 'بعتلك طلب صداقة', friendOk: 'قبل طلب الصداقة', joinAsk: 'عايز ينضم لجروب', joinOk: 'قبل انضمامك لجروب', missed: 'اتصل بيك ومردتش', mention: 'ذكر اسمك في منشور', game: 'عايز يلعب معاك إكس أو', report: 'بعت بلاغ أو رسالة للإدارة', roomAdd: 'ضافك لجروب دردشة', coming: 'جاي مناسبتك', soon: 'مناسبته قربت', birthday: 'عيد ميلاده النهارده 🎂' };
    const opens = { like: 'post', comment: 'post', reply: 'post', friendAsk: 'profile', friendOk: 'profile', joinAsk: 'space', joinOk: 'space', missed: 'chat', mention: 'post', game: 'game', report: 'reports', roomAdd: 'room', coming: 'event', soon: 'event', birthday: 'profile' };
    return { title: 'الإشعارات', html: list.length ? list.map((n) => `<button class="chatrow ${n.seen ? '' : 'new'}" data-a="${opens[n.kind]}" data-id="${n.kind === 'birthday' ? n.actor : n.ref}">${av(n, '', n.actor)}<span class="grow"><b>${esc(n.name)}</b> ${say[n.kind]}${n.spaceName ? ' ' + esc(n.spaceName) : ''}<br><span class="mute">${ago(n.created)}</span></span></button>${n.waiting ? `<div class="asks"><button class="btn" data-a="friend" data-id="${n.actor}" data-act="add">قبول</button><button class="btn soft" data-a="friend" data-id="${n.actor}" data-act="remove">رفض</button></div>` : ''}`).join('') : '<p class="empty">مفيش إشعارات جديدة.</p>' };
  },
  async settings() {
    const [blocked, acc] = await Promise.all([call('blockedList'), backend.demo ? null : call('account')]);
    return { title: 'الإعدادات', html: `<div class="list">${me.admin ? '<button class="btn" data-a="stats">أرقام التطبيق</button><button class="btn soft" data-a="editNotice">رسالة من الإدارة</button><button class="btn soft" data-a="reports">مراجعة البلاغات</button>' : ''}
      ${window.NoorPhone ? '<button class="btn soft" data-a="pushTest">جرّب الإشعارات</button>' : ''}${backend.demo ? '' : `<h2>متصل دلوقتي</h2><div class="tabs" role="group" aria-label="مين يعرف إني متصل"><button data-a="quiet" data-id="0" aria-pressed="${!me.quiet}">أصحابي يشوفوه</button><button data-a="quiet" data-id="1" aria-pressed="${!!me.quiet}">مخفي</button></div><p class="mute">لو أخفيته، محدش هيعرف إنك فاتح أو بتكتب، وإنت كمان مش هتشوف أصحابك.</p>`}<h2>شكل التطبيق</h2><div class="tabs" role="group" aria-label="شكل التطبيق">${[['light', 'فاتح'], ['dark', 'ليلي']].map(([k, l]) => `<button data-a="theme" data-id="${k}" aria-pressed="${(document.documentElement.dataset.theme || 'light') === k}">${l}</button>`).join('')}</div>
      ${acc ? `<form class="card col" data-f="contact"><h2>بيانات الحساب</h2><p class="mute">الإيميل عشان ترجّع كلمة السر لو نسيتها، ورقم الجوال عشان تدخل بيه. الإيميل والرقم مش بيظهروا لحد من المستخدمين.</p>
        <label>الإيميل<input name="email" type="email" dir="ltr" maxlength="120" autocomplete="email" value="${esc(acc.email)}"></label>
        <label>رقم الجوال (اختياري)<input name="phone" type="tel" dir="ltr" maxlength="24" autocomplete="tel" value="${esc(acc.phone)}"></label>
        <label>كلمة السر الحالية للتأكيد<input name="password" type="password" dir="ltr" autocomplete="current-password" required></label><button class="btn dark">حفظ</button></form>
      ${acc.email && acc.confirmed ? '<p class="mute">الإيميل متأكد ✓ وتقدر ترجّع بيه كلمة السر.</p>' : acc.email && acc.mail ? `<form class="card col" data-f="confirm"><h2>أكّد إيميلك</h2><p>اضغط «ابعت كود جديد»، وهيوصلك كود من 6 أرقام على <bdi>${esc(acc.email)}</bdi>. لو مش لاقيه، بص في الرسايل غير المرغوبة.</p><p id="mailsaid" role="status" style="font-weight:700;overflow-wrap:anywhere">${esc(memo.mail ?? '')}</p><label>الكود<input name="code" inputmode="numeric" dir="ltr" maxlength="10" autocomplete="one-time-code" required></label><button class="btn">تأكيد</button><button type="button" class="btn soft" data-a="resend">ابعت كود جديد</button></form>` : acc.email ? '<p class="mute">الإيميل محفوظ، بس استرجاع كلمة السر لسه مش متفعّل من المشرف.</p>' : ''}` : ''}
      ${backend.demo ? '<p class="card">دي نسخة تجربة، فمفيش كلمة سر ولا تسجيل خروج.</p><button class="btn soft" data-a="reset">ابدأ التجربة من الأول</button>' : `<form class="card col" data-f="password"><h2>تغيير كلمة السر</h2><label>كلمة السر الحالية<input name="old" type="password" autocomplete="current-password" required></label><label>كلمة السر الجديدة<input name="password" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn dark">حفظ</button></form>`}
      <h2>المحظورين</h2>${blocked.length ? blocked.map((u) => `<div class="card row">${av(u)}<b class="grow">${esc(u.name)}</b><button class="btn soft" data-a="unblock" data-id="${u.id}">فك الحظر</button></div>`).join('') : '<p class="mute">مفيش حد محظور.</p>'}
      ${backend.demo ? '' : '<button class="btn soft" data-a="logout">تسجيل الخروج</button><button class="btn bad" data-a="deleteAccount">حذف الحساب نهائيًا</button><p class="mute">' + LEGAL + '</p>'}</div>` };
  },
  async stats() {
    const s = await call('stats'), top = Math.max(1, ...s.days.map((d) => d.n)), mb = (b) => num(Math.round(b / 1048576));
    const day = (t, o) => new Date(t).toLocaleDateString('ar-EG', { timeZone: 'UTC', ...o });
    const row = (label, x) => `<tr><th scope="row">${label}</th><td>${num(x.today)}</td><td>${num(x.week)}</td></tr>`;
    return { title: 'أرقام التطبيق', html: `<div class="list">
      <div class="nums"><div class="card"><b>${num(s.open.today)}</b><span>فتحوه النهارده</span></div><div class="card"><b>${num(s.open.week)}</b><span>في 7 أيام</span></div><div class="card"><b>${num(s.open.month)}</b><span>في 30 يوم</span></div></div>
      <div class="card col"><h2>كام واحد فتح التطبيق كل يوم</h2><ol class="bars">${s.days.map((d, i) => `<li aria-label="${day(d.at, { day: 'numeric', month: 'long' })}: ${num(d.n)}"><span>${d.n ? num(d.n) : ''}</span><i class="${i === 13 ? 'now' : ''}" style="height:${d.n ? Math.max(4, (d.n / top) * 110) : 2}px"></i><small>${i % 2 ? day(d.at, { day: 'numeric' }) : ''}</small></li>`).join('')}</ol>${s.since ? `<p class="mute">العدّ بدأ يوم ${day(s.since * 86400000, { day: 'numeric', month: 'long' })}.</p>` : ''}</div>
      <div class="card"><table class="facts"><thead><tr><td></td><th scope="col">النهارده</th><th scope="col">7 أيام</th></tr></thead><tbody>${row('حسابات جديدة', s.joined)}${row('منشورات', s.posts)}${row('تعليقات', s.comments)}${row('رسايل', s.messages)}</tbody></table></div>
      <div class="card col"><p class="row"><span class="grow">كل الحسابات</span><b>${num(s.users)}</b></p>${s.waiting ? `<p class="row"><span class="grow">سجّلوا ولسه مأكدوش الإيميل</span><b>${num(s.waiting)}</b></p>` : ''}
      ${s.push ? `<p class="row"><span class="grow">إشعارات الجوال</span><b>${s.push.on ? 'شغالة' : s.push.set ? 'المفتاح مش مظبوط' : 'المفتاح مش موجود'}</b></p><p class="row"><span class="grow">ناس جوالها مسجل للإشعارات</span><b>${num(s.push.phones)}</b></p>${s.push.error ? `<p class="mute" dir="auto" style="overflow-wrap:anywhere">${esc(s.push.error)}</p>` : ''}` : ''}
      ${s.space ? `<p class="row"><span class="grow">مساحة الصور والفيديوهات</span><b>${mb(s.space.used)} من ${mb(s.space.limit)} ميجا</b></p>` : ''}</div>
      ${s.push ? `<form class="card col" data-f="pushKey"><h2>${s.push.on ? 'تغيير مفتاح الإشعارات' : 'شغّل الإشعارات والرنة'}</h2><p class="mute">اختار ملف المفتاح اللي نزل من Firebase (اسمه بينتهي بـ json). الملف سري: متبعتوش لحد.</p><label>ملف المفتاح<input name="file" type="file" required></label><label>كلمة السر بتاعتك في نور لايت<input name="password" type="password" dir="ltr" autocomplete="current-password" required></label><button class="btn">ارفع المفتاح</button></form>` : ''}${s.videos == null ? '' : `<form class="card col" data-f="videoKey"><h2>${s.videos ? 'بحث الفيديوهات شغال ✓' : 'شغّل بحث الفيديوهات'}</h2><p class="mute">${s.videos ? 'لو عايز تغيّر المفتاح، الصق الجديد هنا.' : 'الصق مفتاح YouTube Data API، وهو بيبدأ بـ AIza. المفتاح سري: متبعتوش لحد.'}</p><label>المفتاح<input name="key" type="password" dir="ltr" autocomplete="off" maxlength="100" required></label><label>كلمة السر بتاعتك في نور لايت<input name="password" type="password" dir="ltr" autocomplete="current-password" required></label><button class="btn">حفظ المفتاح</button></form>`}
      <p class="mute">أعداد بس. مش بيظهر هنا مين عمل إيه ولا كلام الناس.</p></div>` };
  },
  async reports() {
    const [list, stopped] = await Promise.all([call('reports'), call('stopped')]), kinds = { post: 'منشور', comment: 'تعليق', user: 'حساب', message: 'رسالة خاصة من', help: 'رسالة للإدارة من', room: 'رسالة في جروب من', item: 'إعلان من', event: 'مناسبة من' }, isMsg = (r) => r.kind === 'message' || r.kind === 'room';
    return { title: 'البلاغات', html: `<div class="list">${list.map((r) => `<div class="card col"><div><b>${kinds[r.kind]} ${esc(r.target?.name ?? 'اتحذف')}</b><p class="mute">${r.kind === 'help' ? '' : `بلاغ من ${esc(r.reporter)}، `}${ago(r.created)}</p></div>${isMsg(r) ? (r.target ? `<div class="msg" style="background:var(--bg);align-self:stretch;max-width:100%">${bubble(r.target)}</div>` : '') : r.target?.text ? `<p class="text">${esc(r.target.text)}</p>` : ''}${!isMsg(r) && r.target?.media ? (r.target.type === 'reel' ? `<video controls playsinline src="${esc(backend.media(r.target.media))}" style="max-height:240px"></video>` : `<img src="${esc(backend.media(r.target.media))}" alt="المحتوى المبلغ عنه" style="max-width:100%;max-height:240px;object-fit:contain">`) : ''}${r.reason ? `<p class="text">${r.kind === 'help' ? '' : 'السبب: '}${esc(r.reason)}</p>` : ''}
      ${r.kind === 'help' ? `<div class="row"><button class="btn grow" data-a="chat" data-id="${r.ref}">رد عليه</button><button class="btn soft grow" data-a="resolve" data-id="${r.id}">تم</button></div></div>` : `<div class="row"><button class="btn bad grow" data-a="resolve" data-id="${r.id}" data-remove="1">${r.kind === 'user' ? 'إيقاف الحساب' : 'حذف'}</button><button class="btn soft grow" data-a="resolve" data-id="${r.id}">تجاهل</button></div>${['message', 'room', 'item', 'event'].includes(r.kind) && r.target ? `<button class="btn soft" data-a="resolve" data-id="${r.id}" data-stop="1">إيقاف حساب صاحبها</button>` : ''}</div>`}`).join('') || '<p class="empty">مفيش بلاغات مفتوحة.</p>'}${stopped.length ? `<h2>حسابات موقوفة</h2>${stopped.map((u) => `<div class="card row">${av(u)}<span class="grow"><b class="who">${esc(u.name)}</b><br><bdi class="mute">@${esc(u.username)}</bdi></span><button class="btn soft" data-a="restore" data-id="${u.id}">رجّعه</button></div>`).join('')}` : ''}</div>` };
  },
};
const joinLabel = (s) => s.kind === 'page' ? (s.status ? 'متابَعة' : 'متابعة') : s.status === 'ok' ? 'عضو' : s.status ? 'الطلب اتبعت' : 'انضم';
const results = {
  spaces: async (q) => (await call('spaces', { kind: memo.tab, q })).map((s) => `<div class="card row"><button class="row grow" style="text-align:start" data-a="space" data-id="${s.id}">${av(s, 'mid')}<span class="grow"><b class="who">${esc(s.name)}</b><br><span class="mute">${esc(s.about || (s.private ? 'جروب خاص' : ''))}</span></span></button>${s.mine ? '<span class="mute">بتاعك</span>' : `<button class="btn ${s.status ? 'soft' : ''}" data-a="join" data-id="${s.id}">${joinLabel(s)}</button>`}</div>`).join('') || '<p class="empty">مفيش نتيجة. جرّب اسم تاني، أو اعمل واحد جديد.</p>',
  async browse(q) {
    const find = q.trim(), [people, groups, pages, list] = await Promise.all([call('people', { q }), call('spaces', { kind: 'group', q }), call('spaces', { kind: 'page', q }), call('browse', { q, sort: memo.sort })]);
    const spaces = [...groups, ...pages].filter((s) => find || (!s.status && !s.mine)).sort((a, b) => b.members - a.members).slice(0, 12);
    const strip = (title, cards) => cards.length ? `<h2>${title}</h2><div class="strip" tabindex="0" aria-label="${title}">${cards.join('')}</div>` : '';
    return strip(find ? 'ناس' : 'ناس ممكن تعرفهم', people.slice(0, 15).map((u) => `<div class="card tile"><button data-a="profile" data-id="${u.id}">${av(u, 'mid')}<b>${esc(u.name)}</b><span class="mute">${u.mutual ? `أصحاب مشتركين: ${num(u.mutual)}` : `<bdi>@${esc(u.username)}</bdi>`}</span></button>${u.sent === 'ok' ? `<button class="btn soft" data-a="chat" data-id="${u.id}">رسالة</button>` : u.sent ? `<button class="btn soft" data-a="friend" data-id="${u.id}" data-act="remove">إلغاء الطلب</button>` : `<button class="btn" data-a="friend" data-id="${u.id}" data-act="add">${u.got ? 'اقبل' : 'إضافة'}</button>`}</div>`))
      + strip('جروبات وصفحات', spaces.map((s) => `<div class="card tile"><button data-a="space" data-id="${s.id}">${av(s, 'mid')}<b>${esc(s.name)}</b><span class="mute">${s.kind === 'group' ? 'الأعضاء' : 'المتابعين'}: ${num(s.members)}</span></button>${s.mine ? '' : `<button class="btn ${s.status ? 'soft' : ''}" data-a="join" data-id="${s.id}">${joinLabel(s)}</button>`}</div>`))
      + `<h2>منشورات للكل</h2><div class="tabs"><button data-a="sort" data-id="new" aria-pressed="${memo.sort === 'new'}">الأحدث</button><button data-a="sort" data-id="top" aria-pressed="${memo.sort === 'top'}">الأكثر تفاعلًا</button></div>`
      + posts(list, find ? 'مفيش منشورات بالكلمة دي.' : memo.sort === 'top' ? 'مفيش منشورات عامة الأسبوع ده.' : 'لسه مفيش منشورات عامة. لما حد ينشر لـ«كل الناس»، المنشور هيظهر هنا.', memo.sort === 'new');
  },
  // Everything in one place. Videos are asked for only when the search button is pressed, because the daily allowance is shared.
  async search(q) {
    memo.look = q; const find = q.trim(), people = async () => (await call('people', { q })).map((u) => person(u, relation({ ...u, relation: u.sent === 'ok' ? 'friend' : u.sent ? 'sent' : u.got ? 'got' : 'none' })));
    if (!find) return (backend.demo ? '' : `<div class="picks">${['عادل إمام', 'أهداف الأهلي', 'أهداف الزمالك', 'محمد صلاح', 'أفلام كوميدي', 'أغاني زمان'].map((w) => `<button data-a="look" data-q="${w}">${w}</button>`).join('')}</div>`) + `<h2>ناس ممكن تعرفهم</h2>${(await people()).slice(0, 8).join('') || '<p class="mute">لسه مفيش ناس جديدة.</p>'}`;
    const part = (title, cards) => cards.length ? `<h2>${title}</h2>${cards.join('')}` : '', demo = backend.demo;
    const [who, groups, pages, items, list] = await Promise.all([people(), call('spaces', { kind: 'group', q }), call('spaces', { kind: 'page', q }), demo ? [] : call('items', { q }), call('browse', { q, sort: 'new' })]);
    const rest = part('ناس', who.slice(0, 6)) + (demo ? '' : more.found(find)) + part('جروبات وصفحات', [...groups, ...pages].slice(0, 6).map((s) => `<button class="card row" data-a="space" data-id="${s.id}" style="text-align:start">${av(s)}<b class="who grow">${esc(s.name)}</b></button>`)) + part('بيع وشراء', items.slice(0, 6).map((i) => `<button class="card" data-a="item" data-id="${i.id}" style="text-align:start"><b>${esc(i.title)}</b><br><span class="mute">${esc(i.city)}</span></button>`)) + (list.length ? '<h2>منشورات</h2>' + posts(list, '', false) : '');
    return (demo ? '' : more.videos(find)) + (rest || (memo.vids?.q === find && memo.vids.list.length ? '' : `<p class="empty">مفيش في التطبيق حاجة بالكلمة دي${demo ? '' : '. اضغط «بحث» عشان نجيب فيديوهات'}.</p>`));
  },
};

// ---- photos and voice in chat ----
const msgRow = (m, room) => `<div class="msg ${m.mine ? 'me' : ''}" data-mid="${m.id}" data-at="${m.created}" data-text="${esc(social.label(m).slice(0, 120))}" data-name="${esc(room && !m.mine ? m.name : '')}">${room && !m.mine ? `<button class="from" data-a="profile" data-id="${m.user}">${esc(m.name)}</button>` : ''}${social.above(m)}${social.shared(m)}${bubble(m)}${social.below(m)}<small>${clock(m.created)}${m.edited ? '، اتعدلت' : ''}${m.mine && m.seen ? '، اتشافت' : ''}${backend.demo ? '' : `<button class="flag" data-a="${room ? 'roomMessageMenu' : 'messageMenu'}" data-id="${m.id}" ${m.mine ? 'data-mine="1"' : ''} aria-label="خيارات الرسالة">${icon('more')}</button>`}</small></div>`;
// `to` says who receives it: data-id for a friend, data-room for a group.
const chatBar = (to) => `${social.replying()}<form class="send chatbar" data-f="message" ${to}>${backend.demo ? '' : `<label class="ico" title="صورة">${icon('photo')}<input type="file" accept="image/*" data-chatpic aria-label="ابعت صورة"></label>`}<input name="text" id="msg" maxlength="2000" autocomplete="off" placeholder="اكتب رسالة" aria-label="رسالة">${backend.demo ? '' : `<button type="button" class="btn mic" data-a="record" ${to} aria-label="رسالة صوتية">${icon('mic')}</button>`}<button class="btn go" aria-label="إرسال">${icon('send')}</button></form>`;
const sendTo = async ({ dataset: d }, x) => { if (memo.re) x.re = memo.re.id; const at = stack.at(-1); delete at.at; delete at.old; const r = await (d.room ? call('roomSend', { room: Number(d.room), ...x }) : call('send', { user: Number(d.id), ...x })); memo.re = null; return r; };
const mmss = (s) => num(Math.floor(s / 60)) + ':' + num(Math.floor(s % 60)).padStart(2, '٠');
const bubble = (m) => (m.type === 'image' ? `<button class="chatpic" data-a="zoom" data-id="${esc(m.media)}" aria-label="افتح الصورة"><img src="${esc(backend.media(m.media))}" alt="صورة في المحادثة"></button>`
  : m.type === 'voice' ? `<span class="voice" data-voice="${esc(m.media)}" data-secs="${m.secs}"><button class="ico" data-a="voice" data-id="${esc(m.media)}" aria-label="شغّل الرسالة الصوتية">${icon('play')}</button><i><b></b></i><time>${mmss(m.secs)}</time></span>` : '') + (m.text ? `<span class="text">${rich(m.text)}</span>` : '');
// One player outside the page, so a new message arriving does not cut the sound.
const player = new Audio(); let playing = null;
function showPlayer() {
  document.querySelectorAll('[data-voice]').forEach((v) => {
    const on = v.dataset.voice === playing, secs = Number(v.dataset.secs), at = on ? Math.min(player.currentTime, secs) : 0, run = on && !player.paused;
    if (v.dataset.run !== String(run)) { v.dataset.run = run; $('button', v).innerHTML = icon(run ? 'pause' : 'play'); $('button', v).setAttribute('aria-label', run ? 'وقّف الرسالة الصوتية' : 'شغّل الرسالة الصوتية'); }
    $('b', v).style.width = (at / secs) * 100 + '%'; $('time', v).textContent = mmss(on && at ? at : secs);
  });
}
for (const e of ['timeupdate', 'play', 'pause']) player.addEventListener(e, showPlayer);
player.addEventListener('ended', () => { playing = null; showPlayer(); });
const hush = () => { player.pause(); };
const MAX_VOICE = 180;
async function recordVoice(to) {
  if (calls.active()) throw new Error('خلّص المكالمة الأول'); hush();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'اسمح لنور لايت بالميكروفون من إعدادات الجوال. لو نسختك قديمة، نزّل الجديدة من صفحة التحميل' : 'مقدرناش نفتح الميكروفون'); }
  let rec; const parts = [], began = Date.now(); let secs = 0, file = null;
  try {
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 });
  } catch { stream.getTracks().forEach((t) => t.stop()); throw new Error('التسجيل مش مدعوم على المتصفح ده'); }
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise((done) => { rec.onstop = () => { clearInterval(tick); secs = Math.max(1, Math.round((Date.now() - began) / 1000)); stream.getTracks().forEach((t) => t.stop()); file = new Blob(parts, { type: rec.mimeType }); done(); }; });
  const d = modal(`<div class="col rec"><p class="row"><span class="recdot" aria-hidden="true"></span><b class="grow" role="status">بيسجّل</b><time>${mmss(0)}</time></p><div class="row"><button class="btn grow" data-r="send">${icon('send')}إرسال</button><button class="btn soft grow" data-r="cancel">إلغاء</button></div></div>`);
  const tick = setInterval(() => { const s = (Date.now() - began) / 1000; $('time', d).textContent = mmss(s); if (s >= MAX_VOICE && rec.state !== 'inactive') { rec.stop(); $('[role=status]', d).textContent = 'وصلت لأقصى مدة، ابعتها أو الغيها'; } }, 250);
  d.addEventListener('cancel', (e) => { if (d.dataset.sending) e.preventDefault(); });
  d.addEventListener('close', () => { if (rec.state !== 'inactive') rec.stop(); });
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]'); if (!b || d.dataset.sending) return;
    if (b.dataset.r === 'cancel') return d.close();
    guard(async () => {
      d.dataset.sending = 1; b.disabled = true;
      try {
        if (rec.state !== 'inactive') rec.stop(); await stopped; $('[role=status]', d).textContent = 'بيتبعت…';
        await sendTo(to, { type: 'voice', secs, media: await backend.upload(file) }); d.close(); await draw({ keep: true, end: true });
      } catch (er) { $('[role=status]', d).textContent = 'متبعتتش، جرّب تاني'; throw er; } finally { delete d.dataset.sending; b.disabled = false; }
    });
  });
  rec.start(1000);
}

// ---- drawing ----
const NAV = [['home', 'home', 'الرئيسية'], ['reels', 'reels', 'لمحات'], ['friends', 'friends', 'أصحابي'], ['chats', 'chat', 'المحادثات'], ['notes', 'bell', 'الإشعارات'], ['menu', 'menu', 'القائمة']];
const badge = (n) => n ? `<span class="dot">${num(Math.min(n, 99))}</span>` : '';
function drawNav() {
  const cur = stack[0].name, el = $('#nav'); if (!el) return;
  el.innerHTML = NAV.map(([k, i, l]) => `<button data-a="nav" data-id="${k}" aria-label="${l}${{ chats: me.chats, notes: me.notes, friends: me.asks }[k] ? '، فيه جديد' : ''}" title="${l}" ${cur === k ? 'aria-current="page"' : ''}>${icon(i)}${badge({ chats: me.chats, notes: me.notes, friends: me.asks }[k])}</button>`).join('');
}
async function draw({ keep = false, scroll, end = false } = {}) {
  if (!keep) memo.re = null; const route = stack.at(-1), t = ++ticket;
  // The main pages come back at once as they were, then the fresh ones take their place.
  const key = !keep && stack.length === 1 && KEPT.includes(route.name) ? route.name + (route.name === 'home' ? memo.circle : '') : '', old = key && kept.get(key); if (old) paint(old, { scroll });
  const slow = keep || old ? 0 : setTimeout(() => app.classList.add('busy'), 150); let v;
  try { v = await screens[route.name](route); } catch (e) {
    if (e.status === 401 || t !== ticket) clearTimeout(slow); if (e.status === 401) return gate();
    if (t !== ticket) return;
    v = { failed: true, title: 'نور لايت', root: stack.length === 1, html: `<div class="empty"><p>${esc(e.message)}</p><br><button class="btn" data-a="retry">جرّب تاني</button></div>` };
  }
  if (t !== ticket) return void clearTimeout(slow); clearTimeout(slow); app.classList.remove('busy'); v.root = stack.length === 1; if (key && v.html && !v.failed) kept.set(key, v);
  paint(v, old ? { keep: true } : { keep, scroll, end });
}
const KEPT = ['home', 'chats', 'friends', 'notes', 'menu'], kept = new Map();
function paint(v, { keep = false, scroll, end = false }) {
  const main = $('#main'), y = keep && main ? main.scrollTop : scroll ?? 0, typed = keep ? $('#msg')?.value : '', focused = document.activeElement?.id === 'msg';
  const atEnd = main && main.scrollHeight - main.scrollTop - main.clientHeight < 80;
  app.innerHTML = `${demoBar()}<header id="top">${v.root ? '' : `<button class="ico" data-a="back" aria-label="رجوع">${icon('back')}</button>`}${v.brand ? LOGO : v.left ?? ''}
    <h1 ${v.titleTo ? `data-a="profile" data-id="${v.titleTo}"` : ''}>${v.brand ? 'نور لايت' : esc(v.title)}${v.state != null ? `<small data-state="${v.state}">${v.here ? 'متصل دلوقتي' : ''}</small>` : ''}</h1>
    ${v.brand ? `<button class="ico" data-a="search" aria-label="بحث">${icon('search')}</button><button class="ico" data-a="browse" aria-label="تصفح">${icon('browse')}</button>` : v.right ?? ''}</header>${v.bar || !v.root ? '' : '<nav id="nav" aria-label="التنقل الرئيسي"></nav>'}
    <main id="main">${v.html}</main>${v.bar ? `<div class="bar">${v.bar}</div>` : ''}`;
  drawNav();
  const m = $('#main'); m.scrollTop = v.bottom && (!keep || atEnd || end) ? m.scrollHeight : y;
  if (typed) $('#msg').value = typed; if (focused) $('#msg')?.focus();
  if (playing) showPlayer(); v.after?.(); social.show();
}
const demoBar = () => backend.demo ? `<div class="demo"><span>نسخة تجربة على جهازك</span><select data-switch aria-label="بدّل الحساب">${backend.people().map((p) => `<option value="${p.id}" ${p.id === me.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : '';
function go(name, extra = {}) {
  stack.at(-1).y = $('#main')?.scrollTop; stack.push({ name, ...extra });
  try { history.pushState({ d: stack.length }, ''); } catch {}
  return draw();
}
function back() { if (stack.length > 1) { stack.pop(); draw({ scroll: stack.at(-1).y }); } }
addEventListener('popstate', () => { if (calls.active()) return; const d = $('dialog[open]'); if (d) d.close(); else back(); });
// The Android app asks this when the phone's back button is pressed. false means: leave the app.
window.noorBack = () => {
  if (calls.active()) return true;
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (d) d.close(); else if (stack.length > 1) back(); else if (me && stack[0].name !== 'home') H.nav(null, 'home'); else return false;
  return true;
};
// The Android app opens the page a notification is about, and hands over the phone's notification address.
const goes = { game: 'game', room: 'room', event: 'event', chat: 'chat', post: 'post', profile: 'profile', space: 'space' };
window.noorGo = (name, id) => { if (!me || calls.active()) return; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); if (goes[name] && Number.isSafeInteger(id) && id > 0) go(goes[name], { id }).catch(() => {}); };
window.noorToken = (token) => { if (me) backend.auth('device', { token }).catch(() => {}); };
const phoneReady = () => { try { window.NoorPhone?.ready(); } catch { /* an older app */ } };
async function refreshMe() { me = await call('me'); drawNav(); lv.rise(me); }

// ---- sign in ----
const LEGAL = '<a href="terms.html" target="_blank">شروط الاستخدام</a> و<a href="privacy.html" target="_blank">سياسة الخصوصية</a>';
function gate(mode = 'login', login = '') {
  ticket++; kept.clear(); app.classList.remove('busy'); calls.stop(); hush(); playing = null; me = null; memo.mail = ''; backend.stop(); const up = mode === 'signup';
  if (mode === 'forgot' || mode === 'reset') {
    app.innerHTML = `<main class="gate"><h1>نور لايت</h1><form class="col" data-f="${mode}" data-login="${esc(login)}"><h2>${mode === 'forgot' ? 'نسيت كلمة السر' : 'كلمة سر جديدة'}</h2>
      ${mode === 'forgot' ? '<p class="mute">هنبعتلك كود على الإيميل المتأكد في حسابك.</p><label>رقم الجوال أو الإيميل أو اسم المستخدم<input name="login" dir="ltr" maxlength="120" autocapitalize="none" spellcheck="false" autocomplete="username" required></label><button class="btn wide">ابعت الكود</button>'
      : '<p class="mute">لو الحساب ده عليه إيميل متأكد، هيوصلك كود خلال دقايق. بص كمان في الرسايل غير المرغوبة.</p><label>الكود<input name="code" inputmode="numeric" dir="ltr" maxlength="10" autocomplete="one-time-code" required></label><label>كلمة السر الجديدة (8 حروف على الأقل)<input name="password" type="password" dir="ltr" minlength="8" autocomplete="new-password" required></label><button class="btn wide">حفظ ودخول</button>'}
      <button type="button" class="btn soft wide" data-a="gate" data-id="login">رجوع</button></form></main>`;
    return;
  }
  app.innerHTML = `<main class="gate"><div>${`<div style="text-align:center">${LOGO}</div>`}<h1>نور لايت</h1><p>أصحابك وجروباتك، وكل دايرة تشوف اللي يخصها.</p></div>
    <form class="col" data-f="${mode}"><h2>${up ? 'حساب جديد' : 'تسجيل الدخول'}</h2>
    ${up ? '<label>الاسم<input name="name" maxlength="40" autocomplete="name" required></label>' : ''}
    <label>${up ? 'اسم المستخدم' : 'رقم الجوال أو الإيميل أو اسم المستخدم'}<input name="username" dir="ltr" autocapitalize="none" spellcheck="false" autocomplete="username" maxlength="${up ? 20 : 120}" required ${up ? 'pattern="[A-Za-z0-9_.]{3,20}" title="من 3 لـ 20 حرف إنجليزي أو رقم" placeholder="ahmed_99"' : ''}></label>
    <label>كلمة السر${up ? ' (8 حروف على الأقل)' : ''}<input name="password" type="password" dir="ltr" ${up ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'} required></label>
    ${up ? '<label>الإيميل (هنبعت عليه كود، وبيه ترجّع كلمة السر)<input name="email" type="email" dir="ltr" maxlength="120" autocomplete="email"' + (document.body.hasAttribute('data-nomail') ? '' : ' required') + '></label><label>رقم الجوال (اختياري، تقدر تدخل بيه)<input name="phone" type="tel" dir="ltr" maxlength="24" autocomplete="tel"></label>' : ''}
    ${document.body.hasAttribute('data-trial') ? '<p><b>نسخة تجربة:</b> الحسابات والرسايل بتتمسح كل فترة. لو حسابك اختفى، اعمل واحد جديد.</p>' : ''}
    ${up ? `<p class="mute">بإنشاء الحساب إنت موافق على ${LEGAL}.</p>` : ''}
    <button class="btn wide">${up ? 'إنشاء الحساب' : 'دخول'}</button><button type="button" class="btn soft wide" data-a="gate" data-id="${up ? 'login' : 'signup'}">${up ? 'عندي حساب' : 'اعمل حساب جديد'}</button>${up ? '' : '<button type="button" class="item" data-a="gate" data-id="forgot" style="min-height:44px;text-decoration:underline">نسيت كلمة السر؟</button>'}</form></main>`;
}
// After an update, load the new version as soon as nothing would be interrupted.
let version, stale = false;
function renew() {
  if (!stale || calls.active() || $('dialog[open]') || $('.pick img, .pick video') || [...document.querySelectorAll('textarea, input:not([type=checkbox]):not([type=file])')].some((e) => e.value !== e.defaultValue)) return;
  location.reload();
}
setInterval(renew, 4000); document.addEventListener('visibilitychange', renew);
const visit = () => { if (me && me.mail !== 'must' && !document.hidden && !backend.demo) call('visit').catch(() => {}); };
document.addEventListener('visibilitychange', visit);
// A new account waits here until its email is confirmed.
async function confirmGate() {
  const acc = await backend.auth('account');
  app.innerHTML = `<main class="gate"><h1>نور لايت</h1><form class="col" data-f="confirm"><h2>فاضل خطوة: أكّد إيميلك</h2><p>عشان تقدر ترجّع حسابك لو نسيت كلمة السر. الكود من 6 أرقام على <bdi>${esc(acc.email)}</bdi>، ولو مش لاقيه بص في الرسايل غير المرغوبة.</p>
    <p id="mailsaid" role="status" style="font-weight:700;overflow-wrap:anywhere">${esc(memo.mail ?? '')}</p><label>الكود<input name="code" inputmode="numeric" dir="ltr" maxlength="10" autocomplete="one-time-code" required></label><button class="btn wide">تأكيد</button><button type="button" class="btn soft wide" data-a="resend">ابعت كود جديد</button></form>
    <details style="width:100%;max-width:400px"><summary style="min-height:44px;align-content:center;text-align:center;cursor:pointer;text-decoration:underline">الإيميل مكتوب غلط؟ غيّره</summary><form class="col" data-f="contact"><input type="hidden" name="phone" value="${esc(acc.phone)}"><label>الإيميل الصح<input name="email" type="email" dir="ltr" maxlength="120" autocomplete="email" required value="${esc(acc.email)}"></label><label>كلمة السر<input name="password" type="password" dir="ltr" autocomplete="current-password" required></label><button class="btn dark wide">غيّر وابعت الكود</button></form></details>
    <button class="btn soft wide" data-a="logout">تسجيل الخروج</button></main>`;
}
async function enter() {
  try { me = await call('me'); } catch (e) { if (e.status === 401) return gate(); app.innerHTML = `<div class="empty"><p>${esc(e.message)}</p><br><button class="btn" data-a="restart">جرّب تاني</button></div>`; return; }
  if (me.mail === 'must') return void await confirmGate();
  stack = [{ name: 'home' }]; memo.feed.clear(); await draw();
  let timer; // several events close together cause one refresh
  backend.listen((type) => { if (type.startsWith('version:')) { if (version && version !== type) { stale = true; renew(); } version = type; return; } if (type.startsWith('{')) { const m = JSON.parse(type); if (m.t === 'typing') return social.typing(m); hush(); return void calls.receive(m); } clearTimeout(timer); timer = setTimeout(() => { if (!me) return; const had = me.asks, at = stack.at(-1).name; refreshMe().then(() => { if (me.asks > had) toast('وصلك طلب صداقة جديد'); }).catch(() => {}); if ((type !== 'note' && (at === 'chat' || at === 'room')) || (at === 'chats' && type === 'message') || (type === 'note' && (at === 'notes' || at === 'friends')) || (type === 'game' && (at === 'game' || at === 'games'))) draw({ keep: true }); }, 150); });
  phoneReady(); visit(); social.start();
}

// ---- reels ----
let sound = false;
const reel = (p) => `<section class="reel" data-reel="${p.id}"><video src="${esc(backend.media(p.media))}" muted playsinline preload="metadata" data-a="sound" aria-label="فيديو من ${esc(p.name)}"></video>
        <div class="side"><button data-a="like" data-id="${p.id}" aria-pressed="${!!p.liked}" aria-label="نوّر">${likeMark(p)}</button><button data-a="react" data-id="${p.id}" aria-label="تفاعل تاني">${icon('smile')}</button><button data-a="post" data-id="${p.id}" aria-label="التعليقات">${comMark(p.comments)}</button><button data-a="sound" aria-label="الصوت">${icon('sound')}</button></div>
        <div class="info"><div class="row"><button class="who grow" data-a="profile" data-id="${p.user}">${esc(p.name)}</button><button class="ico" data-a="postMenu" data-id="${p.id}" aria-label="خيارات">${icon('more')}</button></div>${p.text ? `<p class="text">${esc(p.text)}</p>` : ''}</div></section>`;
// One video fills the screen. When it ends the next one starts, older ones load near the end, and after the last it goes back to the first.
function playReels() {
  const box = $('.reels'); if (!box) return;
  let loading = false, done = false;
  const older = async () => {
    if (loading || done) return; loading = true;
    try { const list = await call('reels', { before: Number(box.lastElementChild.dataset.reel) }); if (!list.length) done = true; list.forEach((p) => memo.feed.set(p.id, p)); const from = box.children.length; box.insertAdjacentHTML('beforeend', list.map(reel).join('')); [...box.children].slice(from).forEach(watch); } catch { /* tries again at the next video */ } finally { loading = false; }
  };
  const io = new IntersectionObserver((es) => es.forEach((e) => { const v = e.target; if (e.isIntersecting) { v.muted = !sound; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); if (!v.closest('.reel').nextElementSibling?.nextElementSibling) older(); } else { v.pause(); if (v.ended) v.currentTime = 0; } }), { root: box, threshold: 0.6 });
  function watch(section) {
    const v = $('video', section); io.observe(v);
    v.addEventListener('ended', () => {
      if (!v.isConnected) return; if ($('dialog[open]')) { v.play().catch(() => {}); return; } // someone is reacting or writing: stay on this one
      const next = section.nextElementSibling ?? box.firstElementChild; if (next === section) { v.play().catch(() => {}); return; }
      box.scrollTo({ top: next.offsetTop - box.offsetTop, behavior: section.nextElementSibling ? 'smooth' : 'auto' });
    });
    v.addEventListener('error', () => { if (section.nextElementSibling && Math.abs(section.offsetTop - box.offsetTop - box.scrollTop) < 5) box.scrollTo({ top: section.nextElementSibling.offsetTop - box.offsetTop, behavior: 'smooth' }); });
  }
  [...box.children].forEach(watch);
}

// ---- stories ----
async function openStory(id) {
  const s = (await call('stories')).find((x) => x.user === id); if (!s) return draw();
  let i = Math.max(0, s.items.findIndex((x) => !x.seen)); if (id === me.id) i = 0;
  const d = modal('', 'story');
  const show = () => {
    const x = s.items[i]; if (!x) return d.close();
    call('viewStory', { id: x.id }).catch(() => {});
    d.innerHTML = `<div class="st"><div class="bars">${s.items.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</div><div class="row">${av(s, '', s.user)}<div class="grow"><b>${esc(s.name)}</b><br><span style="font-size:13px">${ago(x.created)}${x.views != null ? `، شافها ${num(x.views)}` : ''}</span></div>${id === me.id ? '<button class="btn soft" data-s="del">حذف</button>' : ''}<button class="ico" data-s="x" aria-label="إغلاق">${icon('close')}</button></div>
      <div class="stage ${x.media ? '' : 'bg' + Number(x.bg)}">${x.media ? `<img src="${esc(backend.media(x.media))}" alt="ستوري ${esc(s.name)}">` : ''}${x.text ? `<p>${esc(x.text)}</p>` : ''}<button class="tap prev" data-s="-1" aria-label="السابق"></button><button class="tap next" data-s="1" aria-label="التالي"></button></div></div>`;
  };
  d.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-s]')?.dataset.s; if (!k) return;
    if (k === 'x') return d.close();
    if (k === 'del') { try { await call('deleteStory', { id: s.items[i].id }); } catch (er) { toast(er.message); } return d.close(); }
    i = Math.max(0, i + Number(k)); show();
  });
  d.addEventListener('close', () => draw({ keep: true })); show();
}

// ---- actions ----
const reload = () => draw({ keep: true });
const SENT = () => `الكود اتبعت الساعة ${new Date().toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}`;
const said = (r) => r?.mail === 'sent' ? SENT() : r?.mail ?? '';
const H = {
  nav(_, id) { stack = [{ name: id }]; memo.q = memo.find = ''; return draw(); },
  back: () => { if (history.state?.d > 1) history.back(); else back(); },
  retry: () => draw(), restart: () => enter(), gate: (_, id) => gate(id),
  profile: (_, id) => go('profile', { id }), space: (_, id) => go('space', { id }), post: (_, id) => go('post', { id }), chat: (_, id) => go('chat', { id }),
  friends: () => go('friends'), search: () => { memo.look = ''; memo.vids = null; return go('search'); }, look: (el) => F.find($('[data-f=find]'), null, el.dataset.q), notes: () => go('notes'), settings: () => go('settings'), reports: () => go('reports'), stats: () => go('stats'),
  reelTab(_, id) { memo.reel = String(id); return draw(); }, circle(_, id) { memo.circle = id; return reload(); }, tab(_, id) { memo.tab = id; return reload(); },
  sort(_, id) { memo.sort = id; return reload(); },
  async like(el, id, kind) {
    const p = await call('like', { id, kind }), box = el.closest('.reel, .post'), b = $('[data-a=like]', box), sum = $('.sum', box); memo.feed.set(id, p);
    b.setAttribute('aria-pressed', !!p.liked); b.innerHTML = likeMark(p);
    if (sum) { sum.hidden = !p.likes; sum.innerHTML = likeSum(p); }
  },
  async react(el, id) {
    const mine = memo.feed.get(id)?.liked;
    const d = modal(`<form method="dialog" class="reacts">${Object.entries(REACT).map(([k, [e, l]]) => `<button value="${k}" aria-pressed="${mine === k}"><span class="emo" aria-hidden="true">${e}</span>${l}</button>`).join('')}</form>`);
    d.addEventListener('close', () => { if (d.returnValue && el.isConnected) guard(() => H.like(el, id, d.returnValue)); });
  },
  async who(_, id) {
    const list = await call('reactions', { id });
    modal(`<div class="col"><h2>التفاعلات</h2>${list.map((u) => `<div class="row">${av(u)}<b class="grow">${esc(u.name)}</b><span class="emo" role="img" aria-label="${REACT[u.kind][1]}">${REACT[u.kind][0]}</span></div>`).join('')}<form method="dialog"><button class="btn soft wide">إغلاق</button></form></div>`);
  },
  async comments(el) {
    const art = el.closest('.post'), box = $('.coms', art), open = box.hidden;
    el.setAttribute('aria-expanded', open); box.hidden = !open; if (open) await drawComments(art);
  },
  reply(el, id) {
    const box = el.closest('.coms'), f = $('.send', box), r = $('.replying', box); f.dataset.parent = id;
    r.hidden = false; $('span', r).textContent = 'بترد على ' + el.dataset.name; $('input', f).focus();
  },
  noReply(el) { const box = el.closest('.coms'); delete $('.send', box).dataset.parent; $('.replying', box).hidden = true; },
  async commentMenu(el, id) {
    const k = await menu([el.dataset.del && ['del', 'حذف التعليق'], el.dataset.mine ? null : ['report', 'بلاغ عن التعليق']]);
    if (k === 'del') { await call('deleteComment', { id }); await drawComments(el.closest('.post')); }
    if (k === 'report') await report('comment', id);
  },
  async postMenu(_, id) {
    const p = memo.feed.get(id), mine = p.user === me.id;
    const k = await menu([mine && ['edit', 'تعديل المنشور'], ['share', 'ابعته لصاحبك'], (mine || p.spaceOwner === me.id) && ['del', 'حذف المنشور'], !mine && ['report', 'بلاغ عن المنشور'], !mine && ['block', `حظر ${p.name}`]]);
    if (k === 'del' && await ask('تحذف المنشور؟ مش هينفع ترجّعه.', 'حذف')) { await call('deletePost', { id }); toast('المنشور اتحذف'); if (stack.at(-1).name === 'post') back(); else await reload(); }
    if (k === 'edit') H.editPost(null, id);
    if (k === 'share') await H.share(null, id);
    if (k === 'report') await report('post', id);
    if (k === 'block') await block(p.user, p.name);
  },
  async older(el) {
    const r = stack.at(-1), before = Number(el.dataset.before);
    const list = r.name === 'saved' ? await call('saved', { before }) : r.name === 'news' ? await call('topic', { topic: memo.topic, before }) : r.name === 'browse' ? await call('browse', { before, q: memo.find, sort: 'new' }) : r.name === 'home' ? await call('feed', { before, circle: memo.circle }) : (await call(r.name, { id: r.id ?? me.id, before })).posts;
    const off = r.name === 'home' ? hid() : []; el.outerHTML = list.length ? posts(list.filter((p) => !off.includes(p.id)), '', false).replace(/^<p class="empty"><\/p>$/, '') + older(list) : '<p class="empty">وصلت للآخر.</p>';
  },
  unpick: (el) => preview(el.closest('form'), null),
  async friend(el, id) {
    const said = el.textContent; if (el.dataset.act === 'remove' && said === 'أصحاب' && !await ask('تلغي الصداقة؟', 'إلغاء الصداقة')) return;
    await call('befriend', { user: id, act: el.dataset.act }); if (said === 'إلغاء الطلب') toast('الطلب اتلغى'); await refreshMe(); await reload();
  },
  async userMenu(_, id) { const friend = !!$(`[data-circle="${id}"]`), k = await menu([friend && ['unfriend', 'إلغاء الصداقة'], ['report', 'بلاغ عن الحساب'], ['block', 'حظر']]); if (k === 'report') await report('user', id); if (k === 'block') await block(id, 'الحساب ده'); if (k === 'unfriend' && await ask('تلغي الصداقة؟', 'إلغاء الصداقة')) { await call('befriend', { user: id, act: 'remove' }); toast('الصداقة اتلغت'); await refreshMe(); await reload(); } },
  async unblock(_, id) { await call('block', { user: id, on: false }); await reload(); },
  async join(el, id) {
    const leaving = el.classList.contains('soft'); if (leaving && !await ask('تخرج أو تلغي المتابعة؟', 'أيوه')) return;
    await call('joinSpace', { id }); await reload();
  },
  async approve(el, id) { await call('approve', { space: Number(el.dataset.space), user: id, ok: !!el.dataset.ok }); await reload(); },
  async deleteSpace(_, id) { if (await menu([['del', 'حذف نهائي بكل المنشورات']]) && await ask('متأكد من الحذف؟ مش هينفع ترجّعه.', 'حذف')) { await call('deleteSpace', { id }); back(); } },
  newSpace() {
    const group = memo.tab === 'group';
    modal(`<form class="col" data-f="space"><h2>${group ? 'جروب جديد' : 'صفحة جديدة'}</h2><label>الاسم<input name="name" maxlength="60" required></label><label>الوصف<textarea name="about" rows="3" maxlength="300"></textarea></label>${group ? '<label class="row"><input type="checkbox" name="private">خاص، والانضمام بموافقتك</label>' : ''}<button class="btn">إنشاء</button></form>`);
  },
  newStory() {
    modal(`<form class="col" data-f="story"><h2>ستوري جديد</h2><p class="mute">بيظهر لأصحابك 24 ساعة.</p><label>اكتب حاجة<textarea name="text" rows="3" maxlength="200"></textarea></label><div class="pick"></div><div class="row">${photoButton()}<span class="grow"></span>${[0, 1, 2].map((n) => `<button type="button" class="swatch bg${n}" data-a="swatch" data-id="${n}" aria-pressed="${n === 0}" aria-label="لون ${num(n + 1)}"></button>`).join('')}</div><button class="btn">انشر الستوري</button></form>`);
  },
  compose(el) {
    const d = modal(`<div class="row"><h2 class="grow">منشور جديد</h2><button class="ico" data-x aria-label="إغلاق">${icon('close')}</button></div>${composer()}`);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-x],[data-a=newPoll]')) d.close(); });
    if (el.dataset.photo) $('[data-pick]', d).click(); else $('textarea', d).focus();
  },
  spaces: () => go('spaces'), browse: () => go('browse'),
  async help() { const t = await ask('اكتب سؤالك أو الشكوى أو الاقتراح. الإدارة هترد عليك في المحادثات.', 'ابعت', { label: 'الرسالة' }); if (t === null) return; if (!t.trim()) return toast('اكتب الرسالة الأول'); await call('help', { text: t }); toast('وصلت للإدارة'); },
  hidePost(el, id) {
    setHid([...hid(), id]); const box = document.createElement('div'); box.className = 'card row'; box.innerHTML = `<span class="grow">المنشور اختفى من عندك.</span><button class="btn soft" data-a="unhidePost" data-id="${id}">رجّعه</button>`; el.closest('.post').replaceWith(box);
  },
  unhidePost(el, id) { setHid(hid().filter((x) => x !== id)); el.parentNode.outerHTML = card(memo.feed.get(id)); },
  swatch(el) { el.parentNode.querySelectorAll('.swatch').forEach((s) => s.setAttribute('aria-pressed', s === el)); },
  newReel() {
    modal(`<form class="col" data-f="reel"><h2>لمحة جديدة</h2><label class="btn soft">${icon('reels')}اختار فيديو<input type="file" accept="video/mp4,video/webm,video/quicktime" data-pick></label><div class="pick"></div><label>وصف قصير<textarea name="text" rows="2" maxlength="3000"></textarea></label><label>مين يشوفها<select name="audience">${Object.entries(AUDIENCE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><button class="btn">انشر</button></form>`);
  },
  editProfile() {
    modal(`<form class="col" data-f="profile"><h2>تعديل الحساب</h2><label>الاسم<input name="name" maxlength="40" required value="${esc(me.name)}"></label><label>نبذة عنك<textarea name="bio" rows="3" maxlength="200">${esc(me.bio)}</textarea></label>${backend.demo ? '' : more.birthFields(me.birth)}<div class="pick"></div><div class="row">${photoButton('صورة الحساب')}<span class="mute">غيّر صورة الحساب</span></div><button class="btn">حفظ</button></form>`);
  },
  story: (_, id) => openStory(id),
  ring: (el, id) => (hush(), calls.start(peers.get(id), !!el.dataset.video)),
  async pushTest() {
    const { state } = await backend.auth('pushTest');
    const say = { sent: ['اقفل التطبيق دلوقتي', 'اضغط زر الرئيسية بسرعة. هيوصلك إشعار بعد 10 ثواني. لو موصلش، راجع إذن الإشعارات والبطارية في إعدادات الجوال.'], phone: ['جوالك لسه متسجلش', 'اقفل التطبيق خالص وافتحه تاني، واستنى دقيقة، وجرّب. لو اتكررت، نزّل آخر نسخة.'], off: ['الإشعارات مش متفعّلة', 'المشرف محتاج يرفع مفتاح الإشعارات من صفحة أرقام التطبيق.'] }[state];
    modal(`<div class="col"><h2>${say[0]}</h2><p>${say[1]}</p><form method="dialog"><button class="btn soft wide">تمام</button></form></div>`);
  },
  async restore(_, id) { if (await ask('ترجّع الحساب؟ صاحبه هيقدر يدخل تاني.', 'رجّعه')) { await call('restore', { user: id }); toast('الحساب رجع'); await reload(); } },
  invite() {
    const link = (location.hostname.endsWith('.onrender.com') ? 'https://noor-light.ahmed-2010122.workers.dev' : location.origin) + '/app', words = `تعالى نتكلم على نور لايت 💡\nاسم المستخدم بتاعي: ${me.username}\nنزّله من هنا: ${link}`;
    const d = modal(`<div class="col"><h2>ادعي أصحابك</h2><p class="text card" style="background:var(--bg)">${esc(words)}</p><a class="btn" href="https://wa.me/?text=${encodeURIComponent(words)}" target="_blank" rel="noopener">ابعت على واتساب</a><button class="btn soft" data-i="copy">نسخ الدعوة</button>${navigator.share ? '<button class="btn soft" data-i="share">تطبيق تاني</button>' : ''}<form method="dialog"><button class="btn soft wide">إغلاق</button></form></div>`);
    d.addEventListener('click', (e) => {
      const k = e.target.closest('[data-i]')?.dataset.i; if (!k) return;
      if (k === 'share') return void navigator.share({ text: words }).catch(() => {});
      navigator.clipboard.writeText(words).then(() => toast('الدعوة اتنسخت'), () => { getSelection().selectAllChildren($('.text', d)); toast('اضغط نسخ من القايمة'); });
    });
  },
  record: (el) => recordVoice(el),
  async voice(_, id) { if (playing === id && !player.paused) return hush(); if (playing !== id) { player.src = backend.media(id); playing = id; } try { await player.play(); } catch (e) { if (e.name !== 'AbortError') { playing = null; showPlayer(); throw new Error('مقدرناش نشغّل التسجيل'); } } },
  zoom(_, id) { modal(`<img src="${esc(backend.media(id))}" alt="صورة في المحادثة"><form method="dialog"><button class="btn wide">إغلاق</button></form>`, 'zoom'); },
  theme(_, id) { localStorage.setItem('theme', id); document.documentElement.dataset.theme = id; return reload(); },
  sound() { sound = !sound; document.querySelectorAll('.reel video').forEach((v) => { v.muted = !sound; }); toast(sound ? 'الصوت شغال' : 'الصوت مقفول'); },
  async resolve(el, id) { const remove = !!el.dataset.remove, stop = !!el.dataset.stop; if ((remove || stop) && !await ask('متأكد؟', 'أيوه')) return; await call('resolve', { id, remove, stop }); await reload(); },
  async resend() {
    const say = (t) => { memo.mail = t; const p = $('#mailsaid'); if (p) p.textContent = t; };
    say('بنبعت الكود…');
    try { await backend.auth('sendConfirm'); say(SENT()); } catch (e) { say(e.message); throw e; }
  },
  async logout() { await backend.auth('logout'); gate(); },
  async deleteAccount() { const pw = await ask('كل منشوراتك ورسايلك وجروباتك هتتمسح ومش هترجع.', 'احذف حسابي', { label: 'كلمة السر للتأكيد', type: 'password' }); if (pw) { await backend.auth('deleteAccount', { password: pw }); gate(); toast('الحساب اتحذف'); } },
  async reset() { if (await ask('ترجّع التجربة لأولها؟ اللي كتبته هيتمسح.', 'ابدأ من الأول')) { await backend.reset(); await enter(); } },
};
async function report(kind, ref) { const reason = await ask(kind === 'message' || kind === 'room' ? 'بلاغ عن الرسالة. المشرف هيشوف الرسالة دي بس، مش باقي المحادثة.' : 'بلاغ', 'ابعت البلاغ', { label: 'إيه المشكلة؟ (اختياري)' }); if (reason !== null) { await call('report', { kind, ref, reason }); toast('البلاغ وصل للمشرفين'); } }
async function block(user, name) { if (await ask(`تحظر ${name}؟ مش هتشوفوا بعض خالص.`, 'حظر')) { await call('block', { user, on: true }); toast('اتحظر'); stack = [stack[0]]; await draw(); } }
async function drawComments(art) {
  const id = Number(art.dataset.post), box = $('.coms', art), list = await call('comments', { post: id });
  const ids = new Set(list.map((c) => c.id)), roots = list.filter((c) => !ids.has(c.parent));
  const line = (c) => `<div class="com ${ids.has(c.parent) ? 'sub' : ''}"><p class="grow text"><button class="who" data-a="profile" data-id="${c.user}">${esc(c.name)}</button> ${esc(c.text)}<br><button class="reply" data-a="reply" data-id="${c.id}" data-name="${esc(c.name)}">رد</button></p>${c.canDelete || c.user !== me.id ? `<button class="ico" data-a="commentMenu" data-id="${c.id}" ${c.canDelete ? 'data-del="1"' : ''} ${c.user === me.id ? 'data-mine="1"' : ''} aria-label="خيارات التعليق">${icon('more')}</button>` : ''}</div>`;
  box.innerHTML = roots.map((c) => line(c) + list.filter((r) => r.parent === c.id).map(line).join('')).join('') + `<div class="replying row" hidden><span class="mute grow"></span><button class="ico" data-a="noReply" aria-label="إلغاء الرد">${icon('close')}</button></div><form class="send" data-f="comment" data-id="${id}"><input name="text" maxlength="1000" autocomplete="off" placeholder="اكتب تعليق" aria-label="تعليق"><button class="btn dark" aria-label="إرسال التعليق">${icon('send')}</button></form>`;
  $('[data-a=comments]', art).innerHTML = comMark(list.length);
}

// ---- forms ----
const F = {
  async login(f, v) { await backend.auth('login', v); await enter(); },
  async signup(f, v) { memo.mail = said(await backend.auth('signup', v)); await enter(); },
  async contact(f, v) { const r = await backend.auth('contact', v); memo.mail = said(r); toast('البيانات اتحفظت'); await (me.mail === 'must' ? enter() : reload()); },
  async confirm(f, v) { await backend.auth('confirmEmail', v); memo.mail = ''; toast('الإيميل اتأكد'); if (me.mail === 'must') await enter(); else { me.mail = ''; await reload(); } },
  async find(f, v, word) {
    const box = $('[data-search]', f), q = (word ?? box.value).trim(); if (!q) return box.focus(); box.value = memo.look = q; box.blur();
    if (!backend.demo && memo.vids?.q !== q) { memo.vids = { q, wait: true, list: [] }; $('#results').innerHTML = more.videos(q); const r = await backend.auth('videos', { q }).catch((e) => ({ state: 'said', said: e.message, list: [] })); if (memo.vids?.q !== q) return; memo.vids = { q, ...r }; }
    const html = await results.search(q); if (box.isConnected && box.value.trim() === q) $('#results').innerHTML = html;
  },
  async videoKey(f, v) { await backend.auth('videoKey', { key: v.key, password: v.password }); toast('بحث الفيديوهات اشتغل ✓'); await reload(); },
  async pushKey(f) { const file = f.elements.file.files[0]; if (!file || file.size > 20000) throw new Error('ده مش ملف المفتاح. اختار الملف اللي نزل من Firebase'); await backend.auth('pushKey', { key: await file.text(), password: f.elements.password.value }); toast('الإشعارات اشتغلت ✓'); await reload(); },
  async forgot(f, v) { await backend.auth('forgot', v); gate('reset', v.login); },
  async reset(f, v) { await backend.auth('reset', { ...v, login: f.dataset.login }); await enter(); toast('كلمة السر اتغيرت'); },
  async password(f, v) { await backend.auth('password', v); phoneReady(); f.reset(); toast('كلمة السر اتغيرت'); },
  async post(f, v) { if (!v.text.trim() && !picks.get(f)) return f.elements.text.focus(); await call('createPost', { text: v.text, audience: v.audience, space: f.dataset.space ? Number(f.dataset.space) : null, media: await uploadPick(f), shots: await uploadShots(f) }); memo.circle = 'all'; f.closest('dialog')?.close(); toast('اتنشر'); await reload(); },
  async reel(f, v) { await call('createPost', { ...v, kind: 'reel', media: await uploadPick(f) }); f.closest('dialog').close(); toast('اللمحة اتنشرت'); await draw(); },
  async story(f, v) { await call('createStory', { text: v.text, media: await uploadPick(f), bg: Number($('.swatch[aria-pressed=true]', f).dataset.id) }); f.closest('dialog').close(); toast('الستوري اتنشر'); await reload(); },
  async space(f, v) { const { id } = await call('createSpace', { kind: memo.tab, name: v.name, about: v.about, private: !!v.private }); f.closest('dialog').close(); await go('space', { id }); },
  async profile(f, v) { if (!backend.demo) await call('setBirth', { birth: more.birthValue(v) }); await call('updateProfile', { name: v.name, bio: v.bio, avatar: await uploadPick(f) }); f.closest('dialog').close(); await refreshMe(); await reload(); },
  async comment(f, v) { if (!v.text.trim()) return; await call('comment', { post: Number(f.dataset.id), text: v.text, parent: f.dataset.parent ? Number(f.dataset.parent) : undefined }); const art = f.closest('.post'); await drawComments(art); $('.send input', art).focus(); },
  async photo(f, v) { await sendTo(f, { type: 'image', text: v.text, media: await uploadPick(f) }); f.closest('dialog').close(); await draw({ keep: true, end: true }); },
  async message(f, v) { if (!v.text.trim()) return; await sendTo(f, { text: v.text }); f.reset(); await draw(); $('#msg')?.focus(); },
};

const more = createMoreUI({ lv: () => lv, rich, party, hush: () => hush(), call, media: backend.media, esc, num, icon, av, ago, modal, ask, menu, toast, go, reload, back: () => H.back(), me: () => me, posts, person, chatBar, msgRow, searchBox, report, uploadPick, photoButton, $, memo });
const social = createSocialUI({ call, media: backend.media, esc, num, icon, av, modal, menu, ask, toast, go, reload, draw, back: () => H.back(), me: () => me, posts, person, report, $, memo, stack: () => stack, lv: () => lv });
const lv = createLevelsUI({ call, esc, num, icon, av, ago, modal, toast, go, reload, stack: () => stack, me: () => me, msgRow, $ }); go.redraw = (o) => draw(o);
Object.assign(screens, more.screens); Object.assign(results, more.results); Object.assign(H, more.H); Object.assign(F, more.F); Object.assign(screens, social.screens); Object.assign(H, social.H); Object.assign(F, social.F); Object.assign(screens, lv.screens); Object.assign(H, lv.H); Object.assign(F, lv.F);

async function guard(fn, el) {
  if (el?.dataset.busy) return; if (el) el.dataset.busy = 1;
  try { await fn(); } catch (e) { if (e.status === 401 && me) gate(); toast(e.message); } finally { if (el) delete el.dataset.busy; }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el || !H[el.dataset.a]) return;
  const raw = el.dataset.id, id = /^\d+$/.test(raw ?? '') ? Number(raw) : raw;
  guard(() => H[el.dataset.a](el, id), el);
});
document.addEventListener('submit', (e) => {
  const f = e.target; if (!f.dataset.f) return; e.preventDefault();
  const b = $('.btn:not([type=button]):not(label)', f); b.disabled = true;
  guard(() => F[f.dataset.f](f, Object.fromEntries(new FormData(f))), f).finally(() => { b.disabled = false; });
});
let searching;
document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-search]')) return; clearTimeout(searching);
  searching = setTimeout(() => guard(async () => { const q = e.target.value, name = stack.at(-1).name; if (name === 'spaces') memo.q = q; if (name === 'browse') memo.find = q; const html = await results[name](q); if (e.target.isConnected && e.target.value === q) $('#results').innerHTML = html; }), 250);
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-pick]')) { if (t.files[0]) { if (t.multiple) previewAll(t.form, [...t.files]); else preview(t.form, t.files[0]); } t.value = ''; }
  if (t.matches('[data-chatpic]') && t.files[0]) { const file = t.files[0], d = t.form.dataset, to = d.room ? `data-room="${d.room}"` : `data-id="${d.id}"`; t.value = ''; preview($('form', modal(`<form class="col" data-f="photo" ${to}><h2>ابعت صورة</h2><div class="pick"></div><label>تعليق (اختياري)<input name="text" maxlength="2000" autocomplete="off"></label><button class="btn">${icon('send')}إرسال</button></form>`)), file); }
  if (t.matches('[data-circle]')) guard(async () => { await call('setCircle', { user: Number(t.dataset.circle), circle: t.value }); toast('الدايرة اتحفظت'); });
  if (t.matches('[data-switch]')) guard(async () => { backend.switchTo(Number(t.value)); await enter(); });
});
backend.ready ? backend.ready().then(enter) : enter();

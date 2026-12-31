import { STORIES, FILMS } from './stories.js';
import { NUMBERS, TIPS, CHECKED } from './useful.js';
import { DUAS, LISTEN } from './faith.js';

// Screens for group chats, polls, the question of the day, birthdays, events and the market.
export function createMoreUI({ rich, party, hush, call, media, esc, num, icon, av, ago, modal, ask, menu, toast, go, reload, back, me, posts, person, chatBar, msgRow, searchBox, report, uploadPick, photoButton, $, memo, lv }) {
  const digits = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
  const MONEY = { SAR: 'ريال', EGP: 'جنيه' };
  const price = (i) => i.price ? `${num(i.price)} ${MONEY[i.money]}` : 'مجاني';
  const when = (t) => new Date(t).toLocaleString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2024, i, 1)).toLocaleDateString('ar-EG', { month: 'long', timeZone: 'UTC' }));
  const birthText = (b) => b ? `${num(+b.slice(3))} ${MONTHS[+b.slice(0, 2) - 1]}` : '';
  const close = (f) => f.closest('dialog').close();
  const picker = (list) => `<div class="picklist">${list.map((u) => `<label class="row">${av(u)}<span class="grow">${esc(u.name)}</span><input type="checkbox" name="users" value="${u.id}"></label>`).join('')}</div>`;
  const chosen = (f) => [...f.querySelectorAll('[name=users]:checked')].map((x) => Number(x.value));

  // ---- pieces used by the other screens ----
  function poll(p) {
    if (!p.options) return '';
    const all = p.options.reduce((n, o) => n + o.votes, 0), show = p.voted != null || p.user === me().id;
    return `<div class="poll" data-poll="${p.id}">${p.options.map((o) => { const part = all ? Math.round((o.votes / all) * 100) : 0; return `<button data-a="vote" data-id="${p.id}" data-option="${o.id}" aria-pressed="${p.voted === o.id}">${show ? `<i style="width:${part}%"></i>` : ''}<span class="grow">${esc(o.text)}</span>${show ? `<b>${num(part)}٪</b>` : ''}</button>`; }).join('')}<p class="mute">${all ? `الأصوات: ${num(all)}` : 'لسه محدش صوّت'}${show ? '' : '. صوّت عشان تشوف النتيجة'}</p></div>`;
  }
  const asked = (p) => p.ask ? `<p class="asked">💡 ${esc(p.ask)}</p>` : '';
  const notice = (n) => n ? `<section class="card notice" aria-label="رسالة من الإدارة"><div class="row"><b class="grow">📌 رسالة من الإدارة</b>${me().admin ? '<button class="reply" data-a="editNotice">تعديل</button>' : ''}</div><p class="text">${rich(n.text)}</p><span class="mute">${ago(n.at)}</span></section>` : '';
  const today = (t) => t.birthdays.map((u) => `<div class="card row">${av(u)}<p class="grow"><b>عيد ميلاد ${esc(u.name)} النهارده 🎂</b></p>${u.wished ? '<span class="mute">هنّيته</span>' : `<button class="btn" data-a="wish" data-id="${u.id}" data-name="${esc(u.name)}">هنّيه</button>`}</div>`).join('')
    + t.events.map((e) => `<button class="card" data-a="event" data-id="${e.id}" style="text-align:start"><b>📅 ${esc(e.title)}</b><br><span class="mute">${when(e.at)}، ${esc(e.place)}</span></button>`).join('')
    + `<div class="card col quest"><h2>💡 سؤال اليوم</h2><p class="big">${esc(t.question)}</p>${t.answered ? '' : `<form class="col" data-f="answer"><input name="text" maxlength="500" autocomplete="off" placeholder="إجابتك" aria-label="إجابتك" required><div class="row"><select name="audience" class="grow" aria-label="مين يشوف إجابتك"><option value="friends">أصحابي</option><option value="public">كل الناس</option></select><button class="btn">جاوب</button></div></form>`}
      <button class="btn soft" data-a="answers">${t.answers ? `شوف الإجابات (${num(t.answers)})` : 'لسه مفيش إجابات'}</button></div>`;
  const shortcuts = '<button class="btn" data-a="news">📰 أخبار وفيديوهات</button><div class="row"><button class="btn soft grow" data-a="market">🛒 بيع وشراء</button><button class="btn soft grow" data-a="events">📅 مناسبات</button></div>';
  // The home page: a row that opens every section, then the story of the day and the newest items under the composer.
  const doorsList = [['faith', '', '📖', 'قرآن وأدعية'], ['topicPage', 'sport', '⚽', 'كورة'], ['topicPage', 'news', '📰', 'أخبار'], ['topicPage', 'film', '🎬', 'أفلام'], ['topicPage', 'art', '🎤', 'فن'], ['games', '', '🎮', 'ألعاب'], ['topicPage', 'money', '💰', 'اقتصاد'], ['topicPage', 'story', '📖', 'قصص'], ['market', '', '🛒', 'بيع وشراء'], ['events', '', '📅', 'مناسبات'], ['newRoom', '', '💬', 'جروب جديد'], ['useful', '', '☎️', 'أرقام مهمة']].map(([a, id, e, l]) => `<button data-a="${a}" data-id="${id}"><span class="emo" aria-hidden="true">${e}</span>${l}</button>`).join('');
  const doors = `<div class="strip doors" tabindex="0" aria-label="أقسام التطبيق">${doorsList}</div>`;
  const dailyCards = () => { const s = storyOfDay(), f = filmOfDay(); return [['story', 'قصة اليوم', s[0], 2], ['film', 'حكاية فيلم', f[0], 1]].map(([k, l, t, c]) => `<button class="tale-card seen bg${c}" data-a="topicPage" data-id="${k}"><span class="words">${t}</span>${av({ id: 0, username: 'noor-light', name: 'نور لايت' })}<b>${l}</b></button>`).join(''); };
  const extras = (t) => { return `<div class="card col"><h2>▶ اتفرج هنا</h2>${watch(['sport', 'news', 'film'].map((k) => CHANNELS[k][0]))}</div>`
    + (t.items.length ? `<div class="card col"><div class="row"><h2 class="grow">🛒 جديد في بيع وشراء</h2><button class="reply" data-a="market">الكل</button></div><div class="strip" tabindex="0" aria-label="إعلانات جديدة">${t.items.map(tile).join('')}</div></div>` : ''); };
  const birthFields = (b) => `<fieldset class="row"><legend>عيد ميلادك (اختياري، بيظهر لأصحابك من غير السنة)</legend><select name="day" aria-label="اليوم"><option value="">اليوم</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${b && +b.slice(3) === i + 1 ? 'selected' : ''}>${num(i + 1)}</option>`).join('')}</select><select name="month" aria-label="الشهر"><option value="">الشهر</option>${MONTHS.map((m, i) => `<option value="${i + 1}" ${b && +b.slice(0, 2) === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></fieldset>`;
  const birthValue = (v) => { if (!v.day && !v.month) return ''; if (!v.day || !v.month) throw new Error('اختار اليوم والشهر'); return String(v.month).padStart(2, '0') + '-' + String(v.day).padStart(2, '0'); };
  const tile = (i) => `<button class="card goods" data-a="item" data-id="${i.id}">${i.media ? `<img src="${esc(media(i.media))}" alt="" loading="lazy">` : `<span class="noimg">${icon('photo')}</span>`}<b>${price(i)}</b><span>${esc(i.title)}</span><small class="mute">${esc(i.city)}${i.sold ? '، اتباع' : ''}</small></button>`;
  const SAFE = '<p class="mute">قابل البايع في مكان عام، وعاين الحاجة قبل ما تدفع. متحوّلش فلوس مقدمًا، ومتديش حد كود أو بيانات بطاقة.</p>';

  const TOPICS = { news: 'أخبار', sport: 'كورة', film: 'أفلام', art: 'فن', money: 'اقتصاد', story: 'قصص' };
  // Official channels, shown in YouTube's own player inside the app. Nothing is copied: each plays that channel's newest uploads.
  const CHANNELS = {
    news: [['اليوم السابع', 'آخر أخبار مصر بالفيديو', 'UCbnJMCY2WSvvGdqWrOjo8oQ'], ['ON', 'آخر فيديوهات القناة', 'UCpuCos88YFmYxjHamHhEJhA']],
    sport: [['ON Sport', 'أهداف وملخصات ومباريات الدوري المصري', 'UCo2TvjBHS1BtyIkeGGTMe6w'], ['النادي الأهلي', 'القناة الرسمية', 'UCA86pBGxVPZGrTeTecOtjew'], ['قناة الزمالك', 'القناة الرسمية', 'UCeFU0ebL1MK2KlBFniRs6Iw'], ['الدوري السعودي', 'القناة الرسمية لدوري روشن', 'UCqXAWrjSgLb0EPa_icPt-pw'], ['ريال مدريد', 'القناة الرسمية', 'UCWV3obpZVGgJ3j9FVhEjF2Q'], ['برشلونة', 'القناة الرسمية', 'UC14UlmYlSNiQCBe9Eookf_A'], ['FIFA', 'كاس العالم', 'UCpcTrCXblq78GZrTUTLWeBw']],
    film: [['روتانا كوميدي', 'مشاهد من أفلام كوميدية', 'UCV1wDrghZcIGo6CuMUSCu2w'], ['MBC مصر', 'مشاهد وبرامج', 'UCnFKsbAof9fRv614I4wJX_w']],
    art: [['ON', 'برامج ولقاءات فنانين', 'UCpuCos88YFmYxjHamHhEJhA']],
    money: [['الشرق بلومبرغ', 'أخبار الاقتصاد والأسواق', 'UCxjpGbfoLy6oodYdiyzQE4g']],
  };
  // Short upright videos from the same channels. The player goes on to the next one by itself; one that will not play is skipped.
  const SHORTS = [['📖 العفاسي', 'UCmMcOjsVehVlEOteyrhjI2Q', 1], ['📖 ياسر الدوسري', 'UCf5vl3vN4zU2NSdcL-3Z5Nw', 1], ['🕌 الشعراوي', 'UCijSEIUA72pyzSNOf_lx5ng', 1], ['⚽ كورة مصر', 'UCo2TvjBHS1BtyIkeGGTMe6w'], ['😂 ضحك', 'UCV1wDrghZcIGo6CuMUSCu2w'], ['📺 MBC مصر', 'UCnFKsbAof9fRv614I4wJX_w'], ['🍳 أكل', 'UCCdCsHQRURiTXwDwwW6fx0w'], ['🇸🇦 الدوري السعودي', 'UCqXAWrjSgLb0EPa_icPt-pw'], ['الأهلي', 'UCA86pBGxVPZGrTeTecOtjew'], ['الزمالك', 'UCeFU0ebL1MK2KlBFniRs6Iw'], ['ريال مدريد', 'UCWV3obpZVGgJ3j9FVhEjF2Q'], ['برشلونة', 'UC14UlmYlSNiQCBe9Eookf_A'], ['🏆 كاس العالم', 'UCpcTrCXblq78GZrTUTLWeBw'], ['💡 معلومات', 'UCtJmfVv0a52Bu7BnJJtZXKw'], ['🎤 فن', 'UCpuCos88YFmYxjHamHhEJhA'], ['📰 أخبار', 'UCbnJMCY2WSvvGdqWrOjo8oQ']], YT = 'https://www.youtube-nocookie.com';
  const shorts = (n) => { const mix = SHORTS.filter((s) => !s[2]), [name, id] = SHORTS[n] ?? mix[Math.floor(Math.random() * mix.length)]; /* the mix stays off recitations */ return `<div class="shorts" tabindex="0" aria-label="اسحب عشان تقلب الفيديوهات"><section class="turn" aria-hidden="true">⬇</section><section class="now"><iframe src="${YT}/embed/videoseries?list=UUSH${id.slice(2)}&autoplay=1&playsinline=1&rel=0&hl=ar&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="فيديوهات قصيرة: ${name}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><div class="row"><button class="btn grow" data-a="short" data-id="1">اللي بعده</button><button class="btn soft grow" data-a="short" data-id="0">اللي قبله</button></div></section><section class="turn" aria-hidden="true">⬆</section></div>`; };
  const tell = (f, m) => f.contentWindow?.postMessage(JSON.stringify(m), YT), step = (f, func) => tell(f, { event: 'command', func, args: [] });
  let skipped = 0;
  function runShorts() { const f = $('.shorts iframe'); if (!f) return; skipped = 0; f.addEventListener('load', () => tell(f, { event: 'listening', id: 1, channel: 'widget' }));
    // One player sits between two empty screens. A swipe lands on one of them, the player changes video, and it slides back into place unseen.
    const box = $('.shorts'), home = () => { box.scrollTop = box.clientHeight; }; let timer, down = false; home(); new ResizeObserver(home).observe(box);
    const settle = () => { clearTimeout(timer); timer = setTimeout(() => { if (down || !box.isConnected) return; const page = Math.round(box.scrollTop / box.clientHeight); if (page === 1) return; step(f, page ? 'nextVideo' : 'previousVideo'); home(); }, 'onscrollend' in window ? 0 : 160); };
    box.addEventListener('onscrollend' in window ? 'scrollend' : 'scroll', settle, { passive: true }); box.addEventListener('touchstart', () => { down = true; }, { passive: true }); for (const e of ['touchend', 'touchcancel']) box.addEventListener(e, () => { down = false; settle(); }, { passive: true }); }
  addEventListener('message', (e) => {
    const f = $('.shorts iframe'); if (!f || e.origin !== YT || e.source !== f.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === 'onError' && skipped++ < 5) setTimeout(() => step(f, 'nextVideo'), 600); if (m.event === 'infoDelivery' && m.info?.playerState === 1) skipped = 0;
  });
  function tv(name, what) {
    const d = modal(`<div class="row"><h2 class="grow clip">${esc(name)}</h2><button class="ico" data-x aria-label="قفل الفيديو">${icon('close')}</button></div><iframe src="${YT}/embed/${what}playsinline=1&rel=0&hl=ar" title="${esc(name)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><p class="mute">عشان فيديو تاني، افتح القايمة من جوه الفيديو أو اضغط التالي.</p>`, 'tv'); $('[data-x]', d).onclick = () => d.close();
  }
  const watch = (list) => list.map(([name, about, id]) => `<button class="chan" data-a="tune" data-id="${id}" data-name="${name}"><span class="go" aria-hidden="true">${icon('play')}</span><span class="grow"><b>${name}</b><br><span class="mute">${about}</span></span></button>`).join('');
  const same = (s) => s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/(^|\s)ال/g, '$1');
  const dua = ([name, text, from]) => `<article class="card col"><b>${name}</b><p class="dua">${text}</p><div class="row"><span class="mute grow">${from}</span><button class="btn soft" data-a="copyDua">انسخ</button></div></article>`;
  // What the app itself has on these words: channels and film tales.
  const found = (q) => {
    const w = same(q), has = (...t) => same(t.join(' ')).includes(w), chans = [...new Map([...Object.values(CHANNELS), ...Object.values(LISTEN)].flat().map((c) => [c[2], c])).values()].filter((c) => has(c[0], c[1])), films = FILMS.filter((f) => has(...f)), duas = DUAS.flatMap(([, l]) => l).filter((d) => has(...d));
    return (duas.length ? `<h2>أدعية</h2>${duas.map(dua).join('')}` : '') + (chans.length ? `<h2>قنوات</h2><div class="card col">${watch(chans)}</div>` : '') + (films.length ? `<h2>حكايات أفلام</h2>${films.map((f) => `<article class="card"><b>🎬 ${f[0]}</b><p>${f[1]}</p></article>`).join('')}` : '');
  };
  const videos = (q) => {
    const v = memo.vids; if (v?.q !== q) return `<button class="btn wide" data-a="look" data-q="${esc(q)}">▶ هات فيديوهات «${esc(q)}»</button>`;
    if (v.wait) return '<p class="mute" role="status">بندوّر على فيديوهات…</p>';
    if (!v.list.length) return `<p class="card">${v.state === 'off' ? me().admin ? 'بحث الفيديوهات محتاج مفتاح يوتيوب. حطه من الإعدادات، أرقام التطبيق.' : 'بحث الفيديوهات لسه مش متفعّل.' : v.state === 'full' ? 'عمليات البحث المجانية خلصت النهارده. جرّب بكرة.' : v.state === 'said' ? esc(v.said) : v.state === 'ok' ? 'مفيش فيديوهات بالكلمة دي.' : 'مقدرناش نجيب الفيديوهات. جرّب بعد شوية.'}</p>`;
    return `<h2>فيديوهات</h2><div class="vids">${v.list.map((x, n) => `<button data-a="clip" data-id="${n}"><img src="https://i.ytimg.com/vi/${x.id}/mqdefault.jpg" alt="" loading="lazy"><b>${esc(x.title)}</b><span class="mute">${esc(x.channel)}${x.at ? '، ' + ago(x.at) : ''}</span></button>`).join('')}</div><p class="mute">نتايج من يوتيوب، وبتشتغل جوه التطبيق.</p>`;
  };
  const HINTS = { news: 'رأيك في خبر النهارده', sport: 'رأيك في ماتش النهارده', film: 'فيلم شفته وعجبك', art: 'فنان أو أغنية بتحبها', money: 'سؤال أو معلومة', story: 'احكي قصة حصلتلك' };
  const dayNo = () => Math.floor((Date.now() + 10800000) / 86400000), storyOfDay = () => STORIES[dayNo() % STORIES.length], filmOfDay = () => FILMS[dayNo() % FILMS.length];
  const tag = (p) => TOPICS[p.topic] ? `، ${TOPICS[p.topic]}` : '';
  const results = {
    async market(q, before) {
      const list = await call('items', { q, before, mine: memo.mine });
      return (list.length || before ? `<div class="goodsgrid">${list.map(tile).join('')}</div>` : `<p class="empty">${memo.mine ? 'لسه معملتش إعلانات.' : q ? 'مفيش حاجة بالاسم ده.' : 'لسه مفيش إعلانات. ضيف أول واحد.'}</p>`) + (list.length >= 20 ? `<button class="btn soft" data-a="moreItems" data-before="${list.at(-1).id}">إعلانات أقدم</button>` : '');
    },
  };

  const screens = {
    async useful() {
      const c = memo.land ??= Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Cairo' ? 'eg' : 'sa';
      return { title: 'أرقام ونصايح', html: `<div class="list"><div class="tabs" role="group" aria-label="البلد">${Object.entries(NUMBERS).map(([k, [l]]) => `<button data-a="land" data-id="${k}" aria-pressed="${c === k}">${l}</button>`).join('')}</div>
        ${NUMBERS[c][1].map(([n, l, x]) => `<a class="card row callme" href="tel:${n}" data-a="dial" data-id="${n}"><span class="grow"><b>${l}</b>${x ? `<br><span class="mute">${x}</span>` : ''}</span><bdi dir="ltr">${n}</bdi>${icon('phone')}</a>`).join('')}
        <p class="mute">اضغط على الرقم عشان تتصل من جوالك. الأرقام دي بتشتغل من جوه البلد نفسها. اتراجعت يوم ${CHECKED}، ولو لقيت رقم اتغير بلّغ الإدارة.</p>
        <h2>نصايح للي عايش بره</h2>${TIPS.map(([t, x]) => `<article class="card"><h2>${t}</h2><p>${x}</p></article>`).join('')}</div>` };
    },
    async faith() {
      const t = memo.faith ??= 'quran', tabs = { quran: 'قرّاء', dua: 'أدعية', talk: 'خطب ودروس' };
      return { title: 'قرآن وأدعية', html: `<div class="list"><div class="tabs" role="group" aria-label="الأقسام">${Object.entries(tabs).map(([k, l]) => `<button data-a="faithTab" data-id="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div>
        ${t === 'dua' ? DUAS.map(([h, l]) => `<h2>${h}</h2>${l.map(dua).join('')}`).join('') + '<h2>▶ اسمع</h2>' : ''}<div class="card col">${watch(LISTEN[t])}<p class="mute">من القنوات الرسمية على يوتيوب، وبتشتغل جوه التطبيق. ممكن يوتيوب يعرض إعلان قبل الفيديو.</p></div></div>` };
    },
    async news() {
      const t = memo.topic ??= 'sport', list = await call('topic', { topic: t }), s = t === 'story' ? storyOfDay() : t === 'film' && filmOfDay();
      return { title: 'أخبار وفيديوهات', html: `<div class="list"><div class="tabs slide" role="group" aria-label="الأقسام">${Object.entries(TOPICS).map(([k, l]) => `<button data-a="topic" data-id="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div>
        ${s ? `<article class="card col"><h2>${t === 'film' ? 'حكاية فيلم' : 'قصة اليوم'}: ${s[0]}</h2><p class="tale">${s[1]}</p></article>` : ''}${CHANNELS[t] ? `<div class="card col"><h2>▶ اتفرج هنا</h2>${watch(CHANNELS[t])}<p class="mute">أحدث الفيديوهات من القنوات الرسمية على يوتيوب، وبتشتغل جوه التطبيق.</p></div>` : ''}
        <form class="card composer" data-f="topicPost"><textarea name="text" rows="${s ? 4 : 2}" maxlength="3000" aria-label="منشور جديد" placeholder="${HINTS[t]}"></textarea><div class="pick"></div><div class="row">${photoButton()}<select name="audience" aria-label="مين يشوف المنشور"><option value="public">كل الناس</option><option value="friends">أصحابي</option></select><button class="btn">انشر</button></div></form>
        <div class="col" id="posts">${posts(list, t === 'story' ? 'لسه محدش حكى قصته. ابدأ إنت.' : 'لسه مفيش منشورات في القسم ده. ابدأ إنت.')}</div></div>` };
    },
    async room(route) {
      const { id } = route, r = await call('room', { id, ...(route.at ? { at: route.at } : {}) });
      return { title: r.name, state: 0, bottom: !route.at, after: () => lv().lit(route), right: `${r.item ? '' : `<button class="ico" data-a="party" data-id="${id}" data-name="${esc(r.name)}" aria-label="مكالمة جماعية">${icon('phone')}</button><button class="ico" data-a="party" data-id="${id}" data-name="${esc(r.name)}" data-video="1" aria-label="مكالمة فيديو جماعية">${icon('video')}</button>`}<button class="ico" data-a="roomInfo" data-id="${id}" aria-label="${r.item ? 'خيارات المحادثة' : 'أعضاء الجروب'}">${icon(r.item ? 'more' : 'groups')}</button>`,
        html: `${r.party ? `<div class="card col live"><b>📞 مكالمة شغالة دلوقتي</b><p class="mute">${r.party.people.map(esc).join('، ')}</p>${r.party.full ? '<p>المكالمة كاملة</p>' : `<div class="row"><button class="btn grow" data-a="party" data-id="${id}" data-name="${esc(r.name)}">انضم صوت</button><button class="btn soft grow" data-a="party" data-id="${id}" data-name="${esc(r.name)}" data-video="1">انضم فيديو</button></div>`}</div>` : ''}${lv().talk(route, r, 'ابدأ الكلام برسالة.', r.item ? `<div class="card col" style="background:var(--card)"><button class="btn soft" data-a="item" data-id="${r.item}">شوف الإعلان</button>${SAFE}</div>` : '')}`, bar: chatBar(`data-room="${id}"`) };
    },
    async roomInfo({ id }) {
      const r = await call('room', { id });
      return { title: r.item ? 'المحادثة' : 'الجروب', html: `<div class="list"><div class="card col"><h2>${esc(r.name)}</h2><p class="mute">الأعضاء: ${num(r.people.length)}</p>${r.mine && !r.item ? `<div class="row"><button class="btn grow" data-a="addPeople" data-id="${id}">ضيف أصحاب</button><button class="btn soft grow" data-a="renameRoom" data-id="${id}" data-name="${esc(r.name)}">غيّر الاسم</button></div>` : ''}</div>
        ${r.people.map((u) => person(u, r.mine && !r.item && u.id !== me().id ? `<button class="btn soft" data-a="dropPerson" data-id="${u.id}" data-room="${id}" data-name="${esc(u.name)}">شيله</button>` : '')).join('')}
        <button class="btn soft" data-a="findMsgs">${icon('search')}دوّر في المحادثة</button><button class="btn bad" data-a="leaveRoom" data-id="${id}">${r.item ? 'امسح المحادثة من عندي' : 'اخرج من الجروب'}</button></div>` };
    },
    async answers() { const a = await call('answers'); return { title: 'سؤال اليوم', html: `<div class="list"><div class="card"><p class="big">💡 ${esc(a.question)}</p></div><div class="col" id="posts">${posts(a.posts, 'لسه محدش جاوب. ابدأ إنت.', false)}</div></div>` }; },
    async events() {
      const list = await call('events');
      return { title: 'مناسبات', right: `<button class="btn" data-a="newEvent">${icon('plus')}مناسبة</button>`, html: `<div class="list">${list.length ? list.map((e) => `<button class="card" data-a="event" data-id="${e.id}" style="text-align:start"><b class="who">${esc(e.title)}</b><p>${when(e.at)}</p><p class="mute">${esc(e.place)}، من ${esc(e.name)}. جايين: ${num(e.coming)}${e.answer === 'yes' ? '، وإنت منهم' : ''}</p></button>`).join('') : '<p class="empty">مفيش مناسبات جاية. اعمل خروجة أو ماتش وادعي أصحابك.</p>'}</div>` };
    },
    async event({ id }) {
      const e = await call('event', { id }), yes = e.people.filter((p) => p.answer === 'yes'), maybe = e.people.filter((p) => p.answer === 'maybe');
      return { title: 'المناسبة', right: `<button class="ico" data-a="eventMenu" data-id="${id}" ${e.mine ? 'data-mine="1"' : ''} aria-label="خيارات">${icon('more')}</button>`, html: `<div class="list"><div class="card col"><h2 class="big">${esc(e.title)}</h2><p>📅 ${when(e.at)}</p><p>📍 ${esc(e.place)}</p>${e.text ? `<p class="text">${esc(e.text)}</p>` : ''}<p class="mute">من ${esc(e.name)}، وبتظهر ${e.audience === 'public' ? 'لكل الناس' : 'لأصحابه بس'}</p></div>
        <div class="tabs" role="group" aria-label="هتيجي؟">${[['yes', 'جاي'], ['maybe', 'ممكن'], ['no', 'مش جاي']].map(([k, l]) => `<button data-a="goEvent" data-id="${id}" data-answer="${k}" aria-pressed="${e.answer === k}">${l}</button>`).join('')}</div>
        <h2>جايين (${num(yes.length)})</h2>${yes.map((u) => person(u, '')).join('')}${maybe.length ? `<h2>ممكن (${num(maybe.length)})</h2>${maybe.map((u) => person(u, '')).join('')}` : ''}</div>` };
    },
    async market() { return { title: 'بيع وشراء', right: `<button class="btn" data-a="newItem">${icon('plus')}إعلان</button>`, html: `<div class="list">${searchBox('', 'دوّر على حاجة أو مدينة')}<div class="tabs"><button data-a="mineItems" data-id="0" aria-pressed="${!memo.mine}">كل الإعلانات</button><button data-a="mineItems" data-id="1" aria-pressed="${!!memo.mine}">إعلاناتي</button></div><div class="col" id="results">${await results.market('')}</div></div>` }; },
    async item({ id }) {
      const i = await call('item', { id });
      return { title: 'الإعلان', right: i.mine ? '' : `<button class="ico" data-a="itemMenu" data-id="${id}" aria-label="خيارات">${icon('more')}</button>`, html: `<div class="list">${i.media ? `<button data-a="zoom" data-id="${esc(i.media)}" aria-label="كبّر الصورة"><img class="itemimg" src="${esc(media(i.media))}" alt="${esc(i.title)}"></button>` : ''}
        <div class="card col"><h2 class="big">${esc(i.title)}</h2><p class="big">${price(i)}${i.sold ? ' (اتباع)' : ''}</p><p>📍 ${esc(i.city)}</p>${i.text ? `<p class="text">${esc(i.text)}</p>` : ''}<p class="mute">${ago(i.created)}</p></div>
        ${i.mine ? `<button class="btn" data-a="soldItem" data-id="${id}" data-sold="${i.sold ? '' : '1'}">${i.sold ? 'رجّعه للبيع' : 'اتباع'}</button><button class="btn bad" data-a="deleteItem" data-id="${id}">احذف الإعلان</button>` : `${person({ id: i.user, name: i.name, avatar: i.avatar, username: i.username }, '')}<button class="btn" data-a="askSeller" data-id="${id}">كلّم البايع</button><div class="card">${SAFE}</div>`}</div>` };
    },
  };

  const H = {
    useful: () => go('useful'),
    // The Android app up to 1.3 does not open tel: links, so the number is copied there.
    async dial(_, n) { if (!window.NoorPhone) return; try { await navigator.clipboard.writeText(n); toast(`الرقم ${n} اتنسخ. افتح الاتصال والصقه`); } catch { toast(`افتح الاتصال واكتب ${n}`); } },
    faith: () => go('faith'), async faithTab(_, id) { memo.faith = id; await reload(); },
    async copyDua(el) { const p = el.closest('article').querySelector('.dua'); try { await navigator.clipboard.writeText(p.textContent); toast('الدعاء اتنسخ'); } catch { getSelection().selectAllChildren(p); toast('اضغط على الدعاء واختار نسخ'); } },
    async land(_, id) { memo.land = id; await reload(); }, news: () => go('news'), async topic(_, id) { memo.topic = id; await reload(); }, short(_, id) { const f = $('.shorts iframe'); if (f) step(f, Number(id) ? 'nextVideo' : 'previousVideo'); }, tune(el) { return tv(el.dataset.name, /^(UC|PL).{12}/.test(el.dataset.id) ? `videoseries?list=${esc(el.dataset.id.replace(/^UC/, 'UU'))}&` : `${esc(el.dataset.id)}?`); }, clip(_, n) { const l = memo.vids.list, x = l[Number(n)]; return tv(x.title, `${x.id}?autoplay=1&playlist=${[...l.slice(Number(n) + 1), ...l.slice(0, Number(n))].map((y) => y.id).join(',')}&`); }, topicPage(_, id) { memo.topic = id; return go('news'); },
    room: (_, id) => go('room', { id }), roomInfo: (_, id) => go('roomInfo', { id }), answers: () => go('answers'), events: () => go('events'), event: (_, id) => go('event', { id }), market: () => go('market'), item: (_, id) => go('item', { id }),
    async vote(el, id) { const p = await call('vote', { post: id, option: Number(el.dataset.option) }); memo.feed.set(id, p); el.closest('.poll').outerHTML = poll(p); },
    newPoll(el) { modal(`<form class="col" data-f="poll" ${el.dataset.id ? `data-space="${el.dataset.id}"` : ''}><h2>استطلاع رأي</h2><label>السؤال<input name="text" maxlength="300" autocomplete="off" required></label>${[1, 2, 3, 4].map((n) => `<label>اختيار ${num(n)}${n > 2 ? ' (لو محتاجه)' : ''}<input name="o${n}" maxlength="80" autocomplete="off" ${n < 3 ? 'required' : ''}></label>`).join('')}${el.dataset.id ? '' : '<label>مين يشوفه<select name="audience"><option value="friends">أصحابي</option><option value="public">كل الناس</option></select></label>'}<button class="btn">انشر</button></form>`); },
    async wish(el, id) { await call('send', { user: id, text: `كل سنة وإنت طيب يا ${el.dataset.name} 🎂🎉` }); toast('التهنئة اتبعتت'); await reload(); },
    async newRoom() { const list = await call('friends'); if (!list.length) throw new Error('ضيف أصحاب الأول، وبعدها اعمل الجروب'); modal(`<form class="col" data-f="room"><h2>جروب دردشة جديد</h2><label>اسم الجروب<input name="name" maxlength="60" autocomplete="off" required></label><b>اختار أصحابك</b>${picker(list)}<button class="btn">إنشاء</button></form>`); },
    async addPeople(_, id) { const [r, list] = await Promise.all([call('room', { id }), call('friends')]), have = new Set(r.people.map((u) => u.id)), rest = list.filter((u) => !have.has(u.id)); if (!rest.length) throw new Error('كل أصحابك موجودين في الجروب'); modal(`<form class="col" data-f="roomAdd" data-id="${id}"><h2>ضيف أصحاب</h2>${picker(rest)}<button class="btn">إضافة</button></form>`); },
    async renameRoom(el, id) { const name = await ask('اسم الجروب الجديد', 'حفظ', { label: 'الاسم' }); if (name) { await call('roomName', { id, name }); await reload(); } },
    async dropPerson(el, id) { if (await ask(`تشيل ${el.dataset.name} من الجروب؟`, 'شيله')) { await call('roomRemove', { id: Number(el.dataset.room), user: id }); await reload(); } },
    async leaveRoom(_, id) { if (await ask('تخرج؟ مش هتشوف الرسايل بعد كده.', 'اخرج')) { await call('roomRemove', { id }); toast('خرجت'); back(); back(); } },
    async editNotice() { const { notice: n } = await call('notice'); modal(`<form class="col" data-f="notice"><h2>رسالة من الإدارة</h2><p class="mute">بتظهر ثابتة فوق في الرئيسية لكل الناس، وإنت بس اللي تقدر تغيّرها أو تشيلها.</p><textarea name="text" rows="5" maxlength="500" aria-label="الرسالة" placeholder="اكتب رسالتك" required>${esc(n?.text ?? '')}</textarea><button class="btn">انشرها</button>${n ? '<button type="button" class="btn bad" data-a="dropNotice">شيل الرسالة</button>' : ''}</form>`); },
    async dropNotice(el) { await call('setNotice', { text: '' }); el.closest('dialog').close(); toast('الرسالة اتشالت'); await reload(); },
    async party(el, id) { hush(); await party.join(Number(id), el.dataset.name, !!el.dataset.video); },
    newEvent() { const d = new Date(Date.now() + 86400000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 14) + '00'; modal(`<form class="col" data-f="event"><h2>مناسبة جديدة</h2><label>الاسم<input name="title" maxlength="80" autocomplete="off" placeholder="ماتش كورة" required></label><label>الميعاد<input name="at" type="datetime-local" value="${d}" required></label><label>المكان<input name="place" maxlength="120" autocomplete="off" required></label><label>تفاصيل (اختياري)<textarea name="text" rows="2" maxlength="600"></textarea></label><label>مين يشوفها<select name="audience"><option value="friends">أصحابي</option><option value="public">كل الناس</option></select></label><button class="btn">إنشاء</button></form>`); },
    async goEvent(el, id) { await call('goEvent', { id, answer: el.dataset.answer }); await reload(); },
    async eventMenu(el, id) { const k = await menu([el.dataset.mine ? ['del', 'حذف المناسبة'] : ['report', 'بلاغ عن المناسبة']]); if (k === 'report') await report('event', id); if (k === 'del' && await ask('تحذف المناسبة؟', 'حذف')) { await call('deleteEvent', { id }); back(); } },
    newItem() { modal(`<form class="col" data-f="item"><h2>إعلان جديد</h2><div class="pick"></div><div class="row">${photoButton('صورة الحاجة')}<span class="mute">ضيف صورة</span></div><label>بتبيع إيه؟<input name="title" maxlength="80" autocomplete="off" required></label><div class="row"><label class="grow">السعر<input name="price" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="0 لو مجاني" required></label><label>العملة<select name="money"><option value="SAR">ريال</option><option value="EGP">جنيه</option></select></label></div><label>المدينة<input name="city" maxlength="40" autocomplete="address-level2" required></label><label>الوصف (اختياري)<textarea name="text" rows="3" maxlength="1000"></textarea></label><p class="mute">الإعلان بيظهر لكل المستخدمين لمدة 90 يوم. متكتبش رقمك هنا، الناس هتكلمك من التطبيق.</p><button class="btn">انشر الإعلان</button></form>`); },
    async mineItems(_, id) { memo.mine = !!id; await reload(); },
    async moreItems(el) { el.outerHTML = await results.market($('[data-search]')?.value ?? '', Number(el.dataset.before)); },
    async soldItem(el, id) { await call('soldItem', { id, sold: !!el.dataset.sold }); await reload(); },
    async deleteItem(_, id) { if (await ask('تحذف الإعلان؟', 'حذف')) { await call('deleteItem', { id }); back(); } },
    async askSeller(_, id) { await go('room', { id: (await call('askSeller', { id })).id }); },
    async itemMenu(_, id) { if (await menu([['report', 'بلاغ عن الإعلان']])) await report('item', id); },
  };

  const F = {
    async notice(f, v) { await call('setNotice', { text: v.text }); f.closest('dialog').close(); toast('الرسالة ظهرت لكل الناس'); await reload(); },
    async topicPost(f, v) { if (!v.text.trim() && !f.querySelector('.pick img')) return f.elements.text.focus(); await call('createPost', { text: v.text, audience: v.audience, topic: memo.topic, media: await uploadPick(f) }); toast('اتنشر'); await reload(); },
    async poll(f, v) { await call('createPost', { text: v.text, audience: v.audience, space: f.dataset.space ? Number(f.dataset.space) : null, poll: [v.o1, v.o2, v.o3, v.o4] }); close(f); toast('الاستطلاع اتنشر'); await reload(); },
    async answer(f, v) { await call('createPost', { text: v.text, audience: v.audience, question: true }); toast('إجابتك اتنشرت'); await reload(); },
    async room(f, v) { const { id } = await call('createRoom', { name: v.name, users: chosen(f) }); close(f); await go('room', { id }); },
    async roomAdd(f) { await call('roomAdd', { id: Number(f.dataset.id), users: chosen(f) }); close(f); await reload(); },
    async event(f, v) { const { id } = await call('createEvent', { ...v, at: new Date(v.at).getTime() }); close(f); await go('event', { id }); },
    async item(f, v) {
      const n = digits(v.price).replace(/[,٬\s]/g, ''); if (!/^\d+$/.test(n)) throw new Error('اكتب السعر بالأرقام بس');
      const { id } = await call('createItem', { title: v.title, text: v.text, city: v.city, money: v.money, price: Number(n), media: await uploadPick(f) }); close(f); await go('item', { id });
    },
  };
  return { notice, found, videos, SHORTS, shorts, runShorts, poll, asked, tag, doors, doorsList, dailyCards, extras, today, shortcuts, birthFields, birthValue, birthText, results, screens, H, F };
}

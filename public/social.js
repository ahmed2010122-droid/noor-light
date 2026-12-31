// The page side of: replies and reactions in chat, who is here, saving, sharing and editing posts, @names, and the games.
export function createSocialUI({ call, media, esc, num, icon, av, modal, menu, ask, toast, go, reload, draw, back, me, posts, person, report, $, memo, stack, lv }) {
  const MARK = { love: '❤️', laugh: '😂', wow: '😮', sad: '😢', light: '💡', ok: '👍' };
  const label = (m) => m.text || { image: '📷 صورة', voice: '🎤 رسالة صوتية', post: '📌 منشور' }[m.type] || 'رسالة';

  // ---- inside a message ----
  const above = (m) => m.re ? `<span class="quote"><b>${m.re.name ? esc(m.re.name) : 'إنت'}</b><span>${esc(label(m.re))}</span></span>` : '';
  const shared = (m) => m.type !== 'post' ? '' : m.post ? `<button class="postcard" data-a="post" data-id="${m.post.id}">${m.post.media ? `<img src="${esc(media(m.post.media))}" alt="">` : ''}<b>${m.post.reel ? '🎬 لمحة' : '📌 منشور'} من ${esc(m.post.name)}</b>${m.post.text ? `<span>${esc(m.post.text)}</span>` : ''}</button>` : '<span class="postcard mute">المنشور ده اتحذف أو مش متاح ليك</span>';
  const below = (m) => m.marks?.length ? `<span class="marks">${m.marks.map((k) => `<span class="${k.mine ? 'mine' : ''}">${MARK[k.kind]}${k.n > 1 ? num(k.n) : ''}</span>`).join('')}</span>` : '';
  const replying = () => memo.re ? `<div class="replying row"><span class="grow"><b>بترد على ${esc(memo.re.name)}</b><br><span class="mute clip1">${esc(memo.re.text)}</span></span><button type="button" class="ico" data-a="noRe" aria-label="إلغاء الرد">${icon('close')}</button></div>` : '';
  async function messageMenu(el, id, inRoom) {
    const box = el.closest('.msg'), mine = !!el.dataset.mine, words = box.querySelector(':scope > .text')?.textContent ?? '', d = modal(`<form method="dialog" class="col" style="gap:2px"><div class="markrow">${Object.entries(MARK).map(([k, e]) => `<button value="m:${k}" aria-label="تفاعل ${e}">${e}</button>`).join('')}</div><button class="item" value="re">رد على الرسالة</button><button class="item" value="pin">${$(`.pinned [data-id="${id}"]`) ? 'شيل التثبيت' : 'ثبّت الرسالة فوق'}</button>${words ? '<button class="item" value="copy">انسخ الكلام</button>' : ''}${mine && words && Date.now() - Number(box.dataset.at) < 3500000 ? '<button class="item" value="edit">عدّل الرسالة</button>' : ''}${mine ? '<button class="item" value="del">حذف من عند الكل</button>' : ''}<button class="item" value="hide">حذف من عندي بس</button>${mine ? '' : '<button class="item" value="report">بلاغ عن الرسالة</button>'}<button class="item mute" value="">إلغاء</button></form>`);
    const k = await new Promise((r) => d.addEventListener('close', () => r(d.returnValue)));
    if (k.startsWith('m:')) { await call(inRoom ? 'markRoomMessage' : 'markMessage', { id, kind: k.slice(2) }); await reload(); }
    if (k === 're') { memo.re = { id, name: mine ? 'نفسك' : box.dataset.name || $('header h1')?.firstChild?.textContent.trim() || 'صاحبك', text: box.dataset.text || 'رسالة' }; await reload(); $('#msg')?.focus(); }
    if (k === 'hide' && await ask('تحذف الرسالة من عندك؟ هتفضل ظاهرة عند غيرك.', 'حذف')) { await call(inRoom ? 'hideRoomMessage' : 'hideMessage', { id }); toast('الرسالة اتحذفت من عندك'); await reload(); }
    if (k === 'pin') { await call('pinMessage', { id, room: inRoom }); await reload(); }
    if (k === 'copy') { try { await navigator.clipboard.writeText(words); toast('الكلام اتنسخ'); } catch { toast('المتصفح مانع النسخ'); } }
    if (k === 'edit') lv().editForm(id, inRoom, words);
    if (k === 'report') await report(inRoom ? 'room' : 'message', id);
    if (k === 'del' && await ask(inRoom ? 'تحذف الرسالة؟ هتتمسح من عند الكل.' : 'تحذف الرسالة؟ هتتمسح من عندك ومن عند صاحبك.', 'حذف')) { await call(inRoom ? 'deleteRoomMessage' : 'deleteMessage', { id }); await reload(); }
  }

  // ---- here now, and typing ----
  let beat, typed = 0, fade, now;
  const dot = (id) => `<i class="on" data-on="${id}" ${(memo.on ?? []).includes(id) ? '' : 'hidden'} role="img" aria-label="متصل دلوقتي"></i>`;
  const show = () => { document.querySelectorAll('[data-on]').forEach((i) => { i.hidden = !memo.on?.includes(Number(i.dataset.on)); }); const s = $('[data-state]'), at = stack().at(-1); if (!s) return; if (now && now.until > Date.now() && at.name === now.name && at.id === now.id) s.textContent = now.text; else s.textContent = memo.on?.includes(Number(s.dataset.state)) ? 'متصل دلوقتي' : ''; };
  const tick = async (here = !document.hidden) => { if (!me()) return; try { memo.on = (await call('presence', { here })).on; show(); } catch { /* tries again in a minute */ } };
  function start() { clearInterval(beat); beat = setInterval(() => { if (!document.hidden) tick(); }, 55000); tick(); }
  document.addEventListener('visibilitychange', () => tick());
  document.addEventListener('input', (e) => { if (e.target.id !== 'msg' || !me() || me().quiet || Date.now() - typed < 3000 || !e.target.value) return; typed = Date.now(); const d = e.target.form.dataset; call('typing', d.room ? { room: Number(d.room) } : { user: Number(d.id) }).catch(() => {}); });
  function typing(m) {
    const at = stack().at(-1), s = $('[data-state]'); if (!s || !(m.room ? at.name === 'room' && at.id === m.room : at.name === 'chat' && at.id === m.from.id)) return;
    now = { name: at.name, id: at.id, text: m.room ? `${m.from.name} بيكتب…` : 'بيكتب…', until: Date.now() + 4400 }; show(); clearTimeout(fade); fade = setTimeout(show, 4500);
  }

  // ---- @names: friends are offered while a name is being typed ----
  let friends, asked = 0;
  document.addEventListener('input', async (e) => {
    const t = e.target; if (!t.matches('[data-f=post] textarea, [data-f=topicPost] textarea, [data-f=editPost] textarea, [data-f=comment] input')) return;
    const f = t.form, w = /(?:^|\s)@([a-z0-9_.\u0600-\u06ff]*)$/i.exec(t.value.slice(0, t.selectionStart)); let box = $('.names', f); if (!w) return void box?.remove();
    if (!friends || Date.now() - asked > 60000) { asked = Date.now(); friends = await call('friends').catch(() => []); } if (!t.isConnected) return;
    const q = w[1].toLowerCase(), list = friends.filter((u) => u.username.startsWith(q) || u.name.toLowerCase().includes(q)).slice(0, 6); box = $('.names', f); if (!list.length) return void box?.remove();
    if (!box) { box = document.createElement('div'); box.className = 'names'; f.prepend(box); } box.innerHTML = list.map((u) => `<button type="button" data-a="addName" data-name="${esc(u.username)}">${av(u)}${esc(u.name)}</button>`).join('');
  });

  // ---- posts ----
  const shots = (p) => p.shots ? `<div class="shots">${p.shots.split(',').map((m) => `<button data-a="zoom" data-id="${esc(m)}" aria-label="افتح الصورة"><img src="${esc(media(m))}" alt="صورة تانية من ${esc(p.name)}" loading="lazy"></button>`).join('')}</div>` : '';
  const acts = (p) => `<button class="more" data-a="share" data-id="${p.id}" aria-label="ابعته لصاحبك">${icon('share')}</button><button class="more" data-a="save" data-id="${p.id}" aria-pressed="${!!p.saved}" aria-label="حفظ المنشور">${icon('mark')}</button>`;

  const cell = (g, i) => { const v = g.board[i]; return `<button data-a="play" data-id="${i}" data-game="${g.id}" ${v !== '.' || !g.mine || g.over ? 'disabled' : ''} aria-label="${v === '.' ? 'فاضي' : v}" class="${v === g.me ? 'my' : ''}">${v === '.' ? '' : v === 'X' ? '✕' : '◯'}</button>`; };
  const state = (g) => g.draw ? 'تعادل 🤝' : g.over ? (g.won ? 'كسبت! 🎉' : 'خسرت المرة دي') : g.mine ? 'دورك' : `مستني ${esc(g.user.name)}`;
  const screens = {
    async saved() { return { title: 'المحفوظات', html: `<div class="list"><p class="mute">محدش بيشوف اللي بتحفظه غيرك.</p><div class="col" id="posts">${posts(await call('saved'), 'لسه محفظتش حاجة. اضغط علامة الحفظ تحت أي منشور.')}</div></div>` }; },
    async games() {
      const r = await call('games');
      return { title: 'ألعاب', html: `<div class="list"><button class="card gamecard" data-a="quiz"><span class="emo" aria-hidden="true">🧠</span><span class="grow"><b class="who">تحدي النهارده</b><br><span class="mute">${r.left ? `باقيلك ${num(r.left)} من 5 أسئلة` : 'خلصت أسئلة النهارده. استنى بكرة'}</span></span></button>
        <button class="card gamecard" data-a="pickRival"><span class="emo" aria-hidden="true">❌⭕</span><span class="grow"><b class="who">إكس أو</b><br><span class="mute">العب مع صاحبك، وكل واحد يلعب في وقته</span></span></button>
        ${r.games.length ? `<h2>ألعابك</h2>${r.games.map((g) => `<button class="card row" data-a="game" data-id="${g.id}" style="text-align:start">${av(g.user)}<span class="grow"><b class="who">${esc(g.user.name)}</b><br><span class="mute">${state(g)}</span></span>${g.mine && !g.over ? '<span class="count">العب</span>' : ''}</button>`).join('')}` : ''}
        <h2>ترتيب أصحابك في 7 أيام</h2><div class="card"><table class="facts"><thead><tr><td></td><th scope="col">نقط التحدي</th><th scope="col">فوز إكس أو</th></tr></thead><tbody>${r.board.map((u, i) => `<tr><th scope="row">${num(i + 1)}. ${u.id === me().id ? 'إنت' : esc(u.name)}</th><td>${num(u.score)}</td><td>${num(u.wins)}</td></tr>`).join('')}</tbody></table></div></div>` };
    },
    async game({ id }) {
      const g = await call('game', { id });
      return { title: 'إكس أو', html: `<div class="list"><div class="card row">${av(g.user)}<span class="grow"><b class="who">إنت (${g.me === 'X' ? '✕' : '◯'}) ضد ${esc(g.user.name)}</b><br><span role="status">${state(g)}</span></span></div><div class="xo">${Array.from({ length: 9 }, (_, i) => cell(g, i)).join('')}</div>
        ${g.over ? `<button class="btn" data-a="rival" data-id="${g.user.id}">العبوا تاني</button>` : `<button class="btn soft" data-a="quitGame" data-id="${g.id}">انسحب</button>`}</div>` };
    },
    async quiz() {
      const r = await call('quiz');
      return { title: 'تحدي النهارده', html: `<div class="list">${r.question ? `<div class="card col quest"><p class="mute">سؤال ${num(r.n + 1)} من ${num(r.of)}. صح لحد دلوقتي: ${num(r.right)}</p><h2 class="big">${esc(r.question.text)}</h2><div class="col choices">${r.question.options.map((o, i) => `<button class="btn soft" data-a="choose" data-id="${i}" data-n="${r.n}">${esc(o)}</button>`).join('')}</div></div>` : `<div class="card col" style="text-align:center"><p class="big">${r.right >= 4 ? '🏆' : r.right >= 2 ? '👏' : '💪'}</p><h2>جاوبت صح على ${num(r.right)} من ${num(r.of)}</h2><p class="mute">فيه 5 أسئلة جديدة بكرة.</p><button class="btn" data-a="games">شوف ترتيبك</button></div>`}</div>` };
    },
  };
  const H = {
    noRe() { memo.re = null; return reload(); },
    at: async (_, name) => go('profile', { id: (await call('byName', { name: String(name) })).id }),
    addName(el) { const f = el.closest('form'), t = $('textarea, input[name=text]', f), i = t.selectionStart, a = t.value.slice(0, i).replace(/@[^\s@]*$/, `@${el.dataset.name} `); t.value = a + t.value.slice(i); el.closest('.names').remove(); t.focus(); t.setSelectionRange(a.length, a.length); },
    messageMenu: (el, id) => messageMenu(el, id, false), roomMessageMenu: (el, id) => messageMenu(el, id, true),
    async save(el, id) { const p = await call('savePost', { id }); memo.feed.set(id, p); el.setAttribute('aria-pressed', !!p.saved); toast(p.saved ? 'اتحفظ. هتلاقيه في القائمة، المحفوظات' : 'اتشال من المحفوظات'); },
    async share(_, id) {
      const [list, rooms] = await Promise.all([call('friends'), call('rooms')]); if (!list.length && !rooms.length) return toast('ضيف أصحاب الأول عشان تبعتلهم');
      modal(`<div class="col"><h2>ابعته لمين؟</h2>${[...list.map((u) => ['user', u]), ...rooms.filter((r) => !r.item).map((r) => ['room', r])].map(([k, u]) => `<div class="row">${av(u)}<b class="grow">${esc(u.name)}</b><button class="btn" data-a="sendPost" data-id="${u.id}" data-kind="${k}" data-post="${id}">إرسال</button></div>`).join('')}<p class="mute">اللي مش مسموحله يشوف المنشور مش هيفتح معاه.</p><form method="dialog"><button class="btn soft wide">تم</button></form></div>`);
    },
    async sendPost(el, id) { await call(el.dataset.kind === 'room' ? 'roomSend' : 'send', { [el.dataset.kind]: id, type: 'post', post: Number(el.dataset.post) }); el.textContent = 'اتبعت ✓'; el.disabled = true; },
    editPost(_, id) { const p = memo.feed.get(id); modal(`<form class="col" data-f="editPost" data-id="${id}"><h2>تعديل المنشور</h2><textarea name="text" rows="6" maxlength="3000" aria-label="نص المنشور">${esc(p.text)}</textarea><button class="btn">حفظ</button><p class="mute">هيظهر جنب المنشور إنه اتعدل.</p></form>`); },
    saved: () => go('saved'), games: () => go('games'), quiz: () => go('quiz'), game: (_, id) => go('game', { id }),
    async quiet(_, id) { await call('setQuiet', { on: !!Number(id) }); me().quiet = Number(id); await tick(); await reload(); },
    async pickRival() { const list = await call('friends'); if (!list.length) return toast('ضيف أصحاب الأول'); modal(`<div class="col"><h2>هتلعب مع مين؟</h2>${list.map((u) => `<div class="row">${av(u)}<b class="grow">${esc(u.name)}</b><button class="btn" data-a="rival" data-id="${u.id}">العب</button></div>`).join('')}<form method="dialog"><button class="btn soft wide">إلغاء</button></form></div>`); },
    async rival(el, id) { const g = await call('newGame', { user: id }); el.closest('dialog')?.close(); if (stack().at(-1).name === 'game') { stack().at(-1).id = g.id; return draw(); } return go('game', { id: g.id }); },
    async play(el, id) { await call('play', { id: Number(el.dataset.game), cell: id }); await reload(); },
    async quitGame(_, id) { if (await ask('تنسحب؟ صاحبك هيتحسبله فوز.', 'انسحب')) { await call('quitGame', { id }); await reload(); } },
    async choose(el, id) { const box = el.closest('.choices'); if (box.dataset.done) return; box.dataset.done = 1; let r; try { r = await call('answerQuiz', { n: Number(el.dataset.n), choice: id }); } catch (e) { delete box.dataset.done; throw e; } box.children[r.right].classList.add('right'); if (!r.ok) el.classList.add('wrong'); toast(r.ok ? 'صح! 👏' : 'مش دي الإجابة'); setTimeout(() => { if (box.isConnected) draw(); }, 1500); },
  };
  const F = { async editPost(f, v) { await call('editPost', { id: Number(f.dataset.id), text: v.text }); f.closest('dialog').close(); toast('المنشور اتعدل'); await reload(); } };
  return { screens, H, F, above, shared, below, replying, label, dot, show, start, stop: () => clearInterval(beat), typing, shots, acts };
}

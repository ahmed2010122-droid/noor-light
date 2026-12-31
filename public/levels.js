// The page side of levels, and of searching, pinning and correcting messages.
export function createLevelsUI({ call, esc, num, icon, av, ago, modal, toast, go, reload, stack, me, msgRow, $ }) {
  const at = () => stack().at(-1), chatOf = (r) => (r.name !== 'chat' ? { room: r.id } : { user: r.id }), label = (m) => m.text || { image: '📷 صورة', voice: '🎤 رسالة صوتية', post: '📌 منشور' }[m.type] || 'رسالة';
  const medal = (l) => l ? `<button class="medal" data-a="levels" aria-label="المستوى ${num(l.n)}: ${esc(l.name)}"><span aria-hidden="true">${l.icon}</span>${esc(l.name)}</button>` : '';

  const dayOf = (m) => new Date(m.created).toDateString(), dayName = (m) => { const d = new Date(m.created), gap = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000); return gap === 0 ? 'النهارده' : gap === 1 ? 'امبارح' : d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', ...(gap > 300 ? { year: 'numeric' } : {}) }); };
  // The messages of a chat, with what is pinned above them and the older ones a person asked for.
  function talk(route, c, empty, before = '') {
    const inRoom = route.name === 'room', old = (route.old ?? []).filter((m) => !c.messages.some((x) => x.id === m.id)), list = [...old, ...c.messages], older = route.old ? route.older : c.older;
    return `${c.pin ? `<div class="pinned"><button data-a="toMsg" data-id="${c.pin.id}"><b>📌 ${c.pin.name ? esc(c.pin.name) : 'إنت'}</b><span>${esc(label(c.pin))}</span></button><button class="ico" data-a="unpin" data-id="${c.pin.id}" aria-label="شيل التثبيت">${icon('close')}</button></div>` : ''}<div class="msgs">${before}${older ? '<button class="btn soft older" data-a="olderMsgs">رسايل أقدم</button>' : ''}${list.length ? list.map((m, i) => (i && dayOf(m) === dayOf(list[i - 1]) ? '' : `<p class="daychip">${dayName(m)}</p>`) + msgRow(m, inRoom)).join('') : `<p class="empty">${empty}</p>`}${c.newer ? '<button class="btn older" data-a="latest">ارجع لآخر الرسايل</button>' : ''}</div>`;
  }
  const lit = (route) => { if (!route.at || route.lit === route.at) return; route.lit = route.at; const m = $(`[data-mid="${route.at}"]`); if (!m) return toast('الرسالة دي مش ظاهرة عندك'); m.scrollIntoView({ block: 'center' }); m.classList.add('lit'); };
  const jump = async (id) => { const r = at(); r.at = id; r.lit = 0; delete r.old; await reload(); lit(r); };
  const finder = `<button class="ico" data-a="findMsgs" aria-label="دوّر في المحادثة">${icon('search')}</button>`;

  let last = null; const KEY = 'noor-level';
  function rise(u) { // tells a person once that they went up
    if (!u?.level) return; let seen = last; try { seen ??= Number(localStorage.getItem(KEY + u.id)) || null; } catch { /* private window */ }
    if (seen && u.level.n > seen && !$('dialog[open]')) modal(`<form method="dialog" class="col rise"><p class="big" aria-hidden="true">${u.level.icon}</p><h2>مبروك! بقيت ${esc(u.level.name)}</h2><p>وصلت للمستوى ${num(u.level.n)} بـ ${num(u.points)} نقطة.</p><button class="btn wide">تمام</button></form>`);
    last = u.level.n; try { localStorage.setItem(KEY + u.id, last); } catch { /* private window */ }
  }

  const screens = {
    async levels() {
      const r = await call('levels'), l = r.level, part = l.next ? Math.min(100, Math.round(((r.points - l.from) / (l.next - l.from)) * 100)) : 100;
      return { title: 'نقاطي ومستواي', html: `<div class="list"><div class="card col lamp"><span class="emo" aria-hidden="true">${l.icon}</span><h2>${esc(l.name)}</h2><p>${num(r.points)} نقطة</p><div class="meter" role="img" aria-label="${num(part)} في المية من الطريق للمستوى الجاي"><i style="width:${part}%"></i></div><p>${l.next ? `باقيلك ${num(l.next - r.points)} نقطة وتبقى ${esc(l.nextName)}` : 'وصلت لأعلى مستوى'}</p></div>
        <h2>تجمع نقاط إزاي</h2><div class="card"><table class="facts earn"><thead><tr><td></td><th scope="col">النقاط</th><th scope="col">النهارده</th></tr></thead><tbody>${r.today.map((t) => `<tr class="${t.n >= t.most ? 'full' : ''}"><th scope="row">${esc(t.label)}</th><td>${num(t.each)}</td><td>${num(t.n)} من ${num(t.most)}</td></tr>`).join('')}</tbody></table></div>
        <h2>ترتيب أصحابك في 7 أيام</h2><div class="card col board">${r.board.map((u, i) => `<button class="row ${u.id === me().id ? 'mine' : ''}" data-a="profile" data-id="${u.id}"><b class="n">${num(i + 1)}</b>${av(u)}<span class="grow">${u.id === me().id ? 'إنت' : esc(u.name)} <span aria-hidden="true">${u.icon}</span></span><b>${num(u.week)}</b></button>`).join('')}</div>
        <h2>المستويات</h2><div class="card col steps">${r.steps.map((s) => `<p class="${r.points >= s.from ? 'done' : ''}"><span aria-hidden="true">${s.icon}</span><b>${esc(s.name)}</b><span>${s.from ? `من ${num(s.from)} نقطة` : 'البداية'}</span></p>`).join('')}</div><p class="mute">النقاط للتشجيع بس، ومبتتحولش لفلوس. مستواك بيظهر في حسابك، والترتيب بيظهر لأصحابك.</p></div>` };
    },
    async findMsgs(route) {
      const list = route.q ? await call('findMessages', { ...route.to, q: route.q }) : null;
      return { title: 'بحث في المحادثة', html: `<div class="list"><form class="row" data-f="findMsgs"><input type="search" name="q" class="grow" value="${esc(route.q ?? '')}" minlength="2" maxlength="60" placeholder="كلمة من الرسالة" aria-label="كلمة من الرسالة" autocomplete="off" required><button class="btn">بحث</button></form>${!list ? '<p class="empty">اكتب كلمة فاكرها، وهنجيبلك الرسايل اللي فيها.</p>' : list.length ? list.map((m) => `<button class="card found" data-a="foundMsg" data-id="${m.id}"><b>${m.mine ? 'إنت' : esc(m.name)}</b> <span class="mute">${ago(m.created)}</span><br>${esc(m.text.slice(0, 200))}</button>`).join('') : '<p class="empty">مفيش رسايل فيها الكلمة دي.</p>'}</div>`, after: () => { if (!route.q) $('[data-f=findMsgs] input').focus(); } };
    },
  };
  const H = {
    levels: () => go('levels'), findMsgs: () => go('findMsgs', { to: chatOf(at()) }), foundMsg: (_, id) => { const s = stack(), i = s.findLastIndex((x) => ['chat', 'room'].includes(x.name)), r = s[i]; s.splice(i + 1, s.length - i - 2); r.at = id; r.lit = 0; delete r.old; history.back(); },
    toMsg: (_, id) => { const m = $(`[data-mid="${id}"]`); if (!m) return jump(id); m.scrollIntoView({ block: 'center', behavior: 'smooth' }); m.classList.remove('lit'); void m.offsetWidth; m.classList.add('lit'); },
    async latest() { const r = at(); delete r.at; delete r.old; await go.redraw({ end: true }); },
    async unpin(_, id) { await call('pinMessage', { id, room: at().name === 'room' }); toast('التثبيت اتشال'); await reload(); },
    async olderMsgs() {
      const r = at(), main = $('#main'), from = main.scrollHeight - main.scrollTop, first = Math.min(...[...document.querySelectorAll('[data-mid]')].map((m) => Number(m.dataset.mid))), c = await call(r.name, { ...(r.name === 'room' ? { id: r.id } : { user: r.id }), before: first });
      r.old = [...c.messages, ...(r.old ?? [])]; r.older = c.older; await reload(); $('#main').scrollTop = $('#main').scrollHeight - from;
    },
  };
  const F = {
    async findMsgs(f, v) { at().q = v.q.trim(); await go.redraw(); },
    async editMsg(f, v) { await call('editMessage', { id: Number(f.dataset.id), room: !!f.dataset.room, text: v.text }); f.closest('dialog').close(); toast('الرسالة اتعدلت'); await reload(); },
  };
  const editForm = (id, inRoom, text) => modal(`<form class="col" data-f="editMsg" data-id="${id}" ${inRoom ? 'data-room="1"' : ''}><h2>تعديل الرسالة</h2><textarea name="text" rows="4" maxlength="2000" aria-label="نص الرسالة">${esc(text)}</textarea><button class="btn">حفظ</button><p class="mute">هيظهر جنبها إنها اتعدلت.</p></form>`);
  return { screens, H, F, medal, talk, lit, finder, rise, editForm };
}

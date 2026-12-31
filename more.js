import crypto from 'node:crypto';
// Group chats, the question of the day, polls, birthdays, events, and the market. Same rules as core.js: every action checks who may see what.
export const MORE = `
CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY, name TEXT NOT NULL, owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, item INTEGER, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS room_members(room INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room,user));
CREATE INDEX IF NOT EXISTS room_members_user ON room_members(user);
CREATE TABLE IF NOT EXISTS room_messages(id INTEGER PRIMARY KEY AUTOINCREMENT, room INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL DEFAULT '', media TEXT, type TEXT NOT NULL DEFAULT '', secs INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS room_hidden(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message INTEGER NOT NULL REFERENCES room_messages(id) ON DELETE CASCADE, PRIMARY KEY(user,message)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS room_hidden_message ON room_hidden(message);
CREATE INDEX IF NOT EXISTS room_messages_room ON room_messages(room);
CREATE INDEX IF NOT EXISTS room_messages_media ON room_messages(media) WHERE media IS NOT NULL;
CREATE TABLE IF NOT EXISTS poll_options(id INTEGER PRIMARY KEY, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, text TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS poll_options_post ON poll_options(post);
CREATE TABLE IF NOT EXISTS poll_votes(post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, option INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE, PRIMARY KEY(post,user));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', place TEXT NOT NULL, at INTEGER NOT NULL, audience TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS going(event INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, answer TEXT NOT NULL, PRIMARY KEY(event,user));
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL, money TEXT NOT NULL, city TEXT NOT NULL, media TEXT, sold INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS items_user ON items(user);
`;

export const QUESTIONS = ['أحلى أكلة من إيد أمك؟', 'أول حاجة بتعملها لما تصحى؟', 'مكان نفسك تسافرله؟', 'أغنية بتسمعها كتير الأيام دي؟', 'أحسن نصيحة سمعتها في حياتك؟', 'فيلم تقدر تتفرج عليه مية مرة؟', 'لو معاك أسبوع إجازة هتعمل إيه؟', 'موهبة محدش يعرفها عنك؟', 'شاي ولا قهوة، وبتشربها إزاي؟', 'أكتر حاجة بتضحكك؟', 'مين أكتر حد أثّر فيك؟', 'أول شغلانة اشتغلتها كانت إيه؟', 'حاجة اتعلمتها السنة دي؟', 'أكلة مش بتحبها والكل بيحبها؟', 'لو هترجع لسن معين، هترجع لكام سنة؟', 'أحلى ذكرى من المدرسة؟', 'كتاب أو فيديو غيّر تفكيرك؟', 'بتحب الصبح ولا الليل، وليه؟', 'هواية نفسك تبدأها؟', 'أحسن هدية جاتلك؟', 'كلمة بتقولها كتير من غير ما تاخد بالك؟', 'لو فتحت مشروع هيبقى إيه؟', 'أكتر مكان بترتاح فيه؟', 'لعبة كنت بتلعبها وإنت صغير؟', 'إيه اللي بيخلّي يومك حلو؟', 'أحلى فطار بالنسبالك؟', 'حاجة صغيرة حصلت النهارده وفرّحتك؟', 'لو قابلت نفسك من 10 سنين هتقوله إيه؟', 'بتشجع مين، ومن إمتى؟', 'أكلة بتعرف تطبخها كويس؟', 'عادة نفسك تبطلها؟', 'عادة نفسك تبدأها؟', 'أغرب حاجة أكلتها؟', 'لو معاك قوة خارقة، تختار إيه؟', 'مسلسل بتنصح بيه؟', 'صاحبك بيوصفك بكلمة، هتبقى إيه؟', 'أحسن قرار أخدته؟', 'بحر ولا جبل؟', 'أول موبايل كان معاك كان إيه؟', 'حاجة بتوفّر عشانها؟', 'إيه أكتر حاجة وحشتك؟', 'لو هتتكلم لغة جديدة من بكرة، تختار إيه؟', 'أحلى مدينة زرتها؟', 'بتعمل إيه لما تكون زهقان؟', 'أجمل حاجة في شغلك أو دراستك؟', 'حلم اتحقق؟', 'أكتر تطبيق بتفتحه في اليوم؟', 'مشروبك المفضل في الصيف؟', 'مين عايز تشكره النهارده؟', 'أحلى حاجة في الشتا؟', 'موقف محرج بتضحك عليه دلوقتي؟', 'لو كسبت مليون، أول حاجة تعملها؟', 'أكتر حاجة بتتقنها؟', 'أكلة شارع مفيش زيها؟', 'بتحب البيت هادي ولا مليان ناس؟', 'أكتر صورة بتحبها في موبايلك فيها إيه؟', 'إيه اللي بتدور عليه في الصاحب؟', 'رياضة بتحبها أو نفسك تلعبها؟', 'خطتك للشهر ده إيه؟', 'لو تقدر تاكل أكلة واحدة طول العمر؟'];

const HOUR = 3600000, DAY = 24 * HOUR;
export function createMore({ db, tx, U, user, other, blocked, areFriends, note, push, emit, claim, drop, posts, post, text, int, cursor, oneOf, like, fail, gone, now, dayOf, dress, extras }) {
  const noBlock = (col, me) => `NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=${col} AND k.b=${me}) OR (k.a=${me} AND k.b=${col}))`;

  // ---- group chats ----
  // A room with an item is a private talk between a seller and one buyer, who need not be friends.
  const room = (me, id) => db.get('SELECT r.* FROM rooms r JOIN room_members m ON m.room=r.id AND m.user=? WHERE r.id=?', me, int(id)) ?? gone();
  const people = (id) => db.all(`SELECT ${U} FROM room_members m JOIN users u ON u.id=m.user WHERE m.room=? AND u.banned=0 ORDER BY u.name`, id);
  const tell = (id, except) => { for (const m of db.all('SELECT user FROM room_members WHERE room=?', id)) if (m.user !== except) emit(m.user, 'message'); };
  // Group calls. Who is inside is kept in memory only: { id, video, rang, people: user -> { sess, seen } }.
  const rang = new Map(), parties = new Map(), PARTY = 6, inside = (r) => { const p = parties.get(r); if (!p) return; for (const [id, x] of p.people) if (x.seen < now() - 45000) partyDrop(r, id); return parties.get(r); };
  const partyDrop = (r, id) => {
    const p = parties.get(r), x = p?.people.get(id); if (!x) return; p.people.delete(id); const line = (t) => JSON.stringify({ id: p.id, t, room: r, sess: x.sess, from: { id } });
    if (p.people.size) for (const k of p.people.keys()) emit(k, line('partyLeft')); else { parties.delete(r); for (const m of db.all('SELECT user FROM room_members WHERE room=?', r)) { emit(m.user, line('partyOver')); push(m.user, { kind: 'hangup', name: '', ref: 0, tag: 'party:' + r }); } }
    tell(r);
  };
  const partyList = (p, me) => [...p.people].filter(([id]) => id !== me).map(([id, x]) => { const u = user(id); return { id, name: u.name, avatar: u.avatar, sess: x.sess }; });
  const removeRoom = (id) => { const files = db.all('SELECT media FROM room_messages WHERE room=? AND media IS NOT NULL', id); db.run('DELETE FROM rooms WHERE id=?', id); files.forEach((f) => drop(f.media)); };
  const leave = (r, id) => {
    partyDrop(r.id, id);
    db.run('DELETE FROM room_members WHERE room=? AND user=?', r.id, id);
    const next = db.get('SELECT user FROM room_members WHERE room=? ORDER BY rowid LIMIT 1', r.id);
    if (!next) return removeRoom(r.id);
    if (r.owner === id) db.run('UPDATE rooms SET owner=? WHERE id=?', next.user, r.id);
    tell(r.id);
  };
  const add = (me, r, list) => {
    const ids = [...new Set((Array.isArray(list) ? list : []).slice(0, 50).map(int))].filter((id) => id !== me);
    for (const id of ids) if (!user(id) || blocked(me, id) || !areFriends(me, id)) fail(403, 'تقدر تضيف أصحابك بس');
    if (db.get('SELECT COUNT(*) n FROM room_members WHERE room=?', r.id).n + ids.length > 50) fail(400, 'الجروب أقصاه 50 شخص');
    const last = db.get('SELECT coalesce(MAX(id),0) n FROM room_messages WHERE room=?', r.id).n;
    for (const id of ids) if (db.run('INSERT OR IGNORE INTO room_members(room,user,seen) VALUES(?,?,?)', r.id, id, last).changes) note(id, me, 'roomAdd', r.id);
    return ids.length;
  };
  const roomSql = (me) => `x.gone=0 AND x.id NOT IN (SELECT message FROM room_hidden WHERE user=${me}) AND ${noBlock('x.user', me)}`;

  // ---- events, items ----
  const eventSql = (me) => `SELECT e.*, u.name, u.avatar, (SELECT COUNT(*) FROM going g WHERE g.event=e.id AND g.answer='yes') AS coming, (SELECT answer FROM going g WHERE g.event=e.id AND g.user=${me}) AS answer
    FROM events e JOIN users u ON u.id=e.user WHERE u.banned=0 AND ${noBlock('e.user', me)} AND (e.user=${me} OR e.audience='public' OR EXISTS(SELECT 1 FROM friends f WHERE f.a=e.user AND f.b=${me} AND f.status='ok'))`;
  const noticeNow = () => { const r = db.get("SELECT value FROM config WHERE name='notice'"); return r ? JSON.parse(r.value) : null; };
  const event = (me, id) => { const e = db.get(eventSql(me) + ' AND e.id=?', int(id)) ?? gone(); return { ...e, mine: e.user === me }; };
  const itemSql = (me) => `SELECT i.*, u.name, u.username, u.avatar FROM items i JOIN users u ON u.id=i.user WHERE u.banned=0 AND ${noBlock('i.user', me)}`;
  const item = (me, id) => { const i = db.get(itemSql(me) + ' AND i.id=?', int(id)) ?? gone(); return { ...i, mine: i.user === me }; };
  const removeItem = (id) => { const i = db.get('SELECT media FROM items WHERE id=?', id); if (i) { db.run('DELETE FROM items WHERE id=?', id); drop(i.media); } };
  const monthDay = (t) => new Date(dayOf(t) * DAY).toISOString().slice(5, 10);

  const actions = {
    rooms: (me) => db.all(`SELECT r.id, r.name, r.item, x.text, x.type, x.user=${me} AS mine, w.name AS who, coalesce(x.created, r.created) AS created,
        (SELECT COUNT(*) FROM room_messages x WHERE x.room=r.id AND x.id>m.seen AND x.user<>${me} AND ${roomSql(me)}) AS unread
      FROM room_members m JOIN rooms r ON r.id=m.room LEFT JOIN room_messages x ON x.id=(SELECT MAX(x.id) FROM room_messages x WHERE x.room=r.id AND ${roomSql(me)}) LEFT JOIN users w ON w.id=x.user
      WHERE m.user=${me} ORDER BY created DESC`),
    room(me, a) {
      const r = room(me, a.id), top = api.upTo('room_messages x', `x.room=? AND ${roomSql(me)}`, [r.id], a), messages = db.all(`SELECT x.id, x.user, x.user=${me} AS mine, x.re, x.post, x.text, x.media, x.type, x.secs, x.created, x.edited, u.name, u.avatar FROM room_messages x JOIN users u ON u.id=x.user WHERE x.room=? AND ${roomSql(me)} AND x.id<? ORDER BY x.id DESC LIMIT 60`, r.id, top).reverse();
      if (messages.length) db.run('UPDATE room_members SET seen=max(seen,?) WHERE room=? AND user=?', messages.at(-1).id, r.id, me);
      return { id: r.id, name: r.name, item: r.item, mine: r.owner === me, people: people(r.id), pin: api.pinOf(me, r.id), older: messages.length === 60, newer: a.at != null && top < Number.MAX_SAFE_INTEGER, messages: dress(me, messages, true), party: inside(r.id) ? { people: partyList(inside(r.id), 0).map((u) => u.name), full: inside(r.id).people.size >= PARTY } : null };
    },
    createRoom(me, a) {
      const name = text(a.name, 60, 'اسم الجروب');
      return tx(() => {
        const { id } = db.get('INSERT INTO rooms(name,owner,created) VALUES(?,?,?) RETURNING id', name, me, now()); db.run('INSERT INTO room_members(room,user) VALUES(?,?)', id, me);
        if (!add(me, { id }, a.users)) fail(400, 'اختار صاحب واحد على الأقل');
        return { id };
      });
    },
    roomAdd(me, a) { const r = room(me, a.id); if (r.item || r.owner !== me) fail(403, 'صاحب الجروب بس اللي يضيف'); tx(() => add(me, r, a.users)); tell(r.id); },
    roomName(me, a) { const r = room(me, a.id); if (r.item || r.owner !== me) fail(403, 'مش مسموح'); db.run('UPDATE rooms SET name=? WHERE id=?', text(a.name, 60, 'اسم الجروب'), r.id); tell(r.id); },
    roomRemove(me, a) {
      const r = room(me, a.id), who = a.user == null ? me : int(a.user);
      if (who !== me && (r.item || r.owner !== me)) fail(403, 'مش مسموح');
      if (who !== me) emit(who, 'message');
      tx(() => leave(r, who));
    },
    roomSend(me, a) {
      const r = room(me, a.room), type = oneOf(a.type ?? '', ['', 'image', 'voice', 'post']); if (type && type !== 'post' && !a.media) fail(400, 'الملف مش مناسب، ارفعه تاني');
      if (r.item && people(r.id).some((p) => p.id !== me && blocked(me, p.id))) fail(403, 'مينفعش تبعت هنا');
      const body = text(a.text, 2000, 'الرسالة', !type), secs = type === 'voice' ? Math.min(int(a.secs), 600) : 0;
      const x = extras(me, a, `room=${r.id}`, true);
      tx(() => {
        const media = type && type !== 'post' ? claim(me, a.media, type === 'image' ? 'image' : 'video') : null;
        if (type === 'voice') db.run("UPDATE media SET mime=replace(mime,'video/','audio/') WHERE id=?", media);
        const { id } = db.get('INSERT INTO room_messages(room,user,text,media,type,secs,re,post,created) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id', r.id, me, body, media, type, secs, x.re, x.post, now());
        db.run('UPDATE room_members SET seen=? WHERE room=? AND user=?', id, r.id, me);
      });
      const name = `${user(me).name} في ${r.name}`;
      for (const p of people(r.id)) if (p.id !== me && !blocked(me, p.id)) { emit(p.id, 'message'); push(p.id, { kind: 'room', name, ref: r.id, tag: 'room:' + r.id }); }
    },
    partyJoin(me, a) {
      const r = room(me, a.room); if (r.item) fail(400, 'المكالمات الجماعية في الجروبات بس'); const sess = text(a.sess, 40, 'رقم المكالمة'); let p = inside(r.id); const fresh = !p;
      if (p && [...p.people.keys()].some((id) => id !== me && blocked(me, id))) fail(403, 'مينفعش تنضم للمكالمة دي');
      if (p && !p.people.has(me) && p.people.size >= PARTY) fail(409, 'المكالمة كاملة، أقصاها 6 أشخاص');
      if (fresh) parties.set(r.id, p = { id: crypto.randomUUID(), people: new Map() });
      p.people.set(me, { sess, seen: now() }); const from = user(me), who = { id: me, name: from.name, avatar: from.avatar };
      emit(me, JSON.stringify({ id: p.id, t: 'partyMine', room: r.id, sess, from: { id: me } })); push(me, { kind: 'hangup', name: '', ref: 0, tag: 'party:' + r.id });
      if (fresh && !a.again && (rang.get(r.id) ?? 0) < now() - 20000) {
        rang.set(r.id, now()); db.run("INSERT INTO room_messages(room,user,text,created) VALUES(?,?,'📞 بدأت مكالمة جماعية',?)", r.id, me, now());
        for (const m of people(r.id)) if (m.id !== me && !blocked(me, m.id)) { emit(m.id, JSON.stringify({ id: p.id, t: 'party', room: r.id, name: r.name, from: who })); push(m.id, { kind: a.video ? 'video' : 'call', name: `${from.name} في ${r.name}`, ref: r.id, tag: 'party:' + r.id }); }
      }
      tell(r.id); return { id: p.id, people: partyList(p, me) };
    },
    partyPing(me, a) { const r = room(me, a.room), p = inside(r.id), x = p?.people.get(me); if (!x || x.sess !== a.sess) gone(); x.seen = now(); return { id: p.id, people: partyList(p, me) }; },
    partyLeave(me, a) { const id = int(a.room); if (parties.get(id)?.people.get(me)?.sess === a.sess) partyDrop(id, me); },
    partySignal(me, a) {
      const r = room(me, a.room), p = inside(r.id), x = p?.people.get(me), y = p?.people.get(int(a.user)); if (!x || !y || x.sess !== a.sess || y.sess !== a.to) gone();
      const t = oneOf(a.t, ['offer', 'answer', 'ice']), u = user(me), m = { id: p.id, t: 'party' + t[0].toUpperCase() + t.slice(1), room: r.id, sess: x.sess, to: y.sess, from: { id: me, name: u.name, avatar: u.avatar } };
      if (t === 'ice') m.candidate = text(a.candidate, 2000, 'العنوان'); else m.sdp = String(a.sdp ?? '').slice(0, 60000);
      emit(int(a.user), JSON.stringify(m));
    },
    // One message from the admin stays at the top of everyone's home page until the admin changes or removes it.
    setNotice(me, a) {
      if (!user(me)?.admin) fail(403, 'ده للمشرف بس'); const words = text(a.text, 500, 'الرسالة', false);
      if (words) db.run("INSERT OR REPLACE INTO config(name,value) VALUES('notice',?)", JSON.stringify({ text: words, at: now() })); else db.run("DELETE FROM config WHERE name='notice'");
    },
    notice: () => ({ notice: noticeNow() }),
    hideRoomMessage(me, { id }) { const m = db.get('SELECT id, room FROM room_messages WHERE id=? AND gone=0', int(id)) ?? gone(); room(me, m.room); db.run('INSERT OR IGNORE INTO room_hidden(user,message) VALUES(?,?)', me, m.id); },
    deleteRoomMessage(me, { id }) {
      const m = db.get('SELECT * FROM room_messages WHERE id=? AND user=? AND gone=0', int(id), me) ?? gone();
      if (db.get("SELECT 1 x FROM reports WHERE kind='room' AND ref=? AND done=0", m.id)) db.run('UPDATE room_messages SET gone=1 WHERE id=?', m.id);
      else { db.run('DELETE FROM room_messages WHERE id=?', m.id); drop(m.media); }
      tell(m.room, me);
    },

    // ---- home: question, birthdays, events that are close ----
    today(me) {
      const day = dayOf(now());
      return { question: QUESTIONS[day % QUESTIONS.length], answered: !!db.get('SELECT 1 x FROM posts WHERE user=? AND question=?', me, day), answers: posts(me, 'p.question=?', [day], 50).length,
        notice: noticeNow(), birthdays: db.all(`SELECT ${U}, EXISTS(SELECT 1 FROM messages m WHERE m.a=${me} AND m.b=u.id AND m.created>? AND m.text LIKE '%🎂%') AS wished FROM friends f JOIN users u ON u.id=f.b WHERE f.a=? AND f.status='ok' AND u.banned=0 AND u.birth=? AND ${noBlock('u.id', me)}`, day * DAY - 3 * HOUR, me, monthDay(now())),
        events: db.all(eventSql(me) + " AND e.at>? AND e.at<? AND NOT EXISTS(SELECT 1 FROM going g WHERE g.event=e.id AND g.user=? AND g.answer='no') ORDER BY e.at LIMIT 3", now() - 2 * HOUR, now() + 7 * DAY, me),
        items: db.all(itemSql(me) + ' AND i.sold=0 ORDER BY i.id DESC LIMIT 8') };
    },
    answers(me) { const day = dayOf(now()); return { question: QUESTIONS[day % QUESTIONS.length], posts: posts(me, 'p.question=?', [day], 50) }; },
    vote(me, a) {
      const p = post(me, a.post); if (!p.poll) gone();
      const o = db.get('SELECT id FROM poll_options WHERE id=? AND post=?', int(a.option), p.id) ?? gone();
      db.run('INSERT OR REPLACE INTO poll_votes(post,user,option) VALUES(?,?,?)', p.id, me, o.id);
      return post(me, p.id);
    },
    setBirth(me, { birth }) {
      if (birth && (!/^\d\d-\d\d$/.test(birth) || Number.isNaN(Date.parse(`2024-${birth}T00:00:00Z`)) || new Date(`2024-${birth}T00:00:00Z`).toISOString().slice(5, 10) !== birth)) fail(400, 'التاريخ مش صحيح');
      db.run('UPDATE users SET birth=? WHERE id=?', birth || '', me);
    },

    events: (me) => db.all(eventSql(me) + ' AND e.at>? ORDER BY e.at LIMIT 60', now() - 3 * HOUR),
    event(me, { id }) { const e = event(me, id); return { ...e, people: db.all(`SELECT ${U}, g.answer FROM going g JOIN users u ON u.id=g.user WHERE g.event=? AND u.banned=0 AND g.answer<>'no' AND ${noBlock('u.id', me)} ORDER BY g.answer DESC, u.name LIMIT 200`, e.id) }; },
    createEvent(me, a) {
      const at = int(a.at); if (at < now() || at > now() + 366 * DAY) fail(400, 'اختار ميعاد جاي، خلال سنة');
      if (db.get('SELECT COUNT(*) n FROM events WHERE user=? AND at>?', me, now()).n >= 20) fail(400, 'عندك 20 مناسبة جاية، احذف واحدة الأول');
      const title = text(a.title, 80, 'اسم المناسبة'), place = text(a.place, 120, 'المكان'), body = text(a.text, 600, 'التفاصيل', false), audience = oneOf(a.audience ?? 'friends', ['friends', 'public']);
      return tx(() => { const { id } = db.get('INSERT INTO events(user,title,text,place,at,audience,created) VALUES(?,?,?,?,?,?,?) RETURNING id', me, title, body, place, at, audience, now()); db.run("INSERT INTO going(event,user,answer) VALUES(?,?,'yes')", id, me); return { id }; });
    },
    goEvent(me, a) { const e = event(me, a.id); db.run('INSERT OR REPLACE INTO going(event,user,answer) VALUES(?,?,?)', e.id, me, oneOf(a.answer, ['yes', 'maybe', 'no'])); if (a.answer === 'yes') note(e.user, me, 'coming', e.id); },
    deleteEvent(me, { id }) { const e = event(me, id); if (!e.mine) fail(403, 'مش مسموح'); db.run('DELETE FROM events WHERE id=?', e.id); },

    // ---- market ----
    items: (me, { q, before, mine }) => db.all(`${itemSql(me)} AND i.id<? AND ${mine ? `i.user=${me}` : 'i.sold=0'} AND (i.title LIKE ? ESCAPE '\\' OR i.text LIKE ? ESCAPE '\\' OR i.city LIKE ? ESCAPE '\\') ORDER BY i.id DESC LIMIT 20`, cursor(before), like(q), like(q), like(q)),
    item: (me, { id }) => item(me, id),
    createItem(me, a) {
      if (db.get('SELECT COUNT(*) n FROM items WHERE user=? AND sold=0', me).n >= 20) fail(400, 'عندك 20 إعلان، احذف واحد الأول');
      const price = Number.isSafeInteger(a.price) && a.price >= 0 && a.price <= 100000000 ? a.price : fail(400, 'اكتب السعر بالأرقام');
      const title = text(a.title, 80, 'اسم الحاجة'), body = text(a.text, 1000, 'الوصف', false), city = text(a.city, 40, 'المدينة'), money = oneOf(a.money ?? 'SAR', ['SAR', 'EGP']);
      return tx(() => db.get('INSERT INTO items(user,title,text,price,money,city,media,created) VALUES(?,?,?,?,?,?,?,?) RETURNING id', me, title, body, price, money, city, claim(me, a.media, 'image'), now()));
    },
    soldItem(me, a) { const i = item(me, a.id); if (!i.mine) fail(403, 'مش مسموح'); db.run('UPDATE items SET sold=? WHERE id=?', a.sold ? 1 : 0, i.id); },
    deleteItem(me, { id }) { const i = item(me, id); if (!i.mine) fail(403, 'مش مسموح'); removeItem(i.id); },
    askSeller(me, { id }) {
      const i = item(me, id); if (i.mine) fail(400, 'ده إعلانك إنت');
      const old = db.get('SELECT r.id FROM rooms r JOIN room_members m ON m.room=r.id AND m.user=? JOIN room_members s ON s.room=r.id AND s.user=? WHERE r.item=?', me, i.user, i.id); if (old) return old;
      if (i.sold) fail(400, 'الحاجة دي اتباعت');
      if (db.get('SELECT COUNT(*) n FROM rooms WHERE owner=? AND item IS NOT NULL AND created>?', me, now() - DAY).n >= 20) fail(429, 'كلمت بياعين كتير النهارده، جرّب بكرة');
      return tx(() => { const r = db.get('INSERT INTO rooms(name,owner,item,created) VALUES(?,?,?,?) RETURNING id', i.title.slice(0, 60), me, i.id, now()); for (const u of [me, i.user]) db.run('INSERT INTO room_members(room,user) VALUES(?,?)', r.id, u); return r; });
    },
  };

  const api = {
    actions,
    unreadRooms: (me) => db.get(`SELECT COUNT(*) n FROM room_members m WHERE m.user=${me} AND EXISTS(SELECT 1 FROM room_messages x WHERE x.room=m.room AND x.id>m.seen AND x.user<>${me} AND ${roomSql(me)})`).n,
    // Options, votes and my vote for the polls in a list of posts.
    withPolls: (me, list) => { for (const p of list) { if (p.question != null) p.ask = QUESTIONS[p.question % QUESTIONS.length]; if (p.poll) { p.options = db.all('SELECT o.id, o.text, (SELECT COUNT(*) FROM poll_votes v WHERE v.option=o.id) AS votes FROM poll_options o WHERE o.post=? ORDER BY o.id', p.id); p.voted = db.get('SELECT option FROM poll_votes WHERE post=? AND user=?', p.id, me)?.option ?? null; } } return list; },
    addPoll(id, options) { for (const o of options) db.run('INSERT INTO poll_options(post,text) VALUES(?,?)', id, o); db.run('UPDATE posts SET poll=1 WHERE id=?', id); },
    pollOptions(v) { const list = (Array.isArray(v) ? v : []).slice(0, 6).filter((o) => typeof o === 'string' && o.trim()).map((o) => text(o, 80, 'الاختيار')); if (list.length < 2) fail(400, 'اكتب اختيارين على الأقل'); return list; },
    mayOpen(me, id, admin) { const m = db.get('SELECT id, room, gone FROM room_messages WHERE media=?', id); return !m || (!m.gone && !!db.get('SELECT 1 x FROM room_members WHERE room=? AND user=?', m.room, me)) || !!(admin && db.get("SELECT 1 x FROM reports WHERE kind='room' AND ref=? AND done=0", m.id)); },
    // Reports about a group message, an item or an event.
    canReport(me, kind, ref) { if (kind === 'item') item(me, ref); else if (kind === 'event') event(me, ref); else { const m = db.get('SELECT room, user FROM room_messages WHERE id=? AND gone=0', ref) ?? gone(); if (m.user === me) gone(); room(me, m.room); } },
    target: (kind, ref) => kind === 'item' ? db.get("SELECT u.id AS user, u.name, i.title || ' - ' || i.text AS text, i.media FROM items i JOIN users u ON u.id=i.user WHERE i.id=?", ref)
      : kind === 'event' ? db.get("SELECT u.id AS user, u.name, e.title || ' - ' || e.place || ' - ' || e.text AS text FROM events e JOIN users u ON u.id=e.user WHERE e.id=?", ref)
      : db.get('SELECT u.id AS user, u.name, m.text, m.media, m.type, m.secs FROM room_messages m JOIN users u ON u.id=m.user WHERE m.id=?', ref),
    remove(kind, ref) { if (kind === 'item') removeItem(ref); else if (kind === 'event') db.run('DELETE FROM events WHERE id=?', ref); else { const m = db.get('SELECT * FROM room_messages WHERE id=?', ref); if (m) { db.run('DELETE FROM room_messages WHERE id=?', ref); drop(m.media); tell(m.room); } } },
    closed(kind, ref) { if (kind === 'room' && db.get('SELECT 1 x FROM room_messages WHERE id=? AND gone=1', ref)) this.remove(kind, ref); },
    // Before an account goes, its groups pass to someone else and their other files stay.
    room, people, tell,
    leaving(id) { for (const r of db.all('SELECT r.* FROM rooms r JOIN room_members m ON m.room=r.id WHERE m.user=?', id)) leave(r, id); },
    upkeep() {
      const t = now(), year = new Date(t).getUTCFullYear(), hour = new Date(t + 3 * HOUR).getUTCHours();
      for (const i of db.all('SELECT id FROM items WHERE created<?', t - 90 * DAY)) removeItem(i.id);
      db.run('DELETE FROM events WHERE at<?', t - 30 * DAY);
      if (hour >= 9) for (const f of db.all("SELECT u.id, f.b AS friend FROM users u JOIN friends f ON f.a=u.id AND f.status='ok' WHERE u.banned=0 AND u.birth=?", monthDay(t)))
        if (!db.get("SELECT 1 x FROM notes WHERE user=? AND actor=? AND kind='birthday' AND ref=?", f.friend, f.id, year)) note(f.friend, f.id, 'birthday', year);
      for (const e of db.all("SELECT e.id, e.user, g.user AS who FROM events e JOIN going g ON g.event=e.id AND g.answer='yes' WHERE e.at>? AND e.at<?", t, t + 3 * HOUR))
        if (!db.get("SELECT 1 x FROM notes WHERE user=? AND kind='soon' AND ref=?", e.who, e.id)) note(e.who, e.user, 'soon', e.id);
    },
  };
  return api;
}

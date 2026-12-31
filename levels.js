// Points and levels, and three chat tools: search, a pinned message, and correcting a message.
export const LEVELS_SQL = `
CREATE TABLE IF NOT EXISTS points(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(user,day,kind)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS pins(a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE, PRIMARY KEY(a,b)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS pins_message ON pins(message);
CREATE TABLE IF NOT EXISTS room_pins(room INTEGER PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE, message INTEGER NOT NULL REFERENCES room_messages(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS room_pins_message ON room_pins(message);
`;
export const LEVEL_COLUMNS = [['users', 'points', 'INTEGER NOT NULL DEFAULT 0'], ['messages', 'edited', 'INTEGER NOT NULL DEFAULT 0'], ['room_messages', 'edited', 'INTEGER NOT NULL DEFAULT 0']];
export const LEVELS = [[0, 'شرارة', '✨'], [60, 'شمعة', '🕯️'], [200, 'فانوس', '🏮'], [500, 'مصباح', '💡'], [1200, 'قنديل', '🪔'], [3000, 'منارة', '🗼'], [7000, 'شمس', '☀️']];
// What earns points: how many each time, and how many times a day it counts.
export const EARN = { visit: [5, 1, 'تفتح نور لايت'], post: [10, 3, 'منشور أو لمحة'], story: [3, 2, 'قصة'], comment: [2, 10, 'تعليق'], liked: [1, 20, 'حد يتفاعل مع منشورك'], quiz: [3, 5, 'إجابة صح في التحدي'], win: [5, 3, 'فوز في إكس أو'], friend: [5, 4, 'صاحب جديد'] };
export const levelOf = (points) => { let i = LEVELS.length - 1; while (points < LEVELS[i][0]) i--; return { n: i + 1, name: LEVELS[i][1], icon: LEVELS[i][2], from: LEVELS[i][0], next: LEVELS[i + 1]?.[0] ?? null, nextName: LEVELS[i + 1]?.[1] ?? '' }; };
const HOUR = 3600000, DAY = 24 * HOUR, EDIT = HOUR;

export function createLevels({ db, U, user, host, other, blocked, areFriends, emit, text, int, like, fail, gone, now, dayOf, room, people, dress, tell }) {
  const pointsOf = (id) => db.get('SELECT points FROM users WHERE id=?', id)?.points ?? 0;
  function earn(id, kind) {
    const [each, most] = EARN[kind], day = dayOf(now()), had = db.get('SELECT n FROM points WHERE user=? AND day=? AND kind=?', id, day, kind)?.n ?? 0; if (had >= most || user(id)?.username === host) return;
    db.run('INSERT INTO points(user,day,kind,n) VALUES(?,?,?,1) ON CONFLICT(user,day,kind) DO UPDATE SET n=n+1', id, day, kind); db.run('UPDATE users SET points=points+? WHERE id=?', each, id);
  }
  // Once, when levels first arrive: what people did before counts too.
  if (!db.get("SELECT 1 x FROM config WHERE name='levels'")) {
    db.run(`UPDATE users SET points=(SELECT COUNT(*) FROM visits v WHERE v.user=users.id)*5+(SELECT COUNT(*) FROM posts p WHERE p.user=users.id)*10+(SELECT COUNT(*) FROM comments c WHERE c.user=users.id)*2+(SELECT COUNT(*) FROM friends f WHERE f.a=users.id AND f.status='ok')*5+(SELECT COUNT(*) FROM likes l JOIN posts p ON p.id=l.post WHERE p.user=users.id AND l.user<>users.id) WHERE username<>?`, host);
    db.run("INSERT INTO config(name,value) VALUES('levels','1')");
  }
  const weekOf = (id) => db.all('SELECT kind, SUM(n) AS n FROM points WHERE user=? AND day>? GROUP BY kind', id, dayOf(now()) - 7).reduce((s, r) => s + r.n * (EARN[r.kind]?.[0] ?? 0), 0);

  // ---- chat tools. `place` finds the message and checks that I am in that chat. ----
  const place = (me, id, inRoom) => {
    if (inRoom) { const m = db.get(`SELECT * FROM room_messages WHERE id=? AND gone=0 AND id NOT IN (SELECT message FROM room_hidden WHERE user=${me})`, int(id)) ?? gone(), r = room(me, m.room); if (blocked(me, m.user)) gone(); return { m, r, mine: m.user === me, tell: () => tell(r.id, me) }; }
    const m = db.get(`SELECT * FROM messages WHERE id=? AND (a=? OR b=?) AND gone=0 AND id NOT IN (SELECT message FROM hidden WHERE user=${me})`, int(id), me, me) ?? gone(), to = other(me, m.a === me ? m.b : m.a); return { m, to, mine: m.a === me, tell: () => emit(to.id, 'message') };
  };
  const brief = (me, m, who) => m && { id: m.id, text: m.text.slice(0, 160), type: m.type, name: who === me ? '' : user(who)?.name ?? '' };
  const pinOf = (me, to) => { const m = db.get(`SELECT m.* FROM pins p JOIN messages m ON m.id=p.message WHERE p.a=? AND p.b=? AND m.gone=0 AND m.id NOT IN (SELECT message FROM hidden WHERE user=${me})`, Math.min(me, to), Math.max(me, to)); return m ? brief(me, m, m.a) : null; };
  const roomPin = (me, id) => { const m = db.get(`SELECT m.* FROM room_pins p JOIN room_messages m ON m.id=p.message WHERE p.room=? AND m.gone=0 AND m.id NOT IN (SELECT message FROM room_hidden WHERE user=${me})`, id); return m && !blocked(me, m.user) ? brief(me, m, m.user) : null; };
  // The page of messages to show: the newest, the ones before a message, or the ones around it.
  const upTo = (T, where, args, a) => { if (a.at == null) return a.before == null ? Number.MAX_SAFE_INTEGER : int(a.before); const x = db.all(`SELECT id FROM ${T} WHERE ${where} AND id>? ORDER BY id LIMIT 16`, ...args, int(a.at)); return x.length > 15 ? x[15].id : Number.MAX_SAFE_INTEGER; };

  return {
    earn, pointsOf, pinOf, roomPin, upTo,
    badge: (id) => { const l = levelOf(pointsOf(id)); return { n: l.n, name: l.name, icon: l.icon }; },
    upkeep() { db.run('DELETE FROM points WHERE day<?', dayOf(now()) - 40); },
    actions: {
      levels(me) {
        const points = pointsOf(me), today = new Map(db.all('SELECT kind, n FROM points WHERE user=? AND day=?', me, dayOf(now())).map((r) => [r.kind, r.n]));
        const board = [me, ...db.all("SELECT b AS id FROM friends WHERE a=? AND status='ok'", me).map((r) => r.id)].filter((id) => id === me || (!blocked(me, id) && user(id))).map((id) => ({ id, name: user(id).name, avatar: user(id).avatar, week: weekOf(id), icon: levelOf(pointsOf(id)).icon })).sort((a, b) => b.week - a.week || a.id - b.id).slice(0, 20);
        return { points, level: levelOf(points), steps: LEVELS.map(([from, name, icon]) => ({ from, name, icon })), today: Object.entries(EARN).map(([k, [each, most, label]]) => ({ label, each, most, n: today.get(k) ?? 0 })), board };
      },
      findMessages(me, a) {
        const q = text(a.q, 60, 'كلمة البحث'); if (q.length < 2) fail(400, 'اكتب حرفين على الأقل');
        if (a.room != null) { const r = room(me, a.room); return db.all(`SELECT x.id, x.text, x.created, x.user=${me} AS mine, u.name FROM room_messages x JOIN users u ON u.id=x.user WHERE x.room=? AND x.gone=0 AND x.id NOT IN (SELECT message FROM room_hidden WHERE user=${me}) AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=x.user AND k.b=${me}) OR (k.a=${me} AND k.b=x.user)) AND x.text LIKE ? ESCAPE '\\' ORDER BY x.id DESC LIMIT 40`, r.id, like(q)); }
        const u = other(me, a.user); return db.all(`SELECT x.id, x.text, x.created, x.a=${me} AS mine, u.name FROM messages x JOIN users u ON u.id=x.a WHERE ((x.a=? AND x.b=?) OR (x.a=? AND x.b=?)) AND x.gone=0 AND x.id NOT IN (SELECT message FROM hidden WHERE user=${me}) AND x.text LIKE ? ESCAPE '\\' ORDER BY x.id DESC LIMIT 40`, me, u.id, u.id, me, like(q));
      },
      // One message at a time stays on top of a chat, for everyone in it. Pinning it again takes it off.
      pinMessage(me, a) {
        const x = place(me, a.id, !!a.room);
        if (x.r) { if (db.get('SELECT 1 x FROM room_pins WHERE room=? AND message=?', x.r.id, x.m.id)) db.run('DELETE FROM room_pins WHERE room=?', x.r.id); else db.run('INSERT OR REPLACE INTO room_pins(room,message) VALUES(?,?)', x.r.id, x.m.id); }
        else { if (!areFriends(me, x.to.id)) fail(403, 'الرسايل بين الأصحاب بس'); const k = [Math.min(me, x.to.id), Math.max(me, x.to.id)]; if (db.get('SELECT 1 x FROM pins WHERE a=? AND b=? AND message=?', ...k, x.m.id)) db.run('DELETE FROM pins WHERE a=? AND b=?', ...k); else db.run('INSERT OR REPLACE INTO pins(a,b,message) VALUES(?,?,?)', ...k, x.m.id); }
        x.tell();
      },
      // My own written message, within an hour. A reported one stays as it was sent.
      editMessage(me, a) {
        const x = place(me, a.id, !!a.room); if (!x.mine) gone(); if (now() - x.m.created > EDIT) fail(400, 'التعديل متاح لحد ساعة من الإرسال'); if (x.m.type === 'voice' || x.m.type === 'post') fail(400, 'الرسالة دي مبتتعدلش');
        if (db.get('SELECT 1 x FROM reports WHERE kind=? AND ref=? AND done=0', x.r ? 'room' : 'message', x.m.id)) fail(400, 'الرسالة دي مبتتعدلش دلوقتي');
        const words = text(a.text, 2000, 'الرسالة', !x.m.media); if (words === x.m.text) return; db.run(`UPDATE ${x.r ? 'room_messages' : 'messages'} SET text=?, edited=? WHERE id=?`, words, now(), x.m.id); x.tell();
      },
    },
  };
}

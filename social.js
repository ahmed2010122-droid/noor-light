// Saved posts, extra photos, editing, mentions, replies and reactions in chat, who is here now, and two games.
import { QUIZ } from './quiz.js';
export const SOCIAL = `
CREATE TABLE IF NOT EXISTS saves(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, created INTEGER NOT NULL, PRIMARY KEY(user,post));
CREATE INDEX IF NOT EXISTS saves_post ON saves(post);
CREATE TABLE IF NOT EXISTS shots(post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, n INTEGER NOT NULL, media TEXT NOT NULL, PRIMARY KEY(post,n));
CREATE TABLE IF NOT EXISTS marks(message INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, PRIMARY KEY(message,user));
CREATE TABLE IF NOT EXISTS room_marks(message INTEGER NOT NULL REFERENCES room_messages(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, PRIMARY KEY(message,user));
CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY, a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, board TEXT NOT NULL DEFAULT '.........', turn INTEGER NOT NULL, winner INTEGER, moved INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS games_a ON games(a); CREATE INDEX IF NOT EXISTS games_b ON games(b);
CREATE TABLE IF NOT EXISTS quiz(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day INTEGER NOT NULL, n INTEGER NOT NULL, ok INTEGER NOT NULL, PRIMARY KEY(user,day,n));
`;
export const COLUMNS = [['messages', 're', 'INTEGER REFERENCES messages(id) ON DELETE SET NULL'], ['messages', 'post', 'INTEGER REFERENCES posts(id) ON DELETE SET NULL'], ['room_messages', 're', 'INTEGER REFERENCES room_messages(id) ON DELETE SET NULL'], ['room_messages', 'post', 'INTEGER REFERENCES posts(id) ON DELETE SET NULL'], ['posts', 'edited', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'quiet', 'INTEGER NOT NULL DEFAULT 0']];
export const INDEXES = ['messages', 'room_messages'].flatMap((t) => ['re', 'post'].map((c) => `CREATE INDEX IF NOT EXISTS ${t}_${c} ON ${t}(${c}) WHERE ${c} IS NOT NULL`));
const MARKS = ['love', 'laugh', 'wow', 'sad', 'light', 'ok'], HOUR = 3600000, DAY = 24 * HOUR, ASK = 5;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export function createSocial({ db, tx, U, user, other, blocked, areFriends, note, push, emit, claim, posts, post, text, int, oneOf, fail, gone, now, dayOf, room, people }) {
  // ---- who is here now: the open app says so every minute. Kept in memory only, and never told to people who are not friends. ----
  const here = new Map(), quiet = (id) => !!db.get('SELECT quiet FROM users WHERE id=?', id)?.quiet;
  const isHere = (id) => (here.get(id) ?? 0) > now() - 80000 && !quiet(id);
  const friendsHere = (me) => quiet(me) ? [] : db.all("SELECT b AS id FROM friends WHERE a=? AND status='ok'", me).map((r) => r.id).filter((id) => isHere(id) && !blocked(me, id));

  // ---- @names ----
  const named = (words) => [...new Set([...String(words).matchAll(/(?:^|[^\w@/.])@([a-z0-9_.]{3,20})/gi)].map((m) => m[1].toLowerCase().replace(/\.+$/, '')))].slice(0, 10).map((n) => db.get('SELECT id FROM users WHERE username=? AND banned=0', n)?.id).filter(Boolean);
  const mention = (me, id, words, before = '', skip = []) => { const old = new Set(named(before)); for (const to of named(words)) if (to !== me && !old.has(to) && !skip.includes(to) && posts(to, 'p.id=?', [id]).length) note(to, me, 'mention', id); };

  // ---- chat: what a message answers, the post inside it, and its reactions ----
  const small = (p) => p && { id: p.id, name: p.name, text: p.text.slice(0, 140), media: p.kind === 'post' ? p.media : null, reel: p.kind === 'reel' };
  const dress = (me, list, inRoom) => {
    const T = inRoom ? 'room_messages' : 'messages', M = inRoom ? 'room_marks' : 'marks', H = inRoom ? 'room_hidden' : 'hidden', who = inRoom ? 'user' : 'a';
    return list.map(({ re, post: p, ...m }) => {
      const r = re && db.get(`SELECT m.id, m.text, m.type, u.id AS user, u.name FROM ${T} m JOIN users u ON u.id=m.${who} WHERE m.id=? AND m.gone=0 AND m.id NOT IN (SELECT message FROM ${H} WHERE user=?)`, re, me);
      return { ...m, re: r && !blocked(me, r.user) ? { id: r.id, text: r.text.slice(0, 120), type: r.type, name: r.user === me ? '' : r.name } : null, post: m.type === 'post' ? small(p && posts(me, 'p.id=?', [p])[0]) ?? null : undefined,
        marks: db.all(`SELECT kind, COUNT(*) AS n, MAX(user=?) AS mine FROM ${M} WHERE message=? GROUP BY kind ORDER BY n DESC`, me, m.id) };
    });
  };
  // Checks the parts of a new message that this file adds, before it is stored.
  const extras = (me, a, within, inRoom) => {
    const re = a.re == null ? null : db.get(`SELECT id FROM ${inRoom ? 'room_messages' : 'messages'} WHERE id=? AND gone=0 AND ${within}`, int(a.re))?.id ?? null;
    return { re, post: a.type === 'post' ? post(me, a.post).id : null };
  };
  const mark = (me, id, kind, M) => { const had = db.get(`SELECT kind FROM ${M} WHERE message=? AND user=?`, id, me)?.kind; if (had === kind) db.run(`DELETE FROM ${M} WHERE message=? AND user=?`, id, me); else db.run(`INSERT OR REPLACE INTO ${M}(message,user,kind) VALUES(?,?,?)`, id, me, kind); };

  // ---- games ----
  const game = (me, id) => { const g = db.get('SELECT * FROM games WHERE id=? AND (a=? OR b=?)', int(id), me, me) ?? gone(), u = user(g.a === me ? g.b : g.a); if (!u || blocked(me, u.id)) gone(); return { ...g, me: g.a === me ? 'X' : 'O', mine: g.turn === me, user: u, over: g.winner !== null, won: g.winner === me, draw: g.winner === 0 }; };
  const today = () => { const d = dayOf(now()); return Array.from({ length: ASK }, (_, n) => { const q = QUIZ[(d * ASK + n) % QUIZ.length], turn = (d * 7 + n * 3) % 4; const [right, ...rest] = q.slice(1), o = [...rest]; o.splice(turn, 0, right); return { text: q[0], options: o, right: turn }; }); };
  const score = (id) => db.get('SELECT coalesce(SUM(ok),0) n FROM quiz WHERE user=? AND day>?', id, dayOf(now()) - 7).n;

  const api = {
    dress, extras, mention, isHere, friendsHere,
    columns: (me) => `p.edited, EXISTS(SELECT 1 FROM saves v WHERE v.post=p.id AND v.user=${me}) AS saved, (SELECT group_concat(media) FROM (SELECT media FROM shots WHERE post=p.id ORDER BY n)) AS shots`,
    shotsOf: (id) => db.all('SELECT media FROM shots WHERE post=?', id).map((s) => s.media),
    addShots(me, id, list) { (Array.isArray(list) ? list : []).slice(0, 5).forEach((m, n) => db.run('INSERT INTO shots(post,n,media) VALUES(?,?,?)', id, n, claim(me, m, 'image'))); },
    upkeep() { db.run('DELETE FROM games WHERE moved<?', now() - 14 * DAY); db.run('DELETE FROM quiz WHERE day<?', dayOf(now()) - 30); },
    actions: {
      presence(me, { here: on }) { if (on) here.set(me, now()); else here.delete(me); return { on: friendsHere(me) }; },
      setQuiet(me, { on }) { db.run('UPDATE users SET quiet=? WHERE id=?', on ? 1 : 0, me); },
      typing(me, a) {
        if (quiet(me)) return; const line = JSON.stringify({ t: 'typing', from: { id: me, name: user(me).name }, room: a.room ?? null });
        if (a.room != null) { const r = room(me, a.room); for (const p of people(r.id)) if (p.id !== me && !blocked(me, p.id)) emit(p.id, line); } else { const u = other(me, a.user); if (areFriends(me, u.id) && !quiet(u.id)) emit(u.id, line); }
      },
      byName(me, { name }) { const u = db.get('SELECT id FROM users WHERE username=? AND banned=0', String(name ?? '').toLowerCase()); return { id: u ? other(me, u.id).id : gone() }; },

      savePost(me, { id }) { const p = post(me, id); if (p.saved) db.run('DELETE FROM saves WHERE user=? AND post=?', me, p.id); else db.run('INSERT INTO saves(user,post,created) VALUES(?,?,?)', me, p.id, now()); return post(me, id); },
      saved: (me, { before }) => posts(me, `p.id IN (SELECT post FROM saves WHERE user=${me}) AND p.id<?`, [before == null ? Number.MAX_SAFE_INTEGER : int(before)]),
      editPost(me, a) {
        const p = post(me, a.id); if (p.user !== me) fail(403, 'مش مسموح'); const words = text(a.text, 3000, 'المنشور', !p.media); if (words === p.text) return p;
        db.run('UPDATE posts SET text=?, edited=? WHERE id=?', words, now(), p.id); mention(me, p.id, words, p.text); return post(me, p.id);
      },

      markMessage(me, a) { const m = db.get('SELECT id, a, b FROM messages WHERE id=? AND (a=? OR b=?) AND gone=0', int(a.id), me, me) ?? gone(), to = m.a === me ? m.b : m.a; other(me, to); if (!areFriends(me, to)) fail(403, 'الرسايل بين الأصحاب بس'); mark(me, m.id, oneOf(a.kind, MARKS), 'marks'); emit(to, 'message'); },
      markRoomMessage(me, a) { const m = db.get('SELECT id, room, user FROM room_messages WHERE id=? AND gone=0', int(a.id)) ?? gone(), r = room(me, m.room); if (blocked(me, m.user)) gone(); mark(me, m.id, oneOf(a.kind, MARKS), 'room_marks'); for (const p of people(r.id)) if (p.id !== me) emit(p.id, 'message'); },

      games(me) {
        const list = db.all('SELECT id FROM games WHERE a=? OR b=? ORDER BY winner IS NOT NULL, moved DESC LIMIT 20', me, me).flatMap(({ id }) => { try { return [game(me, id)]; } catch { return []; } });
        const day = dayOf(now()), did = db.get('SELECT COUNT(*) n FROM quiz WHERE user=? AND day=?', me, day).n;
        const board = [me, ...db.all("SELECT b AS id FROM friends WHERE a=? AND status='ok'", me).map((r) => r.id)].filter((id) => id === me || !blocked(me, id)).map((id) => ({ ...user(id), score: score(id), wins: db.get('SELECT COUNT(*) n FROM games WHERE winner=? AND moved>?', id, now() - 7 * DAY).n })).filter((u) => u.id === me || u.score || u.wins).sort((a, b) => b.score - a.score || b.wins - a.wins).slice(0, 20);
        return { games: list, left: ASK - did, board };
      },
      newGame(me, a) {
        const u = other(me, a.user); if (!areFriends(me, u.id)) fail(403, 'اللعب بين الأصحاب بس');
        const open = db.get('SELECT id FROM games WHERE winner IS NULL AND ((a=? AND b=?) OR (a=? AND b=?))', me, u.id, u.id, me); if (open) return game(me, open.id);
        const { id } = db.get('INSERT INTO games(a,b,turn,moved) VALUES(?,?,?,?) RETURNING id', me, u.id, me, now()); note(u.id, me, 'game', id); emit(u.id, 'game'); return game(me, id);
      },
      game: (me, { id }) => game(me, id),
      play(me, a) {
        const g = game(me, a.id), c = Number.isInteger(a.cell) ? a.cell : -1; if (g.over) fail(400, 'اللعبة خلصت'); if (!g.mine) fail(400, 'مش دورك'); if (c < 0 || c > 8 || g.board[c] !== '.') fail(400, 'المربع ده مش فاضي');
        const board = g.board.slice(0, c) + g.me + g.board.slice(c + 1), won = LINES.some((l) => l.every((i) => board[i] === g.me)), full = !board.includes('.');
        db.run('UPDATE games SET board=?, turn=?, winner=?, moved=? WHERE id=?', board, g.user.id, won ? me : full ? 0 : null, now(), g.id); if (won) api.earn(me, 'win'); emit(g.user.id, 'game'); push(g.user.id, { kind: 'game', name: `${user(me).name} لعب، دورك`, ref: g.id, tag: 'game:' + g.id }); return game(me, g.id);
      },
      quitGame(me, { id }) { const g = game(me, id); if (g.over) return; db.run('UPDATE games SET winner=?, moved=? WHERE id=?', g.user.id, now(), g.id); emit(g.user.id, 'game'); },
      quiz(me) { const day = dayOf(now()), n = db.get('SELECT COUNT(*) n FROM quiz WHERE user=? AND day=?', me, day).n, q = today()[n]; return { n, of: ASK, right: db.get('SELECT coalesce(SUM(ok),0) n FROM quiz WHERE user=? AND day=?', me, day).n, question: q ? { text: q.text, options: q.options } : null }; },
      answerQuiz(me, a) {
        const day = dayOf(now()), n = db.get('SELECT COUNT(*) n FROM quiz WHERE user=? AND day=?', me, day).n, q = today()[n]; if (!q) fail(400, 'خلصت أسئلة النهارده'); if (a.n !== n) fail(409, 'السؤال ده اتجاوب'); const c = Number.isInteger(a.choice) ? a.choice : -1; if (c < 0 || c > 3) fail(400, 'اختار إجابة');
        db.run('INSERT INTO quiz(user,day,n,ok) VALUES(?,?,?,?)', me, day, n, c === q.right ? 1 : 0); if (c === q.right) api.earn(me, 'quiz'); return { ok: c === q.right, right: q.right };
      },
    },
  };
  return api;
}

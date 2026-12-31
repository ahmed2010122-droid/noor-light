// Noor Light: all app rules live here (who can see what, friends, groups, chat).
// It only needs a small database object: { all(sql, ...args), get(sql, ...args), run(sql, ...args) }.
// The server uses it with a SQLite file. The browser demo uses the same file with an in-memory SQLite.

import { MORE, createMore } from './more.js';
import { SOCIAL, COLUMNS, INDEXES, createSocial } from './social.js';
import { LEVELS_SQL, LEVEL_COLUMNS, createLevels } from './levels.js';
import { HOST, runHost } from './daily.js';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', avatar TEXT, admin INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS contacts(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, email TEXT NOT NULL DEFAULT '', confirmed INTEGER NOT NULL DEFAULT 0, phone TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX IF NOT EXISTS contacts_email ON contacts(email) WHERE confirmed=1;
CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY, session TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS devices_user ON devices(user);
CREATE INDEX IF NOT EXISTS devices_session ON devices(session);
CREATE TABLE IF NOT EXISTS config(name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS videos(q TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visits(day INTEGER NOT NULL, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(day,user));
CREATE TABLE IF NOT EXISTS pending(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS codes(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL, PRIMARY KEY(user,kind));
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, user INTEGER NOT NULL, mime TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS friends(a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL, circle TEXT NOT NULL DEFAULT '', PRIMARY KEY(a,b));
CREATE INDEX IF NOT EXISTS friends_b ON friends(b,status);
CREATE TABLE IF NOT EXISTS blocks(a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS spaces(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, private INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(space INTEGER NOT NULL REFERENCES spaces(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL, PRIMARY KEY(space,user));
CREATE INDEX IF NOT EXISTS members_user ON members(user);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, space INTEGER REFERENCES spaces(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', media TEXT, audience TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS posts_user ON posts(user);
CREATE INDEX IF NOT EXISTS posts_space ON posts(space);
CREATE TABLE IF NOT EXISTS likes(post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(post,user));
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, post INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS comments_post ON comments(post);
CREATE TABLE IF NOT EXISTS stories(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL DEFAULT '', media TEXT, bg INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS views(story INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(story,user));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS hidden(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE, PRIMARY KEY(user,message)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS hidden_message ON hidden(message);
CREATE INDEX IF NOT EXISTS messages_ab ON messages(a,b);
CREATE INDEX IF NOT EXISTS messages_ba ON messages(b,a);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, actor INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS notes_user ON notes(user);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
` + MORE + SOCIAL + LEVELS_SQL;

// Columns added after the first release. Runs at every start and only adds what is missing.
export function migrate(db) {
  for (const [table, column, type] of [['messages', 'media', 'TEXT'], ['messages', 'type', "TEXT NOT NULL DEFAULT ''"], ['messages', 'secs', 'INTEGER NOT NULL DEFAULT 0'], ['messages', 'gone', 'INTEGER NOT NULL DEFAULT 0'], ['likes', 'kind', "TEXT NOT NULL DEFAULT 'light'"], ['posts', 'poll', 'INTEGER NOT NULL DEFAULT 0'], ['posts', 'question', 'INTEGER'], ['posts', 'topic', "TEXT NOT NULL DEFAULT ''"], ['users', 'birth', "TEXT NOT NULL DEFAULT ''"], ['comments', 'parent', 'INTEGER REFERENCES comments(id) ON DELETE CASCADE'], ...COLUMNS, ...LEVEL_COLUMNS])
    if (!db.get('SELECT 1 x FROM pragma_table_info(?) WHERE name=?', table, column)) db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  INDEXES.forEach((sql) => db.run(sql));
  db.run('CREATE INDEX IF NOT EXISTS messages_media ON messages(media) WHERE media IS NOT NULL');
  db.run("CREATE INDEX IF NOT EXISTS posts_topic ON posts(topic) WHERE topic<>''");
  db.run('CREATE INDEX IF NOT EXISTS posts_question ON posts(question) WHERE question IS NOT NULL');
  db.run('CREATE INDEX IF NOT EXISTS comments_parent ON comments(parent) WHERE parent IS NOT NULL');
}

const DAY = 86400000, PAGE = 15;
const dayOf = (t) => Math.floor((t + 3 * 3600000) / DAY); // days change at midnight in Riyadh
const TOPICS = ['news', 'sport', 'film', 'art', 'money', 'story'];
const REACTIONS = ['light', 'love', 'laugh', 'wow', 'sad'];
const CIRCLES = ['uni', 'work', 'hobby'];

export class AppError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new AppError(status, message); };
const gone = () => fail(404, 'المحتوى ده مش موجود أو مش متاح ليك');

const text = (v, max, label, required = true) => {
  v = typeof v === 'string' ? v.trim() : '';
  if (required && !v) fail(400, `اكتب ${label}`);
  if (v.length > max) fail(400, `${label} أطول من ${max} حرف`);
  return v;
};
const int = (v) => (Number.isSafeInteger(v) && v > 0 ? v : fail(400, 'طلب غير صحيح'));
const cursor = (v) => (Number.isSafeInteger(v) && v > 0 ? v : Number.MAX_SAFE_INTEGER);
const oneOf = (v, list) => (list.includes(v) ? v : fail(400, 'اختيار غير صحيح'));
const like = (q) => '%' + String(q ?? '').trim().slice(0, 60).replace(/[\\%_]/g, '\\$&') + '%';

export function cleanUsername(v) {
  v = String(v ?? '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(v)) fail(400, 'اسم المستخدم من 3 لـ 20 حرف إنجليزي أو رقم');
  return v;
}

/**
 * @param db        the database object
 * @param emit      (userId, message) => number of open screens it reached
 * @param push      (userId, { kind, name, ref, tag }) => true when the person has a phone that can be notified
 * @param dropMedia (id) => void, deletes an uploaded file
 */
export function createCore(db, { emit = () => {}, push = () => false, dropMedia = () => {}, now = Date.now, iceServers = [], daily = false } = {}) {
  const tx = (fn) => { db.run('BEGIN'); try { const r = fn(); db.run('COMMIT'); return r; } catch (e) { db.run('ROLLBACK'); throw e; } };
  const U = 'u.id, u.name, u.username, u.avatar';
  const user = (id) => db.get(`SELECT ${U}, u.bio, u.admin FROM users u WHERE u.id=? AND u.banned=0`, id);
  const blocked = (a, b) => !!db.get('SELECT 1 x FROM blocks WHERE (a=? AND b=?) OR (a=? AND b=?)', a, b, b, a);
  const areFriends = (a, b) => !!db.get("SELECT 1 x FROM friends WHERE a=? AND b=? AND status='ok'", a, b);
  // Writing to the admins from the settings opens a chat between that person and an admin for 30 days, friends or not.
  const asked = (who) => !!db.get("SELECT 1 x FROM reports WHERE kind='help' AND user=? AND created>?", who, now() - 30 * DAY);
  const mayWrite = (me, id) => areFriends(me, id) || (!!user(me)?.admin && asked(id)) || (!!user(id)?.admin && asked(me));
  const other = (me, id) => { const u = user(int(id)); if (!u || blocked(me, u.id)) gone(); return u; };

  const note = (to, actor, kind, ref = 0) => {
    if (to === actor || db.get('SELECT 1 x FROM users WHERE id=? AND username=?', to, HOST)) return;
    db.run('DELETE FROM notes WHERE user=? AND actor=? AND kind=? AND ref=?', to, actor, kind, ref);
    db.run('INSERT INTO notes(user,actor,kind,ref,created) VALUES(?,?,?,?,?)', to, actor, kind, ref, now());
    emit(to, 'note');
    push(to, { kind, name: user(actor)?.name ?? '', ref, tag: `${kind}:${ref}` });
  };

  // Claims a fresh upload for one post, story or avatar. A file can be used once only.
  const claim = (me, id, type) => {
    if (id == null || id === '') return null;
    const m = db.get('SELECT * FROM media WHERE id=? AND user=? AND used=0', String(id), me);
    if (!m || !m.mime.startsWith(type + '/')) fail(400, 'الملف مش مناسب، ارفعه تاني');
    db.run('UPDATE media SET used=1 WHERE id=?', m.id);
    return m.id;
  };
  const drop = (id) => { if (id) { db.run('DELETE FROM media WHERE id=?', id); dropMedia(id); } };

  // The one rule for who can see a post. `me` is always a number from the session.
  const visible = (me) => `(u.banned=0
    AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=p.user AND k.b=${me}) OR (k.a=${me} AND k.b=p.user))
    AND (p.user=${me}
      OR (p.space IS NOT NULL AND (s.private=0 OR EXISTS(SELECT 1 FROM members m WHERE m.space=p.space AND m.user=${me} AND m.status='ok')))
      OR (p.space IS NULL AND (p.audience='public' OR EXISTS(SELECT 1 FROM friends f WHERE f.a=p.user AND f.b=${me} AND f.status='ok' AND (p.audience='friends' OR f.circle=p.audience))))))`;
  const posts = (me, where, args = [], limit = PAGE, order = 'p.id DESC') => more.withPolls(me, db.all(`SELECT p.id, p.user, p.space, p.kind, p.text, p.media, p.poll, p.question, p.topic, p.audience, p.created, ${social.columns(me)},
      u.name, u.username, u.avatar, s.name AS spaceName, s.kind AS spaceKind, s.owner AS spaceOwner,
      (SELECT COUNT(*) FROM likes l WHERE l.post=p.id) AS likes,
      (SELECT l.kind FROM likes l WHERE l.post=p.id AND l.user=${me}) AS liked,
      (SELECT group_concat(kind) FROM (SELECT l.kind FROM likes l WHERE l.post=p.id GROUP BY l.kind ORDER BY COUNT(*) DESC, l.kind LIMIT 3)) AS kinds,
      (SELECT x.name FROM likes l JOIN friends f ON f.a=${me} AND f.b=l.user AND f.status='ok' JOIN users x ON x.id=l.user WHERE l.post=p.id AND x.banned=0 LIMIT 1) AS fan,
      (SELECT COUNT(*) FROM comments c WHERE c.post=p.id) AS comments
    FROM posts p JOIN users u ON u.id=p.user LEFT JOIN spaces s ON s.id=p.space
    WHERE ${visible(me)} AND ${where} ORDER BY ${order} LIMIT ${limit}`, ...args));
  const post = (me, id) => posts(me, 'p.id=?', [int(id)])[0] ?? gone();

  const member = (space, me) => db.get('SELECT status FROM members WHERE space=? AND user=?', space, me)?.status ?? null;
  const spaceRow = (me, id) => {
    const s = db.get(`SELECT s.*, (SELECT COUNT(*) FROM members m WHERE m.space=s.id AND m.status='ok') AS members FROM spaces s WHERE s.id=?`, int(id));
    if (!s || blocked(me, s.owner)) gone();
    s.mine = s.owner === me; s.status = member(s.id, me);
    return s;
  };

  const removePost = (id) => { const p = db.get('SELECT media FROM posts WHERE id=?', id); if (p) { const shots = social.shotsOf(id); db.run('DELETE FROM posts WHERE id=?', id); [p.media, ...shots].forEach(drop); } };
  const storyRule = (me) => `s.created>${now() - DAY} AND u.banned=0 AND (s.user=${me} OR EXISTS(SELECT 1 FROM friends f WHERE f.a=s.user AND f.b=${me} AND f.status='ok'))`;

  const more = createMore({ db, tx, U, user, other, blocked, areFriends, note, push, emit, claim, drop, posts, post, text, int, cursor, oneOf, like, fail, gone, now, dayOf, dress: (...a) => social.dress(...a), extras: (...a) => social.extras(...a) });
  const social = createSocial({ db, tx, U, user, other, blocked, areFriends, note, push, emit, claim, posts, post, text, int, oneOf, fail, gone, now, dayOf, room: more.room, people: more.people });
  const levels = createLevels({ db, U, user, host: HOST, other, blocked, areFriends, emit, text, int, like, fail, gone, now, dayOf, room: more.room, people: more.people, tell: more.tell });
  social.earn = more.earn = levels.earn; more.pinOf = levels.roomPin; more.upTo = levels.upTo;
  const actions = {
    ...more.actions, ...social.actions, ...levels.actions,
    me(me) {
      const u = user(me);
      return { ...u, points: levels.pointsOf(me), level: levels.badge(me), quiet: db.get('SELECT quiet FROM users WHERE id=?', me).quiet, birth: db.get('SELECT birth FROM users WHERE id=?', me).birth,
        chats: db.get('SELECT COUNT(DISTINCT a) n FROM messages WHERE b=? AND seen=0 AND gone=0', me).n + more.unreadRooms(me),
        notes: db.get('SELECT COUNT(*) n FROM notes WHERE user=? AND seen=0', me).n,
        asks: db.get("SELECT COUNT(*) n FROM friends f JOIN users u ON u.id=f.a WHERE f.b=? AND f.status='pending' AND u.banned=0", me).n };
    },

    // ---- posts ----
    feed(me, { before, circle = 'all' }) {
      oneOf(circle, ['all', ...CIRCLES]);
      const where = circle === 'all'
        ? `(p.space IS NULL OR EXISTS(SELECT 1 FROM members m WHERE m.space=p.space AND m.user=${me} AND m.status='ok'))`
        : `p.space IS NULL AND (EXISTS(SELECT 1 FROM friends f WHERE f.a=${me} AND f.b=p.user AND f.status='ok' AND f.circle='${circle}') OR (p.user=${me} AND p.audience='${circle}'))`;
      return posts(me, `p.kind='post' AND p.id<? AND ${where}`, [cursor(before)]);
    },
    // Browse: what everyone may see, newest first or most active this week, with search.
    browse(me, { q, before, sort = 'new' }) {
      const open = `p.kind='post' AND (p.space IS NOT NULL OR p.audience='public') AND (s.private IS NULL OR s.private=0) AND (p.text LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\')`;
      return oneOf(sort, ['new', 'top']) === 'new' ? posts(me, `${open} AND p.id<?`, [like(q), like(q), cursor(before)])
        : posts(me, `${open} AND p.created>?`, [like(q), like(q), now() - 7 * DAY], PAGE, '(likes + 2 * comments) DESC, p.id DESC');
    },
    // News and stories: what people share under a subject.
    topic: (me, { topic, before }) => posts(me, 'p.topic=? AND p.id<?', [oneOf(topic, TOPICS), cursor(before)]),
    reels: (me, { before }) => posts(me, "p.kind='reel' AND p.id<?", [cursor(before)], 8),
    post: (me, { id }) => post(me, id),
    createPost(me, a) {
      const kind = oneOf(a.kind ?? 'post', ['post', 'reel']);
      const audience = oneOf(a.audience ?? 'friends', ['public', 'friends', ...CIRCLES]);
      const topic = a.topic ? oneOf(a.topic, TOPICS) : '';
      const options = a.poll ? more.pollOptions(a.poll) : null, question = a.question ? dayOf(now()) : null;
      const body = text(a.text, 3000, options ? 'السؤال' : 'المنشور', kind === 'post' && (!a.media || !!options || !!question));
      if (question && db.get('SELECT 1 x FROM posts WHERE user=? AND question=?', me, question)) fail(400, 'جاوبت على سؤال النهارده');
      if (kind === 'reel' && !a.media) fail(400, 'اختار فيديو الأول');
      let space = null;
      if (a.space != null) {
        const s = spaceRow(me, a.space);
        if (s.kind === 'page' ? !s.mine : s.status !== 'ok') fail(403, s.kind === 'page' ? 'صاحب الصفحة بس اللي ينشر فيها' : 'انضم للجروب الأول');
        space = s.id;
      }
      return tx(() => {
        const media = claim(me, a.media, kind === 'reel' ? 'video' : 'image');
        const { id } = db.get('INSERT INTO posts(user,space,kind,text,media,audience,created) VALUES(?,?,?,?,?,?,?) RETURNING id', me, space, kind, body, media, audience, now());
        if (media && kind === 'post') social.addShots(me, id, a.shots);
        social.mention(me, id, body);
        if (topic) db.run('UPDATE posts SET topic=? WHERE id=?', topic, id);
        if (options) more.addPoll(id, options);
        if (question) db.run('UPDATE posts SET question=? WHERE id=?', question, id);
        levels.earn(me, 'post'); return post(me, id);
      });
    },
    deletePost(me, { id }) {
      const p = post(me, id);
      if (p.user !== me && p.spaceOwner !== me) fail(403, 'مش مسموح');
      removePost(p.id);
    },
    // Without a kind it switches the reaction on or off. With one it sets that reaction, and the same one again removes it.
    like(me, { id, kind }) {
      const p = post(me, id), next = oneOf(kind ?? (p.liked || 'light'), REACTIONS);
      if (p.liked === next) db.run('DELETE FROM likes WHERE post=? AND user=?', p.id, me);
      else { db.run('INSERT OR REPLACE INTO likes(post,user,kind) VALUES(?,?,?)', p.id, me, next); if (!p.liked) { note(p.user, me, 'like', p.id); if (p.user !== me) levels.earn(p.user, 'liked'); } }
      return post(me, id);
    },
    reactions(me, { id }) {
      const p = post(me, id);
      return db.all(`SELECT ${U}, l.kind FROM likes l JOIN users u ON u.id=l.user WHERE l.post=? AND u.banned=0
        AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=u.id AND k.b=?) OR (k.a=? AND k.b=u.id)) ORDER BY l.rowid DESC LIMIT 200`, p.id, me, me);
    },
    comments(me, { post: id }) {
      const p = post(me, id);
      return db.all(`SELECT c.id, c.user, c.parent, c.text, c.created, u.name, u.avatar FROM comments c JOIN users u ON u.id=c.user
        WHERE c.post=? AND u.banned=0 AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=c.user AND k.b=?) OR (k.a=? AND k.b=c.user)) ORDER BY c.id DESC LIMIT 200`, p.id, me, me).reverse()
        .map((c) => ({ ...c, canDelete: c.user === me || p.user === me || p.spaceOwner === me }));
    },
    comment(me, a) {
      const p = post(me, a.post);
      let to = null;
      if (a.parent != null) { to = db.get('SELECT id, user, parent FROM comments WHERE id=? AND post=?', int(a.parent), p.id) ?? gone(); if (blocked(me, to.user)) gone(); }
      // Replies stay one level deep: a reply to a reply goes under the same comment.
      db.run('INSERT INTO comments(post,user,parent,text,created) VALUES(?,?,?,?,?)', p.id, me, to && (to.parent ?? to.id), text(a.text, 1000, 'التعليق'), now());
      if (to) note(to.user, me, 'reply', p.id);
      if (to?.user !== p.user) note(p.user, me, 'comment', p.id);
      social.mention(me, p.id, a.text, '', [p.user, to?.user]); levels.earn(me, 'comment');
    },
    deleteComment(me, { id }) {
      const c = db.get('SELECT * FROM comments WHERE id=?', int(id)) ?? gone();
      const p = post(me, c.post);
      if (c.user !== me && p.user !== me && p.spaceOwner !== me) fail(403, 'مش مسموح');
      db.run('DELETE FROM comments WHERE id=?', c.id);
    },

    // ---- stories (24 hours, friends only) ----
    stories(me) {
      const rows = db.all(`SELECT s.id, s.user, s.text, s.media, s.bg, s.created, u.name, u.avatar,
          EXISTS(SELECT 1 FROM views v WHERE v.story=s.id AND v.user=${me}) AS seen,
          CASE WHEN s.user=${me} THEN (SELECT COUNT(*) FROM views v WHERE v.story=s.id) END AS views
        FROM stories s JOIN users u ON u.id=s.user WHERE ${storyRule(me)} ORDER BY s.id`);
      const people = new Map();
      for (const s of rows) {
        if (!people.has(s.user)) people.set(s.user, { user: s.user, name: s.name, avatar: s.avatar, items: [] });
        people.get(s.user).items.push(s);
      }
      return [...people.values()].sort((a, b) => (b.user === me) - (a.user === me) || a.items.every((x) => x.seen) - b.items.every((x) => x.seen));
    },
    createStory(me, a) {
      const body = text(a.text, 200, 'الستوري', !a.media);
      tx(() => db.run('INSERT INTO stories(user,text,media,bg,created) VALUES(?,?,?,?,?)', me, body, claim(me, a.media, 'image'), [0, 1, 2].includes(a.bg) ? a.bg : 0, now())); levels.earn(me, 'story');
    },
    viewStory(me, { id }) {
      const s = db.get(`SELECT s.id, s.user FROM stories s JOIN users u ON u.id=s.user WHERE s.id=? AND ${storyRule(me)}`, int(id)) ?? gone();
      if (s.user !== me) db.run('INSERT OR IGNORE INTO views(story,user) VALUES(?,?)', s.id, me);
    },
    deleteStory(me, { id }) {
      const s = db.get('SELECT * FROM stories WHERE id=? AND user=?', int(id), me) ?? gone();
      db.run('DELETE FROM stories WHERE id=?', s.id); drop(s.media);
    },

    // ---- groups and pages ----
    spaces(me, { kind, q }) {
      return db.all(`SELECT s.id, s.kind, s.name, s.about, s.private, s.owner=${me} AS mine,
          (SELECT status FROM members m WHERE m.space=s.id AND m.user=${me}) AS status,
          (SELECT COUNT(*) FROM members m WHERE m.space=s.id AND m.status='ok') AS members
        FROM spaces s JOIN users u ON u.id=s.owner WHERE s.kind=? AND u.banned=0 AND (s.name LIKE ? ESCAPE '\\' OR s.about LIKE ? ESCAPE '\\')
          AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=s.owner AND k.b=${me}) OR (k.a=${me} AND k.b=s.owner))
        ORDER BY status IS NULL, members DESC, s.id DESC LIMIT 60`, oneOf(kind, ['group', 'page']), like(q), like(q));
    },
    space(me, { id, before }) {
      const s = spaceRow(me, id);
      const open = !s.private || s.status === 'ok';
      s.canPost = s.kind === 'page' ? s.mine : s.status === 'ok';
      s.posts = open ? posts(me, 'p.space=? AND p.id<?', [s.id, cursor(before)]) : [];
      s.locked = !open;
      s.requests = s.mine ? db.all(`SELECT ${U} FROM members m JOIN users u ON u.id=m.user WHERE m.space=? AND m.status='pending'`, s.id) : [];
      return s;
    },
    createSpace(me, a) {
      const kind = oneOf(a.kind, ['group', 'page']);
      return tx(() => {
        const { id } = db.get('INSERT INTO spaces(kind,name,about,owner,private,created) VALUES(?,?,?,?,?,?) RETURNING id', kind, text(a.name, 60, 'الاسم'), text(a.about, 300, 'الوصف', false), me, kind === 'group' && a.private ? 1 : 0, now());
        db.run("INSERT INTO members(space,user,status) VALUES(?,?,'ok')", id, me);
        return { id };
      });
    },
    joinSpace(me, { id }) {
      const s = spaceRow(me, id);
      if (s.mine) fail(400, 'إنت صاحب المكان ده');
      if (s.status) db.run('DELETE FROM members WHERE space=? AND user=?', s.id, me);
      else {
        db.run('INSERT INTO members(space,user,status) VALUES(?,?,?)', s.id, me, s.private ? 'pending' : 'ok');
        if (s.private) note(s.owner, me, 'joinAsk', s.id);
      }
      return { status: member(s.id, me) };
    },
    approve(me, a) {
      const s = spaceRow(me, a.space); if (!s.mine) fail(403, 'مش مسموح');
      const who = int(a.user);
      if (member(s.id, who) !== 'pending') gone();
      if (a.ok) { db.run("UPDATE members SET status='ok' WHERE space=? AND user=?", s.id, who); note(who, me, 'joinOk', s.id); }
      else db.run('DELETE FROM members WHERE space=? AND user=?', s.id, who);
    },
    deleteSpace(me, { id }) {
      const s = spaceRow(me, id); if (!s.mine) fail(403, 'مش مسموح');
      for (const p of db.all('SELECT id FROM posts WHERE space=?', s.id)) removePost(p.id);
      db.run('DELETE FROM spaces WHERE id=?', s.id);
    },

    // ---- people ----
    people(me, { q }) {
      return db.all(`SELECT ${U}, (SELECT status FROM friends f WHERE f.a=${me} AND f.b=u.id) AS sent, (SELECT status FROM friends f WHERE f.a=u.id AND f.b=${me}) AS got,
          (SELECT COUNT(*) FROM friends x JOIN friends y ON y.a=x.b AND y.b=u.id AND y.status='ok' WHERE x.a=${me} AND x.status='ok') AS mutual
        FROM users u WHERE u.id<>${me} AND u.banned=0 AND u.username<>'${HOST}' AND u.id NOT IN (SELECT user FROM pending) AND (u.name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')
          AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=u.id AND k.b=${me}) OR (k.a=${me} AND k.b=u.id))
          ${String(q ?? '').trim() ? '' : `AND NOT EXISTS(SELECT 1 FROM friends f WHERE f.a=${me} AND f.b=u.id AND f.status='ok')`}
        ORDER BY got IS NULL, mutual DESC, u.id DESC LIMIT 40`, like(q), like(q));
    },
    friends: (me) => db.all(`SELECT ${U}, f.circle FROM friends f JOIN users u ON u.id=f.b WHERE f.a=? AND f.status='ok' AND u.banned=0 ORDER BY u.name`, me),
    requests: (me) => db.all(`SELECT ${U} FROM friends f JOIN users u ON u.id=f.a WHERE f.b=? AND f.status='pending' AND u.banned=0`, me),
    sentRequests: (me) => db.all(`SELECT ${U} FROM friends f JOIN users u ON u.id=f.b WHERE f.a=? AND f.status='pending' AND u.banned=0`, me),
    befriend(me, a) {
      const u = other(me, a.user); if (u.id === me) fail(400, 'ده حسابك إنت');
      const act = oneOf(a.act, ['add', 'remove']); if (u.username === HOST) fail(400, 'ده حساب التطبيق. منشوراته بتظهرلك من غير صداقة');
      tx(() => {
        if (act === 'remove') { db.run("DELETE FROM notes WHERE kind='friendAsk' AND ((user=? AND actor=?) OR (user=? AND actor=?))", u.id, me, me, u.id); return db.run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', me, u.id, u.id, me); }
        if (areFriends(me, u.id)) return;
        // Adding someone who already asked you is the same as accepting.
        if (db.get("SELECT 1 x FROM friends WHERE a=? AND b=? AND status='pending'", u.id, me)) {
          db.run("UPDATE friends SET status='ok' WHERE a=? AND b=?", u.id, me);
          db.run("INSERT OR REPLACE INTO friends(a,b,status) VALUES(?,?,'ok')", me, u.id);
          note(u.id, me, 'friendOk', me); levels.earn(me, 'friend'); levels.earn(u.id, 'friend');
        } else {
          db.run("INSERT OR IGNORE INTO friends(a,b,status) VALUES(?,?,'pending')", me, u.id);
          note(u.id, me, 'friendAsk', me);
        }
      });
      return actions.profile(me, { id: u.id });
    },
    setCircle(me, a) {
      const u = other(me, a.user); if (!areFriends(me, u.id)) fail(400, 'لازم تكونوا أصحاب الأول');
      db.run('UPDATE friends SET circle=? WHERE a=? AND b=?', oneOf(a.circle, ['', ...CIRCLES]), me, u.id);
    },
    profile(me, { id, before }) {
      const u = other(me, id);
      const sent = db.get('SELECT status, circle FROM friends WHERE a=? AND b=?', me, u.id), got = db.get('SELECT status FROM friends WHERE a=? AND b=?', u.id, me);
      return { ...u, mine: u.id === me, level: u.username === HOST ? null : levels.badge(u.id), birth: u.id === me || sent?.status === 'ok' ? db.get('SELECT birth FROM users WHERE id=?', u.id).birth : '',
        relation: sent?.status === 'ok' ? 'friend' : sent ? 'sent' : got ? 'got' : 'none', circle: sent?.circle ?? '',
        friends: db.get("SELECT COUNT(*) n FROM friends WHERE a=? AND status='ok'", u.id).n,
        posts: posts(me, 'p.user=? AND p.space IS NULL AND p.id<?', [u.id, cursor(before)]) };
    },
    updateProfile(me, a) {
      const name = text(a.name, 40, 'الاسم'), bio = text(a.bio, 200, 'النبذة', false);
      tx(() => {
        db.run('UPDATE users SET name=?, bio=? WHERE id=?', name, bio, me);
        if (a.avatar) { const old = user(me).avatar; db.run('UPDATE users SET avatar=? WHERE id=?', claim(me, a.avatar, 'image'), me); drop(old); }
      });
    },

    // ---- private chat (friends only) ----
    chats: (me) => db.all(`SELECT ${U}, x.text, x.type, x.created, x.a=${me} AS mine, (SELECT COUNT(*) FROM messages n WHERE n.a=u.id AND n.b=${me} AND n.seen=0 AND n.gone=0) AS unread
      FROM (SELECT CASE WHEN a=${me} THEN b ELSE a END AS who, MAX(id) AS last FROM messages WHERE (a=${me} OR b=${me}) AND gone=0 AND id NOT IN (SELECT message FROM hidden WHERE user=${me}) GROUP BY who) t
      JOIN messages x ON x.id=t.last JOIN users u ON u.id=t.who
      WHERE u.banned=0 AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.a=u.id AND k.b=${me}) OR (k.a=${me} AND k.b=u.id)) ORDER BY x.id DESC`).map((c) => ({ ...c, here: !!areFriends(me, c.id) && social.friendsHere(me).includes(c.id) })),
    chat(me, a) {
      const u = other(me, a.user);
      const { changes } = db.get('SELECT COUNT(*) AS changes FROM messages WHERE a=? AND b=? AND seen=0', u.id, me);
      if (changes) { db.run('UPDATE messages SET seen=1 WHERE a=? AND b=?', u.id, me); emit(u.id, 'seen'); }
      const where = `((a=${me} AND b=${u.id}) OR (a=${u.id} AND b=${me})) AND gone=0 AND id NOT IN (SELECT message FROM hidden WHERE user=${me})`, top = levels.upTo('messages', where, [], a), rows = db.all(`SELECT id, a=${me} AS mine, re, post, text, media, type, secs, created, seen, edited FROM messages WHERE ${where} AND id<? ORDER BY id DESC LIMIT 50`, top).reverse();
      return { user: u, pin: levels.pinOf(me, u.id), older: rows.length === 50, newer: a.at != null && top < Number.MAX_SAFE_INTEGER, canSend: mayWrite(me, u.id), friend: areFriends(me, u.id), here: social.friendsHere(me).includes(u.id),
        messages: social.dress(me, rows) };
    },
    send(me, a) {
      const u = other(me, a.user); if (!mayWrite(me, u.id)) fail(403, 'الرسايل بين الأصحاب بس');
      const type = oneOf(a.type ?? '', ['', 'image', 'voice', 'post']); if (type && type !== 'post' && !a.media) fail(400, 'الملف مش مناسب، ارفعه تاني');
      const body = text(a.text, 2000, 'الرسالة', !type), secs = type === 'voice' ? Math.min(int(a.secs), 600) : 0;
      const x = social.extras(me, a, `((a=${me} AND b=${u.id}) OR (a=${u.id} AND b=${me}))`);
      tx(() => {
        // A sound recording arrives in a video container without a picture, so it is stored as sound.
        const media = type && type !== 'post' ? claim(me, a.media, type === 'image' ? 'image' : 'video') : null;
        if (type === 'voice') db.run("UPDATE media SET mime=replace(mime,'video/','audio/') WHERE id=?", media);
        db.run('INSERT INTO messages(a,b,text,media,type,secs,re,post,created) VALUES(?,?,?,?,?,?,?,?,?)', me, u.id, body, media, type, secs, x.re, x.post, now());
      });
      emit(u.id, 'message'); push(u.id, { kind: 'message', name: user(me).name, ref: me, tag: 'chat:' + me });
    },

    // Takes back my own message, for both people. A reported one stays for the admin until the report is closed.
    deleteMessage(me, { id }) {
      const m = db.get('SELECT * FROM messages WHERE id=? AND a=? AND gone=0', int(id), me) ?? gone();
      if (db.get("SELECT 1 x FROM reports WHERE kind='message' AND ref=? AND done=0", m.id)) db.run('UPDATE messages SET gone=1 WHERE id=?', m.id);
      else { db.run('DELETE FROM messages WHERE id=?', m.id); drop(m.media); }
      emit(m.b, 'message');
    },

    // Takes one message, mine or theirs, out of my own view only.
    hideMessage(me, { id }) { const m = db.get('SELECT id FROM messages WHERE id=? AND (a=? OR b=?) AND gone=0', int(id), me, me) ?? gone(); db.run('INSERT OR IGNORE INTO hidden(user,message) VALUES(?,?)', me, m.id); },
    // ---- calls (friends only): passes set-up messages between the two phones ----
    ice: () => iceServers,
    signal(me, a) {
      const t = oneOf(a.t, ['offer', 'answer', 'ice', 'busy', 'reject', 'end', 'missed']), id = text(a.id, 40, 'رقم المكالمة');
      const u = other(me, a.user); if (!areFriends(me, u.id)) fail(403, 'المكالمات بين الأصحاب بس');
      const { id: uid, name, avatar } = user(me), m = { id, t, from: { id: uid, name, avatar } };
      if (t === 'offer' || t === 'answer') m.sdp = String(a.sdp ?? '').slice(0, 60000);
      if (t === 'offer') m.video = !!a.video;
      if (t === 'ice') m.candidate = text(a.candidate, 2000, 'العنوان');
      const reached = emit(u.id, JSON.stringify(m));
      if (t === 'answer') emit(me, JSON.stringify({ ...m, t: 'taken', sdp: undefined }));
      // A phone with the app closed rings through a notification, and gets the waiting call when it opens.
      const rung = t === 'offer' && push(u.id, { kind: m.video ? 'video' : 'call', name, ref: me, tag: 'call:' + me });
      if (['end', 'missed', 'busy', 'reject', 'answer'].includes(t)) {
        push(t === 'end' || t === 'missed' ? u.id : me, { kind: 'hangup', name: '', ref: 0, tag: 'call:' + (t === 'end' || t === 'missed' ? me : u.id) });
      }
      if (t === 'missed' || (t === 'offer' && !reached && !rung)) note(u.id, me, 'missed', me);
      if (t === 'offer' && !reached && !rung) fail(409, 'صاحبك قافل التطبيق، وجواله مش مسجل للإشعارات. خليه ينزّل آخر نسخة ويفتحها مرة. هيلاقي عنده إنك اتصلت');
    },

    // ---- notifications ----
    notes(me) {
      const rows = db.all(`SELECT n.id, n.kind, n.ref, n.seen, n.created, u.id AS actor, u.name, u.avatar, (SELECT name FROM spaces s WHERE s.id=n.ref AND n.kind LIKE 'join%') AS spaceName,
          (n.kind='friendAsk' AND EXISTS(SELECT 1 FROM friends f WHERE f.a=n.actor AND f.b=n.user AND f.status='pending')) AS waiting
        FROM notes n JOIN users u ON u.id=n.actor WHERE n.user=? AND u.banned=0 ORDER BY n.id DESC LIMIT 60`, me);
      db.run('UPDATE notes SET seen=1 WHERE user=?', me);
      return rows;
    },

    // ---- safety ----
    block(me, a) {
      const id = int(a.user); if (id === me || !user(id)) gone();
      if (!a.on) return void db.run('DELETE FROM blocks WHERE a=? AND b=?', me, id);
      tx(() => {
        db.run('INSERT OR IGNORE INTO blocks(a,b) VALUES(?,?)', me, id);
        db.run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', me, id, id, me);
        db.run('DELETE FROM notes WHERE (user=? AND actor=?) OR (user=? AND actor=?)', me, id, id, me);
      });
    },
    blockedList: (me) => db.all(`SELECT ${U} FROM blocks k JOIN users u ON u.id=k.b WHERE k.a=?`, me),
    help(me, a) {
      const body = text(a.text, 1000, 'الرسالة');
      if (db.get("SELECT COUNT(*) n FROM reports WHERE user=? AND kind='help' AND done=0", me).n >= 5) fail(429, 'رسايلك وصلت. استنى رد الإدارة');
      db.run("INSERT INTO reports(user,kind,ref,reason,created) VALUES(?,'help',?,?,?)", me, me, body, now());
      for (const x of db.all('SELECT id FROM users WHERE admin=1 AND banned=0')) note(x.id, me, 'report');
    },
    report(me, a) {
      const kind = oneOf(a.kind, ['post', 'comment', 'user', 'message', 'room', 'item', 'event']), ref = int(a.ref);
      if (kind === 'post') post(me, ref);
      else if (kind === 'user') other(me, ref);
      else if (kind === 'message') db.get('SELECT 1 x FROM messages WHERE id=? AND b=? AND gone=0', ref, me) ?? gone(); // only the person who received it
      else if (kind === 'comment') post(me, (db.get('SELECT post FROM comments WHERE id=?', ref) ?? gone()).post);
      else more.canReport(me, kind, ref);
      if (db.get('SELECT 1 x FROM reports WHERE user=? AND kind=? AND ref=? AND done=0', me, kind, ref)) return;
      db.run('INSERT INTO reports(user,kind,ref,reason,created) VALUES(?,?,?,?,?)', me, kind, ref, text(a.reason, 300, 'السبب', false), now());
      for (const x of db.all('SELECT id FROM users WHERE admin=1 AND banned=0')) note(x.id, me, 'report');
    },
    // The app says that it is open on the screen. Only the day is kept.
    visit(me) { db.run('INSERT OR IGNORE INTO visits(day,user) VALUES(?,?)', dayOf(now()), me); levels.earn(me, 'visit'); },
    stats(me) {
      if (!user(me).admin) fail(403, 'للمشرفين بس');
      const today = dayOf(now()), start = today * DAY - 3 * 3600000, week = start - 6 * DAY, real = `banned=0 AND username<>'${HOST}' AND id NOT IN (SELECT user FROM pending)`;
      const n = (sql, ...a) => db.get(sql, ...a).n, open = (from) => n('SELECT COUNT(DISTINCT user) n FROM visits WHERE day>=?', from);
      const both = (sql) => ({ today: n(sql, start), week: n(sql, week) }), days = new Map(db.all('SELECT day, COUNT(*) n FROM visits WHERE day>? GROUP BY day', today - 14).map((r) => [r.day, r.n]));
      return { users: n(`SELECT COUNT(*) n FROM users WHERE ${real}`), waiting: n('SELECT COUNT(*) n FROM pending'),
        open: { today: open(today), week: open(today - 6), month: open(today - 29) },
        joined: both(`SELECT COUNT(*) n FROM users WHERE ${real} AND created>=?`), posts: both(`SELECT COUNT(*) n FROM posts WHERE user NOT IN (SELECT id FROM users WHERE username='${HOST}') AND created>=?`),
        comments: both('SELECT COUNT(*) n FROM comments WHERE created>=?'), messages: both('SELECT COUNT(*) n FROM (SELECT created FROM messages UNION ALL SELECT created FROM room_messages) WHERE created>=?'),
        days: Array.from({ length: 14 }, (_, i) => ({ at: (today - 13 + i) * DAY, n: days.get(today - 13 + i) ?? 0 })), since: db.get('SELECT MIN(day) d FROM visits').d };
    },
    reports(me) {
      if (!user(me).admin) fail(403, 'للمشرفين بس');
      return db.all('SELECT r.*, u.name AS reporter FROM reports r JOIN users u ON u.id=r.user WHERE r.done=0 ORDER BY r.id LIMIT 100').map((r) => {
        const x = r.kind === 'help' ? { name: r.reporter } : r.kind === 'user' ? db.get('SELECT name, username AS text, avatar AS media FROM users WHERE id=?', r.ref)
          : r.kind === 'post' ? db.get('SELECT u.name, p.text, p.media, p.kind AS type FROM posts p JOIN users u ON u.id=p.user WHERE p.id=?', r.ref)
          : r.kind === 'message' ? db.get('SELECT u.name, m.text, m.media, m.type, m.secs FROM messages m JOIN users u ON u.id=m.a WHERE m.id=?', r.ref)
          : r.kind === 'comment' ? db.get('SELECT u.name, c.text FROM comments c JOIN users u ON u.id=c.user WHERE c.id=?', r.ref) : more.target(r.kind, r.ref);
        return { ...r, target: x ?? null };
      });
    },
    resolve(me, a) {
      if (!user(me).admin) fail(403, 'للمشرفين بس');
      const r = db.get('SELECT * FROM reports WHERE id=?', int(a.id)) ?? gone();
      const stop = (id) => {
        if (id === me) fail(400, 'مينفعش توقف حسابك');
        db.run('UPDATE users SET banned=1 WHERE id=?', id); db.run('DELETE FROM sessions WHERE user=?', id);
      };
      if (r.kind === 'message' && (a.remove || a.stop)) {
        const m = db.get('SELECT * FROM messages WHERE id=?', r.ref);
        if (m) { if (a.stop) stop(m.a); db.run('DELETE FROM messages WHERE id=?', m.id); drop(m.media); emit(m.a, 'message'); emit(m.b, 'message'); }
      } else if (['room', 'item', 'event'].includes(r.kind)) {
        const t = more.target(r.kind, r.ref); if (a.stop && t) stop(t.user);
        if (a.remove || a.stop) more.remove(r.kind, r.ref);
      } else if (a.remove && r.kind !== 'help') {
        if (r.kind === 'post') removePost(r.ref);
        else if (r.kind === 'comment') db.run('DELETE FROM comments WHERE id=?', r.ref);
        else stop(r.ref);
      }
      db.run('UPDATE reports SET done=1 WHERE kind=? AND ref=?', r.kind, r.ref);
      more.closed(r.kind, r.ref);
      const taken = r.kind === 'message' && db.get('SELECT id, media FROM messages WHERE id=? AND gone=1', r.ref);
      if (taken) { db.run('DELETE FROM messages WHERE id=?', taken.id); drop(taken.media); }
    },
    stopped(me) { if (!user(me).admin) fail(403, 'للمشرفين بس'); return db.all(`SELECT ${U} FROM users u WHERE u.banned=1 ORDER BY u.name`); },
    restore(me, a) { if (!user(me).admin) fail(403, 'للمشرفين بس'); db.run('UPDATE users SET banned=0 WHERE id=?', int(a.user)); },
  };

  return {
    // A file sent in a private chat opens for its two people only, and for an admin while a report about that message is open.
    mayOpen(me, id) {
      if (!more.mayOpen(me, id, user(me)?.admin)) return false;
      const m = db.get('SELECT id, a, b, gone FROM messages WHERE media=?', id);
      return !m || (!m.gone && (m.a === me || m.b === me)) || !!(user(me)?.admin && db.get("SELECT 1 x FROM reports WHERE kind='message' AND ref=? AND done=0", m.id));
    },
    call(name, me, args) {
      if (!Object.hasOwn(actions, name)) fail(404, 'طلب غير معروف');
      if (!Number.isSafeInteger(me) || !user(me)) fail(401, 'سجّل دخولك الأول');
      return actions[name](me, args && typeof args === 'object' ? args : {}) ?? { ok: true };
    },
    createUser({ name, username, pass = '', admin = 0 }) {
      username = cleanUsername(username); name = text(name, 40, 'الاسم');
      if (db.get('SELECT 1 x FROM users WHERE username=?', username)) fail(409, 'اسم المستخدم ده محجوز، جرّب غيره');
      return db.get('INSERT INTO users(username,name,pass,admin,created) VALUES(?,?,?,?,?) RETURNING id', username, name, pass, admin ? 1 : 0, now()).id;
    },
    deleteUser(id) {
      more.leaving(id);
      const files = db.all('SELECT id FROM media WHERE user=?', id);
      const inMySpaces = db.all('SELECT p.media AS id FROM posts p JOIN spaces s ON s.id=p.space WHERE s.owner=? AND p.media IS NOT NULL', id);
      const shots = db.all('SELECT h.media AS id FROM shots h JOIN posts p ON p.id=h.post JOIN spaces s ON s.id=p.space WHERE s.owner=?', id);
      const inMyChats = db.all('SELECT media AS id FROM messages WHERE b=? AND media IS NOT NULL', id);
      db.run('DELETE FROM users WHERE id=?', id);
      for (const f of [...files, ...inMySpaces, ...inMyChats, ...shots]) drop(f.id);
    },
    // Expired stories, uploads nobody used, and old sessions.
    cleanup() {
      for (const s of db.all('SELECT id, media FROM stories WHERE created<?', now() - DAY)) { db.run('DELETE FROM stories WHERE id=?', s.id); drop(s.media); }
      for (const m of db.all('SELECT id FROM media WHERE used=0 AND created<?', now() - DAY)) drop(m.id);
      more.upkeep(); social.upkeep(); levels.upkeep();
      if (daily) runHost({ db, now, publish: (id, post) => actions.createPost(id, { audience: 'public', ...post }) });
      db.run('DELETE FROM sessions WHERE expires<?', now());
      db.run('DELETE FROM codes WHERE expires<?', now());
      db.run('DELETE FROM visits WHERE day<?', dayOf(now()) - 60);
    },
  };
}

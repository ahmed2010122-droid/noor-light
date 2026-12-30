// Keeps everything in an outside Postgres database (such as Neon's free plan), for hosts that wipe the disk.
// SQLite still does the work; a compressed copy of it is saved a moment after each change and loaded at start.
// Photos and videos are saved one by one. Used only when DATABASE_URL is set.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const MEDIA_LIMIT = 700 * 1048576; // stay well inside the 1 GB free plan
const same = (a, b) => { const h = (v) => crypto.createHash('sha256').update(String(v)).digest(); return !!a && !!b && crypto.timingSafeEqual(h(a), h(b)); };

export async function openKeep({ url, dir, selfUrl }) {
  if (!url) throw new Error('it should start with postgresql://');
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 20000 });
  pool.on('error', (e) => console.error('storage connection:', e.message));
  const me = crypto.randomBytes(24).toString('hex'), dbFile = path.join(dir, 'noor.db');
  await pool.query(`CREATE TABLE IF NOT EXISTS noor_state(id INT PRIMARY KEY, owner TEXT NOT NULL DEFAULT '', data BYTEA, saved TIMESTAMPTZ);
    CREATE TABLE IF NOT EXISTS noor_backup(day INT PRIMARY KEY, data BYTEA, saved TIMESTAMPTZ);
    CREATE TABLE IF NOT EXISTS noor_media(id TEXT PRIMARY KEY, data BYTEA NOT NULL);
    INSERT INTO noor_state(id) VALUES(1) ON CONFLICT DO NOTHING;`);

  // During an update the old copy of the app is still running. Ask it to save and stop accepting changes first.
  const old = (await pool.query('SELECT owner FROM noor_state WHERE id=1')).rows[0].owner;
  if (old && selfUrl) await fetch(selfUrl + '/handover', { method: 'POST', headers: { 'X-Handover': old }, signal: AbortSignal.timeout(8000) }).catch(() => {});

  const { data } = (await pool.query("UPDATE noor_state SET owner=$1 WHERE id=1 RETURNING data", [me])).rows[0];
  for (const x of ['', '-wal', '-shm']) fs.rmSync(dbFile + x, { force: true });
  if (data) {
    const file = await gunzip(data);
    // Never start empty over a copy that cannot be read: stop instead, so it is not overwritten.
    if (file.toString('latin1', 0, 15) !== 'SQLite format 3') throw new Error('saved copy is damaged');
    fs.writeFileSync(dbFile, file);
    await pool.query(`INSERT INTO noor_backup SELECT extract(dow FROM now())::int, data, now() FROM noor_state WHERE id=1
      ON CONFLICT(day) DO UPDATE SET data=excluded.data, saved=excluded.saved WHERE noor_backup.saved < now() - interval '2 days'`);
  }

  let sqlite, seen = 0, busy = null, frozen = false, lost = false, timer;
  const changes = () => sqlite.prepare('SELECT total_changes() AS n').get().n;
  async function write() {
    const n = changes(); if (n === seen || lost) return;
    const tmp = path.join(dir, 'copy-' + me.slice(0, 8)); fs.rmSync(tmp, { force: true });
    sqlite.prepare('VACUUM INTO ?').run(tmp);
    const body = await gzip(await fs.promises.readFile(tmp)); fs.rmSync(tmp, { force: true });
    // Only the current owner may save, so an old copy can never overwrite a newer one.
    const r = await pool.query('UPDATE noor_state SET data=$1, saved=now() WHERE id=1 AND owner=$2', [body, me]);
    if (r.rowCount) seen = n; else { lost = frozen = true; console.log('A newer copy of the app took over'); }
  }
  const save = async () => { while (busy) await busy.catch(() => {}); busy = write(); try { await busy; } finally { busy = null; } };

  return {
    attach(database) { sqlite = database; seen = data ? changes() : -1; timer = setInterval(() => { if (!busy) save().catch((e) => console.error('save:', e.message)); }, 2000); return save(); },
    get frozen() { return frozen; },
    async handover(token) {
      if (!same(token, me)) return false;
      frozen = true; await save();
      setTimeout(async () => { // the new copy never arrived: carry on
        const o = await pool.query('SELECT owner FROM noor_state WHERE id=1').catch(() => null);
        if (o?.rows[0].owner === me) frozen = false;
      }, 60000).unref();
      return true;
    },
    async close() { clearInterval(timer); frozen = true; await save(); await pool.query("UPDATE noor_state SET owner='' WHERE id=1 AND owner=$1", [me]); await pool.end(); },
    async used() { return Number((await pool.query('SELECT coalesce(sum(octet_length(data)),0) AS n FROM noor_media')).rows[0].n); },
    limit: MEDIA_LIMIT,
    async room(size) { return await this.used() + size <= MEDIA_LIMIT; },
    putMedia: (id, body) => pool.query('INSERT INTO noor_media(id,data) VALUES($1,$2)', [id, body]),
    getMedia: async (id) => (await pool.query('SELECT data FROM noor_media WHERE id=$1', [id])).rows[0]?.data,
    dropMedia: (id) => pool.query('DELETE FROM noor_media WHERE id=$1', [id]),
  };
}

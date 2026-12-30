// Gives someone who forgot their password a new temporary one: `node reset-password.js username`
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const username = (process.argv[2] || '').toLowerCase();
const db = new DatabaseSync(path.join(process.env.DATA_DIR || path.join(import.meta.dirname, 'data'), 'noor.db'));
const user = db.prepare('SELECT id FROM users WHERE username=?').get(username);
if (!user) { console.error('No such username'); process.exit(1); }
const pw = crypto.randomBytes(9).toString('base64url'), salt = crypto.randomBytes(16);
db.prepare('UPDATE users SET pass=? WHERE id=?').run(salt.toString('hex') + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'), user.id);
db.prepare('DELETE FROM sessions WHERE user=?').run(user.id);
console.log('Temporary password:', pw);

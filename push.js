// Phone notifications through Firebase Cloud Messaging. Off unless FIREBASE_KEY holds the service-account key.
// Google only carries who did what ("Sara sent you a message"), never the text of a message.
import crypto from 'node:crypto';

// Reads the key even if copying on a phone lost the outer braces or broke its lines. Says what is wrong without repeating any of it.
export function readKey(text) {
  let t = text.trim(); if (!/[{":]/.test(t) && !t.includes('-----')) { const d = Buffer.from(t, 'base64').toString(); if (d.includes('private_key')) t = d; }
  if (/mobilesdk_app_id|project_info/.test(t)) throw new Error('ده ملف google-services. المطلوب ملف تاني من Firebase، من زرار Generate new private key');
  const email = /[\w.-]+@([\w-]+)\.iam\.gserviceaccount\.com/.exec(t), begin = t.search(/BEGIN (RSA )?PRIVATE KEY/), end = t.search(/END (RSA )?PRIVATE KEY/);
  if (begin < 0 && !email) throw new Error(t.length < 200 ? 'النص المحطوط قصير، ومش محتوى ملف المفتاح' : 'النص المحطوط مش محتوى ملف المفتاح');
  if (begin < 0 || end < begin || !email) throw new Error('المفتاح ناقص. لازم يتنسخ الملف كله من أول { لآخر }');
  const body = t.slice(begin, end).replace(/^BEGIN (RSA )?PRIVATE KEY/, '').replace(/\\+[nr]/g, '').replace(/[^A-Za-z0-9+/=]/g, ''), kind = /BEGIN RSA/.test(t) ? 'RSA PRIVATE KEY' : 'PRIVATE KEY';
  let secret; try { secret = crypto.createPrivateKey(`-----BEGIN ${kind}-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END ${kind}-----\n`); } catch { throw new Error('المفتاح اتنسخ بس فيه حروف ناقصة أو متغيرة. انسخه تاني من الملف'); }
  return { client_email: email[0], project_id: /"project_id"\s*:\s*"([\w-]+)"/.exec(t)?.[1] ?? email[1], secret };
}

export function openPush({ key, api }) {
  const k = readKey(key), { secret } = k, b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const tokenUrl = api ? api + '/token' : 'https://oauth2.googleapis.com/token', sendUrl = `${api || 'https://fcm.googleapis.com'}/v1/projects/${k.project_id}/messages:send`;
  let access, until = 0;
  const pass = () => {
    if (access && Date.now() < until) return access;
    const now = Math.floor(Date.now() / 1000), head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
    until = Date.now() + 3000000;
    access = fetch(tokenUrl, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + crypto.sign('sha256', Buffer.from(head), secret).toString('base64url') }) })
      .then(async (r) => { if (!r.ok) throw new Error(`push sign-in ${r.status}: ${(await r.text()).slice(0, 200)}`); return (await r.json()).access_token; });
    access.catch(() => { until = 0; });
    return access;
  };
  /** Sends to one phone. Returns false when that phone no longer has the app. */
  const send = async (token, data, seconds) => {
    const res = await fetch(sendUrl, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + await pass(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token, data, android: { priority: 'HIGH', ttl: seconds + 's' } } }) });
    if (res.ok) return true;
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED|registration token/i.test(text)) return false;
    if (res.status === 401) until = 0;
    throw new Error(`push ${res.status}: ${text.slice(0, 200)}`);
  };
  send.check = pass; // asks Google whether it accepts the key
  return send;
}

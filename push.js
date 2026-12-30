// Phone notifications through Firebase Cloud Messaging. Off unless FIREBASE_KEY holds the service-account key.
// Google only carries who did what ("Sara sent you a message"), never the text of a message.
import crypto from 'node:crypto';

export function openPush({ key, api }) {
  let k = key.trim(); if (!k.startsWith('{')) k = Buffer.from(k, 'base64').toString();
  k = JSON.parse(k);
  if (!k.client_email || !k.private_key || !k.project_id) throw new Error('not a service-account key');
  const secret = crypto.createPrivateKey(k.private_key.replace(/\\n/g, '\n')), b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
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
  return async function send(token, data, seconds) {
    const res = await fetch(sendUrl, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + await pass(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token, data, android: { priority: 'HIGH', ttl: seconds + 's' } } }) });
    if (res.ok) return true;
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED|registration token/i.test(text)) return false;
    if (res.status === 401) until = 0;
    throw new Error(`push ${res.status}: ${text.slice(0, 200)}`);
  };
}

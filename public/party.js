// Group calls. Every phone connects straight to every other one, so a call is kept to six people.
// Whoever joins later sends the offer to those already inside, so two phones never offer to each other at once.
export function createParty({ call, media, esc, icon, toast, busy, ring, stopRing }) {
  let p = null, asked = null, servers;
  const face = (u) => `<span class="av big">${u.avatar ? `<img src="${esc(media(u.avatar))}" alt="">` : esc([...u.name][0])}</span>`;
  const $ = (s) => p?.box.querySelector(s);
  const dialog = (html, act) => {
    const box = document.createElement('dialog'); box.className = 'call'; box.innerHTML = html; box.addEventListener('cancel', (e) => e.preventDefault());
    box.addEventListener('click', (e) => { const k = e.target.closest('[data-c]')?.dataset.c; if (k) act[k](); }); document.body.append(box); box.showModal(); return box;
  };

  // ---- somebody started a call in my group ----
  function closeAsk(say) { if (!asked) return; stopRing(); clearTimeout(asked.timer); asked.box.close(); asked.box.remove(); asked = null; if (say) toast(say); }
  function ask(m) {
    if (asked?.id === m.id || p?.room === m.room) return;
    if (p || asked || busy()) return toast(`مكالمة شغالة في جروب ${m.name}`);
    const yes = (video) => { closeAsk(); join(m.room, m.name, video); };
    asked = { id: m.id, box: dialog(`<div class="callwho">${face(m.from)}<h2>${esc(m.name)}</h2><p role="status">${esc(m.from.name)} بدأ مكالمة جماعية</p></div>
      <div class="callbar"><button class="btn" data-c="voice">${icon('phone')}رد</button><button class="btn" data-c="video">${icon('video')}رد فيديو</button><button class="btn bad" data-c="no">رفض</button></div>`, { voice: () => yes(false), video: () => yes(true), no: () => closeAsk() }) };
    asked.timer = setTimeout(() => closeAsk('مكالمة جروب فاتتك'), 45000); ring([0, 0.5]);
  }

  // ---- inside the call ----
  function finish(say, tell = true) {
    if (!p) return; const old = p; p = null; clearInterval(old.beat); clearInterval(old.clock); if (tell && old.id) call('partyLeave', { room: old.room, sess: old.sess }).catch(() => {});
    for (const x of old.peers.values()) x.pc.close(); old.stream?.getTracks().forEach((t) => t.stop()); old.wake?.release?.().catch(() => {}); old.box.close(); old.box.remove(); if (say) toast(say);
  }
  const say = (t) => { const s = $('.partytop p'); if (s) s.textContent = t; };
  const toggle = (kind) => { let off = false; p.stream.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.enabled = !t.enabled; off = !t.enabled; }); return off; };
  const count = () => { const n = p.peers.size + 1; $('.tiles').dataset.n = n; if (n === 1) say('مستنيين حد ينضم…'); };
  async function join(room, name, video) {
    if (p || busy()) return; closeAsk();
    const mine = p = { room, name, video, sess: crypto.randomUUID(), peers: new Map(), later: [], facing: 'user', alone: Date.now() };
    p.box = dialog(`<div class="party"><div class="partytop"><h2>${esc(name)}</h2><p role="status">بيوصل…</p></div><div class="tiles" data-n="1"><div class="tile"><video class="near" autoplay playsinline muted ${video ? '' : 'hidden'}></video>${video ? '' : `<span class="av big">${icon('mic')}</span>`}<b>إنت</b></div></div>
      <div class="callbar"><button class="ico" data-c="mute" aria-pressed="false" aria-label="كتم الصوت">${icon('mic')}</button>${video ? `<button class="ico" data-c="cam" aria-pressed="false" aria-label="قفل الكاميرا">${icon('video')}</button><button class="ico" data-c="flip" aria-label="قلب الكاميرا">${icon('flip')}</button>` : ''}<button class="btn bad" data-c="end">${icon('phone')}خروج</button></div></div>`, {
      end: () => finish(), mute() { if (p.stream) $('[data-c=mute]').setAttribute('aria-pressed', toggle('audio')); }, cam() { if (p.stream) $('[data-c=cam]').setAttribute('aria-pressed', toggle('video')); }, flip });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('الجهاز ده مش بيدعم المكالمات. حدّث التطبيق أو افتح الرابط من Chrome'), { status: 1 });
      const [stream, list] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: 'user', width: { ideal: 480 }, frameRate: { ideal: 20 } } : false }), servers ??= call('ice').catch((e) => { servers = undefined; throw e; })]);
      if (p !== mine) return stream.getTracks().forEach((t) => t.stop());
      p.stream = stream; p.list = list; if (video) $('.near').srcObject = stream;
      const r = await call('partyJoin', { room, sess: p.sess, video }); if (p !== mine) return void call('partyLeave', { room, sess: mine.sess }).catch(() => {});
      p.id = r.id; count(); for (const u of r.people) offer(u); for (const m of p.later.splice(0)) await receive(m);
      const at = Date.now(); mine.clock = setInterval(() => { if (!p.peers.size) { if (Date.now() - p.alone > 300000) finish('محدش انضم للمكالمة'); return; } p.alone = Date.now(); const s = Math.floor((Date.now() - at) / 1000); say(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); }, 1000);
      mine.beat = setInterval(ping, 12000); navigator.wakeLock?.request('screen').then((w) => { if (p === mine) p.wake = w; else w.release(); }).catch(() => {});
    } catch (e) { if (p === mine) finish(e?.name === 'NotAllowedError' ? 'اسمح بالمايك والكاميرا من إعدادات الجوال وجرّب تاني' : /NotFound|NotReadable/.test(e?.name) ? 'المايك أو الكاميرا مش متاحين' : e?.status ? e.message : 'المكالمة مش راضية توصل'); }
  }
  async function ping() {
    const mine = p; if (!mine?.id) return;
    try {
      let r; try { r = await call('partyPing', { room: mine.room, sess: mine.sess }); } catch (e) { if (e.status !== 404) return; r = await call('partyJoin', { room: mine.room, sess: mine.sess, video: mine.video, again: true }); }
      if (p !== mine) return; p.id = r.id; for (const [id, x] of [...p.peers]) if (!r.people.some((u) => u.id === id && u.sess === x.sess) && Date.now() - x.at > 40000) drop(id);
    } catch (e) { if (p === mine && [403, 404].includes(e.status)) finish(e.message, false); }
  }
  async function flip() {
    const mine = p, old = p.stream?.getVideoTracks()[0]; if (!old || p.flipping) return; p.flipping = true; const facing = p.facing === 'user' ? 'environment' : 'user'; old.stop();
    const get = (f) => navigator.mediaDevices.getUserMedia({ video: { facingMode: f, width: { ideal: 480 } } });
    try { const track = (await get(facing).catch(() => get(mine.facing))).getVideoTracks()[0]; if (p !== mine) return track.stop(); track.enabled = old.enabled; p.stream.removeTrack(old); p.stream.addTrack(track); for (const x of p.peers.values()) x.pc.getSenders().find((s) => s.track === old)?.replaceTrack(track); $('.near').srcObject = p.stream; p.facing = track.getSettings().facingMode || facing; $('.near').classList.toggle('back', p.facing === 'environment'); } catch { toast('الكاميرا التانية مش متاحة'); } finally { mine.flipping = false; }
  }
  const send = (x, t, extra) => { x.line = x.line.then(() => call('partySignal', { room: p.room, sess: p.sess, user: x.user.id, to: x.sess, t, ...extra })).catch(() => {}); return x.line; };
  function drop(id) { const x = p.peers.get(id); if (!x) return; clearTimeout(x.lost); x.pc.onconnectionstatechange = null; x.pc.close(); x.tile.remove(); p.peers.delete(id); p.alone = Date.now(); count(); }
  function peer(user, sess, tries = 0) {
    drop(user.id); const mine = p, tile = document.createElement('div'); tile.className = 'tile'; tile.innerHTML = `<video autoplay playsinline hidden></video>${face(user)}<b>${esc(user.name)}</b><i>بيوصل…</i>`; $('.tiles').append(tile);
    const pc = new RTCPeerConnection({ iceServers: p.list }), x = { user, sess, pc, tile, tries, early: [], line: Promise.resolve(), at: Date.now() }, v = tile.querySelector('video'), note = (t) => { tile.querySelector('i').textContent = t; };
    p.peers.set(user.id, x); count(); v.srcObject = new MediaStream(); p.stream.getTracks().forEach((t) => pc.addTrack(t, p.stream));
    pc.onicecandidate = (e) => { if (p === mine && e.candidate) send(x, 'ice', { candidate: JSON.stringify(e.candidate) }); };
    pc.ontrack = ({ track }) => { v.srcObject.addTrack(track); v.play().catch(() => {}); if (track.kind === 'video') { const show = () => { v.hidden = track.muted; }; show(); track.onmute = track.onunmute = show; } };
    pc.onconnectionstatechange = () => {
      if (p !== mine || p.peers.get(user.id) !== x) return; const s = pc.connectionState; clearTimeout(x.lost);
      if (s === 'connected') { note(''); x.at = Date.now(); } if (s === 'disconnected') { note('ضعيف…'); x.lost = setTimeout(() => again(x), 8000); } if (s === 'failed') again(x);
    };
    const again = (y) => { if (p !== mine || p.peers.get(user.id) !== y) return; if (y.offered && y.tries < 3) offer({ ...user, sess: y.sess }, y.tries + 1); else note('مش واصل'); };
    return x;
  }
  async function offer(user, tries = 0) {
    const x = peer(user, user.sess, tries); x.offered = true;
    try { if (!p.stream.getVideoTracks().length) x.pc.addTransceiver('video', { direction: 'recvonly' }); await x.pc.setLocalDescription(await x.pc.createOffer()); await send(x, 'offer', { sdp: x.pc.localDescription.sdp }); } catch { /* the call ended meanwhile */ }
  }
  const flush = async (x) => { for (const c of x.early.splice(0)) await x.pc.addIceCandidate(JSON.parse(c)).catch(() => {}); };

  async function receive(m) {
    if (m.t === 'party') return ask(m);
    if (m.t === 'partyOver') { if (asked?.id === m.id) closeAsk('مكالمة جروب فاتتك'); return; }
    if (m.t === 'partyMine') { if (asked?.id === m.id && p?.sess !== m.sess) closeAsk(); if (p?.room === m.room && p.sess !== m.sess) finish('المكالمة اتفتحت على جهاز تاني', false); return; }
    if (!p || p.room !== m.room) return; if (!p.id) return void p.later.push(m);
    if (m.t === 'partyLeft') { if (p.peers.get(m.from.id)?.sess === m.sess) drop(m.from.id); return; }
    if (m.to !== p.sess) return;
    let x = p.peers.get(m.from.id);
    try {
      if (m.t === 'partyOffer') { x = peer(m.from, m.sess); await x.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await flush(x); await x.pc.setLocalDescription(await x.pc.createAnswer()); await send(x, 'answer', { sdp: x.pc.localDescription.sdp }); return; }
      if (!x || x.sess !== m.sess) return;
      if (m.t === 'partyAnswer' && x.pc.signalingState === 'have-local-offer') { await x.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await flush(x); }
      if (m.t === 'partyIce') { if (x.pc.remoteDescription) await x.pc.addIceCandidate(JSON.parse(m.candidate)).catch(() => {}); else x.early.push(m.candidate); }
    } catch { /* that phone left or tried again */ }
  }
  return { active: () => !!p || !!asked, stop() { closeAsk(); finish(); }, join, receive };
}

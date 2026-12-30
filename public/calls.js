// Voice and video calls between two friends. Sound and picture go straight between the two phones (WebRTC);
// the server only passes the short messages that set the call up.
export function createCalls({ call, media, esc, icon, toast, busy }) {
  let c = null, sending = Promise.resolve(), servers;
  const $ = (s) => c?.box.querySelector(s);
  // One at a time, so the other phone receives them in order.
  const send = (t, extra = {}) => { const { peer, id } = c; const p = sending.then(() => call('signal', { user: peer.id, id, t, ...extra })); sending = p.catch(() => {}); return p; };

  // ---- ringing ----
  let audio, beat;
  function ring(pattern) {
    stopRing();
    const beep = () => { if (document.hidden && window.NoorPhone) return; try { // the phone's own notification rings then
      audio ??= new AudioContext(); audio.resume();
      for (const at of pattern) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = 520; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.03); g.gain.linearRampToValueAtTime(0, t + 0.38); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.4); }
    } catch { /* the phone may block sound until the page is touched */ } if (pattern.length > 1) navigator.vibrate?.([400, 200, 400]); };
    beep(); beat = setInterval(beep, 2600);
  }
  function stopRing() { clearInterval(beat); navigator.vibrate?.(0); }

  // ---- screen ----
  function open(peer, video, id, incoming) {
    const box = document.createElement('dialog'); box.className = 'call';
    c = { peer, video, id, incoming, box, early: [], pc: null, stream: null, live: false, facing: 'user' };
    box.innerHTML = `<video class="far" autoplay playsinline hidden></video><video class="near" autoplay playsinline muted hidden></video>
      <div class="callwho"><span class="av big">${peer.avatar ? `<img src="${esc(media(peer.avatar))}" alt="">` : esc([...peer.name][0])}</span><h2>${esc(peer.name)}</h2><p role="status">${incoming ? (video ? 'مكالمة فيديو ليك' : 'مكالمة صوتية ليك') : 'بيرن…'}</p></div>
      <div class="callbar">${incoming ? `<button class="btn" data-c="accept">${icon(video ? 'video' : 'phone')}رد</button>` : ''}
      <button class="ico" data-c="mute" aria-pressed="false" aria-label="كتم الصوت" hidden>${icon('mic')}</button>
      ${video ? `<button class="ico" data-c="cam" aria-pressed="false" aria-label="قفل الكاميرا" hidden>${icon('video')}</button><button class="ico" data-c="flip" aria-label="قلب الكاميرا" hidden>${icon('flip')}</button>` : ''}
      <button class="btn bad" data-c="end">${icon('phone')}${incoming ? 'رفض' : 'إنهاء'}</button></div>`;
    box.addEventListener('cancel', (e) => e.preventDefault());
    box.addEventListener('click', (e) => { const k = e.target.closest('[data-c]')?.dataset.c; if (k) buttons[k](); });
    document.body.append(box); box.showModal();
    c.timer = setTimeout(() => { if (c?.id === id && !c.live) finish(incoming ? 'مكالمة فاتتك' : 'محدش رد', incoming ? null : 'missed'); }, incoming ? 50000 : 40000);
  }
  const status = (text) => { const p = $('.callwho p'); if (p) p.textContent = text; };
  function finish(message, tell = 'end') {
    if (!c) return;
    if (tell) send(tell).catch(() => {});
    stopRing(); clearTimeout(c.timer); clearInterval(c.clock); clearTimeout(c.lost);
    c.stream?.getTracks().forEach((t) => t.stop()); c.pc?.close(); c.wake?.release?.().catch(() => {});
    c.box.close(); c.box.remove(); c = null;
    if (message) toast(message);
  }
  const buttons = {
    end: () => finish(null, c.incoming && !c.pc ? 'reject' : c.live || c.incoming ? 'end' : 'missed'),
    async accept() {
      const mine = c; $('[data-c=accept]').remove(); stopRing(); status('بيوصل…');
      try {
        await connect(); if (c !== mine) return;
        await c.pc.setRemoteDescription({ type: 'offer', sdp: c.offer }); await flush();
        await c.pc.setLocalDescription(await c.pc.createAnswer());
        await send('answer', { sdp: c.pc.localDescription.sdp });
      } catch (e) { if (c === mine) finish(explain(e)); }
    },
    mute() { const off = toggle('audio'); $('[data-c=mute]').setAttribute('aria-pressed', off); },
    cam() { const off = toggle('video'); $('[data-c=cam]').setAttribute('aria-pressed', off); },
    async flip() {
      const mine = c, old = c.stream.getVideoTracks()[0]; if (!old || c.flipping) return; c.flipping = true;
      const facing = c.facing === 'user' ? 'environment' : 'user'; old.stop(); // phones open one camera at a time
      const get = (f) => navigator.mediaDevices.getUserMedia({ video: { facingMode: f } });
      try {
        const s = await get(facing).catch(() => get(mine.facing)), track = s.getVideoTracks()[0];
        if (c !== mine) return track.stop();
        track.enabled = old.enabled; await c.pc.getSenders().find((x) => x.track === old)?.replaceTrack(track);
        c.stream.removeTrack(old); c.stream.addTrack(track); $('.near').srcObject = c.stream; c.facing = track.getSettings().facingMode || facing;
        $('.near').classList.toggle('back', c.facing === 'environment');
      } catch { toast('الكاميرا التانية مش متاحة'); } finally { mine.flipping = false; }
    },
  };
  function toggle(kind) { let off = false; c.stream.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.enabled = !t.enabled; off = !t.enabled; }); return off; }
  function explain(e) {
    if (e?.name === 'NotAllowedError') return 'اسمح بالمايك والكاميرا من إعدادات الجوال وجرّب تاني';
    if (e?.name === 'NotFoundError' || e?.name === 'NotReadableError') return 'المايك أو الكاميرا مش متاحين';
    return e?.status ? e.message : 'المكالمة مش راضية توصل';
  }

  // ---- connection ----
  async function connect() {
    const mine = c;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('الجهاز ده مش بيدعم المكالمات. حدّث التطبيق أو افتح الرابط من Chrome'), { status: 1 });
    const [stream, list] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: mine.video ? { facingMode: 'user', width: { ideal: 640 } } : false }), servers ??= call('ice').catch((e) => { servers = undefined; throw e; })]);
    if (c !== mine) { stream.getTracks().forEach((t) => t.stop()); throw new Error('ended'); }
    c.stream = stream;
    const pc = c.pc = new RTCPeerConnection({ iceServers: list });
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.onicecandidate = (e) => { if (c === mine && e.candidate) send('ice', { candidate: JSON.stringify(e.candidate) }).catch(() => {}); };
    const far = $('.far'); far.srcObject = new MediaStream();
    pc.ontrack = (e) => { far.srcObject.addTrack(e.track); far.play().catch(() => {}); if (e.track.kind === 'video') { far.hidden = false; mine.box.classList.add('seeing'); } };
    pc.onconnectionstatechange = () => {
      if (c !== mine) return;
      if (pc.connectionState === 'connected') { clearTimeout(c.lost); if (!c.live) started(); else status(''); }
      if (pc.connectionState === 'disconnected') { status('الاتصال ضعيف…'); c.lost = setTimeout(() => c === mine && finish('الاتصال اتقطع'), 12000); }
      if (pc.connectionState === 'failed') finish(c.live ? 'الاتصال اتقطع' : 'الشبكة عندك أو عند صاحبك مانعة المكالمة. جرّبوا واي فاي تاني');
    };
    if (c.video) { const near = $('.near'); near.srcObject = stream; near.hidden = false; }
    c.box.querySelectorAll('.callbar [hidden]').forEach((b) => { b.hidden = false; });
  }
  function started() {
    c.live = true; stopRing(); clearTimeout(c.timer); const at = Date.now(), mine = c;
    const tick = () => { const s = Math.floor((Date.now() - at) / 1000); if (c.pc.connectionState === 'connected') status(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`); };
    tick(); c.clock = setInterval(tick, 1000);
    $('[data-c=end]').lastChild.textContent = 'إنهاء';
    navigator.wakeLock?.request('screen').then((w) => { if (c === mine) c.wake = w; else w.release(); }).catch(() => {});
  }
  async function flush() { for (const x of c.early.splice(0)) await c.pc.addIceCandidate(JSON.parse(x)).catch(() => {}); }

  return {
    ring, stopRing, active: () => !!c,
    stop: () => finish(null),
    async start(peer, video) {
      if (c || busy()) return;
      open(peer, video, crypto.randomUUID(), false); const mine = c;
      try {
        await connect(); await c.pc.setLocalDescription(await c.pc.createOffer());
        await send('offer', { video, sdp: c.pc.localDescription.sdp });
        if (c === mine) ring([0]);
      } catch (e) { if (c === mine) finish(explain(e), null); }
    },
    async receive(m) {
      if (m.t === 'offer') {
        if (c?.id === m.id) return; // the same call again, after a reconnect
        if (c || busy()) return void call('signal', { user: m.from.id, id: m.id, t: 'busy' }).catch(() => {});
        open(m.from, !!m.video, m.id, true); c.offer = m.sdp; return ring([0, 0.5]);
      }
      if (!c || c.id !== m.id) return;
      const mine = c;
      if (m.t === 'ice' && c.seen?.has(m.candidate)) return; (c.seen ??= new Set()).add(m.candidate);
      if (m.t === 'taken') { if (!c.pc) finish(null, null); return; } // answered on another device of mine
      if (m.from.id !== c.peer.id) return;
      if (m.t === 'answer' && c.pc && !c.incoming) { stopRing(); clearTimeout(c.timer); status('بيوصل…'); try { await c.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await flush(); } catch (e) { if (c === mine) finish(explain(e)); } }
      if (m.t === 'ice') { if (c.pc?.remoteDescription) c.pc.addIceCandidate(JSON.parse(m.candidate)).catch(() => {}); else c.early.push(m.candidate); }
      if (m.t === 'busy') finish('صاحبك في مكالمة تانية', null);
      if (m.t === 'reject') finish('صاحبك مش متاح دلوقتي', null);
      if (m.t === 'end' || m.t === 'missed') finish(c.live ? 'المكالمة خلصت' : 'مكالمة فاتتك', null);
    },
  };
}

// Video search through YouTube's official Data API. Off unless the admin gave an API key.
// The free allowance is about 100 searches a day for the whole app, so an answer is kept a day and shared by everyone.
const DAY = 86400000;
const plain = (s) => String(s).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The same words written differently (أ/ا, ة/ه, extra spaces) count as one search. */
export const sameWords = (q) => String(q).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

export function openVideos({ db, now = Date.now, api = 'https://www.googleapis.com/youtube/v3' }) {
  const ask = async (path, key) => {
    const r = await fetch(`${api}/${path}`, { headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    const why = JSON.stringify(j.error ?? ''), e = new Error(`youtube ${r.status}: ${String(j.error?.message ?? '').slice(0, 200)}`);
    e.kind = /quota|rateLimit/i.test(why) ? 'full' : /accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(why) ? 'off' : /API key not valid|API_KEY_INVALID/i.test(why) ? 'key' : /blocked|restrict/i.test(why) ? 'blocked' : 'down'; throw e;
  };
  return {
    check: (key) => ask('videoCategories?part=snippet&regionCode=EG', key),
    async search(text, key) {
      const q = sameWords(text), kept = db.get('SELECT at, data FROM videos WHERE q=?', q); if (kept && kept.at > now() - DAY) return JSON.parse(kept.data);
      try {
        const p = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict', relevanceLanguage: 'ar', maxResults: '20', q: text });
        const list = ((await ask('search?' + p, key)).items ?? []).filter((i) => /^[\w-]{11}$/.test(i.id?.videoId ?? '')).map((i) => ({ id: i.id.videoId, title: plain(i.snippet.title), channel: plain(i.snippet.channelTitle), at: Date.parse(i.snippet.publishedAt) || 0 }));
        db.run('DELETE FROM videos WHERE at<?', now() - 7 * DAY); db.run('INSERT OR REPLACE INTO videos(q,at,data) VALUES(?,?,?)', q, now(), JSON.stringify(list)); return list;
      } catch (e) { if (kept) return JSON.parse(kept.data); throw e; }
    },
  };
}

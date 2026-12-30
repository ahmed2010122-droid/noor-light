// A second address for Noor Light. Some networks in Egypt cannot reach the host the app runs on,
// so this small worker passes every request on to it. It keeps and logs nothing.
const HOME = 'https://noor-light-1.onrender.com';
export default {
  async fetch(request, env) {
    const url = new URL(request.url), headers = new Headers(request.headers);
    headers.set('x-noor-ip', request.headers.get('cf-connecting-ip') ?? ''); // for the limits on repeated tries
    try {
      return await fetch((env?.HOME ?? HOME) + url.pathname + url.search, {
        method: request.method, headers, redirect: 'manual',
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body, ...(request.body ? { duplex: 'half' } : {}),
      });
    } catch {
      return new Response('نور لايت مش بيرد دلوقتي. جرّب بعد دقيقة.', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  },
};

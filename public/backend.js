// Talks to the Noor Light server. The rest of the app never calls the network directly.
async function post(path, init) {
  let res;
  try { res = await fetch('api/' + path, { method: 'POST', ...init, headers: { 'X-Noor': '1', ...init.headers } }); }
  catch { throw new Error('مفيش اتصال بالإنترنت'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'حصل خطأ، جرّب تاني'), { status: res.status });
  return data;
}
const call = (name, args = {}) => post(name, { body: JSON.stringify(args), headers: { 'Content-Type': 'application/json' } });
let source;
export const backend = {
  demo: false,
  call,
  auth: call,
  upload: async (blob) => (await post('upload', { body: blob })).id,
  media: (id) => 'media/' + encodeURIComponent(id),
  listen(fn) { source?.close(); source = new EventSource('api/events'); source.onmessage = (e) => fn(e.data); },
  stop() { source?.close(); },
};

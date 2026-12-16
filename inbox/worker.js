/* inbox/worker.js: the private inbox for "Report a bug" (shared/ui/bug-report.js).
 *
 * Runs on Cloudflare Workers (free plan), not on the site: GitHub Pages can't
 * receive anything. Drephie said yes to this one outside service on 2026-12-15.
 * To change it: edit here, then paste the whole file into the Worker's
 * "Edit code" in the Cloudflare dashboard and press Deploy. The Worker needs
 * one binding: a KV namespace under the name REPORTS.
 * Live since 2026-12-16 as the Worker "bugs", with its KV namespace
 * "bug-reports" kept in the EU. Its Logs stay off in Settings -> Observability:
 * they would store the senders' internet addresses.
 *
 *   POST /        { text, details } from a page of ours: stored for KEEP_DAYS
 *   GET  /        { ids, cursor }, oldest first (?cursor=… for the next 1000)
 *   GET  /<id>    { id, text, details }
 *
 * Reading needs the key in ~/.config/open-music-tools/bug-inbox.key on
 * Drephie's Mac (inbox/pull.py sends it). Only the key's SHA-256 is here: it is
 * a random 256-bit key, so the hash gives nothing away.
 * Senders' internet addresses are never stored: they are only counted in the
 * Worker's memory, so that one sender can't flood the inbox.
 */
const KEY_SHA256 = '7ab3ed1606472bed3445be2465dae4774b617d1c93297a48662fccd4d5971c42';
const KEEP_DAYS = 90;
const MAX_TEXT = 4000, MAX_DETAILS = 16000, MAX_BODY = 80000;
const EVERY_MS = 10 * 60 * 1000, MAX_PER_SENDER = 6;
const OURS = /^(https:\/\/openmusictools\.org|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

const recent = new Map();   // sender -> times of their last reports
function tooMany(sender, now = Date.now()) {
  if (recent.size > 5000) recent.clear();
  const times = (recent.get(sender) || []).filter((t) => now - t < EVERY_MS);
  if (times.length < MAX_PER_SENDER) times.push(now); else return true;
  recent.set(sender, times);
  return false;
}
async function mayRead(request) {
  const key = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('') === KEY_SHA256;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const ours = OURS.test(origin);
    const reply = (status, data = {}) => new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(ours ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) },
    });

    if (request.method === 'POST') {
      if (!ours) return reply(403);
      const body = await request.text();
      if (body.length > MAX_BODY) return reply(413);
      let report;
      try { report = JSON.parse(body); } catch { return reply(400); }
      const text = String(report?.text ?? '').trim().slice(0, MAX_TEXT);
      const details = String(report?.details ?? '').slice(0, MAX_DETAILS);
      if (!text) return reply(400);
      if (tooMany(request.headers.get('CF-Connecting-IP') || '')) return reply(429);
      const id = new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomUUID().slice(0, 8);
      await env.REPORTS.put(id, JSON.stringify({ id, text, details }), { expirationTtl: KEEP_DAYS * 24 * 3600 });
      return reply(201, { id });
    }

    if (request.method === 'GET') {
      if (!(await mayRead(request))) return reply(401);
      const url = new URL(request.url), id = url.pathname.slice(1);
      if (id) {
        const found = await env.REPORTS.get(id);
        return found ? reply(200, JSON.parse(found)) : reply(404);
      }
      const list = await env.REPORTS.list({ cursor: url.searchParams.get('cursor') || undefined });
      return reply(200, { ids: list.keys.map((k) => k.name), cursor: list.list_complete ? null : list.cursor });
    }
    return reply(405);
  },
};

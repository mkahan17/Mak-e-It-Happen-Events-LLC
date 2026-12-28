// Twilio only holds a text up to 35 days ahead. Texts set earlier than that wait in the portal database (text_queue),
// and Mak's email script calls this once an hour to hand the ones that are now close enough to Twilio.
// The script's own secret is checked by the database (text_queue_due), so nobody else can use this.
import { API, CARD_URL, findService, twilio } from './send-sms.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
async function portalConfig(env, request) {
  const at = new URL('/portal/config.js', request.url), js = await (env.ASSETS ? await env.ASSETS.fetch(at) : await fetch(at)).text();
  const url = (js.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1], key = (js.match(/SUPABASE_ANON_KEY:\s*'([^']+)'/) || [])[1];
  if (!url || !key) throw new Error('Portal settings not found');
  return { url, key };
}
export async function onRequestPost({ request, env }) {
  const { secret } = await request.json().catch(() => ({}));
  if (!secret) return json({ ok: false, error: 'Not allowed' }, 403);
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) return json({ ok: false, error: 'Twilio is not connected' }, 503);
  const { url, key } = await portalConfig(env, request);
  const rpc = (fn, body) => fetch(url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_secret: secret, ...body }) });
  const sv = await findService(env); // before claiming anything, so a Twilio outage leaves the texts waiting for the next hour
  if (!sv.sid) return json({ ok: false, error: sv.error }, 502);
  const due = await rpc('text_queue_due', {});
  if (!due.ok) return json({ ok: false, error: 'Not allowed' }, 403);
  const rows = (await due.json()) || [], failed = []; let set = 0;
  for (const t of rows) {
    let r;
    if (Date.parse(t.send_at) < Date.now() + 16 * 60e3) r = { ok: false, data: {}, error: 'Its time had already passed' };
    else r = await twilio(env, `${API}${env.TWILIO_ACCOUNT_SID}/Messages.json`, { To: t.phone, Body: t.body, MessagingServiceSid: sv.sid, ScheduleType: 'fixed', ...(t.card ? { MediaUrl: CARD_URL } : {}),
      SendAt: new Date(t.send_at).toISOString().replace(/\.\d+Z$/, 'Z'), StatusCallback: 'https://makeithappenmoments.com/api/sms-status' }).catch(e => ({ ok: false, data: {}, error: e.message || 'Network error' }));
    const ok = r.ok && !!r.data.sid;
    await rpc('text_queue_done', { p_id: t.id, p_sid: ok ? r.data.sid : '', p_error: ok ? '' : r.error });
    if (ok) set++; else failed.push({ name: t.name, phone: t.phone, send_at: t.send_at, body: t.body, error: r.error });
  }
  return json({ ok: true, set, failed });
}

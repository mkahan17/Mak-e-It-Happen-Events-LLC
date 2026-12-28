// Cloudflare Pages Function: POST /api/send-sms
// Sends each person their own text through Twilio. Secrets live in Cloudflare Pages → Settings → Environment variables:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (e.g. +16823497441) or TWILIO_MESSAGING_SERVICE_SID
// Preset (scheduled) texts: { sendAt } holds the text at Twilio until that time, so nobody's phone has to be open.
// Other actions: { action: 'cancel' | 'status', sids }, { action: 'list' }, and GET ?check=1 (setup check). All need LIVE_KEY set.
// Optional: LIVE_KEY — if set, the browser must send it as the x-live-key header or ?key= param, or carry the
// mak_live cookie that /live/ sets once the code is entered (functions/live/_middleware.js).

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
});

async function liveFingerprint(key) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mak-live:' + key));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function cookieValue(request, name) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}

function normalizePhone(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d;
  d = d.replace(/\D/g, '');
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d.startsWith('1')) return '+' + d;
  return d ? '+' + d : '';
}

export const API = 'https://api.twilio.com/2010-04-01/Accounts/';
export const CARD_URL = 'https://makeithappenmoments.com/business-card.jpg'; // Mak's business card, for the thank-you text after an event
const MIN_AHEAD = 16 * 60e3, MAX_AHEAD = 35 * 864e5 - 60e3; // Twilio holds a text from 15 minutes up to 35 days ahead

async function unlocked(request, env) {
  if (!env.LIVE_KEY) return false;
  const key = request.headers.get('x-live-key') || new URL(request.url).searchParams.get('key');
  return key === env.LIVE_KEY || cookieValue(request, 'mak_live') === await liveFingerprint(env.LIVE_KEY);
}
export async function twilio(env, url, form) {
  const res = await fetch(url, {
    method: form ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`),
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
    },
    ...(form ? { body: new URLSearchParams(form).toString() } : {})
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data, error: res.ok ? '' : (data.message || `Twilio error ${res.status}`) };
}
// Presets need the messaging service (the one the approved campaign is on). Use the saved one, or find the one holding our number.
export async function findService(env) {
  if (env.TWILIO_MESSAGING_SERVICE_SID) return { sid: env.TWILIO_MESSAGING_SERVICE_SID };
  const list = await twilio(env, 'https://messaging.twilio.com/v1/Services?PageSize=20');
  if (!list.ok) return { error: list.error };
  for (const sv of (list.data.services || []).slice(0, 8)) {
    const nums = await twilio(env, `https://messaging.twilio.com/v1/Services/${sv.sid}/PhoneNumbers?PageSize=50`);
    if (nums.ok && (nums.data.phone_numbers || []).some(n => n.phone_number === normalizePhone(env.TWILIO_FROM))) return { sid: sv.sid };
  }
  return { error: 'Your texting number is not in a Twilio messaging service yet. In Twilio: Messaging, Services, your service, Sender Pool, Add Senders.' };
}
async function each(items, fn, width = 5) { // a few at a time
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => { while (i < items.length) { const n = i++; out[n] = await fn(items[n]); } }));
  return out;
}

export async function onRequestPost({ request, env }) {
  let payload;
  try { payload = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }

  if (env.LIVE_KEY && !await unlocked(request, env)) return json({ ok: false, error: 'Access code required' }, 401);

  const accountSid = env.TWILIO_ACCOUNT_SID;
  const authToken = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM;
  let messagingServiceSid = env.TWILIO_MESSAGING_SERVICE_SID;
  if (!accountSid || !authToken || (!from && !messagingServiceSid)) {
    return json({ ok: false, error: 'Twilio is not configured yet. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM in Cloudflare.' }, 500);
  }

  if ((payload.action || payload.sendAt) && !env.LIVE_KEY) return json({ ok: false, error: 'Add LIVE_KEY in Cloudflare before presetting texts.' }, 403);
  const base = `${API}${accountSid}/Messages`;
  if (payload.action === 'cancel' || payload.action === 'status') {
    const sids = (Array.isArray(payload.sids) ? payload.sids : []).filter(x => /^(SM|MM)[0-9a-f]{32}$/i.test(x)).slice(0, 40);
    const results = await each(sids, async sid => {
      const r = await twilio(env, `${base}/${sid}.json`, payload.action === 'cancel' ? { Status: 'canceled' } : null);
      return { sid, ok: r.ok, status: r.data.status, error: r.ok ? (r.data.error_message || '') : r.error };
    });
    return json({ ok: results.every(r => r.ok), results });
  }
  if (payload.action === 'list') { // everything still waiting to go out
    const waiting = []; let url = `${base}.json?PageSize=500`;
    for (let n = 0; url && n < 4; n++) {
      const r = await twilio(env, url);
      if (!r.ok) return json({ ok: false, error: r.error }, 502);
      for (const m of r.data.messages || []) if (m.status === 'scheduled') waiting.push({ sid: m.sid, to: m.to, body: m.body });
      url = r.data.next_page_uri ? 'https://api.twilio.com' + r.data.next_page_uri : '';
    }
    return json({ ok: true, waiting });
  }
  if (payload.action) return json({ ok: false, error: 'Unknown action' }, 400);

  let sendAt = '';
  if (payload.sendAt) {
    const t = Date.parse(payload.sendAt), ahead = t - Date.now();
    if (!(ahead >= MIN_AHEAD && ahead <= MAX_AHEAD)) return json({ ok: false, error: 'A text can be preset from 16 minutes up to 35 days ahead.' }, 400);
    const sv = await findService(env);
    if (!sv.sid) return json({ ok: false, error: sv.error }, 502);
    messagingServiceSid = sv.sid; sendAt = new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
  }

  const body = String(payload.body || '').trim();
  const to = Array.isArray(payload.to) ? payload.to : [];
  if (!body) return json({ ok: false, error: 'Message body is empty' }, 400);
  if (body.length > 1600) return json({ ok: false, error: 'That text is over 1,600 characters.' }, 400);
  if (!to.length || to.length > 40) return json({ ok: false, error: 'Pick 1 to 40 people' }, 400);

  // A schedule PDF to go with the text: only a private, signed link from the portal's own storage.
  let media = payload.card ? CARD_URL : '';
  if (payload.mediaUrl) {
    let u; try { u = new URL(payload.mediaUrl); } catch {}
    if (!u || u.protocol !== 'https:' || u.hostname !== 'eiyqqnrpntcsengursdn.supabase.co' || !u.pathname.startsWith('/storage/v1/object/sign/portal-files/mak-texts/')) return json({ ok: false, error: 'That attachment is not from the portal.' }, 400);
    if (!await unlocked(request, env)) return json({ ok: false, error: 'Access code required' }, 401);
    media = u.href;
  }

  const results = [];
  for (const person of to) {
    const phone = normalizePhone(person && (person.phone || person));
    if (!phone) { results.push({ name: person && person.name, phone: '', ok: false, error: 'Missing phone' }); continue; }
    const params = new URLSearchParams({ To: phone, Body: body });
    if (messagingServiceSid) params.set('MessagingServiceSid', messagingServiceSid);
    else params.set('From', from);
    if (media) params.set('MediaUrl', media);
    params.set('StatusCallback', 'https://makeithappenmoments.com/api/sms-status'); // tells us when it goes out (functions/api/sms-status.js)
    if (sendAt) { params.set('ScheduleType', 'fixed'); params.set('SendAt', sendAt); }

    try {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + btoa(`${accountSid}:${authToken}`),
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params.toString()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) results.push({ name: person && person.name, phone, ok: true, sid: data.sid, status: data.status });
      else results.push({ name: person && person.name, phone, ok: false, error: data.message || `Twilio error ${res.status}`, code: data.code });
    } catch (e) {
      results.push({ name: person && person.name, phone, ok: false, error: e.message || 'Network error' });
    }
  }

  const okCount = results.filter(r => r.ok).length;
  return json({ ok: okCount > 0, sent: okCount, failed: results.length - okCount, results });
}

export async function onRequestGet({ request, env }) {
  if (!new URL(request.url).searchParams.has('check')) return json({ ok: true, service: 'MAK(e) It Happen live run of show texting' });
  if (!await unlocked(request, env)) return json({ ok: false, error: 'Access code required' }, 401);
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) return json({ ok: false, error: 'Twilio is not connected in Cloudflare yet.' });
  const sv = await findService(env);
  if (!sv.sid) return json({ ok: false, error: sv.error });
  const [nums, camp] = await Promise.all([
    twilio(env, `https://messaging.twilio.com/v1/Services/${sv.sid}/PhoneNumbers?PageSize=50`),
    twilio(env, `https://messaging.twilio.com/v1/Services/${sv.sid}/Compliance/Usa2p?PageSize=20`)
  ]);
  const c = ((camp.data.compliance || [])[0]) || {};
  const numbers = (nums.data.phone_numbers || []).map(n => n.phone_number);
  const problems = [];
  if (!nums.ok || !numbers.length) problems.push('No phone number is in the messaging service yet, so texts would not go out as approved. In Twilio: Messaging, Services, Sender Pool, Add Senders.');
  if (camp.ok && c.campaign_status !== 'VERIFIED') problems.push('Campaign status is ' + (c.campaign_status || 'not found') + '.');
  if (!camp.ok) problems.push('Could not read the campaign: ' + camp.error);
  return json({ ok: !problems.length, numbers, campaign: c.campaign_status || '', links: c.has_embedded_links === true, problems });
}

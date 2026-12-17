// Cloudflare Pages Function: POST /api/send-sms
// Sends each person their own text through Twilio. Secrets live in Cloudflare Pages → Settings → Environment variables:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (e.g. +16823497441) or TWILIO_MESSAGING_SERVICE_SID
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

export async function onRequestPost({ request, env }) {
  let payload;
  try { payload = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }

  if (env.LIVE_KEY) {
    const key = request.headers.get('x-live-key') || new URL(request.url).searchParams.get('key');
    const okCookie = cookieValue(request, 'mak_live') === await liveFingerprint(env.LIVE_KEY);
    if (key !== env.LIVE_KEY && !okCookie) return json({ ok: false, error: 'Access code required' }, 401);
  }

  const accountSid = env.TWILIO_ACCOUNT_SID;
  const authToken = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM;
  const messagingServiceSid = env.TWILIO_MESSAGING_SERVICE_SID;
  if (!accountSid || !authToken || (!from && !messagingServiceSid)) {
    return json({ ok: false, error: 'Twilio is not configured yet. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM in Cloudflare.' }, 500);
  }

  const body = String(payload.body || '').trim();
  const to = Array.isArray(payload.to) ? payload.to : [];
  if (!body) return json({ ok: false, error: 'Message body is empty' }, 400);
  if (!to.length) return json({ ok: false, error: 'No recipients' }, 400);

  const results = [];
  for (const person of to) {
    const phone = normalizePhone(person && (person.phone || person));
    if (!phone) { results.push({ name: person && person.name, phone: '', ok: false, error: 'Missing phone' }); continue; }
    const params = new URLSearchParams({ To: phone, Body: body });
    if (messagingServiceSid) params.set('MessagingServiceSid', messagingServiceSid);
    else params.set('From', from);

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

export async function onRequestGet() {
  return json({ ok: true, service: 'MAK(e) It Happen live run of show texting' });
}

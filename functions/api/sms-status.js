// Twilio calls this each time one of our texts changes (sent, delivered, failed). Mak's email script then
// sends her a copy of the text and whether it was delivered. Only requests signed by Twilio are accepted,
// and the database only updates texts it already knows about (see text_status in the portal database).
const URL_HERE = 'https://makeithappenmoments.com/api/sms-status'; // must match StatusCallback in send-sms.js
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export async function sign(token, url, fields) {
  const text = url + Object.keys(fields).sort().map(k => k + fields[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(token), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)))));
}
async function portalConfig(env, request) {
  const at = new URL('/portal/config.js', request.url), js = await (env.ASSETS ? await env.ASSETS.fetch(at) : await fetch(at)).text();
  const url = (js.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1], key = (js.match(/SUPABASE_ANON_KEY:\s*'([^']+)'/) || [])[1];
  if (!url || !key) throw new Error('Portal settings not found');
  return { url, key };
}
export async function onRequestPost({ request, env }) {
  if (!env.TWILIO_AUTH_TOKEN) return new Response('Not set up', { status: 503 });
  const fields = Object.fromEntries(new URLSearchParams(await request.text()));
  if (!same(await sign(env.TWILIO_AUTH_TOKEN, URL_HERE, fields), request.headers.get('X-Twilio-Signature') || '')) return new Response('Not allowed', { status: 403 });
  try {
    const { url, key } = await portalConfig(env, request);
    const r = await fetch(url + '/rest/v1/rpc/text_status', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_sid: fields.MessageSid || '', p_status: fields.MessageStatus || '', p_error: fields.ErrorCode || '' }) });
    if (!r.ok) return new Response('Try again', { status: 502 });
  } catch (e) { return new Response('Try again', { status: 502 }); }
  return new Response(null, { status: 204 });
}

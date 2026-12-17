// Client calendar subscription: https://makeithappenmoments.com/cal/<private id>.ics
// Calendar apps (Apple, Google, Outlook) re-download this link on their own schedule, so every
// change Mak makes in the portal (to-dos, payments, meetings, the big day) shows up on the
// client's calendar without them doing anything. Built fresh from the portal database each time.
// Reads the portal's public Supabase settings from /portal/config.js, then calls the token-only
// calendar_feed() database function (see "Calendar Subscription - Database Update.sql").

const PORTAL = 'https://makeithappenmoments.com/portal/';
const TZ = 'America/Chicago';
let cfgCache = null;

async function portalConfig(env, request) {
  if (cfgCache) return cfgCache;
  const res = env && env.ASSETS ? await env.ASSETS.fetch(new URL('/portal/config.js', request.url)) : await fetch(new URL('/portal/config.js', request.url));
  const js = await res.text();
  const url = (js.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1], key = (js.match(/SUPABASE_ANON_KEY:\s*'([^']+)'/) || [])[1];
  if (!url || !key) throw new Error('Portal settings not found');
  return (cfgCache = { url, key });
}

// ---------- small helpers (same rules as the portal) ----------
const icsEsc = t => String(t ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsFold = line => {
  const enc = new TextEncoder(), out = []; let cur = '', bytes = 0;
  for (const ch of line) { const n = enc.encode(ch).length; if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; } cur += ch; bytes += n; }
  out.push(cur); return out.join('\r\n ');
};
const icsDay = iso => String(iso).slice(0, 10).replace(/-/g, '');
const icsUtc = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const addDays = (iso, n) => { const d = new Date(String(iso).slice(0, 10) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const localToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const money = v => { const n = Number(v) || 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const isWedding = c => /wedding/i.test(((c && c.package) || '') + ' ' + ((c && c.event_type) || ''));
const isBookStep = m => /^you.re booked/i.test(String(m.title || '').trim());

// alarms: minutes before the start. All-day items start at midnight: 900 = 9 AM the day before, -540 = 9 AM that day.
export function buildFeed(d, now = new Date()) {
  const c = d.client || {}, today = localToday(), from = addDays(today, -60), ev = [];
  const names = [firstName(c.name), firstName(c.partner)].filter(Boolean).join(' & ') || 'My';
  let hasBigDay = false;
  (d.milestones || []).filter(m => m.due_date && !(isBookStep(m) && !m.done) && String(m.due_date).slice(0, 10) >= from).forEach(m => {
    const date = String(m.due_date).slice(0, 10), big = /day!$/i.test(String(m.title || '').trim());
    if (big) hasBigDay = true;
    ev.push({ uid: 'm-' + m.id, date, title: (m.done && !big ? '✓ ' : '') + (m.owner === 'client' || big ? '' : 'Mak: ') + m.title,
      desc: (m.detail || '') + '\n\nYour portal: ' + PORTAL, url: PORTAL,
      alarms: m.done || date < today ? [] : big ? [7 * 1440 + 900, 900] : /marriage license back/i.test(String(m.title || '')) ? [-540] : undefined });
  });
  (d.payments || []).filter(p => Number(p.amount) > 0 && p.due_date && String(p.due_date).slice(0, 10) >= from).forEach(p => ev.push({ uid: 'p-' + p.id, date: String(p.due_date).slice(0, 10),
    title: p.paid_on ? `✓ Paid: ${p.label} (${money(p.amount)})` : `Payment due to Mak: ${p.label} (${money(p.amount)})`,
    desc: p.paid_on ? 'Thank you! Your receipt is in your portal: ' + PORTAL + '#pay' : 'Tap Pay now in your portal: ' + PORTAL + '#pay', url: PORTAL + '#pay',
    alarms: p.paid_on || String(p.due_date).slice(0, 10) < today ? [] : [3 * 1440 + 900, -540] }));
  (d.vendors || []).filter(v => v.due && /^\d{4}-\d{2}-\d{2}/.test(v.due) && v.due.slice(0, 10) >= today).forEach(v => ev.push({ uid: 'vb-' + v.id, date: v.due.slice(0, 10),
    title: `Pay ${v.name || 'vendor'}’s balance${v.balance ? ' (' + v.balance + ')' : ''}`, alarms: [3 * 1440 + 900, -540] }));
  (d.meetings || []).filter(m => m.starts_at && String(m.starts_at).slice(0, 10) >= from).forEach(m => ev.push({ uid: 'mt-' + m.id, at: m.starts_at, mins: 45,
    title: m.title + ' (MAK(e) It Happen)', location: m.location || '', desc: m.notes || '', alarms: new Date(m.starts_at) < now ? [] : [60] }));
  if (c.event_date && !hasBigDay) ev.push({ uid: 'big-' + String(c.event_date).slice(0, 10), date: String(c.event_date).slice(0, 10), title: isWedding(c) ? 'Your wedding day!' : 'Your big day!',
    location: c.venue || '', desc: 'Your portal: ' + PORTAL, alarms: String(c.event_date).slice(0, 10) < today ? [] : [7 * 1440 + 900, 900] });

  const stamp = icsUtc(now);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MAK(e) It Happen Moments//Client Portal//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc(`${names} · MAK(e) It Happen`), 'X-WR-TIMEZONE:' + TZ, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  ev.forEach(e => {
    lines.push('BEGIN:VEVENT', 'UID:' + e.uid + '@makeithappenmoments.com', 'DTSTAMP:' + stamp);
    if (e.at) lines.push('DTSTART:' + icsUtc(e.at), 'DTEND:' + icsUtc(new Date(new Date(e.at).getTime() + (e.mins || 60) * 6e4)));
    else lines.push('DTSTART;VALUE=DATE:' + icsDay(e.date), 'DTEND;VALUE=DATE:' + icsDay(addDays(e.date, 1)));
    lines.push('SUMMARY:' + icsEsc(e.title));
    if (e.desc) lines.push('DESCRIPTION:' + icsEsc(e.desc));
    if (e.location) lines.push('LOCATION:' + icsEsc(e.location));
    if (e.url) lines.push('URL:' + e.url);
    (e.alarms || (e.at ? [60] : [900, -540])).forEach(m => lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.title), 'TRIGGER:' + (m < 0 ? 'PT' + (-m) + 'M' : '-PT' + m + 'M'), 'END:VALARM'));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return { ics: lines.map(icsFold).join('\r\n') + '\r\n', count: ev.length, name: names };
}

export async function onRequestGet({ params, env, request }) {
  const token = String(params.token || '').replace(/\.ics$/i, '').toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(token)) return new Response('Calendar not found', { status: 404 });
  try {
    const { url, key } = await portalConfig(env, request);
    const r = await fetch(url + '/rest/v1/rpc/calendar_feed', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: token }) });
    if (!r.ok) return new Response('Calendar is updating, try again soon', { status: 503, headers: { 'Retry-After': '600' } });
    const data = await r.json();
    if (!data || !data.client) return new Response('Calendar not found', { status: 404 });
    const { ics } = buildFeed(data);
    return new Response(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="MAKe-It-Happen-calendar.ics"', 'Cache-Control': 'private, max-age=300', 'X-Robots-Tag': 'noindex' } });
  } catch (e) {
    return new Response('Calendar is updating, try again soon', { status: 503, headers: { 'Retry-After': '600' } });
  }
}

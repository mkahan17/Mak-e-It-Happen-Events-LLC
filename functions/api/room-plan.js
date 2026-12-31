// POST /api/room-plan — approved Room & Seating Planner plan → client portal review item.
// Accepts JSON: { clientId?, clientName?, eventName?, date?, venue?, title?, summary?, image (data URL PNG/JPG), plan? }
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  }
});

const SB_URL = 'https://eiyqqnrpntcsengursdn.supabase.co';
const BUCKET = 'portal-files';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

export async function onRequestOptions() { return json({ ok: true }); }

export async function onRequestPost({ request, env }) {
  let b;
  try {
    const ct = request.headers.get('content-type') || '';
    if (ct.includes('application/json')) b = await request.json();
    else {
      const form = await request.formData().catch(() => null);
      if (!form) return json({ ok: false, error: 'Invalid form' }, 400);
      const payload = form.get('payload');
      b = payload ? JSON.parse(payload) : Object.fromEntries(form.entries());
    }
  } catch { return json({ ok: false, error: 'Invalid request' }, 400); }
  // The portal's secret key lives only in Cloudflare (Pages > Settings > Variables and secrets). Never put it in this file.
  const key = env && env.SUPABASE_SECRET_KEY;
  if (!key) return json({ ok: false, error: 'SUPABASE_SECRET_KEY is not set in Cloudflare' }, 503);
  const H = { apikey: key, Authorization: 'Bearer ' + key };

  try {
    // 1) Find the portal client
    const cr = await fetch(`${SB_URL}/rest/v1/clients?select=id,name,partner,event_date,venue`, { headers: H });
    if (!cr.ok) return json({ ok: false, error: 'Could not read portal clients' }, 502);
    const clients = await cr.json();
    let c = b.clientId ? clients.find(x => x.id === b.clientId) : null;
    if (!c) {
      const hay = norm([b.clientName, b.eventName].filter(Boolean).join(' '));
      const words = hay.split(' ').filter(w => w.length > 2);
      let best = null, score = 0;
      for (const x of clients) {
        const names = norm([x.name, x.partner].filter(Boolean).join(' ')).split(' ').filter(Boolean);
        const sc = names.reduce((a, w) => a + (hay.includes(w) ? 1 : 0), 0);
        if (sc > score) { score = sc; best = x; }
      }
      if (best && score >= 2) c = best;
    }
    if (!c) return json({ ok: false, error: 'No matching client found in the portal. Pick the client first.' }, 404);

    // 2) Store the snapshot in portal-files
    let imagePath = '';
    const img = String(b.image || '');
    const m = img.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
    if (!m) return json({ ok: false, error: 'Missing plan image' }, 400);
    const mime = m[1].toLowerCase() === 'jpg' ? 'image/jpeg' : 'image/' + m[1].toLowerCase();
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const bytes = Uint8Array.from(atob(m[2]), ch => ch.charCodeAt(0));
    imagePath = `${c.id}/room-plan-${Date.now()}.${ext}`;
    const up = await fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${imagePath}`, {
      method: 'POST', headers: Object.assign({ 'Content-Type': mime, 'x-upsert': 'true' }, H), body: bytes
    });
    if (!up.ok) { const t = await up.text().catch(() => ''); return json({ ok: false, error: 'Image upload failed: ' + t.slice(0, 200) }, 502); }

    // 3) Create a review item in the client's portal
    // One seating chart per room: sending the same room again updates it as a new version, and updates don't email the client.
    const room = String(b.room || '').slice(0, 120);
    const prev = await fetch(`${SB_URL}/rest/v1/reviews?select=id,version,body&client_id=eq.${encodeURIComponent(c.id)}&kind=eq.seating-plan&status=neq.draft&order=updated_at.desc&limit=20`, { headers: H });
    if (!prev.ok) return json({ ok: false, error: 'Could not check the portal for an earlier version' }, 502);
    const old = (await prev.json()).find(x => String((x.body && x.body.room) || '') === room);
    const version = old ? (Number(old.version) || 1) + 1 : 1;
    const event = String(b.eventName || [c.name, c.partner].filter(Boolean).join(' & ')).trim();
    const title = b.title || `Room & seating plan — ${event}`;
    const text = String(b.summary || '').trim() || 'Here is your room and seating plan. Look it over and tap Approve, or send me any changes.';
    // Every table and who's at it, so the client can move people around and leave notes (see TABLE LAYOUTS in portal.js)
    const nm = x => String((x && x.n !== undefined ? x.n : x) || '').slice(0, 120);
    const tables = (Array.isArray(b.tables) ? b.tables : []).slice(0, 100).map(t => ({ n: nm(t), sub: String(t.sub || '').slice(0, 120), seats: Number(t.seats) || 0, g: (Array.isArray(t.g) ? t.g : []).slice(0, 60).map(nm).filter(Boolean) }));
    const unseated = (Array.isArray(b.unseated) ? b.unseated : []).slice(0, 500).map(nm).filter(Boolean);
    const row = {
      id: crypto.randomUUID(),
      client_id: c.id,
      title,
      kind: 'seating-plan',
      body: Object.assign({ image_path: imagePath, text, event, date: b.date || c.event_date || '', venue: b.venue || c.venue || '', version }, room ? { room } : {}, tables.length ? { tables, unseated } : {}),
      link: '',
      status: 'pending',
      version,
      notified_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (old) { delete row.id; delete row.notified_at; delete row.created_at; delete row.client_id; }
    const ins = await fetch(`${SB_URL}/rest/v1/reviews${old ? '?id=eq.' + encodeURIComponent(old.id) : ''}`, {
      method: old ? 'PATCH' : 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=representation' }, H),
      body: JSON.stringify(row)
    });
    if (!ins.ok) { const t = await ins.text().catch(() => ''); return json({ ok: false, error: 'Portal review save failed: ' + t.slice(0, 200) }, 502); }
    return json({ ok: true, reviewId: old ? old.id : row.id, updated: !!old, clientId: c.id, clientName: [c.name, c.partner].filter(Boolean).join(' & '), imagePath, version });
  } catch (e) {
    return json({ ok: false, error: e.message || 'Server error' }, 500);
  }
}

export async function onRequestGet() { return json({ ok: true, service: 'MAK(e) It Happen room & seating plan → portal review' }); }

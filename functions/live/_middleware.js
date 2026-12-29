// Locks /live/ (the day-of texting app: client names, places and times) behind the LIVE_KEY access code.
// LIVE_KEY lives in Cloudflare Pages → Settings → Variables and Secrets (type: Secret).
// While LIVE_KEY isn't set, the page stays open so nothing breaks.
// Entering the code once sets a cookie (a fingerprint of the code, never the code itself) for a year,
// which /api/send-sms also accepts, so texting works without asking again.

const COOKIE = 'mak_live';

async function liveFingerprint(key) {
  const data = new TextEncoder().encode('mak-live:' + key);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function cookieValue(request, name) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : '';
}

function page(wrong) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>MAK(e) It Happen Moments — Live run of show</title>
<link rel="manifest" href="/texting-app.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" href="/favicon.png">
<meta name="apple-mobile-web-app-title" content="Mak Texts">
<meta name="theme-color" content="#202F2F">
<style>
body{margin:0;background:#FBF8F4;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;color:#55595E}
.top{background:#202F2F;color:#fff;padding:18px 24px}.wm{font-family:Georgia,serif;font-size:21px}.llc{font-size:9px;font-weight:700;letter-spacing:2.2px;color:#4FC8BF;margin-top:4px}
main{max-width:420px;margin:56px auto;padding:0 20px}h1{font-family:Georgia,serif;font-weight:400;font-size:30px;color:#22262A;margin:0 0 8px}h1 em{font-style:italic}
p{font-size:14px;line-height:1.5;margin:0 0 18px}label{display:block;font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase;color:#138A80;margin-bottom:6px}
input{width:100%;box-sizing:border-box;border:1px solid #E4DED6;border-radius:10px;padding:12px 14px;font-size:16px;background:#fff}
button{margin-top:14px;width:100%;background:#138A80;color:#fff;border:0;border-radius:10px;padding:13px;font-size:15px;font-weight:700;cursor:pointer}
.err{color:#9E3B26;font-size:13px;margin-top:10px}
</style></head><body><div class="top"><div class="wm">MAK(e) It Happen</div><div class="llc">MOMENTS, LLC</div></div>
<main><h1>Live run of <em>show.</em></h1><p>This page is for Mak only. Enter your access code once on this phone or computer.</p>
<form method="post"><label for="code">Access code</label><input id="code" name="code" type="password" autocomplete="current-password" autofocus required>
<button type="submit">Open</button>${wrong ? '<div class="err">That code didn\'t match. Try again.</div>' : ''}</form></main></body></html>`;
  return new Response(html, { status: wrong ? 401 : 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

export async function onRequest({ request, env, next }) {
  const key = env.LIVE_KEY;
  if (!key) return next();
  const want = await liveFingerprint(key);
  if (cookieValue(request, COOKIE) === want) {
    const res = await next();
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'no-store');
    out.headers.set('X-Robots-Tag', 'noindex');
    return out;
  }
  if (request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    const code = form ? String(form.get('code') || '').trim() : '';
    if (code && code === key) {
      const url = new URL(request.url);
      return new Response(null, {
        status: 303,
        headers: {
          Location: url.pathname,
          'Set-Cookie': `${COOKIE}=${want}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Strict`,
          'Cache-Control': 'no-store',
        },
      });
    }
    return page(true);
  }
  return page(false);
}

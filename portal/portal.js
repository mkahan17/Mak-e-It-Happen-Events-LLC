/* MAK(e) It Happen client portal: shared data layer and helpers, the client view (index.html)
   and Mak's admin view (admin.html). Runs on sample data until config.js has Supabase keys. */
(function () {
'use strict';

const CFG = window.PORTAL_CONFIG || {};
const LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
// The shareable example portal (makeithappenmoments.com/portal/?example): a pretend couple anyone can look
// through, with no login. It never touches the real database, and nothing in it can be changed.
const EXAMPLE = /(^|[?&])example(=|&|$)/.test(location.search.slice(1)) && !/admin\.html$/.test(location.pathname);
const EXAMPLE_MSG = 'This is an example portal, so nothing can be changed here. Your own portal saves everything you add.';
const BUCKET = 'portal-files';
const MAX_FILE = 20 * 1048576;

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5;
const localISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const todayISO = () => localISO(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00'); d.setDate(d.getDate() + n); return localISO(d); };
const daysUntil = iso => Math.round((new Date(iso + 'T12:00') - new Date(todayISO() + 'T12:00')) / DAY);
const fmtDate = (iso, o) => iso ? new Date(String(iso).slice(0, 10) + 'T12:00').toLocaleDateString('en-US', o || { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const fmtDateTime = v => v ? new Date(v).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const money = v => { const n = Number(v) || 0; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const isReviewStep = m => /share your experience|recap and feedback/i.test(m.title || '');
const reviewBtn = () => CFG.REVIEW_URL ? `<a class="btn sm primary" href="${esc(CFG.REVIEW_URL)}" target="_blank" rel="noopener" style="margin-top:8px">★ Leave a Google review</a>` : '';
const byDate = k => (a, b) => String(a[k] || '9999').localeCompare(String(b[k] || '9999')) || (a.sort || 0) - (b.sort || 0);
let toastT = 0;
function toast(msg) {
  if (EXAMPLE && /^Preview only/.test(String(msg))) msg = EXAMPLE_MSG;
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}
function copyText(text, ok) {
  const done = () => toast(ok || 'Copied');
  try { navigator.clipboard.writeText(text).then(done, () => fallback()); } catch (e) { fallback(); }
  function fallback() { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copy blocked. Select the text and copy it.'); } ta.remove(); }
}
function modal(html) {
  closeModal();
  const bg = document.createElement('div');
  bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(bg); document.body.style.overflow = 'hidden';
  bg.querySelectorAll('img[data-path]').forEach(async img => { try { img.src = await DB.pathUrl(img.dataset.path); } catch (e) {} });
  const f = bg.querySelector('[data-close], button, input, textarea'); if (f) f.focus();
  return bg.querySelector('.modal');
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); document.body.style.overflow = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
// "Needs your attention": a hand-drawn arrow pointing down into the card, and little emphasis lines at two corners.
const ATTN_ARROW = '<svg class="attn-arrow" viewBox="0 0 64 44" aria-hidden="true"><path class="a1" d="M4 8C22 1 44 4 52 30"/><path class="a2" d="M43 25.5l9.3 7.5 4.2-11.2"/></svg>';
const ATTN_BURST = '<svg class="attn-burst tr" viewBox="0 0 28 28" aria-hidden="true"><path d="M13 9V2M18.5 11.5l5-5M20 17h7"/></svg><svg class="attn-burst bl" viewBox="0 0 28 28" aria-hidden="true"><path d="M15 19v7M9.5 16.5l-5 5M8 11H1"/></svg>';
const calCTA = () => `<button class="cal-cta" data-cal><span class="cc-ico">${ICONS.cal}</span><span class="cc-txt"><b>Add everything to my calendar</b><span>To-dos, payments, meetings and your big day, with reminders</span></span><span class="cc-go" aria-hidden="true">›</span></button>`;
const footHTML = () => `<footer class="pfoot"><span class="pf-orn" aria-hidden="true">✦</span><p class="pf-tag">Be a guest at<br>your <em>own event.</em></p>${brandHTML('MOMENTS, LLC')}<p class="pf-meta">Dallas–Fort Worth<br><a href="mailto:${esc(CFG.EMAIL)}">${esc(CFG.EMAIL)}</a><br><a href="sms:${esc(String(CFG.PHONE || '').replace(/\D/g, ''))}">${esc(CFG.PHONE)}</a></p></footer>`;
const brandHTML = sub => `<a class="brand" href="${esc(CFG.SITE_URL || '../')}"><span class="m">M</span><span><b>MAK<span>(e)</span> It Happen</b><small>${esc(sub)}</small></span></a>`;

/* ---------- package plans (timeline + payment schedule) ---------- */
// Each step: [when, title, owner, detail]. when = days from the event (negative = before), or 'b+N' = N days after booking.
const COMMON_END = [[0, 'Event day!', 'mak', 'Enjoy every moment. I run the day.'], [1, 'Share your experience', 'client', 'If you loved it, a quick review means the world.']];
// The run-up to a wedding: what the couple handles, with dates worked out from the wedding date (Texas rules).
const dayName = (ev, n) => fmtDate(addDays(ev, n), { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
const WEDDING_STEPS = [
  [-60, 'Get your marriage license', 'client', ev => `Any Texas county clerk can issue it, and it works anywhere in Texas. You both go in person with your photo IDs (many counties let you fill out the application online first). It’s good for 90 days and there’s a 72-hour wait, so get it ${ev ? `between ${dayName(ev, -89)} and ${dayName(ev, -4)}` : 'within 90 days of your wedding and at least 72 hours before'}. Taking the Twogether in Texas premarital course skips the wait and lowers the fee. Texas law doesn’t require witnesses, but ask your officiant whether your license has lines for them, and have two adults (18+) ready to sign just in case. Keep it with you at the rehearsal (Mak doesn’t collect anything that day) and bring it on the wedding day: hand it to Mak with your rings, vows and tip envelopes when you see her. Your officiant signs it right after the ceremony and mails it back to the county clerk within 30 days.`],
  [-21, 'Plan your vendor balances and tips', 'client', 'On your Team tab, add what you still owe each vendor and when it’s due. Put tips and any cash payments in labeled envelopes and bring them with you on the wedding day. Hand them to Mak on the wedding day and she hands them out at the right time, so you don’t have to think about it.'],
  [-10, 'Make sure everyone’s outfits are ready', 'client', 'Suits and tuxes picked up, dresses altered and steamed, shoes broken in. Your Team tab shows who’s fitted and who isn’t.'],
  [-7, 'Pack your wedding-day bag', 'client', 'Marriage license, both rings, vows, photo IDs, tip envelopes, anything for your getting-ready suite and phone chargers. Bring it all with you on the wedding day (not to the rehearsal), and hand Mak the license, rings, vows and tip envelopes when you see her that day. She hands them out at the right time.'],
  [-1, 'Tomorrow: bring your license, rings, vows and tip envelopes', 'client', 'Keep them with you tonight (Mak doesn’t collect anything at the rehearsal). Tomorrow, bring your marriage license, both rings, your vows and the tip envelopes with you, and hand them to Mak when you see her.'],
  [-4, 'Confirm rehearsal plans with your wedding party', 'client', 'Send everyone the rehearsal time and place (and dinner plans, if you’re having one). Everyone walking in the ceremony should be there.'],
  [-2, 'Get your decor packed and labeled', 'client', 'Box it up by area (ceremony, tables, welcome table, cake table) with a list of what goes where, ready for setup.'],
  // 3 days after the wedding (Mak, Dec 17, 2026): their reminder email goes out that morning, and their calendar goes off then too.
  [3, 'Mail your marriage license back to the county clerk', 'client', ev => `Your signed marriage license has to be back at the county clerk’s office that issued it within 30 days of your wedding${ev ? ` (by ${dayName(ev, 30)})` : ''}. If your officiant is mailing it, check with them that it went out. If it’s with you, mail it or drop it off at that county clerk’s office this week. Once it’s recorded, order certified copies from that county clerk. You’ll need one to change your name.`],
];
const WEDDING_TITLES = WEDDING_STEPS.map(x => x[1]).concat('Tell Mak about your special moments');
// The license reminder goes off only on the morning it's due (9 AM, 3 days after the wedding), when their reminder email goes out. No day-before alert.
const sameDayAlarm = m => /marriage license back/i.test(String((m && m.title) || ''));
// Mak's own wedding-week checklist. It goes only on Mak's calendar (admin "Add to my calendar"), never on the couple's timeline.
const MAK_WEEK = [
  [-45, 'Check: do they have their marriage license plan?', 'Remind them of their license window. Ask whether their officiant wants witnesses, and who returns the license.'],
  [-10, 'Check: marriage license in hand', 'Confirm they picked it up and the date it was issued (good for 90 days, 72-hour wait). Line up two witnesses (18+) just in case.'],
  [-7, 'Wedding week kickoff', 'Send the final timeline to every vendor and the venue, confirm arrival times, print the run of show, the family photo list and the wedding party list with phone numbers from their portal.'],
  [-3, 'Pack your coordinator kit', 'Emergency kit, steamer, sewing kit, stain stick, safety pins, tape, scissors, zip ties, lighter, chargers, printed timelines, and the couple’s drink orders and snacks from their portal (check allergies).'],
  [-1, 'Rehearsal: remind them to bring the essentials tomorrow', 'Don’t collect anything tonight. Remind them to bring the marriage license, both rings, vows and vendor tip envelopes on the wedding day. Get the officiant’s notes and confirm who’s holding the rings.'],
  [0, 'Wedding day: collect the essentials when you arrive', 'Get the marriage license, both rings, vows and tip envelopes from them (or their point person) as soon as you arrive. Bring timelines, your coordinator kit and their coffee orders.'],
  [1, 'Make sure the license goes back', 'Confirm the officiant has the signed license and will return it to the county clerk within 30 days.'],
];
// "Let Mak get to know you", "Add your vendors' contacts and contracts" and, for weddings, "Add your family & wedding party" and
// "Tell Mak about your special moments" are due a month and a half (45 days) before the event (Mak, Dec 10–11, 2026).
// A short-notice booking gets its client to-dos squeezed into the first days after the deposit (see buildPlan).
const PLANS = {
  'Day-of coordination: events': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    ['b+10', 'Add your VIPs', 'client', 'On your Team tab: the guest of honor and key people, with names, phone numbers and photos.'],
    [-45, "Add your vendors' contacts and contracts", 'client', 'On your Team tab, tap each vendor to add their point of contact (name, phone, email) and upload their signed contract.'],
    [-30, 'Send your vendor list and event details', 'client', 'Vendor names, contacts and arrival times, plus anything I should know.'],
    [-21, 'Planning call with Mak', 'mak', "We'll walk through your day together."],
    [-14, 'Final guest count and timeline approval due', 'client', 'Due 14 days before your event.'],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your event.'],
    [-7, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-3, 'Vendor confirmations', 'mak', 'I confirm arrival times with every vendor.'],
    ...COMMON_END],
  'Day-of coordination: weddings': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    [-45, 'Add your family & wedding party', 'client', 'On your Team tab: parents, grandparents, bridesmaids and groomsmen, ushers and your officiant, with names, phone numbers and photos.'],
    [-45, 'Tell Mak about your special moments', 'client', 'Grandparents, loved ones you want to honor, special dances and traditions, plus your day-of point person.'],
    [-45, "Add your vendors' contacts and contracts", 'client', 'On your Team tab, tap each vendor to add their point of contact (name, phone, email) and upload their signed contract.'],
    [-30, 'Send your vendor list and wedding details', 'client', 'Vendor contacts, arrival times, family notes and must-have moments.'],
    [-21, 'Planning call with Mak', 'mak', "We'll walk through your wedding day together."],
    [-14, 'Final guest count and timeline approval due', 'client', 'Due 14 days before your wedding.'],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your wedding.'],
    [-7, 'I take over coordination', 'mak', 'From here, send vendor questions my way.'],
    [-7, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-3, 'Vendor confirmations', 'mak', 'I confirm arrival times with every vendor.'],
    [-1, 'Rehearsal (if booked)', 'mak', 'I run your ceremony rehearsal. Keep your marriage license, rings, vows and tip envelopes with you tonight, and bring them on the wedding day.'],
    ...WEDDING_STEPS,
    [0, 'Wedding day!', 'mak', 'Be fully present. I run the day.'], [1, 'Share your experience', 'client', 'If you loved it, a quick review means the world.']],
  'Month-of coordination': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    [-45, 'Add your family & wedding party', 'client', 'On your Team tab: parents, grandparents, bridesmaids and groomsmen, ushers and your officiant, with names, phone numbers and photos.'],
    [-45, 'Tell Mak about your special moments', 'client', 'Grandparents, loved ones you want to honor, special dances and traditions, plus your day-of point person.'],
    [-42, 'Kickoff meeting', 'mak', 'I step in 4 to 6 weeks out.'],
    [-35, 'Send your vendor contracts and contacts', 'client', 'On your Team tab, tap each vendor to add their point of contact and upload their signed contract, so I can confirm every detail.'],
    [-28, 'Vendor confirmations begin', 'mak', ''],
    [-21, 'Venue walkthrough', 'mak', ''],
    [-14, 'Final guest count and timeline approval due', 'client', 'Due 14 days before your event.'],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your event.'],
    [-10, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-1, 'Rehearsal (if booked)', 'mak', 'Keep your marriage license, rings, vows and tip envelopes with you tonight, and bring them on the wedding day.'],
    ...WEDDING_STEPS,
    ...COMMON_END],
  'Full planning & design': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    [-45, 'Add your family & wedding party', 'client', 'On your Team tab: parents, grandparents, bridesmaids and groomsmen, ushers and your officiant, with names, phone numbers and photos.'],
    [-45, 'Tell Mak about your special moments', 'client', 'Grandparents, loved ones you want to honor, special dances and traditions, plus your day-of point person.'],
    ['b+7', 'Vision and budget meeting', 'mak', 'We dream big and set the budget.'],
    ['b+21', 'Design concept for your review', 'mak', 'Colors, mood and the overall look.'],
    [-120, 'Book key vendors', 'mak', 'Venue, catering, photo and music first.'],
    [-60, 'Invitations go out', 'client', ''],
    [-45, 'Final design review', 'mak', ''],
    [-30, 'Final vendor details due', 'client', ''],
    [-14, 'Final guest count and timeline approval due', 'client', 'Due 14 days before your event.'],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your event.'],
    [-10, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-1, 'Rehearsal (if booked)', 'mak', 'Keep your marriage license, rings, vows and tip envelopes with you tonight, and bring them on the wedding day.'],
    ...WEDDING_STEPS,
    ...COMMON_END],
  'Corporate & company events': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    ['b+10', 'Add your VIPs', 'client', 'On your Team tab: the guest of honor and key people, with names, phone numbers and photos.'],
    [-30, 'Branding and guest experience plan for your review', 'mak', ''],
    [-21, 'Logistics call', 'mak', ''],
    [-14, 'Final headcount and timeline approval due', 'client', 'Due 14 days before your event.'],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your event.'],
    [-7, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-3, 'Vendor confirmations', 'mak', ''],
    [0, 'Event day!', 'mak', 'Your guests are in good hands.'], [1, 'Recap and feedback', 'client', 'Tell me how it went for your team.']],
  'Pop-up & one-off production': [
    ['b+0', "You're booked!", 'mak', 'Agreement signed and your date is reserved.'],
    ['b+0', 'Pay your 50% deposit', 'client', 'Your deposit holds your date.'],
    [-45, 'Let Mak get to know you', 'client', 'On Home, tap Let Mak get to know you: add your photo, answer 5 fun questions (your coffee order, favorite flowers, snacks and more) and share your colors and Pinterest board.'],
    ['b+10', 'Add your VIPs', 'client', 'On your Team tab: the guest of honor and key people, with names, phone numbers and photos.'],
    [-30, 'Concept approval', 'client', ''],
    [-21, 'Production plan for your review', 'mak', ''],
    [-14, 'Final payment due', 'client', 'Your remaining balance is due 14 days before your event.'],
    [-7, 'Run of show ready for your review', 'mak', 'Approve it here or request changes.'],
    [-1, 'Setup and load-in', 'mak', ''],
    ...COMMON_END],
  'Hourly consulting': [['b+0', "You're booked!", 'mak', ''], ...COMMON_END.slice(0, 1)],
};
const PACKAGE_NAMES = Object.keys(PLANS).concat('Other');
const VIP_STEP = ['b+10', 'Add your VIPs', 'client', 'On your Team tab: the guest of honor and key people, with names, phone numbers and photos.'];

function buildPlan(clientId, pkg, eventDate, bookedOn, totalFee, eventType) {
  let steps = PLANS[pkg] || PLANS['Day-of coordination: events'];
  // Month-of and full planning can be weddings or other events: a non-wedding gets VIPs instead of the wedding party.
  if (!/wedding/i.test(pkg || '') && eventType && !/wedding/i.test(eventType)) steps = steps.filter(x => !WEDDING_TITLES.includes(x[1])).map(x => x[1] === 'Add your family & wedding party' ? VIP_STEP : x);
  const booked = bookedOn || todayISO();
  const at = w => {
    if (typeof w === 'string') return addDays(booked, Number(w.slice(2)) || 0);
    if (!eventDate) return booked;
    const d = addDays(eventDate, w);
    return w < 0 && d < booked ? booked : d;
  };
  const milestones = steps.map(([w, title, owner, detail], i) => ({ id: uid(), client_id: clientId, title, detail: typeof detail === 'function' ? detail(eventDate) : detail, owner, due_date: at(w), done: false, sort: i }));
  // Short notice (Mak, Dec 11, 2026, from Erin & Tyler's 5-week booking): a client to-do that would land on or right after the
  // deposit day is due a few days after it instead (5 days, less when the event is under 20 days away), so it's quick but
  // never due the same day they pay. Payments keep their dates, and Mak's own steps still wait until close to the event.
  if (eventDate) {
    const gap = Math.round((new Date(eventDate + 'T12:00:00') - new Date(booked + 'T12:00:00')) / 864e5);
    const soon = addDays(booked, Math.max(1, Math.min(5, Math.floor(gap / 4))));
    milestones.forEach(m => { if (m.owner === 'client' && !/^pay your|final payment/i.test(m.title) && m.due_date < soon && soon < eventDate) m.due_date = soon; });
  }
  const fee = Number(totalFee) || 0, deposit = Math.round(fee / 2 * 100) / 100;
  const balanceDue = eventDate ? (addDays(eventDate, -14) < booked ? booked : addDays(eventDate, -14)) : booked;
  const payments = fee ? [
    { id: uid(), client_id: clientId, label: '50% deposit', amount: deposit, due_date: booked, paid_on: null, method: '' },
    { id: uid(), client_id: clientId, label: 'Final balance', amount: Math.round((fee - deposit) * 100) / 100, due_date: balanceDue, paid_on: null, method: '' },
  ] : [];
  return { milestones, payments };
}

/* ---------- data stores ---------- */
const TABLES = ['clients', 'milestones', 'reviews', 'comments', 'payments', 'meetings', 'vendors', 'files', 'admin_notes', 'hub_items', 'client_links', 'designs', 'client_people', 'client_about'];
// Planning Hub starter list for sample mode (the live list comes from the hub_items table).
const HUB_SAMPLE = [
  ['tool', 'wedding', 'Website & RSVPs', 'Zola wedding website', 'https://www.zola.com/wedding-planning/website', 'Free website with RSVPs, your story, travel info and registry in one place.'],
  ['tool', 'wedding', 'Registry', 'Zola registry', 'https://www.zola.com/wedding-registry', 'Gifts, experiences and cash funds on one list.'],
  ['tool', 'wedding', 'Invitations', 'Minted', 'https://www.minted.com/wedding', 'Designer save-the-dates and invitations, with free guest addressing.'],
  ['tool', 'wedding', 'Inspiration', 'Pinterest wedding ideas', 'https://www.pinterest.com/ideas/wedding/', 'Save looks you love, then share your board with Mak.'],
  ['tool', 'wedding', 'Legal & after', 'Tarrant County marriage licenses', 'https://www.tarrantcountytx.gov/en/county-clerk/vital-records/marriage-licenses.html', 'In Texas the license is good for 90 days and has a 72-hour wait, so get it 1–2 months out.'],
  ['tip', 'wedding', null, 'Book hair, makeup and your trial', null, 'Good artists book 6+ months ahead. Schedule your trial near a fitting or engagement shoot so you see the full look.', 6],
  ['tip', 'wedding', null, 'Order invitations and set up your registry', null, 'Invitations take 4–6 weeks to print and address. Registry links go on your website, never on the invitation.', 4],
  ['tip', 'wedding', null, 'Mail invitations and get your marriage license', null, 'Invitations go out 6–8 weeks before. A Texas license is good for 90 days with a 72-hour wait, so get it this month.', 2],
].map(([section, audience, category, title, url, note, months_out], i) => ({ section, audience, category, title, url, note, months_out: months_out ?? null, sort: i, active: true }));

// Sample data in this browser, so the portal can be tried before Supabase is connected.
const Demo = (() => {
  const KEY = 'mak-portal-demo-v1', SKEY = 'mak-portal-demo-session';
  let db = null;
  const read = () => { if (EXAMPLE) return null; try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const write = () => { if (EXAMPLE) return; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('This browser is out of room for sample files.'); } };
  function seed() {
    const id = uid(), ev = addDays(todayISO(), 96), booked = addDays(todayISO(), -40);
    const plan = buildPlan(id, 'Day-of coordination: weddings', ev, booked, 1400);
    plan.milestones.forEach(m => { if (m.due_date < todayISO()) m.done = true; });
    plan.payments[0].paid_on = booked; plan.payments[0].method = 'Zelle';
    const ros = uid();
    db = {
      clients: [{ id, name: 'Sarah Thompson', partner: 'James Carter', email: 'sarah@example.com', phone: '817-555-0142', event_type: 'Wedding', package: 'Day-of coordination: weddings', event_date: ev, venue: 'The Springs Event Venue, Aledo', guests: 140, total_fee: 1400, booked_on: booked, created_at: new Date().toISOString() }],
      milestones: plan.milestones, payments: plan.payments,
      reviews: [
        { id: ros, client_id: id, title: 'Wedding day run of show (draft 1)', kind: 'run-of-show', status: 'pending', version: 1, link: '', body: { rows: [
          { time: '1:00 PM', title: 'Hair and makeup wraps', notes: 'Bridal suite' }, { time: '2:30 PM', title: 'First look', notes: 'Garden terrace, photographer leads' },
          { time: '4:30 PM', title: 'Guests arrive', notes: 'Welcome drinks on the lawn' }, { time: '5:00 PM', title: 'Ceremony', notes: '25 minutes' },
          { time: '5:30 PM', title: 'Cocktail hour', notes: 'Family photos at the arbor' }, { time: '6:30 PM', title: 'Grand entrance and dinner', notes: '' },
          { time: '7:45 PM', title: 'Toasts and first dance', notes: 'DJ cues the playlist' }, { time: '10:30 PM', title: 'Sparkler exit', notes: '' }] }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        { id: uid(), client_id: id, title: 'Sarah’s wedding day schedule', kind: 'schedule', status: 'pending', version: 1, link: '', body: { who: 'p1', name: 'Sarah', rows: [
          { time: '9:00 AM', title: 'Breakfast, hair washed and dry', notes: 'Bridal suite' }, { time: '10:00 AM', title: 'Your hair and makeup', notes: 'Bridal suite' },
          { time: '1:00 PM', title: 'All done: hand your artists their tips', notes: '' }, { time: '2:00 PM', title: 'Get dressed', notes: '' },
          { time: '2:30 PM', title: 'First look with James', notes: 'Garden terrace' }, { time: '5:00 PM', title: 'You walk down the aisle!', notes: '' }] }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        { id: uid(), client_id: id, title: 'James’s wedding day schedule', kind: 'schedule', status: 'pending', version: 1, link: '', body: { who: 'p2', name: 'James', rows: [
          { time: '1:30 PM', title: 'Dressed and at the venue', notes: 'Groom’s room' }, { time: '2:30 PM', title: 'First look with Sarah', notes: 'Garden terrace' },
          { time: '4:45 PM', title: 'Take your place at the altar', notes: '' }, { time: '5:00 PM', title: 'Ceremony', notes: '' }] }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        { id: uid(), client_id: id, title: 'Reception layout & seating chart', kind: 'seating-plan', status: 'pending', version: 1, link: '', body: { text: 'Here’s my first pass at your tables. Move anyone you like!', tables: [
          { n: 'Head table', seats: 4, g: ['Sarah Thompson', 'James Carter', 'Emily Thompson', 'Ryan Carter'] }, { n: 'Table 1', sub: 'Sarah’s family', seats: 8, g: ['Linda Thompson', 'Mark Thompson', 'Grandma Rose', 'Aunt Diane', 'Uncle Pete'] },
          { n: 'Table 2', sub: 'James’s family', seats: 8, g: ['Susan Carter', 'David Carter', 'Olivia Carter', 'Ben Carter'] }, { n: 'Table 3', sub: 'College friends', seats: 8, g: ['Megan Lee', 'Chris Lee', 'Ashley Brooks', { n: 'Guest of Ashley Brooks', h: 1 }] }] }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
        { id: uid(), client_id: id, title: 'Vendor contact sheet', kind: 'document', status: 'approved', version: 1, link: '', body: { text: 'Florist: Petal & Party Co.\nCatering: Devivo Bros\nPhoto: Lauren Rose Photography\nDJ: Spin City Events' }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      ],
      comments: [{ id: uid(), review_id: ros, author: 'mak', body: "Here's the first draft! Let me know if the timing for the first look works for you two.", created_at: new Date().toISOString() }],
      meetings: [{ id: uid(), client_id: id, title: 'Planning call', starts_at: addDays(todayISO(), 5) + 'T18:00', location: 'Phone', notes: '' }],
      vendors: [
        { id: uid(), client_id: id, category: 'Florist', name: 'Petal & Party Co.', contact: 'Jenna', phone: '817-555-0190', email: '', arrival: '12:00 PM', details: {} },
        { id: uid(), client_id: id, category: 'Catering', name: 'Devivo Bros', contact: 'Marco', phone: '817-555-0133', email: '', arrival: '3:00 PM', details: {} }],
      // Sample files so the example shows folders working (Dec 16, 2026).
      files: [['Pinterest board favorites.jpg', 'image/jpeg', 412000, 'folder:ex-insp', -6], ['Bouquet idea.png', 'image/png', 288000, 'folder:ex-insp', -4], ['Guest list (draft).xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 46000, 'folder:ex-guests', -3], ['Venue floor plan.pdf', 'application/pdf', 930000, null, -2]]
        .map(([name, type, size, tag, ago]) => ({ id: uid(), client_id: id, name, type, size, path: '', data_url: '', uploaded_by: 'client', tag, created_at: addDays(todayISO(), ago) + 'T12:00:00' })),
      admin_notes: [],
      hub_items: HUB_SAMPLE.map(x => Object.assign({ id: uid() }, x)),
      client_links: [{ id: uid(), client_id: id, title: 'Our Pinterest board', url: 'https://www.pinterest.com/ideas/wedding/', note: 'Garden ceremony, soft greenery', added_by: 'client', created_at: new Date().toISOString() }],
      client_people: [
        ['parents', 'p1', 'Mom', 'Linda Thompson', '817-555-0111'], ['parents', 'p1', 'Dad', 'Mark Thompson', '817-555-0112'], ['parents', 'p2', 'Mom', 'Denise Carter', '817-555-0113'],
        ['grandparents', 'p1', 'Grandma', 'June Thompson', '', { attending: 'Yes', seat: true, escort: 'Her grandson Tyler' }],
        ['party', 'p1', 'Maid of honor', 'Abby Thompson', '817-555-0121', { hair: 'Yes', walks: 'Ryan Lee' }], ['party', 'p1', 'Bridesmaid', 'Megan Ortiz', '817-555-0122', { hair: 'Yes' }],
        ['party', 'p2', 'Best man', 'Ryan Lee', '817-555-0131', { attire: 'Renting · fitted', rings: true }], ['party', 'p2', 'Groomsman', 'Chris Patel', '817-555-0132', { attire: 'Renting · not fitted yet' }],
        ['little', null, 'Flower girl', 'Lily Carter', '817-555-0141', { parent: 'Jess Carter' }],
        ['little', null, 'Ring bearer', 'Max Carter', '817-555-0141', { parent: 'Jess Carter' }],
        ['ceremony', null, 'Officiant', 'Pastor Dan Reyes', '817-555-0151'], ['ceremony', null, 'Usher', 'Tyler Thompson', '817-555-0152'],
      ].map(([grp, side, role, name, phone, details], i) => ({ id: uid(), client_id: id, grp, side, role, name, phone, details: details || {}, sort: i, added_by: 'client', created_at: new Date().toISOString() })),
      client_about: [{ client_id: id, photo: null, photo_thumb: null, answers: { p1: { drink: 'Iced vanilla latte, oat milk', snack: 'Sour gummy worms', flower: 'Peonies' }, p2: { drink: 'Dr Pepper' }, dayof: { name: 'Aunt Lisa', relation: 'Sarah’s aunt', phone: '817-555-0150' }, folders: [{ id: 'ex-insp', name: 'Inspiration' }, { id: 'ex-guests', name: 'Guest list' }] }, updated_at: new Date().toISOString() }],
    };
    write();
  }
  function load() { if (EXAMPLE && db) return; db = read(); if (!db || !db.clients) { seed(); if (EXAMPLE) exampleExtras(db); } TABLES.forEach(t => { db[t] = db[t] || []; }); }
  const ok = v => Promise.resolve(JSON.parse(JSON.stringify(v)));
  return {
    mode: 'demo',
    async getUser() { load(); const s = sessionStorage.getItem(SKEY); return s ? { email: s } : null; },
    async signIn(email) { sessionStorage.setItem(SKEY, email || 'demo'); return { email }; },
    async signUp(email) { sessionStorage.setItem(SKEY, email || 'demo'); return { email, confirm: false }; },
    async signOut() { sessionStorage.removeItem(SKEY); },
    async reset() { return true; },
    async setPassword() { return true; },
    onRecovery() {},
    async isAdmin() { return true; },
    async accessToken() { return 'sample'; },
    async list(table, clientId) {
      load();
      if (table === 'comments') { const ids = new Set(db.reviews.filter(r => !clientId || r.client_id === clientId).map(r => r.id)); return ok(db.comments.filter(c => ids.has(c.review_id))); }
      return ok(db[table].filter(r => !clientId || table === 'hub_items' || (table === 'clients' ? r.id === clientId : r.client_id === clientId)));
    },
    async myClient() { load(); return ok(db.clients[0] || null); },
    async insert(table, row) { load(); const r = Object.assign({ id: uid(), created_at: new Date().toISOString() }, row); db[table].push(r); write(); return ok(r); },
    async insertMany(table, rows) { load(); rows.forEach(r => db[table].push(Object.assign({ created_at: new Date().toISOString() }, r))); write(); return ok(rows); },
    async update(table, id, patch) { load(); const r = db[table].find(x => x.id === id); if (!r) throw new Error('Not found'); Object.assign(r, patch); write(); return ok(r); },
    async remove(table, id) {
      load(); db[table] = db[table].filter(x => x.id !== id);
      if (table === 'clients') TABLES.forEach(t => { if (t !== 'clients' && t !== 'comments') db[t] = db[t].filter(x => x.client_id !== id); });
      if (table === 'reviews') db.comments = db.comments.filter(c => c.review_id !== id);
      write();
    },
    async respond(reviewId, decision, note) {
      load(); const r = db.reviews.find(x => x.id === reviewId); if (!r) throw new Error('Not found');
      r.status = decision; r.updated_at = new Date().toISOString();
      if (note) db.comments.push({ id: uid(), review_id: reviewId, author: 'client', body: note, created_at: new Date().toISOString() });
      write();
    },
    async upload(clientId, file, by, tag, extra) {
      if (file.size > 2 * 1048576) throw new Error('Sample mode only stores files under 2 MB. Real portal files can be up to 20 MB.');
      const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
      return this.insert('files', Object.assign({ client_id: clientId, name: file.name, size: file.size, type: file.type, path: '', data_url: data, uploaded_by: by, tag: tag || null }, extra || {}));
    },
    async getNotes(clientId) { load(); const r = db.admin_notes.find(x => x.client_id === clientId); return r ? r.notes || '' : ''; },
    async getAbout(clientId) { load(); return ok(db.client_about.find(x => x.client_id === clientId) || null); },
    async saveAbout(row) { load(); let r = db.client_about.find(x => x.client_id === row.client_id); if (r) Object.assign(r, row); else db.client_about.push(r = Object.assign({}, row)); write(); return ok(r); },
    async saveNotes(clientId, notes) { load(); const r = db.admin_notes.find(x => x.client_id === clientId); if (r) r.notes = notes; else db.admin_notes.push({ client_id: clientId, notes }); write(); },
    async fileUrl(f) { return f.data_url; },
    async removeFile(f) { return this.remove('files', f.id); },
    resetSample() { localStorage.removeItem(KEY); db = null; },
    async putImage() { throw new Error('The design studio only works in the live portal.'); },
    async design() { throw new Error('The design studio only works in the live portal.'); },
    async pathUrl() { return ''; },
    async copyPath() { throw new Error('Sample mode.'); },
  };
})();

// Extras for the example portal only: a rehearsal plan waiting for approval and events from their wedding website.
function exampleExtras(db) {
  const c = db.clients[0], people = db.client_people, ev = c.event_date;
  const pairs = autoPairs(c, people);
  db.reviews.push({ id: uid(), client_id: c.id, title: 'Rehearsal plan', kind: 'rehearsal', status: 'pending', version: 1, link: '',
    body: { text: 'Here’s how your rehearsal will go and who walks with who. Tap “Add a note” on anything you want changed, then approve.', start: '5:00 PM',
      pairs, proc: defaultProcessional(c, people), rec: defaultRecessional(c, people, pairs), rows: defaultRehearsalRows('5:00 PM') },
    created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  const fl = db.vendors.find(v => /florist/i.test(v.category || ''));
  if (fl) fl.details = Object.assign({}, fl.details, { reached: todayISO(), reachNote: 'Arriving at 12:00 PM with the arch flowers and centerpieces. Boutonnieres go to the groom’s suite.' });
  const about = db.client_about[0];
  about.answers = Object.assign({}, about.answers, { venue: Object.assign({}, about.answers.venue, { dayIn: '10:00 AM', guestsOut: '11:00 PM', allOut: '12:00 AM (midnight)', rehStart: '5:00 PM' }) });
  about.answers = Object.assign({}, about.answers, { spaces: { list: [
    { id: 'ceremony', label: 'Ceremony', where: 'outside', place: 'The lawn by the pond' },
    { id: 'cocktail', label: 'Cocktail hour', where: 'outside', place: 'The patio' },
    { id: 'dinner', label: 'Dinner (dining hall)', where: 'inside', place: 'The barn' },
    { id: 'dancing', label: 'Dancing (dance floor)', where: 'inside', place: 'The barn' },
    { id: 'spready', label: 'Getting-ready suites', where: 'inside', place: 'Bridal suite and groom’s suite' }],
    rain: 'The ceremony moves into the barn, and the venue flips it for dinner during cocktail hour.' } });
  about.answers = Object.assign({}, about.answers, { events: [
    { id: uid(), title: 'Rehearsal dinner', date: addDays(ev, -1), time: '7:00 PM', place: 'Reata, Fort Worth', notes: 'Wedding party and family', ok: true },
    { id: uid(), title: 'Farewell brunch', date: addDays(ev, 1), time: '10:00 AM', place: 'The Springs, Aledo', notes: 'All guests welcome', ok: true }] });
}
// In the example portal every change is refused at the data layer, whatever the screen does.
const exampleDB = base => Object.assign({}, base, {
  mode: 'example',
  async getUser() { return { email: 'example' }; },
  async signOut() {},
  async isAdmin() { return false; },
  ...Object.fromEntries(['insert', 'insertMany', 'update', 'remove', 'respond', 'upload', 'saveAbout', 'saveNotes', 'removeFile', 'putImage', 'design', 'copyPath']
    .map(k => [k, async () => { throw new Error(EXAMPLE_MSG); }])),
});

// Real logins and data in Supabase. Row-level security in the database decides who can see what.
const Live = (() => {
  if (!LIVE) return null;
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const must = ({ data, error }) => { if (error) throw error; return data; };
  const here = () => location.href.split('#')[0].split('?')[0];
  return {
    mode: 'live', sb,
    async getUser() { const { data } = await sb.auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
    async signIn(email, password) { must(await sb.auth.signInWithPassword({ email, password })); return { email }; },
    async signUp(email, password) { const d = must(await sb.auth.signUp({ email, password, options: { emailRedirectTo: here() } })); return { email, confirm: !d.session }; },
    async signOut() { await sb.auth.signOut(); },
    async reset(email) { must(await sb.auth.resetPasswordForEmail(email, { redirectTo: here() })); return true; },
    async setPassword(password) { must(await sb.auth.updateUser({ password })); return true; },
    onRecovery(cb) { sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') cb(); }); },
    async isAdmin() { const { data, error } = await sb.rpc('is_admin'); return !error && !!data; },
    async accessToken() { const { data } = await sb.auth.getSession(); return (data && data.session && data.session.access_token) || ''; },
    async list(table, clientId) {
      let q = sb.from(table).select('*');
      if (clientId && table === 'clients') q = q.eq('id', clientId);
      else if (clientId && table !== 'comments' && table !== 'hub_items') q = q.eq('client_id', clientId);
      if (table === 'designs') q = q.order('created_at', { ascending: false });
      return must(await q);
    },
    // Either person can sign in: the client's email, or their partner's own login (clients.partner_email) to the same portal.
    async myClient(email) {
      const e = String(email || '').toLowerCase(); if (!e) return null;
      const own = (must(await sb.from('clients').select('*').eq('email', e).limit(1)) || [])[0]; if (own) return own;
      const { data } = await sb.from('clients').select('*').eq('partner_email', e).limit(1); return (data || [])[0] || null;
    },
    async insert(table, row) { return must(await sb.from(table).insert(row).select().single()); },
    async insertMany(table, rows) { return rows.length ? must(await sb.from(table).insert(rows).select()) : []; },
    async update(table, id, patch) { return must(await sb.from(table).update(patch).eq('id', id).select().single()); },
    async remove(table, id) {
      const gone = must(await sb.from(table).delete().eq('id', id).select('id'));
      if (!gone || !gone.length) throw new Error('The database blocked this delete, so it would come back. Run the portal database update Claude gave you, then delete again.');
    },
    async respond(reviewId, decision, note) { must(await sb.rpc('respond_review', { p_review: reviewId, p_decision: decision, p_note: note || '' })); },
    async upload(clientId, file, by, tag, extra) {
      if (file.size > MAX_FILE) throw new Error(file.name + ' is over 20 MB.');
      const path = clientId + '/' + uid() + '-' + file.name.replace(/[^\w.\- ]+/g, '_');
      must(await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream' }));
      const row = Object.assign({ client_id: clientId, name: file.name, size: file.size, type: file.type, path, uploaded_by: by }, tag ? { tag } : {});
      if (extra) { try { return await this.insert('files', Object.assign({}, row, extra)); } catch (e) { if (!/thumb|column|schema cache/i.test(errMsg(e))) throw e; } }
      return this.insert('files', row);
    },
    async getNotes(clientId) { const r = must(await sb.from('admin_notes').select('notes').eq('client_id', clientId).maybeSingle()); return r ? r.notes || '' : ''; },
    async getAbout(clientId) { return must(await sb.from('client_about').select('*').eq('client_id', clientId).maybeSingle()); },
    async saveAbout(row) { return must(await sb.from('client_about').upsert(row).select().single()); },
    async saveNotes(clientId, notes) { must(await sb.from('admin_notes').upsert({ client_id: clientId, notes, updated_at: new Date().toISOString() })); },
    async fileUrl(f) { return must(await sb.storage.from(BUCKET).createSignedUrl(f.path, 3600)).signedUrl; },
    async pathUrl(path) { return must(await sb.storage.from(BUCKET).createSignedUrl(path, 3600)).signedUrl; },
    async copyPath(from, to) { must(await sb.storage.from(BUCKET).copy(from, to)); },
    async putImage(folder, blob) { const path = folder + '/room-' + uid() + '.jpg'; must(await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' })); return path; },
    // The Gemini call happens in the design-room Edge Function, so the key never reaches a phone.
    async design(body) {
      const { data, error } = await sb.functions.invoke('design-room', { body });
      if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || msg; } catch (e) {} throw new Error(msg); }
      if (data && data.error) throw new Error(data.error);
      return data.design;
    },
    async removeFile(f) { if (f.path) await sb.storage.from(BUCKET).remove([f.path]); return this.remove('files', f.id); },
  };
})();
const DB = EXAMPLE ? exampleDB(Demo) : (Live || Demo);
const errMsg = e => (e && (e.message || e.error_description)) || 'Something went wrong. Try again.';

/* ---------- shared pieces ---------- */
// Creating a login is by invitation only: clients get it from the link Mak sends (?signup),
// Mak from admin.html?setup. The database also refuses logins for emails that aren't on file.
function authScreen(root, { title, sub, admin, onIn }) {
  const params = new URLSearchParams(location.search);
  const invited = admin ? params.has('setup') : params.has('signup');
  let mode = invited ? 'signup' : 'signin';
  DB.onRecovery(() => { mode = 'newpass'; draw(); });
  function draw(msg, cls) {
    const t = { signin: ['Sign in', 'Sign in'], signup: ['Create your account', 'Create account'], reset: ['Reset your password', 'Send reset link'], newpass: ['Choose a new password', 'Save password'] }[mode];
    root.innerHTML = `<div class="auth">${admin ? '' : `<div class="auth-hero"><img src="img/portal-hero.jpg" alt="" aria-hidden="true"><div class="ah-in"><p class="eyebrow">Dallas–Fort Worth</p><h2>You imagine it.<br><em>I MAK(e) it happen.</em></h2></div></div>`}<form class="card" novalidate>
      ${DB.mode === 'demo' ? `<div class="demo-banner">Sample mode: any email and password works. Real logins turn on once Supabase is connected.</div>` : ''}
      <div class="eyebrow">${esc(sub)}</div><h1>${esc(mode === 'signin' ? title : t[0])}</h1>
      ${mode === 'signup' ? `<p class="msg" style="color:var(--muted)">${admin ? 'Use your business email (makeithappenevents.dfw@gmail.com).' : 'Use the email address Mak has on file for you (the one her invite was sent to).'}</p>` : ''}
      ${mode === 'signin' && !invited && !admin ? `<p class="msg" style="color:var(--muted)">The client portal is for booked MAK(e) It Happen clients. Your personal link to create a login comes from Mak once your agreement is signed.</p>` : ''}
      ${mode !== 'newpass' ? `<label class="f">Email<input type="email" name="email" autocomplete="email" required></label>` : ''}
      ${mode !== 'reset' ? `<label class="f">${mode === 'signin' ? 'Password' : 'New password'}<span style="position:relative;display:block"><input type="password" name="password" autocomplete="${mode === 'signin' ? 'current-password' : 'new-password'}" minlength="8" required style="padding-right:52px"><button type="button" data-pw-eye aria-label="Show password" title="Show password" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);background:none;border:0;padding:10px;cursor:pointer;color:var(--muted);line-height:0">${PW_EYE[0]}</button></span></label>` : ''}
      <button class="btn primary" type="submit">${t[1]}</button>
      <p class="msg ${cls || ''}" role="status">${esc(msg || '')}</p>
      <div class="actions" style="justify-content:space-between">
        ${mode === 'signin' ? `${invited ? `<button type="button" class="link" data-m="signup">${admin ? 'First time? Create your login' : 'First time? Create your login'}</button>` : ''}<button type="button" class="link" data-m="reset">Forgot password?</button>` : '<button type="button" class="link" data-m="signin">Back to sign in</button>'}
      </div></form></div>`;
    root.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.m; draw(); }));
    root.querySelectorAll('[data-pw-eye]').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); const i = b.parentElement.querySelector('input'), show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.innerHTML = PW_EYE[show ? 1 : 0];
      b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.title = b.getAttribute('aria-label'); i.focus(); }));
    root.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(e.target), email = String(f.get('email') || '').trim(), pw = String(f.get('password') || '');
      if (mode !== 'newpass' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return draw('Please enter your email address.', 'bad');
      if (mode !== 'reset' && pw.length < 8) return draw('Passwords need at least 8 characters.', 'bad');
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        if (mode === 'signin') { await DB.signIn(email, pw); onIn(); }
        else if (mode === 'signup') { const r = await DB.signUp(email, pw); if (r.confirm) { mode = 'signin'; draw('Check your email for a link to confirm your account, then sign in.', 'good'); } else onIn(); }
        else if (mode === 'reset') { await DB.reset(email); mode = 'signin'; draw('If that email has an account, a reset link is on its way.', 'good'); }
        else { await DB.setPassword(pw); onIn(); }
      } catch (err) {
        btn.disabled = false;
        const m = errMsg(err);
        draw(/invalid login/i.test(m) ? 'That email and password do not match. Try again or reset your password.'
          : /database error saving new user|invitation only/i.test(m) ? `This email isn't set up for a portal yet. Use the email address Mak sent your invite to, or text Mak at ${CFG.PHONE}.`
          : /already registered/i.test(m) ? 'You already have a login with this email. Sign in instead, or reset your password.'
          : m, 'bad');
      }
    });
    const first = root.querySelector('input'); if (first) first.focus();
  }
  draw();
}
// "You're booked!" is checked by the portal database once the signed agreement and the deposit are both in.
const isBookStep = m => /^you.re booked/i.test(String(m.title || '').trim());
const bookPending = m => isBookStep(m) && !m.done;
const BOOK_WAIT = 'Happens once your agreement is signed and your deposit is paid. The date fills in that day.';
const fileKind = f => f.tag === 'agreement' ? 'Signed agreement · ' : f.tag === 'text-agreement' ? 'Signed text message agreement · ' : f.tag === 'receipt' ? 'Receipt · ' : f.tag === 'invoice' ? 'Invoice · ' : f.tag === 'venue' ? 'Venue photo · ' : '';
/* Files tab folders (Dec 2026): Agreement (tag 'agreement': the signed agreement) and Invoice (tag 'invoice': the invoice
   and receipts Mak adds, plus the portal's own payment receipts, tag 'receipt'). Everything else stays under Shared files. */
const FOLDERS = [['agreement', 'Agreement', f => f.tag === 'agreement' || f.tag === 'text-agreement', 'Your signed agreement goes here once it’s signed.', 'Their signed agreement goes here once it’s signed.'],
  ['invoice', 'Invoice', f => f.tag === 'invoice' || f.tag === 'receipt', 'Your invoice and payment receipts go here.', 'Their invoice and payment receipts go here.']];
const inFolder = f => FOLDERS.some(x => x[2](f));
/* Client folders (Mak, Dec 16, 2026): clients make their own folders on the Files tab. The list lives in
   client_about.answers.folders ([{ id, name }]) so an empty folder stays put; a file in one has tag 'folder:<id>'.
   A file whose folder was deleted shows under Shared files again. */
const clientFolders = d => ((((d && d.about) || {}).answers || {}).folders || []).filter(x => x && x.id && x.name);
const folderOf = (f, d) => { const m = /^folder:(.+)$/.exec((f && f.tag) || ''); return m ? clientFolders(d).find(x => x.id === m[1]) || null : null; };
const sharedFile = (f, d) => f.tag !== 'inspiration' && !inFolder(f) && !folderOf(f, d);
// Only plain uploads move between folders: a vendor's contract, a receipt or an inspiration photo keeps its place.
const movable = (f, d) => f.uploaded_by === 'client' && (!f.tag || /^folder:/.test(f.tag));
const FILE_ACCEPT = 'image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.pages,.numbers,.heic';
async function saveFolders(c, d, folders) {
  const a = d.about || {};
  const row = Object.assign({ client_id: c.id, answers: Object.assign({}, a.answers || {}, { folders }), updated_at: new Date().toISOString(), updated_by: 'client' }, d.about ? { photo: a.photo, photo_thumb: a.photo_thumb } : {});
  d.about = await DB.saveAbout(row); pingNotify();
}
function stepState(m) {
  if (m.done) return 'done';
  if (bookPending(m)) return 'open';
  const d = daysUntil(m.due_date);
  return d < 0 ? 'late' : 'open';
}
// Unpaid payments that are due within 14 days, past due, or have no due date (a deposit is due now).
function paymentAlerts(payments) {
  return payments.filter(p => !p.paid_on && Number(p.amount) > 0).map(p => ({ p, d: p.due_date ? daysUntil(p.due_date) : null })).filter(x => x.d === null || x.d <= 14).sort((a, b) => (a.d === null ? -1e9 : a.d) - (b.d === null ? -1e9 : b.d));
}
const payDueText = dd => dd === null ? 'Due now' : dd < 0 ? 'Past due' : dd === 0 ? 'Due today' : `Due in ${dd} day${dd === 1 ? '' : 's'}`;
const receiptFor = (p, files) => p.receipt_no ? (files || []).find(f => f.tag === 'receipt' && String(f.name || '').includes(p.receipt_no)) || null : null;
const payNowBtn = p => `<button class="btn sm primary paynow" data-paynow="${esc(p.id)}">Pay now</button>`;
// A to-do that's about paying (deposit, balance, payment) gets a Pay now button for the matching unpaid payment.
function paymentForStep(m, payments) {
  if (m.done || /vendor/i.test(m.title || '') || !/deposit|payment|balance|\bpay\b/i.test(m.title || '')) return null;
  const open = payments.filter(p => !p.paid_on && Number(p.amount) > 0).sort(byDate('due_date'));
  if (/deposit/i.test(m.title)) return open.find(p => /deposit/i.test(p.label)) || null;
  if (/final|balance/i.test(m.title)) return open.find(p => /final|balance/i.test(p.label)) || null;
  return open[0] || null;
}
function howToPayHTML() {
  const ways = [CFG.ZELLE && 'Zelle', CFG.VENMO && 'Venmo', CFG.CHECK_PAYABLE && 'check'].filter(Boolean);
  return `<div class="howpay">${ways.length ? `Tap <b>Pay now</b> on any payment to pay by ${ways.length > 1 ? ways.slice(0, -1).join(', ') + ' or ' + ways[ways.length - 1] : ways[0]}.<br>Mak will mark your payment received here once it comes in.` : `Tap <b>Pay now</b> on any payment to see how to pay. Once a payment comes in, Mak marks it received here.`}</div>`;
}
// Pay now sheet: Zelle (copy the details into your bank app) or Venmo (opens with the amount filled in).
function openPayNow(p, c) {
  if (!p) return;
  const amt = Math.round((Number(p.amount) || 0) * 100) / 100;
  const who = [firstName(c && c.name), firstName(c && c.partner)].filter(Boolean).join(' & ');
  const memo = (who ? who + ' · ' : '') + p.label;
  const zelle = String(CFG.ZELLE || '').trim(), venmo = String(CFG.VENMO || '').trim().replace(/^@/, '');
  const venmoUrl = venmo && `https://venmo.com/?txn=pay&audience=private&recipients=${encodeURIComponent(venmo)}&amount=${amt.toFixed(2)}&note=${encodeURIComponent(memo)}`;
  const opts = [];
  if (zelle) opts.push(`<div class="payopt"><div class="payopt-h"><b>Pay with Zelle</b><span class="dim">From your bank's app</span></div>
    <ol class="paysteps"><li>Open your bank's app and choose <b>Zelle</b>.</li><li>Send <b>${esc(money(amt))}</b> to <b class="payid">${esc(zelle).replace('@', '@<wbr>')}</b>.</li><li>In the memo, write <b>${esc(memo)}</b>.</li></ol>
    <div class="actions"><button class="btn sm" data-copy="${esc(zelle)}" data-ok="Zelle info copied">Copy Zelle info</button><button class="btn sm" data-copy="${esc(amt.toFixed(2))}" data-ok="Amount copied">Copy amount</button><button class="btn sm" data-copy="${esc(memo)}" data-ok="Memo copied">Copy memo</button></div></div>`);
  if (venmo) opts.push(`<div class="payopt"><div class="payopt-h"><b>Pay with Venmo</b><span class="dim">@${esc(venmo)}</span></div>
    <p class="muted" style="margin:0 0 10px">Opens Venmo with ${esc(money(amt))} and the note already filled in.</p>
    <a class="btn primary block" href="${esc(venmoUrl)}" target="_blank" rel="noopener">Pay ${esc(money(amt))} on Venmo</a></div>`);
  if (CFG.CHECK_PAYABLE) opts.push(`<div class="payopt"><div class="payopt-h"><b>Pay by check</b></div><p class="muted" style="margin:0">Make it payable to <b>${esc(CFG.CHECK_PAYABLE)}</b> for ${esc(money(amt))}.${CFG.PHONE ? ` Text Mak at <a href="sms:${esc(String(CFG.PHONE).replace(/\D/g, ''))}">${esc(CFG.PHONE)}</a> to arrange getting it to her.` : ''}</p></div>`);
  const phone = String(CFG.PHONE || '').replace(/\D/g, '');
  const m = modal(`<header><div><div class="eyebrow">Pay now</div><h2>${esc(money(amt))}</h2><div class="dim" style="font-size:15px">${esc(p.label)}${p.due_date ? ' · due ' + esc(fmtDate(p.due_date, { month: 'short', day: 'numeric', year: 'numeric' })) : ''}</div></div><button class="btn ghost sm" data-close>Close</button></header>
    ${opts.length ? opts.join('') : `<div class="payopt"><p style="margin:0 0 10px">Mak is finishing setting up Zelle and Venmo for online payments. Until then, she'll send you payment details directly.</p><a class="btn primary block" href="sms:${esc(phone)}">Text Mak at ${esc(CFG.PHONE)}</a></div>`}
    <p class="hub-note">Once your payment comes in, Mak marks it paid here.</p>`);
  m.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copyText(b.dataset.copy, b.dataset.ok)));
}
const reviewKindLabel = r => (r.body || {}).tables && r.kind === 'document' ? 'Seating chart' : r.kind === 'run-of-show' ? 'Run of show' : r.kind === 'schedule' ? ((r.body || {}).name ? (r.body.name + '’s schedule') : 'Personal schedule') : r.kind === 'rehearsal' ? 'Rehearsal plan' : r.kind === 'design' ? 'Design' : r.kind === 'seating-plan' ? 'Room & seating plan' : 'Document';
// Timelines with rows: the main run of show and each person's own schedule (bride, groom), Dec 17, 2026.
const hasRows = r => r.kind === 'run-of-show' || r.kind === 'schedule';
// Drafts (status 'draft') are Mak's only: clients never see them and no email goes out until she shares them.
const clientVisible = r => r && r.status !== 'draft';
const HONOR_ROLES = ['Maid of honor', 'Matron of honor', 'Best man'], JUNIOR_ROLES = ['Junior bridesmaid', 'Junior groomsman'];
// Pairs the wedding party for the walk: their own requests first ("walking with", "dating or married to"),
// then the honor attendants together (they walk last), then everyone else by height when it's known,
// otherwise in the order they were added. Junior attendants pair with each other and walk first.
function autoPairs(c, people) {
  const party = (people || []).filter(p => p.grp === 'party');
  const sideOf = p => p.side === 'p2' ? 'p2' : 'p1';
  const L = party.filter(p => sideOf(p) === 'p1'), R = party.filter(p => sideOf(p) === 'p2');
  const used = new Set(), nm = v => String(v || '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  const find = (text, pool) => {
    const t = nm(text); if (!t) return null;
    const free = pool.filter(x => !used.has(x.id));
    return free.find(x => nm(x.name) === t) || free.find(x => t.includes(nm(x.name)) && nm(x.name).length > 2)
      || free.find(x => { const f = nm(x.name).split(' ')[0]; return f.length > 1 && t.split(' ').includes(f); }) || null;
  };
  const take = (a, b, why) => { if (a) used.add(a.id); if (b) used.add(b.id); return { a: a ? a.id : '', b: b ? b.id : '', why }; };
  const requested = [];
  party.forEach(p => {
    if (used.has(p.id)) return;
    const d = p.details || {}, q = find(d.walks, sideOf(p) === 'p1' ? R : L) || find(d.together, sideOf(p) === 'p1' ? R : L);
    if (q) requested.push(sideOf(p) === 'p1' ? take(p, q, 'requested') : take(q, p, 'requested'));
  });
  let hl = L.find(p => !used.has(p.id) && HONOR_ROLES.includes(p.role)), hr = R.find(p => !used.has(p.id) && HONOR_ROLES.includes(p.role));
  // No best man (or maid of honor) named yet: the honor attendant still walks last, with someone from the other side who isn't paired yet.
  const spare = list => list.find(p => !used.has(p.id) && !JUNIOR_ROLES.includes(p.role));
  if (hl && !hr) hr = spare(R); else if (hr && !hl) hl = spare(L);
  const honor = hl || hr ? take(hl, hr, 'honor') : null;
  const heights = PEOPLE_GROUPS.party.details.find(x => x[0] === 'height')[3];
  const hv = p => heights.indexOf((p.details || {}).height);
  const order = list => list.length && list.every(p => hv(p) > 0) ? [...list].sort((x, y) => hv(x) - hv(y)) : list;
  const zip = jr => { const a = order(L.filter(p => !used.has(p.id) && JUNIOR_ROLES.includes(p.role) === jr)), b = order(R.filter(p => !used.has(p.id) && JUNIOR_ROLES.includes(p.role) === jr)); const out = []; for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(take(a[i], b[i], jr ? 'junior' : '')); return out; };
  const isHonor = x => [x.a, x.b].some(id => HONOR_ROLES.includes((party.find(p => p.id === id) || {}).role));
  const jr = zip(true), reg = zip(false);
  // Uneven sides: anyone walking solo leads the wedding party in, so the pairs stay together.
  const solo = x => !x.a || !x.b, lead = [...jr, ...requested.filter(x => !isHonor(x)), ...reg];
  return [...lead.filter(solo), ...lead.filter(x => !solo(x)), ...requested.filter(isHonor), ...(honor ? [honor] : [])];
}
function defaultProcessional(c, people) {
  const n1 = sideName(c, 'p1'), n2 = sideName(c, 'p2'), ps = people || [];
  const of = (g, side) => ps.filter(p => p.grp === g && (!side || (p.side || 'p1') === side || p.side === 'both'));
  const names = list => list.map(p => p.name).join(' & ');
  const off = ps.filter(p => p.grp === 'ceremony' && p.role === 'Officiant');
  const esc2 = list => list.map(p => (p.details || {}).escort).filter(Boolean).join(', ');
  // Order (Mak, Dec 16, 2026): officiant, ushers seating the family, the groom, the wedding party pairs, ring bearers, flower girls, the bride.
  const ush = ps.filter(p => p.grp === 'ceremony' && p.role === 'Usher');
  const steps = [];
  steps.push({ title: off.length ? names(off) + ' (officiant)' : 'Officiant', notes: 'Takes their place at the front' });
  steps.push({ title: ush.length ? 'Ushers: ' + names(ush) : 'Ushers', notes: 'Walk in and seat the family, grandparents first' });
  if (of('grandparents', 'p2').length) steps.push({ title: `${n2}’s grandparents: ${names(of('grandparents', 'p2'))}`, notes: esc2(of('grandparents', 'p2')) ? 'Escort: ' + esc2(of('grandparents', 'p2')) : 'Escorted by an usher or grandchild' });
  if (of('grandparents', 'p1').length) steps.push({ title: `${n1}’s grandparents: ${names(of('grandparents', 'p1'))}`, notes: esc2(of('grandparents', 'p1')) ? 'Escort: ' + esc2(of('grandparents', 'p1')) : 'Escorted by an usher or grandchild' });
  if (of('parents', 'p2').length) steps.push({ title: `${n2}’s parents: ${names(of('parents', 'p2'))}`, notes: 'Escorted by an usher to the front row' });
  if (of('parents', 'p1').length) steps.push({ title: `${n1}’s parents: ${names(of('parents', 'p1'))}`, notes: `Seated last, right before ${n2}. Whoever walks ${n1} down comes at the end.` });
  steps.push({ title: n2, notes: 'Takes their place at the front with the officiant' });
  steps.push({ title: 'Wedding party pairs walk in order', notes: 'Pair 1 first, honor attendants last. Start walking when the pair ahead is halfway down the aisle.' });
  const rb = ps.filter(p => p.grp === 'little' && p.role === 'Ring bearer'), fg = ps.filter(p => p.grp === 'little' && p.role === 'Flower girl');
  if (rb.length) steps.push({ title: `Ring bearer: ${names(rb)}`, notes: 'Carries a pillow with fake rings. The real rings stay with the best man.' });
  if (fg.length) steps.push({ title: `Flower girl: ${names(fg)}`, notes: 'A parent waits at the front row to scoop them up' });
  steps.push({ title: `${n1} walks down the aisle`, notes: 'Everyone stands. Who’s walking you down?' });
  return steps;
}
function defaultRecessional(c, people, pairs) {
  const n1 = sideName(c, 'p1'), n2 = sideName(c, 'p2'), ps = people || [];
  const steps = [{ title: `${n1} & ${n2}`, notes: 'Married! Pause at the end of the aisle for a kiss and a photo.' }];
  if (ps.some(p => p.grp === 'little')) steps.push({ title: 'Flower girl and ring bearer', notes: 'Walk out together, or with a parent' });
  const pc = (pairs || []).length;
  if (pc) steps.push({ title: 'Wedding party pairs, honor attendants first', notes: pc > 1 ? `Then the rest in reverse order, pair ${pc - 1} back to pair 1` : 'Arm in arm' });
  if (ps.some(p => p.grp === 'parents')) steps.push({ title: 'Parents', notes: `${n1}’s first, then ${n2}’s` });
  if (ps.some(p => p.grp === 'grandparents')) steps.push({ title: 'Grandparents', notes: 'With their escorts' });
  steps.push({ title: 'Officiant', notes: 'Last out. Guests wait for Mak’s cue to leave their seats.' });
  return steps;
}
const toMin = t => { const m = String(t || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?$/i); if (!m) return null; let h = Number(m[1]) % 12; if (/p/i.test(m[3])) h += 12; return h * 60 + Number(m[2] || 0); };
const fromMin = n => { n = ((n % 1440) + 1440) % 1440; const h = Math.floor(n / 60), mm = n % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// The night before, minute by minute (Mak, Dec 16, 2026: super specific, so nobody is guessing). Times count from the
// rehearsal start; Mak gets there first to set the space. A booked setup day rolls straight into this in one visit.
function defaultRehearsalRows(start) {
  const s0 = toMin(start); const at = m => s0 === null ? '' : fromMin(s0 + m);
  return [
    [-45, 'Mak arrives and sets the ceremony space', 'Walks it with the venue contact: the aisle, the entrances, where everyone stands at the front, where the family sits and the music cues. If you booked a setup day, setup rolls straight into this.'],
    [-15, 'Everyone arrives', 'Wedding party, parents and grandparents who are walking, the officiant, ushers and readers, and the flower girls and ring bearers with a parent. Restrooms, water, and phones away.'],
    [0, 'Welcome and the plan', 'Mak introduces herself and the officiant and goes over how the next hour runs. Everyone meets their walking partner.'],
    [5, 'Places at the front', 'Where everyone stands and how far apart, angled toward the couple. Bridesmaids hold bouquets at the belly button; groomsmen fold their hands in front.'],
    [15, 'Recessional practice', 'Easiest first: from the front, walk out in recessional order. The couple, flower girls and ring bearers, the pairs (honor attendants first), parents, grandparents, then the officiant.'],
    [20, 'Line up in walking order', 'Everyone heads to the back and lines up first to last, the same order as your walking order chart. Ushers practice seating the family.'],
    [25, 'Processional practice, round 1', 'From the top: officiant, ushers and family, the groom, wedding party pairs, ring bearers and flower girls, then the big entrance. Each pair starts when the pair ahead is halfway down the aisle.'],
    [35, 'Ceremony walk-through', 'The officiant runs the order: welcome, readings, vows, ring exchange, the kiss. Readers practice walking up, and the maid of honor practices taking the bouquet and fixing the dress.'],
    [45, 'Processional practice, round 2', 'One more time with the real music cues, all the way through to the recessional.'],
    [55, 'Final notes for tomorrow', 'Arrival and photo times, hair and makeup order, who holds the rings, bouquets and boutonnieres. Bring the marriage license, both rings, vows and tip envelopes tomorrow; Mak doesn’t collect anything tonight.'],
    [60, 'Rehearsal wraps', 'Head to the rehearsal dinner, if you’re having one. Get some sleep, tomorrow’s the big day!'],
  ].map(([m, title, notes]) => ({ time: at(m), title, notes }));
}
// The plan as sections: each pair, each processional and recessional step, and each line of the timeline.
function rehearsalSections(r, people) {
  const b = r.body || {}, byId = {}; (people || []).forEach(p => { byId[p.id] = p; });
  const face = (id, name, role) => { const p = byId[id], n = (p && walkName(p)) || name || ''; if (!n) return `<span class="pp solo"><span class="avatar"><span>–</span></span><b>Walks solo</b></span>`;
    const det = (p && p.details) || {}, ph = p && personIsPlaceholder(p);
    return `<span class="pp${ph ? ' todo' : ''}">${avatarHTML(p && (p.photo_thumb || p.photo), ph ? '?' : n[0], '')}<b>${esc(n)}</b><span class="sub">${esc(ph ? 'Name to come' : [(p && p.role) || role, det.knows].filter(Boolean).join(' · '))}</span></span>`; };
  const step = (x, i) => `<span style="flex:none;width:34px;font-weight:700;color:var(--tint);font-variant-numeric:tabular-nums">${i + 1}.</span><span class="grow"><b>${esc(x.title)}</b>${x.notes ? `<span class="sub">${esc(x.notes)}</span>` : ''}</span>`;
  const out = [];
  (b.pairs || []).forEach((x, i) => { const an = (byId[x.a] && walkName(byId[x.a])) || x.an || '', bn = (byId[x.b] && walkName(byId[x.b])) || x.bn || '';
    out.push({ key: 'pair' + i, head: i === 0 ? ['Walking together', 'In walking order: pair 1 walks first.'] : null, label: `Pair ${i + 1}: ${[an, bn].filter(Boolean).join(' & ') || 'open'}`,
      html: `<span class="pair"><span class="pair-n">${i + 1}</span>${face(x.a, x.an, x.ar)}<span class="amp">&amp;</span>${face(x.b, x.bn, x.br)}</span>` }); });
  (b.proc || []).forEach((x, i) => out.push({ key: 'proc' + i, head: i === 0 ? ['Processional', 'The walk in, in order.'] : null, label: `Processional ${i + 1}: ${x.title}`, html: step(x, i) }));
  (b.rec || []).forEach((x, i) => out.push({ key: 'rec' + i, head: i === 0 ? ['Recessional', 'The walk out, in order.'] : null, label: `Recessional ${i + 1}: ${x.title}`, html: step(x, i) }));
  (b.rows || []).forEach((x, i) => out.push({ key: 'row' + i, head: i === 0 ? ['Rehearsal timeline', ''] : null, label: [x.time, x.title].filter(Boolean).join(' · ') || 'Line ' + (i + 1),
    html: `<span style="flex:none;width:86px;font-weight:700;color:var(--tint);font-variant-numeric:tabular-nums">${esc(x.time)}</span><span class="grow"><b>${esc(x.title)}</b>${x.notes ? `<span class="sub">${esc(x.notes)}</span>` : ''}</span>` }));
  return out;
}
/* Walking order chart (Mak, Dec 16, 2026): every wedding portal's Rehearsal tab shows everyone who walks down the aisle,
   first to last: the officiant, the ushers (who seat the family), the groom, the wedding party in pairs (honor attendants
   last), ring bearers, flower girls, then the bride. It fills in as the couple adds people: their own "walking with"
   requests stay together and the rest are paired up automatically. Once Mak shares a rehearsal plan, its pairs are used.
   Tap anyone to open their card; the empty officiant, usher and flower girl spots are add buttons. */
const walkName = p => { const n = String((p && p.name) || '').trim(); return personIsPlaceholder(p) ? n.replace(/^add\s+(your\s+)?/i, '').replace(/^./, s => s.toUpperCase()) : n; };
// The steps, as data, so the screen and the PDF download show exactly the same order.
function walkSteps(c, people, pairs) {
  const ps = people || [], byId = {}; ps.forEach(p => { byId[p.id] = p; });
  const n1 = sideName(c, 'p1'), n2 = sideName(c, 'p2');
  const party = ps.filter(p => p.grp === 'party'), s1 = party.filter(p => p.side !== 'p2'), s2 = party.filter(p => p.side === 'p2');
  const groom = /^groomsm/.test(partyWord(c, 'p2', s2)), bride = /^bridesmaid/.test(partyWord(c, 'p1', s1));
  const role = (g, r) => ps.filter(p => p.grp === g && p.role === r);
  const per = p => ({ id: p.id, name: walkName(p), role: p.role || '', photo: p.photo_thumb || p.photo || '', todo: personIsPlaceholder(p) });
  const side = (id, name, r) => byId[id] ? per(byId[id]) : name ? { id: '', name, role: r || '', photo: '', todo: false } : null;
  const steps = [];
  const off = role('ceremony', 'Officiant'), ush = role('ceremony', 'Usher');
  steps.push({ lbl: 'Officiant', who: off.map(per), add: off.length ? null : { grp: 'ceremony', role: 'Officiant', label: 'Add your officiant' }, note: 'Takes their place at the front' });
  const fam = [], of = (g, sd) => ps.filter(p => p.grp === g && (p.side || 'p1') === sd);
  if (of('grandparents', 'p2').length) fam.push(`${n2}’s grandparents`);
  if (of('grandparents', 'p1').length) fam.push(`${n1}’s grandparents`);
  if (of('parents', 'p2').length) fam.push(`${n2}’s parents`);
  if (of('parents', 'p1').length) fam.push(`${n1}’s parents (seated last)`);
  steps.push({ lbl: ush.length === 1 ? 'Usher' : 'Ushers', who: ush.map(per), add: { grp: 'ceremony', role: 'Usher', label: ush.length ? 'Add an usher' : 'Add your ushers' },
    note: fam.length ? 'Walk in and seat the family: ' + fam.join(', then ') : 'Walk in and seat the family: grandparents first, then parents' });
  steps.push({ lbl: groom ? 'The groom' : n2, couple: n2, note: groom ? 'Takes his place at the front with the officiant' : 'Takes their place at the front with the officiant' });
  const list = (pairs || []).filter(x => x.a || x.b || x.an || x.bn);
  if (list.length) list.forEach((x, i) => {
    const a = side(x.a, x.an, x.ar), b = side(x.b, x.bn, x.br);
    const honor = [a, b].some(v => v && HONOR_ROLES.includes(v.role));
    steps.push({ pair: [a, b], first: i === 0, lbl: `Pair ${i + 1}${honor ? ' · honor attendants' : ''}${a && b ? '' : ' · walks solo'}` });
  });
  else steps.push({ lbl: 'Wedding party', note: 'Add your bridesmaids and groomsmen below, and your pairs show up here.' });
  const rb = role('little', 'Ring bearer'), fg = role('little', 'Flower girl');
  if (rb.length) steps.push({ lbl: rb.length > 1 ? 'Ring bearers' : 'Ring bearer', who: rb.map(per), note: 'Right before the flower girls' });
  if (fg.length) steps.push({ lbl: fg.length > 1 ? 'Flower girls' : 'Flower girl', who: fg.map(per), note: 'A parent waits at the front row to scoop them up' });
  if (!rb.length && !fg.length) steps.push({ lbl: 'Ring bearers & flower girls', add: { grp: 'little', role: '', label: 'Add a flower girl or ring bearer' }, note: 'Not having any? Just skip this one.' });
  steps.push({ lbl: bride ? 'The bride' : n1, couple: n1, note: 'Last down the aisle. Everyone stands!' });
  return { steps, n1, n2 };
}
function walkingOrderHTML(c, people, pairs) {
  const { steps, n1, n2 } = walkSteps(c, people, pairs);
  const av = v => avatarHTML(v.photo, v.todo ? '?' : (v.name || '?')[0], 'sm');
  const who = v => v.id ? `<button class="wk-p${v.todo ? ' todo' : ''}" data-person="${esc(v.id)}">${av(v)}<span class="wk-pn"><b>${esc(v.name)}</b>${v.todo ? '<span class="sub">Name to come</span>' : ''}</span></button>`
    : `<span class="wk-p">${av(v)}<span class="wk-pn"><b>${esc(v.name)}</b></span></span>`;
  const add = a => a ? `<button class="wk-add" data-add="${esc(a.grp)}" data-role="${esc(a.role)}"><span class="plus">+</span>${esc(a.label)}</button>` : '';
  const face = v => {
    if (!v) return `<span class="pp solo"><span class="avatar"><span>–</span></span><b>Walks solo</b></span>`;
    const inner = `${avatarHTML(v.photo, v.todo ? '?' : (v.name || '?')[0], '')}<b>${esc(v.name)}</b><span class="sub">${esc(v.todo ? 'Name to come' : v.role)}</span>`;
    return v.id ? `<button class="pp${v.todo ? ' todo' : ''}" data-person="${esc(v.id)}">${inner}</button>` : `<span class="pp">${inner}</span>`; };
  return `<div class="walk">${steps.map((s, i) => {
    const html = s.pair ? `<span class="pair">${face(s.pair[0])}<span class="amp">&amp;</span>${face(s.pair[1])}</span>`
      : s.couple ? who({ name: s.couple, photo: '', todo: false }) : (s.who || []).map(who).join('') + add(s.add);
    return `<div class="wk-step${s.pair ? ' is-pair' : ''}"><span class="wk-n">${i + 1}</span><div class="wk-body">
      <span class="wk-lbl">${esc(s.lbl)}</span>${s.first ? `<div class="wk-sides"><span>${esc(n1)}’s side</span><span>${esc(n2)}’s side</span></div>` : ''}${html ? `<div class="wk-who">${html}</div>` : ''}${s.note ? `<span class="wk-note">${esc(s.note)}</span>` : ''}</div></div>`; }).join('')}</div>`;
}

/* Timelines (Mak, Dec 16, 2026): a real timeline, a dot beside each time on one line, under her logo with the couple, the
   venue, its address and the hours. The rehearsal timeline and the wedding-day timeline use it, on screen and in the PDF. */
const LOGO_HTML = `<span class="tl-logo"><span class="m">M</span><span><b>MAK<span>(e)</span> It Happen</b><small>MOMENTS, LLC</small></span></span>`;
/* Sunset (Mak, Dec 16, 2026): every wedding timeline shows that day's sunset, so portraits land in golden hour.
   NOAA's sunrise/sunset formula for Dallas–Fort Worth, shown in Central time ("7:55 PM"). */
// The venue's side of the metroplex moves sunset a minute or two (Hotel Drover, Fort Worth: 5:48 PM on Jan 17, 2027, not 5:46).
const venueLng = c => { const v = String((c && c.venue) || ''); return /fort worth|stockyards|mule alley|aledo|weatherford|benbrook|granbury/i.test(v) ? -97.35 : /dallas|plano|frisco|mckinney|richardson|garland|irving/i.test(v) ? -96.8 : -97.1; };
function sunsetTime(iso, lat = 32.78, lng = -97.1) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); if (!m) return '';
  const y = +m[1], mo = +m[2], dd = +m[3], rad = Math.PI / 180;
  const n = Math.round((Date.UTC(y, mo - 1, dd) - Date.UTC(y, 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1 + 0.75);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  // 90.833° plus the horizon dip for DFW's ~200 m elevation, so it matches published tables (Fort Worth, Jan 17, 2027: 5:49–5:50 PM).
  const ha = Math.acos(Math.cos((90.833 + 0.0293 * Math.sqrt(200)) * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
  const t = new Date(Date.UTC(y, mo - 1, dd) + Math.round(720 - 4 * (lng - ha) - eq) * 60000);
  try { return t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }); } catch (e) { return ''; }
}
/* Password eye (Mak, Dec 17, 2026): tap the eye to see what you typed, tap again to hide it. */
const PW_EYE = ['<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'];
/* Newest version reminder (Mak, Dec 17, 2026): phones keep the portal's files for a few hours, so every time someone opens
   the portal or comes back to it, it checks the website for a newer version and, if there is one, shows a reminder with a
   Refresh button at the top of the screen. */
(function updateReminder() {
  const me = /portal\.js\?v=([\w.-]+)/.exec([...document.scripts].map(s => s.src || '').join(' '));
  if (!me || !window.fetch || /[?&]example\b/.test(location.search)) return;
  let shown = false, last = 0;
  const check = async () => {
    if (shown || document.hidden || Date.now() - last < 60000) return; last = Date.now();
    try {
      const html = await (await fetch(location.pathname, { cache: 'no-store' })).text();
      const now = /portal\.js\?v=([\w.-]+)/.exec(html);
      if (!now || now[1] === me[1]) return;
      shown = true;
      const bar = document.createElement('div'); bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;top:max(10px, env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box;width:min(520px, calc(100% - 24px));background:#1C1C1E;color:#fff;border-radius:14px;padding:10px 10px 10px 16px;box-shadow:0 8px 24px rgba(0,0,0,.25);font:500 15px/1.3 var(--font, system-ui)';
      bar.innerHTML = '<span>Your portal has an update. Refresh to see the newest version.</span><button type="button" style="flex:none;border:0;border-radius:10px;padding:9px 14px;background:#4FC9C0;color:#1C1C1E;font:600 15px var(--font, system-ui);cursor:pointer">Refresh</button>';
      bar.querySelector('button').addEventListener('click', () => location.reload());
      document.body.appendChild(bar);
    } catch (e) { /* offline: try again next time they come back */ }
  };
  setTimeout(check, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
})();
const venueSplit = v => { const t = String(v || '').trim(), i = t.indexOf(','); return i > 0 ? [t.slice(0, i).trim(), t.slice(i + 1).trim()] : [t, '']; };

// Admin Timeline tab (Dec 17, 2026): the main run of show and each person's schedule, with Add / Edit / Share.
function adminTimelinesHTML(c, d) {
  if (!isWedding(c)) return '';
  const ros = [...d.reviews].filter(r => r.kind === 'run-of-show').sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0];
  const sch = w => latestSchedules(d.reviews).find(r => (r.body || {}).who === w);
  const ns = coupleNames(c), nm = w => (w === 'p1' ? ns[0] : ns[1]) || (w === 'p1' ? 'Bride' : 'Groom');
  const row = (r, label, addAttr) => r
    ? `<button class="item" data-r="${esc(r.id)}"><span class="t"><b>${esc(label)}</b><span>${esc(r.title)} · v${esc(r.version || 1)} · ${(r.body && r.body.rows || []).length} rows</span></span>${statusPill(r.status, true)}</button>`
    : `<button class="item" ${addAttr}><span class="t"><b>${esc(label)}</b><span>Not added yet. Tap to add (saved as a draft only you see).</span></span><span class="pill dim">Add</span></button>`;
  return `<div class="section-title" style="margin-top:0">Their timelines</div><p class="dim" style="margin:0 0 8px;font-size:13px">Their Timeline tab shows the main run of show, then a drop-down with a PDF for each of them. They can add notes to all three on their Review tab. Drafts stay hidden until you share them.</p>
    <div class="items" style="margin-bottom:18px">${row(ros, 'Main run of show', 'data-add-ros')}${row(sch('p1'), nm('p1') + '’s schedule', 'data-add-sch="p1"')}${row(sch('p2'), nm('p2') + '’s schedule', 'data-add-sch="p2"')}</div>`;
}
function rosDraftAdminHTML(c, d) {
  const rd = ans(d.about).rosDraft, has = rd && Array.isArray(rd.rows) && rd.rows.length;
  const sent = (d.reviews || []).some(r => r.kind === 'run-of-show');
  if (!has) return sent ? '' : `<div class="actions" style="margin:0 0 14px"><button class="btn" id="rosDraftEdit">Put a timeline on their Timeline tab (draft)</button></div>`;
  return `<div class="section-title" style="margin-top:0">Timeline draft</div><div class="tip-card" style="margin-bottom:14px"><b>${esc(rd.title || 'Wedding day timeline')} · ${rd.rows.length} lines</b>
    <span class="dim">On ${esc(firstName(c.name) || 'their')}’s Timeline tab only: not on their Review tab, and no email went out. Edit it any time. When you’re happy with it, send it to their Review tab and they get an email to approve it.</span>
    <div class="actions" style="margin-top:10px"><button class="btn sm" id="rosDraftEdit">Edit the draft</button><button class="btn sm primary" id="rosDraftSend">Send to their Review tab</button><button class="btn sm danger" id="rosDraftDel">Remove draft</button></div></div>`;
}
function timelineCardHTML(t) {
  return `<div class="tl-card">
    <div class="tl-head">${LOGO_HTML}
      <div class="tl-title">${esc(t.title)}</div>
      ${t.names ? `<div class="tl-names">${esc(t.names)}</div>` : ''}
      ${t.day || t.hours || t.sunset ? `<div class="tl-meta">${[t.day, t.hours, t.sunset && 'Sunset ' + t.sunset].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
      ${t.venue || t.address ? `<div class="tl-meta">${[t.venue, t.address].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
    </div>
    ${(t.rows || []).length ? `<ol class="tl">${t.rows.map(x => `<li><span class="tl-time">${esc(x.time || '')}</span><span class="tl-dot" aria-hidden="true"></span><div class="tl-body"><b>${esc(x.title || '')}</b>${x.notes ? `<span>${esc(x.notes)}</span>` : ''}</div></li>`).join('')}</ol>` : `<p class="tl-empty">${esc(t.empty || 'Mak is filling in the times.')}</p>`}
  </div>`;
}

/* Downloads (Mak, Dec 16, 2026): the Rehearsal tab and the Timeline tab each download as a PDF with her logo, for the couple
   and anyone they share it with. Each tab leaves what it showed in DL; the PDF tool (jsPDF) loads only when someone taps. */
const DL = {};
let jsPDFp = null;
const loadJsPDF = () => jsPDFp || (jsPDFp = new Promise((ok, no) => {
  if (window.jspdf) return ok(window.jspdf);
  const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
  sc.onload = () => window.jspdf ? ok(window.jspdf) : (jsPDFp = null, no(new Error('The PDF maker didn’t load. Try again in a moment.')));
  sc.onerror = () => { jsPDFp = null; no(new Error('Couldn’t load the PDF maker. Check your connection and try again.')); };
  document.head.appendChild(sc);
}));
const pdfText = v => String(v ?? '').replace(/[‘’′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/&amp;/g, '&').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
const pdfFileName = (names, what) => (pdfText(names).replace(/&/g, 'and').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim() + ' ' + what).trim() + '.pdf';
async function downloadPDF(kind) {
  const x = DL[kind]; if (!x) return;
  const lib = await loadJsPDF();
  const doc = new lib.jsPDF({ unit: 'pt', format: 'letter' });
  const W = 612, H = 792, M = 50, BOT = H - 58;
  const INK = [17, 17, 17], TEAL = [18, 127, 119], AQUA = [79, 201, 192], MUTED = [102, 100, 97], DIM = [143, 140, 134], FRAME = [205, 235, 231], SEP = [236, 233, 227];
  const t = x.tl, TITLE = x.title || t.title; let y = M;
  const col = c => doc.setTextColor(c[0], c[1], c[2]);
  const font = (f, st, sz) => { doc.setFont(f, st); doc.setFontSize(sz); };
  const logo = (x0, y0) => {
    doc.setFillColor(AQUA[0], AQUA[1], AQUA[2]); doc.roundedRect(x0, y0, 30, 30, 7, 7, 'F');
    font('helvetica', 'bold', 19); col([34, 38, 42]); doc.text('M', x0 + 15, y0 + 21.5, { align: 'center' });
    const lx = x0 + 40; font('helvetica', 'bold', 16); col(INK); doc.text('MAK', lx, y0 + 15);
    let w = doc.getTextWidth('MAK'); col(AQUA); doc.text('(e)', lx + w, y0 + 15); w += doc.getTextWidth('(e)'); col(INK); doc.text(' It Happen', lx + w, y0 + 15);
    font('helvetica', 'bold', 6.5); col([154, 161, 162]); doc.text('MOMENTS, LLC', lx, y0 + 26, { charSpace: 1.4 });
  };
  const head = first => {
    logo(M, y);
    font('helvetica', 'normal', 8.5); col(DIM); doc.text(pdfText(t.names || ''), W - M, y + 12, { align: 'right' });
    doc.text(pdfText(first ? (CFG.SITE_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, '') : TITLE + ' (continued)'), W - M, y + 24, { align: 'right' });
    y += first ? 60 : 50;
    if (!first) return;
    font('times', 'italic', 28); col(TEAL); doc.text(pdfText(TITLE), M, y + 8); y += 30;
    if (t.names) { font('times', 'normal', 18); col(INK); doc.text(pdfText(t.names), M, y + 4); y += 20; }
    font('helvetica', 'normal', 10); col(MUTED);
    [[t.day, t.hours, t.sunset && 'Sunset ' + t.sunset], [t.venue, t.address]].forEach(l => { const s2 = l.filter(Boolean).join('  ·  '); if (s2) { doc.text(pdfText(s2), M, y + 4); y += 15; } });
    doc.setDrawColor(FRAME[0], FRAME[1], FRAME[2]); doc.setLineWidth(1); doc.line(M, y + 6, W - M, y + 6); y += 24;
  };
  const room = h => { if (y + h > BOT) { doc.addPage(); y = M; head(false); return true; } return false; };
  // A heading never sits alone at the bottom of a page: it moves with room for its first row.
  const section = (label, sub, next = 70) => {
    room(44 + next); doc.setDrawColor(TEAL[0], TEAL[1], TEAL[2]); doc.setLineWidth(0.8); doc.line(M, y + 3.5, M + 24, y + 3.5);
    font('helvetica', 'bold', 8.5); col(TEAL); doc.text(pdfText(label).toUpperCase(), M + 32, y + 6, { charSpace: 1.5 }); y += 16;
    if (sub) { font('helvetica', 'normal', 9); col(DIM); doc.text(pdfText(sub), M, y + 4); y += 14; }
    y += 6;
  };
  const avatar = (v, cx, cy, r) => {
    let drawn = false;
    if (v && v.photo && /^data:image\/(jpe?g|png)/i.test(v.photo)) {
      try { doc.saveGraphicsState(); doc.circle(cx, cy, r, null); doc.clip(); doc.discardPath(); doc.addImage(v.photo, /png/i.test(v.photo.slice(0, 20)) ? 'PNG' : 'JPEG', cx - r, cy - r, r * 2, r * 2); doc.restoreGraphicsState(); drawn = true; }
      catch (e) { try { doc.restoreGraphicsState(); } catch (e2) {} }
    }
    if (!drawn) { const g = v && v.todo ? [190, 187, 180] : INK; doc.setFillColor(g[0], g[1], g[2]); doc.circle(cx, cy, r, 'F'); font('times', 'bold', r * 0.95); col([255, 255, 255]); doc.text(v ? (v.todo ? '?' : pdfText(v.name || '?')[0] || '?') : '-', cx, cy + r * 0.33, { align: 'center' }); }
  };
  const wrap = (txt, w) => doc.splitTextToSize(pdfText(txt), w);
  head(true);
  if (x.walk) {
    section('Walking order', 'Everyone who walks down the aisle, first to last.');
    const { steps, n1, n2 } = x.walk, L = M + 34, mid = (L + W - M) / 2;
    steps.forEach((st, i) => {
      font('helvetica', 'normal', 9.5); const noteL = st.note ? wrap(st.note, W - M - L) : [];
      const h = (st.pair ? 58 : 34) + noteL.length * 12 + (st.first ? 14 : 0);
      room(h);
      doc.setFillColor(i === 0 || i === steps.length - 1 ? TEAL[0] : INK[0], i === 0 || i === steps.length - 1 ? TEAL[1] : INK[1], i === 0 || i === steps.length - 1 ? TEAL[2] : INK[2]);
      doc.circle(M + 10, y + 8, 9.5, 'F'); font('helvetica', 'bold', 9); col([255, 255, 255]); doc.text(String(i + 1), M + 10, y + 11.2, { align: 'center' });
      font('helvetica', 'bold', 7.5); col(TEAL); doc.text(pdfText(st.lbl).toUpperCase(), L, y + 6, { charSpace: 1.2 });
      let yy = y + 14;
      if (st.first) { font('helvetica', 'normal', 7); col(DIM); doc.text(pdfText(n1 + "'s side").toUpperCase(), L + (mid - L) / 2, yy + 6, { align: 'center', charSpace: 1 }); doc.text(pdfText(n2 + "'s side").toUpperCase(), mid + (W - M - mid) / 2, yy + 6, { align: 'center', charSpace: 1 }); yy += 14; }
      if (st.pair) {
        st.pair.forEach((v, k) => { const cx = k ? mid + 22 : L + 14;
          avatar(v, cx, yy + 15, 13);
          font('helvetica', 'bold', 11); col(v && !v.todo ? INK : MUTED); doc.text(pdfText(v ? v.name : 'Walks solo'), cx + 20, yy + 13);
          if (v) { font('helvetica', 'normal', 8.5); col(v.todo ? [138, 90, 0] : MUTED); doc.text(pdfText(v.todo ? 'Name to come' : v.role), cx + 20, yy + 25); } });
        font('times', 'italic', 16); col(TEAL); doc.text('&', mid - 4, yy + 19, { align: 'center' }); yy += 36;
      } else {
        const names = st.couple ? [st.couple] : (st.who || []).map(v => v.name + (v.todo ? ' (name to come)' : ''));
        font('helvetica', names.length ? 'bold' : 'italic', 11); col(names.length ? INK : DIM);
        const nl = wrap(names.length ? names.join(', ') : (st.add ? 'To be added' : ''), W - M - L);
        if (nl.length && nl[0]) { doc.text(nl, L, yy + 6); yy += nl.length * 13 + 2; }
      }
      if (noteL.length) { font('helvetica', 'normal', 9.5); col(MUTED); doc.text(noteL, L, yy + 5); yy += noteL.length * 12; }
      y = yy + 10;
      if (i < steps.length - 1) { doc.setDrawColor(SEP[0], SEP[1], SEP[2]); doc.setLineWidth(0.6); doc.line(L, y - 4, W - M, y - 4); }
    });
    y += 8;
  }
  if ((t.rows || []).length) {
    section(x.walk ? 'Rehearsal timeline' : 'Timeline', t.day ? pdfText(t.day) + (t.hours ? ', ' + pdfText(t.hours) : '') : '');
    const TX = M + 64, DX = M + 78, BX = M + 92, BW = W - M - BX; let prev = null;
    t.rows.forEach((r, i) => {
      font('helvetica', 'normal', 9.5); const nl = r.notes ? wrap(r.notes, BW) : [];
      font('helvetica', 'bold', 11); const tl = wrap(r.title || '', BW);
      const h = 8 + tl.length * 13 + nl.length * 12 + 14;
      room(h);
      font('helvetica', 'bold', 10); col(TEAL); doc.text(pdfText(r.time || ''), TX, y + 9, { align: 'right' });
      const pg = doc.getCurrentPageInfo().pageNumber;
      if (prev && prev.pg === pg) { doc.setDrawColor(FRAME[0], FRAME[1], FRAME[2]); doc.setLineWidth(1.2); doc.line(DX, prev.y + 5.5, DX, y + 0.5); }
      prev = { pg, y: y + 6 };
      doc.setFillColor(255, 255, 255); doc.circle(DX, y + 6, 5.2, 'F'); doc.setFillColor(AQUA[0], AQUA[1], AQUA[2]); doc.circle(DX, y + 6, 3.6, 'F');
      font('helvetica', 'bold', 11); col(INK); doc.text(tl, BX, y + 9); let yy = y + 9 + tl.length * 13;
      if (nl.length) { font('helvetica', 'normal', 9.5); col(MUTED); doc.text(nl, BX, yy + 1); }
      y += h;
    });
  }
  if ((x.rec || []).length) {
    section('Walking out', 'The recessional, in order.');
    x.rec.forEach((r, i) => {
      font('helvetica', 'normal', 9.5); const nl = r.notes ? wrap(r.notes, W - M - (M + 24)) : [];
      room(20 + nl.length * 12);
      font('helvetica', 'bold', 10); col(TEAL); doc.text(i + 1 + '.', M, y + 9);
      font('helvetica', 'bold', 11); col(INK); doc.text(pdfText(r.title || ''), M + 24, y + 9);
      if (nl.length) { font('helvetica', 'normal', 9.5); col(MUTED); doc.text(nl, M + 24, y + 22); }
      y += 20 + nl.length * 12;
    });
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setDrawColor(SEP[0], SEP[1], SEP[2]); doc.setLineWidth(0.6); doc.line(M, H - 40, W - M, H - 40);
    font('helvetica', 'normal', 8); col(DIM);
    doc.text(pdfText(`MAK(e) It Happen Moments, LLC  ·  ${CFG.EMAIL || ''}  ·  ${CFG.PHONE || ''}`), M, H - 26);
    doc.text(`Page ${i} of ${n}`, W - M, H - 26, { align: 'right' });
  }
  doc.save(pdfFileName(t.names, x.file));
}

/* Personal schedules (Mak, Dec 17, 2026): under the main run of show every portal shows a drop-down for the bride's own
   schedule and one for the groom's (or partner 1 / partner 2), each with its PDF. On the Review tab the couple can add notes
   to all of them. Stored as reviews with kind 'schedule' and body { who: 'p1' | 'p2', name, rows: [{ time, title, notes }] }. */
const latestSchedules = reviews => ['p1', 'p2'].map(w => [...(reviews || [])].filter(r => r.kind === 'schedule' && (r.body || {}).who === w)
  .sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0]).filter(Boolean);
function scheduleDropdownsHTML(c, d, baseTl) {
  const list = latestSchedules(d.reviews);
  Object.keys(DL).filter(k => k.startsWith('sch-')).forEach(k => delete DL[k]);
  if (!list.length) return '';
  const dlIco = ICONS.files.replace('<svg', '<svg width="20" height="20"');
  return `<div class="section-title">Your own schedules</div><p class="hub-note" style="margin-top:0">Just what each of you does, when and where. Save yours on your phone or print it the night before.</p>
    ${list.map(r => {
      const b = r.body || {}, name = b.name || (b.who === 'p2' ? 'Partner' : 'Bride'), rows = (b.rows || []).filter(x => x.time || x.title);
      const tl = Object.assign({}, baseTl, { title: name + '’s wedding day schedule', rows, hours: '' });
      DL['sch-' + b.who] = { file: 'Wedding Day Schedule - ' + name, tl };
      return `<details class="sch-dd"><summary><span class="grow"><b>${esc(name)}’s schedule</b><span class="sub">${rows.length} moments · PDF inside</span></span>${statusPill(r.status)}</summary>
        <div class="sch-in">${timelineCardHTML(tl)}
        <button class="btn block dl-btn" data-dl="sch-${esc(b.who)}" style="margin-top:10px">${dlIco} Download ${esc(name)}’s schedule (PDF)</button>
        <button class="btn ${r.status === 'pending' ? 'primary' : ''} block" data-review="${esc(r.id)}" style="margin-top:10px">${r.status === 'pending' ? 'Add notes or approve' : r.status === 'changes' ? 'See your requested changes' : 'Open it and your notes'}</button></div></details>`;
    }).join('')}`;
}
const sectionHeadHTML = h => h ? `<div class="rn-head"><b>${esc(h[0])}</b>${h[1] ? `<span>${esc(h[1])}</span>` : ''}</div>` : '';
// Rows grouped into lists, with a heading wherever a section starts a new part (pairs, processional…).
function sectionsHTML(secs, rowFn, cls = 'list') {
  let html = '', open = false;
  secs.forEach(x => { if (x.head || !open) { if (open) html += '</div>'; html += sectionHeadHTML(x.head) + `<div class="${cls}">`; open = true; } html += rowFn(x); });
  return html + (open ? '</div>' : '');
}
function reviewBodyHTML(r, people, comments) {
  const b = r.body || {};
  if (b.picks) return picksHTML(r, sentPicks(r, comments), true);
  if (hasTables(r)) return tbExtras(r) + tablesHTML(sentTables(r, comments), true);
  let html = '';
  if (r.kind === 'rehearsal') html += sectionsHTML(rehearsalSections(r, people), x => `<div class="row" style="align-items:flex-start">${x.html}</div>`);
  if (hasRows(r) && Array.isArray(b.rows) && b.rows.length) {
    html += `<div class="list">${b.rows.map(x => `<div class="row" style="align-items:flex-start"><span style="flex:none;width:86px;font-weight:700;color:var(--tint);font-variant-numeric:tabular-nums">${esc(x.time)}</span><span class="grow"><b>${esc(x.title)}</b>${x.notes ? `<span class="sub">${esc(x.notes)}</span>` : ''}</span></div>`).join('')}</div>`;
  }
  if (b.image_path) html += `<img class="st-result" data-path="${esc(b.image_path)}" alt="Design for your review">`;
  if (b.text) html += `<div class="doc">${String(b.text).split(/\n{2,}/).map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
  if (r.link) html += `<div><a class="btn sm" href="${esc(r.link)}" target="_blank" rel="noopener">Open the full document</a></div>`;
  return html || '<p class="empty">Nothing attached yet.</p>';
}
const STATUS = { pending: ['Needs your review', 'amber'], approved: ['Approved', 'ok'], changes: ['Changes requested', 'red'], draft: ['Draft · only you see it', 'dim'] };
const statusPill = (s, admin) => { const v = STATUS[s] || STATUS.pending; return `<span class="pill ${v[1]}">${admin && s === 'pending' ? 'Waiting on client' : v[0]}</span>`; };
function threadHTML(comments, clientName) {
  if (!comments.length) return '';
  return `<ul class="thread">${comments.sort(byDate('created_at')).map(c => `<li class="${c.author === 'client' ? 'client' : ''}"><span>${c.author === 'client' ? esc(firstName(clientName) || 'Client') : 'Mak'} · ${esc(fmtDateTime(c.created_at))}</span>${esc(c.body)}</li>`).join('')}</ul>`;
}
async function openFile(f) {
  try { const url = await DB.fileUrl(f); const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  catch (e) { toast(errMsg(e)); }
}

/* =====================================================================
   GETTING TO KNOW YOU + FAMILY & WEDDING PARTY (shared by the client view and Mak's admin)
   client_about: one row per client (couple photo + answers). client_people: one row per person.
   The database copies everything saved here to Mak's Client Book (portal_activity) and
   checks off the matching to-dos.
   ===================================================================== */
const isWedding = c => /wedding/i.test(((c && c.package) || '') + ' ' + ((c && c.event_type) || ''));
const coupleNames = c => [firstName(c.name) || 'You', firstName(c.partner)].filter(Boolean);
const sideName = (c, s) => s === 'p2' ? (firstName(c.partner) || 'Partner') : s === 'both' ? 'Both sides' : (firstName(c.name) || 'You');
const initials = c => coupleNames(c).map(n => n[0]).join(c.partner ? '&' : '').toUpperCase();
// The 5 fun questions are just for the main client (the bride), not the partner.
const knowNames = c => coupleNames(c).slice(0, 1);
const KNOW_Q = c => [
  ['drink', 'Your go-to drink order', 'Exactly how you take it: iced vanilla latte with oat milk, Diet Coke, a Celsius…'],
  ['snack', 'Favorite snack, salty or sweet?', 'Chips and queso, sour gummy worms, popcorn…'],
  ['flower', 'Favorite flower', 'Peonies! (And one you can’t stand, if there is one)'],
  ['song', 'Your getting-ready hype song', 'The song that gets you going'],
  ['morning', `One little thing that would make your ${isWedding(c) ? 'wedding' : 'event'} morning feel perfect`, 'A mimosa, a quiet minute, breakfast tacos…'],
];
const ALLERGY_Q = ['allergies', 'Any food allergies, or anything you can’t eat or drink?', 'None, or tell me so the snacks I bring are safe'];
const STORY_Q = [['met', 'How did you two meet?', ''], ['proposal', 'The proposal story', '']];
const MOMENTS_Q = c => isWedding(c) ? [
  ['memorial', 'Anyone you’d like to remember or honor?', 'A memorial chair, a photo table, a charm on the bouquet…'],
  ['dances', 'Special dances', 'Father-daughter, mother-son, an anniversary dance…'],
  ['traditions', 'Traditions or customs', 'Unity candle, sand ceremony, cultural or religious traditions…'],
  ['heirlooms', 'Heirlooms or “something borrowed”', 'Grandma’s ring, Mom’s veil…'],
  ['surprises', 'Surprises or private moments', 'A first look with Dad, letters, a gift exchange… (If it’s a surprise for your partner, text Mak instead!)'],
  ['other', 'Anything else that would make the day feel like you', ''],
] : [
  ['honor', 'Who are we celebrating?', 'The guest of honor, and anything special about them'],
  ['surprises', 'Surprises or special moments', 'A toast, a slideshow, a surprise guest…'],
  ['other', 'Anything else that would make the day feel like you', ''],
];
const PEOPLE_GROUPS = {
  parents: { title: 'Parents', add: 'Add a parent', roles: ['Mom', 'Dad', 'Stepmom', 'Stepdad', 'Guardian'], sided: true,
    details: [['notes', 'Anything Mak should know', 'text']] },
  grandparents: { title: 'Grandparents', add: 'Add a grandparent', roles: ['Grandma', 'Grandpa', 'Step-grandparent', 'Great-grandparent'], sided: true,
    details: [['attending', 'Coming to the wedding?', 'select', ['', 'Yes', 'Not sure yet', 'Can’t make it']], ['seat', 'Save them a seat up front', 'check'], ['escort', 'Being escorted down the aisle? By whom?', 'text'], ['help', 'Need help walking, a wheelchair or a ramp?', 'text'], ['notes', 'Anything else', 'text']] },
  vip: { title: 'Other VIPs', add: 'Add a VIP', note: 'Godparents, someone giving a toast, a special guest…', roles: ['Guest of honor', 'Godparent', 'Giving a toast', 'Special guest'], sided: false,
    details: [['notes', 'Anything Mak should know', 'text']] },
  party: { title: 'Wedding party', add: 'Add someone', roles: ['Maid of honor', 'Matron of honor', 'Bridesmaid', 'Junior bridesmaid', 'Best man', 'Groomsman', 'Junior groomsman', 'Bridesman', 'Groomswoman'], sided: true,
    details: [['walks', 'Walking down the aisle with', 'text'], ['knows', 'How do you know them? (sister, college roommate…)', 'text'], ['together', 'Dating or married to someone in the wedding party? Who?', 'text'], ['height', 'About how tall? (helps Mak pair people up)', 'select', ['', 'Under 5′4″', '5′4″ to 5′7″', '5′8″ to 5′11″', '6′0″ or taller']], ['hair', 'Getting hair & makeup done with you?', 'select', ['', 'Yes', 'No', 'Not sure yet']], ['attire', 'Suit or tux', 'select', ['', 'Renting · not fitted yet', 'Renting · fitted', 'Renting · picked up', 'Wearing their own', 'Not wearing a suit']], ['rings', 'Holding the rings', 'check'], ['notes', 'Anything to know (pregnant, bringing a baby, needs to sit…)', 'text']] },
  little: { title: 'Flower girls & ring bearers', add: 'Add a flower girl or ring bearer', roles: ['Flower girl', 'Ring bearer'], sided: false, phone: 'Parent’s phone',
    details: [['parent', 'Parent’s name', 'text'], ['walks', 'Walking with', 'text'], ['notes', 'Anything to know', 'text']] },
  ceremony: { title: 'Officiant, ushers & readers', add: 'Add your officiant, an usher or a reader', roles: ['Officiant', 'Usher', 'Reader', 'Musician'], sided: false,
    details: [['email', 'Email', 'text'], ['notes', 'Anything to know (officiant: are they licensed in Texas, and who files the marriage license?)', 'text']] },
};
// Colors & vision: a palette they tap together, their Pinterest board and inspiration photos.
const COLOR_PRESETS = [['Sage green', '#9CAF88'], ['Eucalyptus', '#5F7F6B'], ['Emerald', '#1F6F50'], ['Dusty blue', '#8AA1B4'], ['Slate blue', '#5B7290'], ['Navy', '#1F2A44'], ['Blush', '#F2C4C0'], ['Dusty rose', '#C98B8B'], ['Mauve', '#B08493'], ['Burgundy', '#6D1A2B'], ['Terracotta', '#C46A4A'], ['Rust', '#A44A2A'], ['Mustard', '#D4A017'], ['Champagne', '#E9D8B4'], ['Gold', '#C9A227'], ['Ivory', '#FFFFF0'], ['White', '#FFFFFF'], ['Black', '#1C1C1E'], ['Lavender', '#C8B6E2'], ['Robin’s egg', '#96D4CF']];
const hexOk = h => /^#[0-9a-f]{6}$/i.test(String(h || ''));
const palette = a => ((a.vision || {}).colors || []).filter(x => x && hexOk(x.hex));
const inspoFiles = (files, tag = 'inspiration') => (files || []).filter(f => f.tag === tag).sort(byDate('created_at')).reverse();
// A small copy of each inspiration photo travels to the Client Book with the upload.
function makeThumb(file, max = 320) {
  return new Promise(ok => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.72)); };
    img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
    img.src = url;
  });
}
async function uploadInspiration(clientId, file, by, tag = 'inspiration') {
  const thumb = /^image\//.test(file.type || '') ? await makeThumb(file) : null;
  return DB.upload(clientId, file, by, tag, thumb ? { thumb } : null);
}
const ROLE_RANK = ['Maid of honor', 'Matron of honor', 'Best man', 'Bridesmaid', 'Groomsman', 'Bridesman', 'Groomswoman', 'Junior bridesmaid', 'Junior groomsman', 'Mom', 'Dad', 'Stepmom', 'Stepdad', 'Officiant'];
const roleRank = p => { const i = ROLE_RANK.indexOf(p.role); return i < 0 ? 99 : i; };
const sideRank = p => ({ p1: 0, p2: 1, both: 2 })[p.side || 'p1'] ?? 3;
const byPerson = (a, b) => sideRank(a) - sideRank(b) || roleRank(a) - roleRank(b) || (a.sort || 0) - (b.sort || 0) || String(a.created_at || '').localeCompare(String(b.created_at || ''));
const ans = about => (about && about.answers) || {};
// Steps Mak saved for later: off the client's portal and calendar until she taps Show (Mak, Dec 17, 2026). Kept in client_about.answers.savedSteps.
const savedSteps = about => (Array.isArray(ans(about).savedSteps) ? ans(about).savedSteps : []).filter(x => x && x.title);
function savedStepsHTML(c, d) {
  const list = savedSteps(d.about); if (!list.length) return '';
  const who = esc(firstName(c.name) || 'them'), cut = t => { t = String(t || ''); return t.length > 140 ? t.slice(0, 137).trimEnd() + '…' : t; };
  return `<div class="section-title" style="margin-top:18px">Saved for later · hidden from ${who}</div><p class="dim" style="margin:0 0 10px;font-size:13px">These aren’t on ${who}’s portal or calendar. Tap Show to put one back on their timeline.</p>`
    + `<div class="list">${list.map((x, i) => `<div class="row"><span class="grow"><b>${esc(x.title)}</b><span class="sub">${x.due_date ? 'Due ' + esc(fmtDate(x.due_date)) + ' · ' : ''}${x.owner === 'mak' ? 'Mak' : 'Client to-do'}${x.detail ? ' · ' + esc(cut(x.detail)) : ''}</span></span>`
    + `<span class="actions" style="flex-wrap:nowrap;margin:0"><button class="btn sm primary" data-show-step="${i}">Show</button><button class="btn sm danger" data-drop-step="${i}">Delete</button></span></div>`).join('')}</div>`;
}
const filled = v => !!String(v ?? '').trim();
const knowCount = (c, a, k) => KNOW_Q(c).filter(q => filled((a[k] || {})[q[0]])).length;
function personLabel(c, p) {
  const g = PEOPLE_GROUPS[p.grp] || PEOPLE_GROUPS.vip;
  if ((p.grp === 'parents' || p.grp === 'grandparents') && p.role && p.side !== 'both') return sideName(c, p.side || 'p1') + '’s ' + p.role.toLowerCase();
  return p.role || g.title.replace(/s$/, '');
}
// "6 bridesmaids", "6 groomsmen": from the roles they picked, else bride side / groom side.
function partyWord(c, side, list) {
  const n = list.length, roles = list.map(p => p.role || '').join(' ');
  const groom = /groom|best man/i.test(roles), bride = /maid|matron|bride/i.test(roles);
  const w = groom && !bride ? 'groomsm' : bride && !groom ? 'bridesmaid' : side === 'p2' ? 'groomsm' : 'bridesmaid';
  return w === 'groomsm' ? (n === 1 ? 'groomsman' : 'groomsmen') : (n === 1 ? 'bridesmaid' : 'bridesmaids');
}
function personFacts(p) {
  const x = p.details || {};
  return [p.phone, x.attending && 'Coming: ' + x.attending, x.seat && 'Seat up front', x.escort && 'Escort: ' + x.escort, x.help, x.walks && 'Walks with ' + x.walks,
    x.hair === 'Yes' && 'Hair & makeup', x.attire, x.rings && 'Holding the rings', x.parent && 'Parent: ' + x.parent, x.email, x.instagram && '@' + x.instagram, x.facebook && !x.instagram && 'Facebook'].filter(Boolean);
}
// Instagram and Facebook: keep just the handle (or a Facebook profile link) and show tap-to-open links.
function socialHandle(v) {
  let s = String(v || '').trim();
  if (!s) return '';
  const fbId = s.match(/profile\.php\?id=(\d+)/i);
  if (fbId) return 'profile.php?id=' + fbId[1];
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.|web\.)/i, '').replace(/^(instagram\.com|facebook\.com|fb\.com|instagr\.am)\//i, '');
  s = s.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^@+/, '').split('/')[0];
  return s.replace(/\s+/g, '').slice(0, 60);
}
const socialUrl = (net, h) => !h ? '' : (net === 'instagram' ? 'https://www.instagram.com/' : 'https://www.facebook.com/') + encodeURI(h);
const socialLinksHTML = det => [['instagram', 'Instagram'], ['facebook', 'Facebook']].filter(([k]) => det && det[k])
  .map(([k, l]) => `<a class="soc" href="${esc(socialUrl(k, det[k]))}" target="_blank" rel="noopener">${l}: ${k === 'instagram' ? '@' : ''}${esc(det[k])}</a>`).join('');
// Pings the email script so approvals, notes and replies go out right away (it also runs every 5 minutes on its own).
function pingNotify() { if (!CFG.NOTIFY_URL) return; try { fetch(CFG.NOTIFY_URL, { mode: 'no-cors', keepalive: true }).catch(() => {}); } catch (e) {} }
function avatarHTML(src, text, cls = '', attrs = '') {
  return `<span class="avatar ${cls}" ${attrs}>${src ? `<img alt="" src="${esc(src)}">` : `<span>${esc(text || '')}</span>`}</span>`;
}
function aboutStatus(c, about, people, files) {
  const a = ans(about), ns = coupleNames(c), done = a.done || {};
  const know = knowNames(c).map(n => ({ n, k: 'p1', count: knowCount(c, a, 'p1') }));
  const wedding = isWedding(c);
  const party = people.filter(p => p.grp === 'party'), fam = people.filter(p => ['parents', 'grandparents', 'vip'].includes(p.grp));
  const rows = [
    { key: 'photo', go: 'about', title: `Add your photo`, sub: about && about.photo ? 'Looking good!' : 'An engagement photo is perfect', done: !!(about && about.photo) },
    { key: 'know', go: 'about', title: 'Answer 5 fun questions', sub: know.map(x => `${x.count} of 5 answered`).join(' · '), done: know.every(x => x.count >= 5) },
    wedding ? { key: 'people', go: 'vendors', seg: 'family', title: 'Add your family & wedding party', sub: [fam.length && `${fam.length} family & VIPs`, ...['p1', 'p2'].map(s => { const l = party.filter(p => (p.side || 'p1') === s); return l.length ? l.length + ' ' + partyWord(c, s, l) : ''; })].filter(Boolean).join(' · ') || 'Parents, grandparents, bridesmaids and groomsmen', done: !!done.people }
      : { key: 'people', go: 'vendors', seg: 'vip', title: 'Add your VIPs', sub: fam.length ? `${fam.length} added` : 'The guest of honor and key people', done: !!done.people },
    { key: 'vision', go: 'about', anchor: 'vision', title: 'Your colors, vision & venue', sub: (() => { const pl = palette(a), n = inspoFiles(files).length, vn = inspoFiles(files, 'venue').length, pin = filled((a.vision || {}).pinterest), web = filled((a.vision || {}).website), inv = filled((a.vision || {}).invite), vc = filled((a.venue || {}).name), vt = filled((a.venue || {}).dayIn) || filled((a.venue || {}).guestsOut), sp = spacesInfo(c, a).answered; return [pl.length && pl.map(x => x.name).join(', '), n && `${n} inspiration photo${n === 1 ? '' : 's'}`, pin && 'Pinterest board ✓', web && (wedding ? 'Wedding website ✓' : 'Event website ✓'), inv && 'Invitation ✓', vc && 'Venue contact ✓', vt && 'Venue times ✓', sp && 'Spaces ✓', vn && `${vn} venue photo${vn === 1 ? '' : 's'}`].filter(Boolean).join(' · ') || `Your colors, Pinterest board, ${wedding ? 'wedding' : 'event'} website, inspiration photos, your venue contact, venue times and spaces`; })(), done: palette(a).length > 0 || filled((a.vision || {}).describe) },
    wedding ? { key: 'honeymoon', go: 'about', anchor: 'honeymoon', title: 'Your honeymoon', sub: honeymoonSub(a.honeymoon || {}), done: filled((a.honeymoon || {}).where) || /^not taking/i.test((a.honeymoon || {}).plans || '') } : null,
    { key: 'moments', go: 'about', anchor: 'moments', title: wedding ? 'Special moments & your day-of point person' : 'Special moments & your point person', sub: filled((a.dayof || {}).name) ? 'Point person: ' + a.dayof.name : 'Grandparents, traditions, who Mak calls on the day', done: !!done.moments },
  ];
  const list = rows.filter(Boolean);
  return { rows: list, left: list.filter(r => !r.done).length };
}
// Photos are cropped to a circle on the phone and saved small: 600px for the portal, 200px for the Client Book.
function cropPhoto(file) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast('That file is not a photo this phone can open. Try a JPG or a screenshot.'); resolve(null); };
    img.onload = () => {
      const F = 280, base = Math.max(F / img.naturalWidth, F / img.naturalHeight);
      let z = 1, ox = 0, oy = 0;
      const m = modal(`<header><div><div class="eyebrow">Your photo</div><h2>Move and zoom</h2></div><button class="btn ghost sm" data-close>Cancel</button></header>
        <div class="crop" id="crop"><img id="cropImg" alt="" src="${esc(url)}"></div>
        <label class="f" style="align-items:stretch">Zoom<input type="range" class="zoom" id="cropZ" min="1" max="3" step="0.01" value="1"></label>
        <p class="dim" style="margin:0;text-align:center;font-size:15px">Drag the photo to center it in the circle.</p>
        <div class="actions"><button class="btn primary block" id="cropOk">Use this photo</button></div>`);
      const box = m.querySelector('#crop'), im = m.querySelector('#cropImg');
      const geo = () => {
        const fs = box.clientWidth || F, s = base * z * (fs / F), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        ox = Math.max(-(dw - fs) / 2, Math.min((dw - fs) / 2, ox)); oy = Math.max(-(dh - fs) / 2, Math.min((dh - fs) / 2, oy));
        return { fs, dw, dh, left: (fs - dw) / 2 + ox, top: (fs - dh) / 2 + oy };
      };
      const draw = () => { const g = geo(); Object.assign(im.style, { width: g.dw + 'px', height: g.dh + 'px', left: g.left + 'px', top: g.top + 'px' }); };
      draw();
      let drag = null;
      box.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ox, oy }; box.setPointerCapture(e.pointerId); });
      box.addEventListener('pointermove', e => { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); });
      box.addEventListener('pointerup', () => { drag = null; });
      box.addEventListener('pointercancel', () => { drag = null; });
      m.querySelector('#cropZ').addEventListener('input', e => { z = Number(e.target.value) || 1; draw(); });
      m.closest('.modal-bg').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.classList.contains('modal-bg')) { URL.revokeObjectURL(url); resolve(null); } });
      m.querySelector('#cropOk').addEventListener('click', () => {
        const g = geo(), out = (S, q) => { const cv = document.createElement('canvas'); cv.width = cv.height = S; const k = S / g.fs; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, S, S); cx.drawImage(img, g.left * k, g.top * k, g.dw * k, g.dh * k); return cv.toDataURL('image/jpeg', q); };
        const res = { photo: out(600, 0.84), thumb: out(200, 0.8) };
        URL.revokeObjectURL(url); closeModal(); resolve(res);
      });
    };
    img.src = url;
  });
}
const ABOUT_DB_MSG = 'This part of the portal needs its database update first. Text Mak at ' + (CFG.PHONE || '') + ' and she’ll fix it.';
const aboutErr = (e, admin) => /client_about|client_people|schema cache|relation|does not exist|policy|permission|row-level/i.test(errMsg(e)) ? (admin ? 'Run the portal database update Claude gave you in Supabase first.' : ABOUT_DB_MSG) : errMsg(e);
function qInput(path, [k, label, ph], val, area) {
  return `<label class="f">${esc(label)}${area ? `<textarea data-ans="${path}.${k}" rows="2" placeholder="${esc(ph)}">${esc(val || '')}</textarea>` : `<input type="text" data-ans="${path}.${k}" value="${esc(val || '')}" placeholder="${esc(ph)}">`}</label>`;
}
/* Venue times (Dec 2026): when we can get in and when everyone has to be out, kept in client_about.answers.venue
   (dayIn, guestsOut, allOut on the day; setupIn, setupOut on a setup day; rehStart for the rehearsal).
   The day before asks for setup-day times only when their timeline has a setup step in the 3 days before
   (like "Friday decor setup"); otherwise that day is left for the rehearsal time. */
const REH_STEP = /^(ceremony )?rehearsal\b/i;
function setupStep(c, ms) {
  const ev = c.event_date ? String(c.event_date).slice(0, 10) : '';
  if (!ev) return null;
  return (ms || []).filter(m => { const dt = String(m.due_date || '').slice(0, 10); return dt && dt < ev && dt >= addDays(ev, -3) && /\bset[ -]?up\b|\bload[ -]?in\b/i.test(m.title || ''); })
    .sort(byDate('due_date')).pop() || null;
}
function venueBits(c, about, ms) {
  const v = ans(about).venue || {}, ev = c.event_date ? String(c.event_date).slice(0, 10) : '', su = setupStep(c, ms);
  const rs = (ms || []).find(m => REH_STEP.test(m.title || '') && m.due_date);
  const setupDate = su ? String(su.due_date).slice(0, 10) : '';
  const rehDate = !isWedding(c) || !ev ? '' : su ? setupDate : rs ? String(rs.due_date).slice(0, 10) : addDays(ev, -1);
  return { v, ev, su, setupDate, rehDate,
    day: [v.dayIn && 'in at ' + v.dayIn, v.guestsOut && 'guests out by ' + v.guestsOut, v.allOut && 'everything out by ' + v.allOut].filter(Boolean).join(' · '),
    setup: [v.setupIn && 'in at ' + v.setupIn, v.setupOut && 'out by ' + v.setupOut].filter(Boolean).join(' · '),
    reh: isWedding(c) && v.rehStart ? 'Rehearsal starts at ' + v.rehStart : '' };
}
// The venue-times line for one calendar step: the wedding day, the setup step or the rehearsal step.
function venueNoteFor(vb, m, big) {
  if (big) return vb.day ? 'Venue: ' + vb.day : '';
  if (vb.su && m && m.id === vb.su.id) return [vb.setup && 'Venue for setup: ' + vb.setup, vb.reh].filter(Boolean).join(' · ');
  if (m && REH_STEP.test(m.title || '') && !vb.su) return vb.reh;
  return '';
}
const withNote = (note, text, sep) => [note, text].filter(Boolean).join(sep || ' · ');
// A short list of the venue times they've filled in (or a nudge to add them), for the Timeline tabs.
function venueTimesRows(c, about, ms, admin) {
  const vb = venueBits(c, about, ms), day = iso => fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric' });
  const before = [vb.setup && 'Setup: ' + vb.setup, vb.reh].filter(Boolean).join(' · ');
  const rows = [before && [day(vb.su ? vb.setupDate : vb.rehDate), before], vb.day && [day(vb.ev), vb.day[0].toUpperCase() + vb.day.slice(1)]].filter(Boolean);
  const go = admin ? 'data-tab="about" data-anchor="venueTimes"' : 'data-go="about" data-anchor="venueTimes"';
  if (!rows.length) return `<div class="list"><button class="row with-icon" ${go}><span class="ico">${ICONS.cal}</span><span class="grow"><b>${admin ? 'No venue times yet' : 'Add your venue times'}</b><span class="sub">${admin ? 'When you can get in, when guests have to be out and when everything has to be out. They add them on Let Mak get to know you, or you can on About &amp; family.' : 'When can we get in, and when does everyone have to be out? I build your timeline around them.'}</span></span><span class="chev"></span></button></div>`;
  return `<div class="list vt-list">${rows.map(([t, x]) => `<button class="row with-icon" ${go}><span class="ico">${ICONS.cal}</span><span class="grow"><b>${esc(t)}</b><span class="sub">${esc(x)}</span></span><span class="chev"></span></button>`).join('')}</div>`;
}
function venueTimesHTML(c, a, admin, ms) {
  const vb = venueBits(c, { answers: a }, ms), v = vb.v, wedding = isWedding(c), who = admin ? 'Their' : 'Your';
  const day = iso => iso ? fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  const head = (t, s) => `<span class="f-label vt-day">${esc(t)}<span class="vt-tag">${esc(s)}</span></span>`;
  const reh = wedding ? qInput('venue', ['rehStart', 'Rehearsal starts at (if you’re having one)', '5:00 PM'], v.rehStart) : '';
  const before = vb.su
    ? `${head(day(vb.setupDate), 'Setup day')}<div class="form-grid">${qInput('venue', ['setupIn', 'We can get in at', '10:00 AM'], v.setupIn)}${qInput('venue', ['setupOut', 'We have to be out by', '8:00 PM'], v.setupOut)}</div>${reh}`
    : wedding ? `${head(day(vb.rehDate) || 'The day before', 'Rehearsal')}${reh}` : '';
  const why = admin ? (vb.su ? `The setup day shows because their timeline has “${esc(vb.su.title)}”.` : wedding ? 'No setup step on their timeline, so the day before only asks for the rehearsal time. To ask for setup-day times, add a timeline step with “setup” in its name.' : '') : '';
  return `<div class="section-title" id="venueTimes">${who} venue times</div>
    <div class="qcard vt-card"><p class="dim" style="margin:0;font-size:15px">${admin ? 'When you can get in and when everyone has to be out. ' + why : 'When can we get in, and when does everyone have to be out? It’s in your venue contract, or just ask your venue coordinator. I build your whole timeline around these times.'}</p>
      ${before}
      ${head(day(vb.ev) || (wedding ? 'Your wedding day' : 'Your event day'), wedding ? 'Wedding day' : 'Event day')}
      <div class="form-grid">${qInput('venue', ['dayIn', 'We can get in at', '9:00 AM'], v.dayIn)}${qInput('venue', ['guestsOut', 'Guests need to be out by', '11:00 PM'], v.guestsOut)}</div>
      ${qInput('venue', ['allOut', 'Everything out by (vendors, decor, teardown)', '12:00 AM (midnight)'], v.allOut)}
    </div>`;
}
/* Spaces (Dec 2026): every space they're using (ceremony, cocktail hour, dinner, dancing, plus any they add),
   just inside or outside and where it is, so Mak knows every spot she's helping set up (Mak, Dec 7, 2026: keep it
   simple, no "not having one" and no "do you want help", they all need help with setup).
   Kept in client_about.answers.spaces = { list: [{ id, label, where: 'inside' | 'outside' | '', place }], rain }. */
const SPACE_DEFAULTS = {
  wedding: [['ceremony', 'Ceremony'], ['cocktail', 'Cocktail hour'], ['dinner', 'Dinner (dining hall)'], ['dancing', 'Dancing (dance floor)']],
  event: [['main', 'Main event space'], ['cocktail', 'Cocktails & mingling'], ['dinner', 'Dinner'], ['dancing', 'Dancing & entertainment']],
};
const SPACE_IDS = new Set([...SPACE_DEFAULTS.wedding, ...SPACE_DEFAULTS.event].map(x => x[0]));
const SPACE_PH = { ceremony: 'The lawn by the pond (or the church’s name if it’s somewhere else)', cocktail: 'The patio', dinner: 'The barn', dancing: 'Same room as dinner', main: 'The ballroom' };
const spaceWhere = x => x && (x.where === 'inside' || x.where === 'outside') ? x.where : '';
function spacesList(c, a) {
  const s = (a && a.spaces) || {}, saved = Array.isArray(s.list) ? s.list.filter(x => x && x.id) : [];
  if (saved.length) return saved;
  return SPACE_DEFAULTS[isWedding(c) ? 'wedding' : 'event'].map(([id, label]) => ({ id, label, where: '', place: '' }));
}
const spaceName = x => String((x && x.label) || '').trim() || 'Another space';
const spaceShort = x => spaceName(x).replace(/\s*\(.*\)$/, '');
function spacesInfo(c, a) {
  const list = spacesList(c, a), used = list.filter(x => spaceWhere(x) || filled(x.place));
  const norm = t => String(t || '').trim().toLowerCase();
  const cer = used.find(x => x.id === 'ceremony');
  // The ceremony and another space in the same spot means a room flip after the ceremony.
  const flip = cer && norm(cer.place) ? used.filter(x => x.id !== 'ceremony' && norm(x.place) === norm(cer.place)) : [];
  return { list, used, cer, flip, out: used.filter(x => spaceWhere(x) === 'outside'), answered: used.length > 0, rain: ((a && a.spaces) || {}).rain || '' };
}
// One line: "4 spaces to set up · ceremony outside · room flip after the ceremony".
function spacesSummary(c, a, admin) {
  const s = spacesInfo(c, a);
  if (!s.answered) return '';
  return [s.used.length + (s.used.length === 1 ? ' space' : ' spaces') + (admin ? ' to set up' : ''),
    s.cer && spaceWhere(s.cer) && 'ceremony ' + spaceWhere(s.cer),
    s.flip.length && 'room flip after the ceremony'].filter(Boolean).join(' · ');
}
// A space in a few words: "Outside · The lawn".
const spaceLine = x => [spaceWhere(x) === 'inside' ? 'Inside' : spaceWhere(x) === 'outside' ? 'Outside' : '', filled(x.place) && String(x.place).trim()].filter(Boolean).join(' · ');
function spaceRowHTML(x) {
  const custom = !SPACE_IDS.has(x.id), w = spaceWhere(x);
  const chip = (v, label) => `<button type="button" class="chip" data-sp-where="${v}" aria-pressed="${w === v}">${esc(label)}</button>`;
  return `<div class="sp-row" data-sp="${esc(x.id)}" data-label="${esc(x.label || '')}">
      ${custom ? `<div class="sp-name"><input type="text" class="sp-label" value="${esc(x.label || '')}" placeholder="Name it: getting-ready suites, kids’ room, after-party…" aria-label="Name of this space"><button type="button" class="sp-del">Remove</button></div>` : `<b class="sp-title">${esc(x.label)}</b>`}
      <div class="chips" role="group" aria-label="Inside or outside">${chip('inside', 'Inside')}${chip('outside', 'Outside')}</div>
      <label class="f">Where is it?<input type="text" class="sp-place" value="${esc(x.place || '')}" placeholder="${esc(SPACE_PH[x.id] || 'The garden room')}"></label>
    </div>`;
}
function spacesHTML(c, a, admin) {
  const s = spacesInfo(c, a), saved = Array.isArray(((a && a.spaces) || {}).list) && a.spaces.list.length;
  const sum = spacesSummary(c, a, admin);
  return `<div class="section-title" id="spaces">${admin ? 'Their' : 'Your'} spaces</div>
    <div class="qcard sp-card"><p class="dim" style="margin:0;font-size:15px">${admin
      ? 'Every space they’re using, inside or outside, so you know every spot you’re helping set up. You can fill this in for them too.'
      : 'Where is everything happening? For each space, just tap inside or outside and tell me where it is, so I know every spot we’re setting up.'}</p>
      <p class="sp-sum"${sum ? '' : ' hidden'}>${esc(sum)}</p>
      <input type="hidden" data-ans="spaces.list" data-json data-skipempty value="${saved ? esc(JSON.stringify(s.list)) : ''}">
      <div class="sp-list">${s.list.map(x => spaceRowHTML(x)).join('')}</div>
      <button type="button" class="btn block sp-add">+ Add another space</button>
      <span class="dim" style="font-size:14px;margin-top:-8px">Getting-ready suites, a kids’ room, an after-party… Using one room for two things, like the ceremony and dinner? Put the same room for both.</span>
      <div class="sp-rain"${s.out.length ? '' : ' hidden'}><label class="f">If it rains, where do the outside spaces move?<textarea data-ans="spaces.rain" data-skipempty rows="2" placeholder="Into the barn, or the venue puts up a tent">${esc(s.rain)}</textarea></label></div>
    </div>`;
}
// Spaces on the Timeline tabs: the summary, then one row per space (or a nudge to add them).
function spacesRows(c, about, admin) {
  const a = ans(about), s = spacesInfo(c, a), go = admin ? 'data-tab="about" data-anchor="spaces"' : 'data-go="about" data-anchor="spaces"';
  const row = (b, sub) => `<button class="row with-icon" ${go}><span class="ico">${ICONS.home}</span><span class="grow"><b>${esc(b)}</b><span class="sub">${esc(sub)}</span></span><span class="chev"></span></button>`;
  if (!s.answered) return `<div class="list">${row(admin ? 'No spaces yet' : 'Add your spaces', admin ? 'Inside or outside, and where, for each space. They add them on Let Mak get to know you, or you can on About & family.' : 'Ceremony, cocktail hour, dinner, dancing: inside or outside, and where.')}</div>`;
  const rows = s.used.map(x => row(spaceName(x), spaceLine(x) || 'Tap to add details'));
  if (s.flip.length) rows.push(row('Room flip after the ceremony', `${spaceShort(s.cer)} and ${s.flip.map(spaceShort).join(' and ').toLowerCase()} are in the same spot: ${String(s.cer.place).trim()}`));
  if (s.out.length) rows.push(row('Rain plan', filled(s.rain) ? String(s.rain).trim() : admin ? 'Not added yet' : 'Not added yet: where do the outside spaces move if it rains?'));
  return `<p class="dim sp-tsum">${esc(spacesSummary(c, a, admin))}</p><div class="list">${rows.join('')}</div>`;
}
// The "About you" page: photo, 5 fun questions (main client only), story, special moments, day-of point person, private note.
function visionHTML(c, a, files, admin, ms) {
  const wedding = isWedding(c);
  const v = a.vision || {}, pl = palette(a), on = new Set(pl.map(x => x.hex.toLowerCase()));
  const extra = pl.filter(x => !COLOR_PRESETS.some(p => p[1].toLowerCase() === x.hex.toLowerCase()));
  const sw = (name, hex) => `<button type="button" class="swatch" data-sw="${esc(hex)}" data-swn="${esc(name)}" aria-pressed="${on.has(hex.toLowerCase())}"><i style="background:${esc(hex)}"></i>${esc(name)}</button>`;
  const ins = inspoFiles(files);
  return `<div class="section-title" id="vision">${admin ? 'Their' : 'Your'} colors & vision</div>
    <div class="qcard">
      <div class="palette">${pl.length ? pl.map(x => `<span class="pal" title="${esc(x.name)}"><i style="background:${esc(x.hex)}"></i><small>${esc(x.name)}</small></span>`).join('') : `<span class="dim" style="font-size:15px">${admin ? 'No colors picked yet.' : 'Tap your colors below and they’ll show here as your palette.'}</span>`}</div>
      <span class="f-label">Tap ${admin ? 'their' : 'your'} colors</span>
      <div class="swatches">${COLOR_PRESETS.map(([n, h]) => sw(n, h)).join('')}${extra.map(x => sw(x.name, x.hex)).join('')}<label class="swatch add"><i>+</i>Custom color<input type="color" data-addcolor value="#4FC9C0"></label></div>
      <input type="hidden" data-ans="vision.colors" data-json value="${esc(JSON.stringify(pl))}">
      ${qInput('vision', ['describe', 'Describe your colors (optional)', 'Sage green and ivory with gold accents'], v.describe)}
      <label class="f">${admin ? 'Their' : 'Your'} Pinterest board<input type="url" inputmode="url" data-ans="vision.pinterest" value="${esc(v.pinterest || '')}" placeholder="Paste your board link (pinterest.com/…)"></label>
      ${filled(v.pinterest) ? `<a class="btn sm" href="${esc(/^https?:\/\//i.test(v.pinterest) ? v.pinterest : 'https://' + v.pinterest)}" target="_blank" rel="noopener" style="align-self:flex-start">${ICONS.link.replace('<svg', '<svg width="18" height="18"')} Open ${admin ? 'their' : 'your'} board</a>` : `<span class="dim" style="font-size:14px;margin-top:-8px">In the Pinterest app: open your board, tap Share, then Copy link, and paste it here.</span>`}
      ${(() => { const kind = wedding ? 'wedding' : 'event', url = v.website || '';
        return `<label class="f">${admin ? 'Their' : 'Your'} ${kind} website <span class="dim">(if ${admin ? 'they have' : 'you have'} one)</span><input type="url" inputmode="url" data-ans="vision.website" value="${esc(url)}" placeholder="${wedding ? 'Paste your website link (zola.com/…)' : 'Paste the link'}"></label>`
          + (filled(url) ? `<a class="btn sm" href="${esc(/^https?:\/\//i.test(url) ? url : 'https://' + url)}" target="_blank" rel="noopener" style="align-self:flex-start">${ICONS.link.replace('<svg', '<svg width="18" height="18"')} Open ${admin ? 'their' : 'your'} ${kind} website</a>` : ''); })()}
      ${(() => { const url = v.invite || '';
        // Online invitation link (Paperless Post, Zola, Evite…), so Mak can tap in later and check RSVPs (Mak, Dec 18, 2026).
        return `<label class="f">${admin ? 'Their' : 'Your'} online invitation <span class="dim">(Paperless Post, Zola, Evite… if ${admin ? 'they have' : 'you have'} one)</span><input type="url" inputmode="url" data-ans="vision.invite" value="${esc(url)}" placeholder="Paste your invitation link (paperlesspost.com/…)"></label>`
          + (filled(url) ? `<a class="btn sm" href="${esc(/^https?:\/\//i.test(url) ? url : 'https://' + url)}" target="_blank" rel="noopener" style="align-self:flex-start">${ICONS.link.replace('<svg', '<svg width="18" height="18"')} Open ${admin ? 'their' : 'your'} invitation &amp; RSVPs</a>` : ''); })()}
      <span class="f-label">Inspiration photos${ins.length ? ' · ' + ins.length : ''}</span>
      ${ins.length ? `<div class="idea-grid">${ins.map(f => `<button class="idea" data-vfile="${esc(f.id)}" aria-label="${esc(f.name)}">${f.thumb ? `<img alt="" src="${esc(f.thumb)}">` : `<img alt="" data-vsrc="${esc(f.id)}">`}</button>`).join('')}</div>` : ''}
      <label class="btn block" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="22" height="22"')} Add inspiration photos<input type="file" data-vision-up multiple hidden accept="image/*"></label>
      <span class="dim" style="font-size:14px">Dresses, florals, tablescapes, cakes: anything you love. ${admin ? 'They also show on their Resources tab.' : 'They also show on your Resources tab.'}</span>
    </div>
    <div class="section-title" id="venue">${admin ? 'Their' : 'Your'} venue contact</div>
    <div class="qcard"><p class="dim" style="margin:0;font-size:15px">${admin ? 'Their coordinator or manager at the venue.' : 'Who’s your coordinator or event manager at the venue? I’ll reach out before the big day to plan setup, timing and the walkthrough.'}</p>
      ${qInput('venue', ['name', 'Name', 'Jessica Smith'], (a.venue || {}).name)}${qInput('venue', ['role', 'Their title', 'Event coordinator'], (a.venue || {}).role)}
      <label class="f">Phone<input type="tel" data-ans="venue.phone" value="${esc((a.venue || {}).phone || '')}" placeholder="817-555-0100"></label>
      <label class="f">Email<input type="email" inputmode="email" data-ans="venue.email" value="${esc((a.venue || {}).email || '')}" placeholder="events@thevenue.com"></label>
      ${qInput('venue', ['dayof', 'Different person on the day? Name and phone', 'Venue manager on duty: Chris, 817-555-0199'], (a.venue || {}).dayof)}
    </div>
    ${venueTimesHTML(c, a, admin, ms)}
    ${spacesHTML(c, a, admin)}
    <div class="section-title">Venue photos${inspoFiles(files, 'venue').length ? ' · ' + inspoFiles(files, 'venue').length : ''}</div>
    <div class="qcard">
      <span class="dim" style="font-size:15px">${admin ? 'Photos they took at the venue.' : 'Took pictures at your venue? Add them here: the ceremony spot, the reception room, the getting-ready suites, even the parking lot. They help me plan the layout and the flow of your day.'}</span>
      ${inspoFiles(files, 'venue').length ? `<div class="idea-grid">${inspoFiles(files, 'venue').map(f => `<button class="idea" data-vfile="${esc(f.id)}" aria-label="${esc(f.name)}">${f.thumb ? `<img alt="" src="${esc(f.thumb)}">` : `<img alt="" data-vsrc="${esc(f.id)}">`}</button>`).join('')}</div>` : ''}
      <label class="btn block" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="22" height="22"')} Add venue photos<input type="file" data-venue-up multiple hidden accept="image/*"></label>
    </div>`;
}
// Honeymoon (weddings): plans, where, when they leave and get back, and anything to plan around.
const HONEYMOON_PLANS = ['Yes, it’s booked!', 'Yes, still planning', 'Taking one later', 'Not taking one'];
const shortDate = iso => fmtDate(iso, { month: 'short', day: 'numeric' });
function honeymoonSub(h) {
  if (/^not taking/i.test(h.plans || '')) return 'Not taking one';
  const when = filled(h.leave) ? (filled(h.back) ? `${shortDate(h.leave)} – ${shortDate(h.back)}` : 'Leaving ' + shortDate(h.leave)) : '';
  return [filled(h.where) && h.where, when].filter(Boolean).join(' · ') || (h.plans === 'Taking one later' ? 'Taking one later' : 'Where you’re going and when');
}
function honeymoonHTML(a, admin) {
  const h = a.honeymoon || {};
  return `<div class="section-title" id="honeymoon">${admin ? 'Their' : 'Your'} honeymoon</div>
    <div class="qcard"><p class="dim" style="margin:0;font-size:15px">${admin ? 'Where they’re going and when.' : 'Where are you two headed, and when? If you’re leaving right after the wedding, let me know so I can plan around it.'}</p>
      <label class="f">Honeymoon plans<select data-ans="honeymoon.plans"><option value="">Choose one</option>${HONEYMOON_PLANS.map(o => `<option ${h.plans === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>
      ${qInput('honeymoon', ['where', 'Where are you going?', 'Cancún, Italy, still deciding…'], h.where)}
      <label class="f">When do you leave?<input type="date" data-ans="honeymoon.leave" value="${esc(h.leave || '')}"></label>
      <label class="f">When are you back?<input type="date" data-ans="honeymoon.back" value="${esc(h.back || '')}"></label>
      ${qInput('honeymoon', ['notes', 'Flight times or anything to plan around', 'Early flight the next morning…'], h.notes)}
    </div>`;
}
function aboutPageHTML(c, about, admin, files, ms) {
  const a = ans(about), ns = coupleNames(c), wedding = isWedding(c), done = a.done || {};
  const card = (n, k) => { const x = a[k] || {}, cnt = knowCount(c, a, k);
    return `<div class="section-title">${esc(n)} <span class="pill ${cnt >= 5 ? 'ok' : 'dim'}" style="text-transform:none;margin-left:6px">${cnt} of 5</span></div>
      <div class="qcard">${KNOW_Q(c).map(q => qInput(k, q, x[q[0]])).join('')}${qInput(k, ALLERGY_Q, x.allergies)}</div>`; };
  return `${admin ? '' : `<button class="link back" data-go="home">‹ Home</button>`}
    <div class="large-title"><h1>${admin ? 'Getting to know them' : ns.length > 1 ? 'About <em>you two</em>' : 'About <em>you</em>'}</h1><p>${admin ? 'Everything they’ve shared. You can fill in or fix anything here too.' : 'The little things, so I can take care of you on the big day.'}</p></div>
    <div class="photo-card">
      <label class="avatar xl" style="cursor:pointer" aria-label="${about && about.photo ? 'Change photo' : 'Add a photo'}">${about && about.photo ? `<img alt="" src="${esc(about.photo)}">` : `<span>${esc(initials(c))}</span>`}<span class="cam">${ICONS.upload.replace('<svg', '<svg width="15" height="15"')}</span><input type="file" accept="image/*" data-aphoto hidden></label>
      <b style="font-size:18px">${about && about.photo ? (admin ? 'Their photo' : 'Your photo') : admin ? 'No photo yet' : 'Add a photo of you two'}</b>
      <span class="dim" style="font-size:15px">${about && about.photo ? 'Tap the photo to change it.' : 'An engagement photo is perfect. It shows on your portal and helps me spot you on the day.'}</span>
      ${about && about.photo ? `<button class="btn sm ghost" data-aphoto-del>Remove photo</button>` : ''}
    </div>
    ${knowNames(c).map(n => card(n, 'p1')).join('')}
    ${wedding && c.partner ? `<div class="section-title" id="partnerContact">${esc(firstName(c.partner))}’s contact</div>
      <div class="qcard"><p class="dim" style="margin:0;font-size:15px">So Mak can reach ${esc(firstName(c.partner))} too.</p>${qInput('p2', ['email', `${firstName(c.partner)}’s email`, 'name@example.com'], (a.p2 || {}).email)}${qInput('p2', ['phone', `${firstName(c.partner)}’s phone`, '817-555-0100'], (a.p2 || {}).phone)}</div>` : ''}
    ${visionHTML(c, a, files, admin, ms)}
    ${wedding && ns.length > 1 ? `<div class="section-title">Your story <span class="dim" style="text-transform:none">(optional)</span></div>
      <div class="qcard">${STORY_Q.map(q => qInput('story', q, (a.story || {})[q[0]], true)).join('')}
        <label class="c"><input type="checkbox" data-ans="story.share_ok" ${(a.story || {}).share_ok ? 'checked' : ''}>OK for Mak to share our story and wedding photos on her Instagram</label></div>` : ''}
    <div class="section-title" id="moments">Special moments</div>
    <div class="qcard">${MOMENTS_Q(c).map(q => qInput('moments', q, (a.moments || {})[q[0]], true)).join('')}</div>
    <div class="section-title">Day-of point person</div>
    <div class="qcard"><p class="dim" style="margin:0;font-size:15px">Who should Mak call with family questions on the day, so ${admin ? 'the couple never has to' : 'you never have to'}?</p>
      ${qInput('dayof', ['name', 'Name', 'Aunt Lisa'], (a.dayof || {}).name)}${qInput('dayof', ['relation', 'How they’re related', 'Kylie’s aunt'], (a.dayof || {}).relation)}
      <label class="f">Phone<input type="tel" data-ans="dayof.phone" value="${esc((a.dayof || {}).phone || '')}" placeholder="817-555-0100"></label></div>
    ${wedding ? honeymoonHTML(a, admin) : ''}
    <div class="section-title">Anything Mak should know?</div>
    <div class="qcard"><textarea data-ans="private" rows="3" placeholder="Divorced parents who shouldn’t stand together in photos, someone who needs space, a sensitive topic…">${esc(a.private || '')}</textarea>
      <span class="dim" style="font-size:14px">Only ${admin ? 'they' : 'you'} and Mak see this.</span></div>
    <div class="actions" style="margin-top:16px">${done.moments ? `<span class="pill ok">✓ Special moments done</span><span class="dim" style="font-size:15px">${admin ? '' : 'You can still change anything.'}</span>` : `<button class="btn primary block" data-done="moments">✓ I’m done with special moments</button>`}</div>
    <p class="saved-note" id="savedNote" role="status">${admin ? 'Changes save as you go.' : 'Everything saves as you go. Mak sees it right away.'}</p>`;
}
// Family & VIPs / Wedding party / VIPs, inside the Team tab (client) and the About & family tab (admin).
const SEG_GROUPS = { family: ['parents', 'grandparents', 'vip'], party: ['party', 'little', 'ceremony'], vip: ['vip'] };
const fillBarHTML = seg => `<div class="fill-bar">
    <div class="fill-h">Fill this in faster</div>
    <div class="fill-btns"><button class="btn" data-fill="contacts" data-fseg="${esc(seg)}">${ICONS.contacts}<span>Add from my contacts</span></button>
    ${CFG.AI_FILL ? `<button class="btn" data-fill="words" data-fseg="${esc(seg)}">${ICONS.pen}<span>Tell it in your own words</span></button>` : ''}</div>
    <p class="fill-note">Pick people from your phone: their name, number and photo (if you’ve saved one) fill in for you.${CFG.AI_FILL ? ' Or just tell me who’s who, like “my sister Amy is my maid of honor.”' : ''}</p>
    <p class="fill-note fill-soc"><b>Got their Instagram or Facebook?</b> Tap anyone below to add it, so Mak can put faces to names.</p></div>`;
const DROPS_OPEN = new Set();
function peopleHTML(c, people, about, seg, admin, noDone, opts = {}) {
  const a = ans(about), done = a.done || {};
  const bar = admin ? '' : fillBarHTML(seg);
  const row = p => `<button class="row" data-person="${esc(p.id)}">${avatarHTML(p.photo, (p.name || '?')[0], 'sm')}<span class="grow"><b>${esc(p.name)}</b><span class="sub">${esc(personLabel(c, p))}${personFacts(p).length ? ' · ' + personFacts(p).map(esc).join(' · ') : ''}</span></span>${tapCueHTML(personIsPlaceholder(p) ? 'Fill in' : 'Edit', personIsPlaceholder(p))}</button>`;
  const addRow = (add, note) => `<button class="row add-row" data-add="${esc(add.grp)}" data-side="${esc(add.side || '')}" data-role="${esc(add.role || '')}"><span class="plus">+</span><span class="grow"><b style="color:var(--tint)">${esc(add.label)}</b>${note ? `<span class="sub">${esc(note)}</span>` : ''}</span></button>`;
  const inner = (list, add, note) => `<div class="list">${list.sort(byPerson).map(row).join('')}${(Array.isArray(add) ? add : [add]).map((x, i) => addRow(x, i ? '' : note)).join('')}</div>`;
  // On the Rehearsal tab, under the walking order and timeline, each group is a dropdown (Mak, Dec 16, 2026). Open ones stay open.
  const block = (title, list, add, note) => opts.reh ? `<details class="pdrop" data-dk="${esc(title)}" ${DROPS_OPEN.has(title) ? 'open' : ''}><summary><span class="pd-t">${esc(title)}</span><span class="pd-n">${list.length ? list.length : 'Add'}</span><span class="pd-chev" aria-hidden="true"></span></summary>${inner(list, add, note)}</details>`
    : `<div class="section-title">${esc(title)}${list.length ? ` · ${list.length}` : ''}</div>
    ${inner(list, add, note)}`;
  const of = (grp, side) => people.filter(p => p.grp === grp && (!side || (p.side || 'p1') === side));
  // Officiant, ushers & readers (Mak, Dec 16, 2026): its own "Add an usher" in every portal, and "Add your officiant" until there is one.
  const cer = of('ceremony'), cerAdd = [...(cer.some(p => p.role === 'Officiant') ? [] : [{ grp: 'ceremony', role: 'Officiant', label: 'Add your officiant' }]),
    { grp: 'ceremony', role: 'Usher', label: 'Add an usher' }, { grp: 'ceremony', label: 'Add a reader or musician' }];
  const doneBtn = noDone ? '' : done.people ? `<p class="hub-note"><span class="pill ok">✓ Marked done</span> ${admin ? '' : 'You can still add people anytime.'}</p>` : `<div class="actions" style="margin-top:16px"><button class="btn block" data-done="people">✓ That’s everyone for now</button></div>`;
  if (seg === 'party') {
    const s1 = of('party', 'p1'), s2 = of('party', 'p2'), lit = of('little');
    return `${bar}<div class="stats"><div class="stat"><b>${s1.length}</b><span>${partyWord(c, 'p1', s1)}</span></div><div class="stat"><b>${s2.length}</b><span>${partyWord(c, 'p2', s2)}</span></div>${lit.length ? `<div class="stat"><b>${lit.length}</b><span>little one${lit.length === 1 ? '' : 's'}</span></div>` : ''}</div>
      ${block(sideName(c, 'p1') + '’s side', s1, { grp: 'party', side: 'p1', label: 'Add to ' + sideName(c, 'p1') + '’s side' })}
      ${c.partner ? block(sideName(c, 'p2') + '’s side', s2, { grp: 'party', side: 'p2', label: 'Add to ' + sideName(c, 'p2') + '’s side' }) : ''}
      ${block('Flower girls & ring bearers', lit, { grp: 'little', label: PEOPLE_GROUPS.little.add })}
      ${block('Officiant, ushers & readers', cer, cerAdd)}
      ${opts.reh ? '' : `<div class="section-title">Getting-ready spots</div>
      <div class="qcard">${coupleNames(c).map((n, i) => qInput('ready', [i ? 'p2' : 'p1', `Where is ${n} getting ready?`, 'Bridal suite, a hotel room, home…'], (a.ready || {})[i ? 'p2' : 'p1'])).join('')}</div>`}
      ${doneBtn}`;
  }
  if (seg === 'vip') return `${bar}${block('Your VIPs', of('vip'), { grp: 'vip', label: 'Add a VIP' }, 'The guest of honor, family or key people, so I know who’s who.')}${doneBtn}`;
  return `${bar}${block('Parents', of('parents'), { grp: 'parents', label: PEOPLE_GROUPS.parents.add })}
    ${block('Grandparents', of('grandparents'), { grp: 'grandparents', label: PEOPLE_GROUPS.grandparents.add })}
    ${block('Other VIPs', of('vip'), { grp: 'vip', label: PEOPLE_GROUPS.vip.add }, PEOPLE_GROUPS.vip.note)}
    ${doneBtn}`;
}
// A square photo from a contact (Blob or data URL), the same sizes the photo cropper makes.
function squarePhoto(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const url = typeof src === 'string' ? src : URL.createObjectURL(src), img = new Image();
    const done = v => { if (typeof src !== 'string') URL.revokeObjectURL(url); resolve(v); };
    img.onerror = () => done(null);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight); if (!s) return done(null);
      const out = (S, q) => { const cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, S, S); cx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, S, S); return cv.toDataURL('image/jpeg', q); };
      done({ photo: out(600, 0.84), thumb: out(200, 0.8) });
    };
    img.src = url;
  });
}
// Contact cards (.vcf) from iPhone, Android or a computer: name, phone, email, photo, Instagram and Facebook.
function parseVCards(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const unesc = v => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  const cards = []; let cur = null;
  lines.forEach(line => {
    if (/^BEGIN:VCARD/i.test(line)) { cur = {}; return; }
    if (/^END:VCARD/i.test(line)) { if (cur) cards.push(cur); cur = null; return; }
    if (!cur) return;
    const i = line.indexOf(':'); if (i < 0) return;
    const key = line.slice(0, i), val = line.slice(i + 1), K = key.toUpperCase(), name = K.split(';')[0].split('.').pop();
    if (name === 'FN' && !cur.name) cur.name = unesc(val);
    else if (name === 'N' && !cur.n) cur.n = val.split(';').map(unesc);
    else if (name === 'TEL' && !cur.phone) cur.phone = val.replace(/^tel:/i, '').trim();
    else if (name === 'EMAIL' && !cur.email) cur.email = val.trim();
    else if (name === 'PHOTO' && !cur.photo) {
      if (/^data:image\//i.test(val)) cur.photo = val.trim();
      else if (/ENCODING=B|BASE64/.test(K)) { const t = (K.match(/TYPE=(JPEG|JPG|PNG|GIF|HEIC)/) || [])[1] || 'JPEG'; cur.photo = 'data:image/' + (t === 'JPG' ? 'jpeg' : t.toLowerCase()) + ';base64,' + val.replace(/\s+/g, ''); }
    } else if (name === 'X-SOCIALPROFILE' || name === 'URL' || name === 'X-INSTAGRAM' || name === 'X-FACEBOOK') {
      const v = unesc(val), low = (K + ' ' + v).toLowerCase();
      const handle = v.replace(/^x-apple:/i, '');
      if (/instagram/.test(low) && !cur.instagram) cur.instagram = socialHandle(handle);
      else if (/facebook|fb\.com/.test(low) && !cur.facebook) cur.facebook = socialHandle(handle);
    }
  });
  return cards.map(x => ({ name: x.name || (x.n ? [x.n[1], x.n[2], x.n[0]].filter(Boolean).join(' ') : ''), phone: x.phone || '', email: x.email || '', photo: x.photo || null, instagram: x.instagram || '', facebook: x.facebook || '' })).filter(x => x.name || x.phone);
}
// Before anything is saved: they check each person and pick who they are (role and side).
function reviewPeople(c, seg, list, { admin, onSaved, intro }) {
  const groups = (SEG_GROUPS[seg] || ['vip']).filter(gk => PEOPLE_GROUPS[gk]);
  const sided = isWedding(c) && !!c.partner;
  const roleOpts = sel => groups.map(gk => `<optgroup label="${esc(PEOPLE_GROUPS[gk].title)}">${PEOPLE_GROUPS[gk].roles.map(r => `<option value="${esc(gk + '|' + r)}" ${sel === gk + '|' + r ? 'selected' : ''}>${esc(r)}</option>`).join('')}<option value="${esc(gk + '|')}" ${sel === gk + '|' ? 'selected' : ''}>Other (${esc(PEOPLE_GROUPS[gk].title.toLowerCase())})</option></optgroup>`).join('');
  const guess = p => { const gk = groups.includes(p.grp) ? p.grp : null; if (gk && p.role && PEOPLE_GROUPS[gk].roles.includes(p.role)) return gk + '|' + p.role; for (const g of groups) if (p.role && PEOPLE_GROUPS[g].roles.some(r => r.toLowerCase() === String(p.role).toLowerCase())) return g + '|' + PEOPLE_GROUPS[g].roles.find(r => r.toLowerCase() === String(p.role).toLowerCase()); return gk ? gk + '|' : ''; };
  const items = list.map((p, i) => Object.assign({ i, keep: true, sel: guess(p), side: ['p1', 'p2', 'both'].includes(p.side) ? p.side : 'p1' }, p));
  const m = modal(`<header><div><div class="eyebrow">Check before adding</div><h2>${items.length} ${items.length === 1 ? 'person' : 'people'}</h2></div><button class="btn ghost sm" data-close>Cancel</button></header>
    <p class="dim" style="margin:0;font-size:15px">${esc(intro || 'Pick who each person is, fix anything that’s off, then add them.')}</p>
    <div class="rp-list">${items.map(p => `<div class="rp" data-i="${p.i}">
      <div class="rp-top">${avatarHTML(p.photo && p.photo.thumb ? p.photo.thumb : null, (p.name || '?')[0], 'sm')}<input type="text" data-rp="name" value="${esc(p.name || '')}" placeholder="Name" aria-label="Name"><button class="btn ghost sm" data-rp-x aria-label="Don't add">✕</button></div>
      <div class="rp-row"><select data-rp="sel" aria-label="Who are they?"><option value="">Who are they?</option>${roleOpts(p.sel)}</select>
      ${sided ? `<select data-rp="side" aria-label="Whose side"><option value="p1" ${p.side === 'p1' ? 'selected' : ''}>${esc(sideName(c, 'p1'))}’s side</option><option value="p2" ${p.side === 'p2' ? 'selected' : ''}>${esc(sideName(c, 'p2'))}’s side</option><option value="both" ${p.side === 'both' ? 'selected' : ''}>Both</option></select>` : ''}</div>
      <div class="rp-row"><input type="tel" data-rp="phone" value="${esc(p.phone || '')}" placeholder="Phone" aria-label="Phone"><input type="text" data-rp="instagram" value="${esc(p.instagram ? '@' + socialHandle(p.instagram) : '')}" placeholder="@instagram" aria-label="Instagram" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
      ${p.notes ? `<p class="dim rp-note">${esc(p.notes)}</p>` : ''}</div>`).join('')}</div>
    <div class="actions"><button class="btn primary block" id="rpAdd">Add ${items.length === 1 ? 'them' : 'everyone'}</button></div>`);
  m.querySelectorAll('[data-rp-x]').forEach(b => b.addEventListener('click', () => { const el = b.closest('.rp'); el.classList.toggle('off'); b.textContent = el.classList.contains('off') ? '↺' : '✕'; }));
  // "Whose side" only for parents, grandparents and the wedding party.
  const sideFor = el => { const sel = el.querySelector('[data-rp="sel"]'), sd = el.querySelector('[data-rp="side"]'); if (!sd) return; const g = PEOPLE_GROUPS[(sel.value || '|').split('|')[0]]; sd.hidden = !!(g && !g.sided); };
  m.querySelectorAll('.rp').forEach(el => { sideFor(el); el.querySelector('[data-rp="sel"]').addEventListener('change', () => sideFor(el)); });
  m.querySelector('#rpAdd').addEventListener('click', async e => {
    const rows = [...m.querySelectorAll('.rp:not(.off)')].map(el => {
      const p = items[Number(el.dataset.i)], v = k => { const x = el.querySelector(`[data-rp="${k}"]`); return x ? x.value.trim() : ''; };
      const [gk, role] = (v('sel') || '|').split('|');
      return { p, el, name: v('name'), gk, role, side: v('side') || 'p1', phone: v('phone'), instagram: socialHandle(v('instagram')) };
    });
    if (!rows.length) return toast('Nobody left to add.');
    const missing = rows.find(r => !r.name || !r.gk);
    if (missing) { missing.el.scrollIntoView({ block: 'center' }); return toast(!missing.name ? 'Add a name for everyone.' : 'Pick who each person is.'); }
    e.target.disabled = true; e.target.textContent = 'Adding…';
    let added = 0;
    for (const [n, r] of rows.entries()) {
      const g = PEOPLE_GROUPS[r.gk];
      const details = {}; if (r.instagram) details.instagram = r.instagram; const fb = socialHandle(r.p.facebook); if (fb) details.facebook = fb; if (r.p.email) details.email = r.p.email; if (r.p.notes) details.notes = r.p.notes;
      try {
        await DB.insert('client_people', { client_id: c.id, grp: r.gk, side: g.sided && sided ? r.side : (g.sided ? 'p1' : null), role: r.role, name: r.name, phone: r.phone, pronounce: '', details, photo: (r.p.photo && r.p.photo.photo) || null, photo_thumb: (r.p.photo && r.p.photo.thumb) || null, sort: 100 + n, added_by: admin ? 'mak' : 'client', updated_at: new Date().toISOString() });
        added++;
      } catch (err) { toast(aboutErr(err, admin)); break; }
    }
    if (added) { closeModal(); toast(`Added ${added} ${added === 1 ? 'person' : 'people'}. Mak can see ${added === 1 ? 'them' : 'everyone'} now.`); onSaved(); }
    else { e.target.disabled = false; e.target.textContent = 'Try again'; }
  });
}
async function fillFromContacts(c, seg, opts) {
  if (opts.preview) return contactCardSheet(c, seg, opts);  // Mak's preview shows the client's steps (saving stays off)
  if ('contacts' in navigator && 'ContactsManager' in window) {
    let props = ['name', 'tel', 'email'];
    try { const ok = await navigator.contacts.getProperties(); if (ok.includes('icon')) props.push('icon'); props = props.filter(x => ok.includes(x)); } catch (e) {}
    let picked = [];
    try { picked = await navigator.contacts.select(props, { multiple: true }); } catch (e) { return contactCardSheet(c, seg, opts); }
    if (!picked || !picked.length) return;
    const list = [];
    for (const x of picked) list.push({ name: (x.name || [])[0] || '', phone: (x.tel || [])[0] || '', email: (x.email || [])[0] || '', photo: x.icon && x.icon[0] ? await squarePhoto(x.icon[0]) : null });
    const keep = list.filter(x => x.name || x.phone);
    if (!keep.length) return toast('Those contacts didn’t have a name or number.');
    return reviewPeople(c, seg, keep, Object.assign({ intro: 'From your contacts. Pick who each person is, then add them.' }, opts));
  }
  contactCardSheet(c, seg, opts);
}
// iPhone (and computers): Apple doesn't let websites open the contact list, so they share a contact card instead.
function contactCardSheet(c, seg, opts) {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const m = modal(`<header><div><div class="eyebrow">Add from my contacts</div><h2>Share a contact card</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    ${ios ? `<ol class="steps-list"><li>Open your <b>Contacts</b> app and tap the person.</li><li>Tap <b>Share Contact</b>, then <b>Save to Files</b>.</li><li>Come back here and tap <b>Choose contact cards</b>. You can pick several at once.</li></ol>`
      : `<p class="dim" style="margin:0;font-size:15px">Export the people from your contacts as contact cards (.vcf files), then choose them here. You can pick several at once.</p>`}
    <p class="dim" style="margin:0;font-size:15px">Their name, number, email and photo come in, plus their Instagram if it’s saved on the card.</p>
    <label class="btn primary block">Choose contact cards<input type="file" accept=".vcf,text/vcard,text/x-vcard,text/directory" multiple hidden id="vcfIn"></label>`);
  m.querySelector('#vcfIn').addEventListener('change', async e => {
    const files = [...e.target.files]; if (!files.length) return;
    let list = [];
    for (const f of files) { try { list = list.concat(parseVCards(await f.text())); } catch (err) {} }
    if (!list.length) return toast('That doesn’t look like a contact card. Try Share Contact → Save to Files again.');
    for (const p of list) p.photo = p.photo ? await squarePhoto(p.photo) : null;
    reviewPeople(c, seg, list, Object.assign({ intro: 'From your contact cards. Pick who each person is, then add them.' }, opts));
  });
}
// "Tell it in your own words": the AI reads their sentence and fills the rows; they check everything before it's saved.
function fillFromWords(c, seg, opts) {
  if (opts.preview) return toast('Preview only: your client adds people from their own login.');
  const ex = seg === 'party' ? 'My sister Amy Lee is my maid of honor (214-555-0101, @amylee). Austin’s brother Jake is his best man, and our niece Ella is the flower girl.'
    : seg === 'vip' ? 'My boss Dana Cruz is giving a toast, and my godmother Rita is the guest of honor.'
    : 'My mom is Lisa Hoggatt (817-555-0110) and my dad is Mark. Austin’s grandma June uses a walker and needs a seat up front.';
  const m = modal(`<header><div><div class="eyebrow">Tell it in your own words</div><h2>Who’s who?</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <p class="dim" style="margin:0;font-size:15px">Type it like you’d text a friend: names, who they are, numbers and Instagram handles if you have them. You’ll check everything before it’s added.</p>
    <label class="f"><textarea id="wordsTxt" rows="6" maxlength="3000" placeholder="${esc(ex)}"></textarea></label>
    <div class="actions"><button class="btn primary block" id="wordsGo">Fill it in for me</button></div>`);
  m.querySelector('#wordsGo').addEventListener('click', async e => {
    const text = m.querySelector('#wordsTxt').value.trim();
    if (text.length < 5) return toast('Tell me about at least one person first.');
    e.target.disabled = true; e.target.textContent = 'Reading…';
    try {
      const token = await DB.accessToken();
      const res = await fetch('/api/people-fill', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (token || '') }, body: JSON.stringify({ client_id: c.id, seg, text }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'That didn’t work. Try again in a minute, or add them one at a time.');
      const people = (out.people || []).filter(x => x && x.name);
      if (!people.length) throw new Error('I couldn’t find any names in that. Try “My sister Amy is my maid of honor.”');
      reviewPeople(c, seg, people, Object.assign({ intro: 'Here’s what I found. Fix anything that’s off, then add them.' }, opts));
    } catch (err) { e.target.disabled = false; e.target.textContent = 'Fill it in for me'; toast(errMsg(err)); }
  });
}
function openPerson({ c, p, grp, side, role: preset, admin, preview, onSaved }) {
  const g = PEOPLE_GROUPS[(p && p.grp) || grp] || PEOPLE_GROUPS.vip, gk = (p && p.grp) || grp;
  const det = (p && p.details) || {}, role = (p && p.role) || preset || '';
  const custom = role && !g.roles.includes(role);
  let photo = p ? { photo: p.photo, thumb: p.photo_thumb } : { photo: null, thumb: null };
  const sideSel = g.sided && c.partner ? `<label class="f">Whose side<select data-pf="side">${[['p1', sideName(c, 'p1') + '’s'], ['p2', sideName(c, 'p2') + '’s'], ['both', 'Both']].map(([v, l]) => `<option value="${v}" ${((p && p.side) || side || 'p1') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : '';
  const detail = ([k, label, type, opts]) => type === 'check' ? `<label class="c"><input type="checkbox" data-pd="${k}" ${det[k] ? 'checked' : ''}>${esc(label)}</label>`
    : type === 'select' ? `<label class="f">${esc(label)}<select data-pd="${k}">${opts.map(o => `<option value="${esc(o)}" ${String(det[k] || '') === o ? 'selected' : ''}>${esc(o || 'Choose…')}</option>`).join('')}</select></label>`
    : `<label class="f">${esc(label)}<input type="text" data-pd="${k}" value="${esc(det[k] || '')}"></label>`;
  const m = modal(`<header><div><div class="eyebrow">${esc(g.title)}</div><h2>${esc(p ? p.name : preset === 'Officiant' ? 'Add your officiant' : preset ? 'Add a' + (/^[aeiou]/i.test(preset) ? 'n ' : ' ') + preset.toLowerCase() : g.add)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <div class="photo-card" style="padding:14px"><label class="avatar lg" style="cursor:pointer" id="pPhoto">${photo.photo ? `<img alt="" src="${esc(photo.photo)}">` : '<span>+</span>'}<span class="cam">${ICONS.upload.replace('<svg', '<svg width="14" height="14"')}</span><input type="file" accept="image/*" hidden id="pFile"></label><span class="dim" style="font-size:14px">${photo.photo ? 'Tap to change their photo' : 'Add their photo (optional). It helps Mak find them on the day.'}</span></div>
    <div class="form-grid">
      <label class="f">Name<input type="text" data-pf="name" value="${esc((p && p.name) || '')}" placeholder="First and last name" autocomplete="name"></label>
      ${sideSel}
      <label class="f">Role<select data-pf="role">${['', ...g.roles, 'Other'].map(o => `<option value="${esc(o)}" ${(custom ? 'Other' : role) === o ? 'selected' : ''}>${esc(o || 'Choose…')}</option>`).join('')}</select></label>
      <label class="f" id="roleOther" ${custom ? '' : 'hidden'}>Their role<input type="text" data-pf="role_other" value="${esc(custom ? role : '')}" placeholder="Aunt, godmother, emcee…"></label>
      <label class="f">${esc(g.phone || 'Phone')}<input type="tel" data-pf="phone" value="${esc((p && p.phone) || '')}" placeholder="817-555-0100" autocomplete="tel"></label>
      <label class="f">How do you say their name? <span class="dim" style="font-weight:400">(for the DJ)</span><input type="text" data-pf="pronounce" value="${esc((p && p.pronounce) || '')}" placeholder="kai-LEE"></label>
    </div>
    <div class="soc-box"><div class="soc-h">Their Instagram & Facebook <span class="dim">(optional)</span></div>
      <div class="form-grid">
        <label class="f">Instagram<input type="text" data-pd="instagram" value="${esc(det.instagram ? '@' + det.instagram : '')}" placeholder="@theirhandle" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
        <label class="f">Facebook<input type="text" data-pd="facebook" value="${esc(det.facebook || '')}" placeholder="Their Facebook link or username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
      </div>
      <p class="dim soc-note">${admin ? 'Tap to see them on Instagram or Facebook.' : 'So Mak can put faces to names. Paste their profile link or type their handle.'}</p>
      <div class="soc-links" id="socLinks">${socialLinksHTML(det)}</div></div>
    <div class="form-grid">${g.details.map(detail).join('')}</div>
    <div class="actions"><button class="btn primary" id="pSave">Save</button>${p ? '<button class="btn danger" id="pDel">Remove</button>' : ''}</div>`);
  m.querySelectorAll('[data-pd="instagram"], [data-pd="facebook"]').forEach(i => i.addEventListener('change', () => {
    const h = socialHandle(i.value); i.value = h && i.dataset.pd === 'instagram' ? '@' + h : h;
    const cur = { instagram: socialHandle(q('[data-pd="instagram"]').value), facebook: socialHandle(q('[data-pd="facebook"]').value) };
    q('#socLinks').innerHTML = socialLinksHTML(cur);
  }));
  const q = s => m.querySelector(s);
  q('[data-pf="role"]').addEventListener('change', e => { q('#roleOther').hidden = e.target.value !== 'Other'; });
  // The crop screen is its own sheet: set this one aside while it's open, then bring it back.
  m.addEventListener('change', async e => {
    if (e.target.id !== 'pFile') return;
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const keep = m.closest('.modal-bg'); keep.remove();
    const got = await cropPhoto(f);
    document.body.appendChild(keep); document.body.style.overflow = 'hidden';
    if (got) { photo = got; q('#pPhoto').innerHTML = `<img alt="" src="${esc(got.photo)}"><span class="cam">${ICONS.upload.replace('<svg', '<svg width="14" height="14"')}</span><input type="file" accept="image/*" hidden id="pFile">`; }
  });
  q('#pSave').addEventListener('click', async e => {
    if (preview) return toast('Preview only: your client adds people from their own login.');
    const v = {}; m.querySelectorAll('[data-pf]').forEach(i => { v[i.dataset.pf] = i.value.trim(); });
    if (!v.name) { toast('Add their name first.'); return; }
    const details = Object.assign({}, det); m.querySelectorAll('[data-pd]').forEach(i => { details[i.dataset.pd] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
    ['instagram', 'facebook'].forEach(k => { details[k] = socialHandle(details[k]); });
    Object.keys(details).forEach(k => { if (details[k] === '' || details[k] === false) delete details[k]; });
    const row = { grp: gk, side: g.sided ? (v.side || side || 'p1') : null, role: v.role === 'Other' ? v.role_other : v.role, name: v.name, phone: v.phone, pronounce: v.pronounce, details, photo: photo.photo || null, photo_thumb: photo.thumb || null, updated_at: new Date().toISOString() };
    e.target.disabled = true;
    try {
      if (p) await DB.update('client_people', p.id, row); else await DB.insert('client_people', Object.assign({ client_id: c.id, added_by: admin ? 'mak' : 'client' }, row));
      closeModal(); toast(admin ? 'Saved' : 'Saved. Mak can see it now.'); onSaved();
    } catch (err) { e.target.disabled = false; toast(aboutErr(err, admin)); }
  });
  const del = q('#pDel');
  if (del) del.addEventListener('click', async () => {
    if (preview) return toast('Preview only.');
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to remove'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Remove'; } }, 3000); return; }
    try { await DB.remove('client_people', p.id); closeModal(); onSaved(); } catch (err) { toast(aboutErr(err, admin)); }
  });
}
// Wires the About page and the people lists. state = { about } is shared so autosaves keep the latest answers.
function wireAbout(root, c, state, { admin, preview, onSaved }) {
  const by = admin ? 'mak' : 'client';
  let t = 0, pending = false;
  const note = msg => { const n = root.querySelector('#savedNote'); if (n) n.textContent = msg; };
  const collect = () => {
    const a = JSON.parse(JSON.stringify(ans(state.about)));
    root.querySelectorAll('[data-ans]').forEach(i => {
      const path = i.dataset.ans.split('.');
      let v = i.type === 'checkbox' ? i.checked : i.value.trim();
      if ('json' in i.dataset) { try { v = JSON.parse(i.value || '[]'); } catch (e) { v = []; } }
      if ((i.dataset.ans === 'vision.pinterest' || i.dataset.ans === 'vision.website' || i.dataset.ans === 'vision.invite') && v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
      // Left untouched, a skip-empty field adds nothing, so opening the page never saves (or notifies) a blank section.
      if ('skipempty' in i.dataset && (v === '' || (Array.isArray(v) && !v.length)) && !(a[path[0]] && path[1] in a[path[0]])) return;
      if (path.length === 1) a[path[0]] = v; else { a[path[0]] = a[path[0]] || {}; a[path[0]][path[1]] = v; }
    });
    return a;
  };
  const knowDone = (a, hasPhoto) => hasPhoto && knowCount(c, a, 'p1') >= 5;
  async function save(patch, quiet) {
    if (preview) { toast('Preview only: your client fills this in from their own login.'); return false; }
    const row = Object.assign({ client_id: c.id, answers: ans(state.about), updated_at: new Date().toISOString(), updated_by: by }, state.about ? { photo: state.about.photo, photo_thumb: state.about.photo_thumb } : {}, patch);
    row.answers = Object.assign({}, row.answers); row.answers.done = Object.assign({}, row.answers.done);
    if (knowDone(row.answers, !!row.photo)) row.answers.done.know = true;
    try { state.about = await DB.saveAbout(row); if (!quiet) note(admin ? 'Saved' : 'Saved ✓ Mak can see it now.'); return true; }
    catch (e) { toast(aboutErr(e, admin)); note(''); return false; }
  }
  const flush = () => { clearTimeout(t); if (!pending) return; pending = false; save({ answers: collect() }); };
  root.querySelectorAll('[data-ans]').forEach(i => {
    i.addEventListener('input', () => { if (preview) return; pending = true; note('Saving…'); clearTimeout(t); t = setTimeout(flush, 1200); });
    i.addEventListener('change', () => { if (preview) return toast('Preview only: your client fills this in from their own login.'); pending = true; flush(); });
  });
  state.flush = flush;
  // Palette: tap a color to add or remove it; Custom color opens the phone's color picker.
  const palIn = root.querySelector('[data-ans="vision.colors"]');
  const setPalette = async list => { palIn.value = JSON.stringify(list.slice(0, 8)); pending = false; clearTimeout(t); if (await save({ answers: collect() })) onSaved(); };
  root.querySelectorAll('[data-sw]').forEach(b => b.addEventListener('click', () => {
    if (preview) return toast('Preview only: your client picks colors from their own login.');
    let list = []; try { list = JSON.parse(palIn.value || '[]'); } catch (e) {}
    const hex = b.dataset.sw.toLowerCase();
    list = list.some(x => x.hex.toLowerCase() === hex) ? list.filter(x => x.hex.toLowerCase() !== hex) : list.concat({ name: b.dataset.swn, hex: b.dataset.sw });
    if (list.length > 8) return toast('Pick up to 8 colors.');
    setPalette(list);
  }));
  const addColor = root.querySelector('[data-addcolor]');
  if (addColor) addColor.addEventListener('change', () => {
    if (preview) return toast('Preview only.');
    let list = []; try { list = JSON.parse(palIn.value || '[]'); } catch (e) {}
    if (!list.some(x => x.hex.toLowerCase() === addColor.value.toLowerCase())) list.push({ name: 'Custom ' + addColor.value.toUpperCase(), hex: addColor.value });
    setPalette(list);
  });
  // Spaces: the chips, the "where" boxes and added spaces all write one list into spaces.list, then save.
  const spIn = root.querySelector('[data-ans="spaces.list"]'), spCard = spIn && spIn.closest('.sp-card');
  if (spCard) {
    const pick = (r, k) => { const b = r.querySelector(`[data-sp-${k}][aria-pressed="true"]`); return b ? b.getAttribute('data-sp-' + k) : ''; };
    const read = () => [...spCard.querySelectorAll('.sp-row')].map(r => ({ id: r.dataset.sp, label: r.querySelector('.sp-label') ? r.querySelector('.sp-label').value.trim() : r.dataset.label,
      where: pick(r, 'where'), place: r.querySelector('.sp-place').value.trim() }));
    const sync = now => {
      const list = read(); spIn.value = JSON.stringify(list);
      const sum = spacesSummary(c, { spaces: { list } }, admin), sumEl = spCard.querySelector('.sp-sum');
      sumEl.textContent = sum; sumEl.hidden = !sum;
      spCard.querySelector('.sp-rain').hidden = !list.some(x => x.where === 'outside');
      spIn.dispatchEvent(new Event(now ? 'change' : 'input'));
    };
    spCard.addEventListener('click', e => {
      const ch = e.target.closest('[data-sp-where]'), add = e.target.closest('.sp-add'), del = e.target.closest('.sp-del');
      if ((ch || add || del) && preview) return toast('Preview only: your client fills this in from their own login.');
      if (ch) {
        const on = ch.getAttribute('aria-pressed') !== 'true';
        ch.parentElement.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === ch && on)));
        sync(true);
      } else if (add) {
        spCard.querySelector('.sp-list').insertAdjacentHTML('beforeend', spaceRowHTML({ id: 'sp' + Date.now().toString(36), label: '', where: '', place: '' }));
        const rows = spCard.querySelectorAll('.sp-row'); rows[rows.length - 1].querySelector('.sp-label').focus();
      } else if (del) {
        if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to remove'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Remove'; } }, 3000); return; }
        del.closest('.sp-row').remove(); sync(true);
      }
    });
    spCard.addEventListener('input', e => { if (!preview && e.target.matches('.sp-place, .sp-label')) sync(false); });
    spCard.addEventListener('change', e => { if (e.target.matches('.sp-place, .sp-label')) { if (preview) return toast('Preview only: your client fills this in from their own login.'); sync(true); } });
  }
  root.querySelectorAll('img[data-vsrc]').forEach(async img => { const f = (state.files || []).find(x => x.id === img.dataset.vsrc); try { if (f) img.src = await DB.fileUrl(f); } catch (e) {} });
  root.querySelectorAll('[data-vfile]').forEach(b => b.addEventListener('click', () => openFile((state.files || []).find(f => f.id === b.dataset.vfile))));
  root.querySelectorAll('[data-vision-up], [data-venue-up]').forEach(inp => inp.addEventListener('change', async e => {
    const list = [...e.target.files], tag = 'venueUp' in inp.dataset ? 'venue' : 'inspiration'; e.target.value = '';
    if (preview) return toast('Preview only: your client adds photos from their own login.');
    if (!list.length) return;
    flush();
    for (const f of list) { toast('Uploading ' + f.name + '…'); try { await uploadInspiration(c.id, f, by, tag); } catch (err) { toast(errMsg(err)); } }
    toast(admin ? 'Added' : tag === 'venue' ? 'Venue photos added. Mak can see them now.' : 'Added to your inspiration. Mak can see them now.'); onSaved();
  }));
  root.querySelectorAll('[data-aphoto]').forEach(inp => inp.addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (preview) return toast('Preview only: your client adds their photo from their own login.');
    const got = await cropPhoto(f); if (!got) return;
    if (await save({ answers: collect(), photo: got.photo, photo_thumb: got.thumb }, true)) { toast(admin ? 'Photo saved' : 'Love it! Mak can see it now.'); onSaved(); }
  }));
  const pd = root.querySelector('[data-aphoto-del]');
  if (pd) pd.addEventListener('click', async () => {
    if (!pd.dataset.armed) { pd.dataset.armed = '1'; pd.textContent = 'Tap again to remove'; setTimeout(() => { if (pd.isConnected) { delete pd.dataset.armed; pd.textContent = 'Remove photo'; } }, 3000); return; }
    if (await save({ answers: collect(), photo: null, photo_thumb: null }, true)) onSaved();
  });
  root.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', async () => {
    const a = collect(); a.done = Object.assign({}, a.done, { [b.dataset.done]: true });
    if (await save({ answers: a }, true)) { toast(admin ? 'Marked done' : 'Thank you! That’s checked off.'); onSaved(); }
  }));
  root.querySelectorAll('details[data-dk]').forEach(el => el.addEventListener('toggle', () => { if (el.open) DROPS_OPEN.add(el.dataset.dk); else DROPS_OPEN.delete(el.dataset.dk); }));
  root.querySelectorAll('[data-person]').forEach(b => b.addEventListener('click', () => openPerson({ c, p: state.people.find(x => x.id === b.dataset.person), admin, preview, onSaved })));
  root.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => openPerson({ c, grp: b.dataset.add, side: b.dataset.side, role: b.dataset.role, admin, preview, onSaved })));
  root.querySelectorAll('[data-fill]').forEach(b => b.addEventListener('click', () => (b.dataset.fill === 'words' ? fillFromWords : fillFromContacts)(c, b.dataset.fseg, { admin, preview, onSaved })));
}

/* ---------- Add to calendar: every to-do, payment, meeting and the big day, with reminders (.ics) ---------- */
const icsEsc = t => String(t ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsFold = line => {
  const enc = new TextEncoder(), out = []; let cur = '', bytes = 0;
  for (const ch of line) { const n = enc.encode(ch).length; if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; } cur += ch; bytes += n; }
  out.push(cur); return out.join('\r\n ');
};
const icsDay = iso => String(iso).slice(0, 10).replace(/-/g, '');
const icsUtc = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// alarms: minutes before the start. All-day items start at midnight, so 900 = 9 AM the day before and -540 = 9 AM that day.
function buildICS(name, events) {
  const now = icsUtc(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MAK(e) It Happen Moments//Client Portal//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(name)];
  events.forEach(e => {
    lines.push('BEGIN:VEVENT', 'UID:' + e.uid + '@makeithappenmoments.com', 'DTSTAMP:' + now);
    if (e.at) lines.push('DTSTART:' + icsUtc(e.at), 'DTEND:' + icsUtc(new Date(new Date(e.at).getTime() + (e.mins || 60) * 6e4)));
    else lines.push('DTSTART;VALUE=DATE:' + icsDay(e.date), 'DTEND;VALUE=DATE:' + icsDay(addDays(String(e.date).slice(0, 10), 1)));
    lines.push('SUMMARY:' + icsEsc(e.title));
    if (e.desc) lines.push('DESCRIPTION:' + icsEsc(e.desc));
    if (e.location) lines.push('LOCATION:' + icsEsc(e.location));
    if (e.url) lines.push('URL:' + e.url);
    (e.alarms || (e.at ? [60] : [900, -540])).forEach(m => lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.title), 'TRIGGER:' + (m < 0 ? 'PT' + (-m) + 'M' : '-PT' + m + 'M'), 'END:VALARM'));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
function downloadICS(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const portalHome = () => new URL('./', location.href).href.replace(/admin\.html$/, '');
const fileSafe = t => String(t || '').replace(/[^A-Za-z0-9 _.-]+/g, ' ').replace(/\s+/g, ' ').trim();
// Vendor balances the couple entered on their Team tab (balance + due date).
const vendorDues = vendors => (vendors || []).map(v => ({ v, due: (v.details || {}).due, bal: (v.details || {}).balance })).filter(x => x.due && /^\d{4}-\d{2}-\d{2}/.test(x.due));
function clientCalendar(c, d) {
  const home = portalHome(), today = todayISO(), ev = [], vb = venueBits(c, d.about, d.milestones);
  d.milestones.filter(m => !m.done && m.due_date && m.due_date >= today && !bookPending(m)).forEach(m => ev.push({ uid: 'm-' + m.id, date: m.due_date,
    title: (m.owner === 'client' ? '' : 'Mak: ') + m.title, desc: withNote(venueNoteFor(vb, m, String(m.due_date).slice(0, 10) === vb.ev && /day!$/i.test(m.title)), m.detail || '', '\n\n') + '\n\nYour portal: ' + home, url: home, alarms: /day!$/i.test(m.title) ? [7 * 1440 + 900, 900] : sameDayAlarm(m) ? [-540] : undefined }));
  d.payments.filter(p => !p.paid_on && Number(p.amount) > 0 && p.due_date && p.due_date >= today).forEach(p => ev.push({ uid: 'p-' + p.id, date: p.due_date,
    title: `Payment due to Mak: ${p.label} (${money(p.amount)})`, desc: 'Tap Pay now in your portal: ' + home + '#pay', url: home + '#pay', alarms: [3 * 1440 + 900, -540] }));
  vendorDues(d.vendors).filter(x => x.due >= today).forEach(x => ev.push({ uid: 'vb-' + x.v.id, date: x.due, title: `Pay ${x.v.name || 'vendor'}’s balance${x.bal ? ' (' + x.bal + ')' : ''}`, alarms: [3 * 1440 + 900, -540] }));
  d.meetings.filter(m => m.starts_at && new Date(m.starts_at) >= new Date(Date.now() - DAY)).forEach(m => ev.push({ uid: 'mt-' + m.id, at: m.starts_at, mins: 45, title: m.title + ' (MAK(e) It Happen)', location: m.location || '', desc: m.notes || '' }));
  // Confirmed events from their wedding website, as all-day reminders with the time in the title.
  wEvents(d.about).filter(x => x.ok && x.date >= today).forEach(x => ev.push({ uid: 'we-' + x.id, date: x.date, title: x.title + (x.time ? ' · ' + x.time : ''), location: x.place || '', desc: x.notes || '' }));
  return ev;
}
function makCalendar(c, d) {
  const who = [firstName(c.name), firstName(c.partner)].filter(Boolean).join(' & ') || c.name, today = todayISO(), ev = [], admin = new URL('admin.html', portalHome()).href;
  const vb = venueBits(c, d.about, d.milestones);
  d.milestones.filter(m => !m.done && m.due_date && m.due_date >= today && !bookPending(m)).forEach(m => ev.push({ uid: 'mk-m-' + m.id, date: m.due_date,
    title: `${who}: ${m.owner === 'client' ? 'due: ' : ''}${m.title}`, desc: (m.owner === 'client' ? 'Their to-do. Check their portal, and nudge them if it isn’t done.\n\n' : '') + withNote(venueNoteFor(vb, m, String(m.due_date).slice(0, 10) === vb.ev && /day!$/i.test(m.title)), m.detail || '', '\n\n') + '\n\nAdmin: ' + admin, url: admin, alarms: sameDayAlarm(m) ? [-540] : undefined }));
  d.payments.filter(p => !p.paid_on && Number(p.amount) > 0 && p.due_date && p.due_date >= today).forEach(p => ev.push({ uid: 'mk-p-' + p.id, date: p.due_date, title: `${who}: ${p.label} due (${money(p.amount)})`, desc: 'Mark it paid on the Payments tab once it comes in.', alarms: [900, -540] }));
  if (c.event_date && isWedding(c)) MAK_WEEK.forEach(([w, t, x], i) => { const dt = addDays(c.event_date, w); if (dt >= today) ev.push({ uid: 'mk-w' + i + '-' + c.id, date: dt, title: `${who}: ${t}`, desc: x + (c.venue ? '\n\nVenue: ' + c.venue : '')
    + (w === 0 && vb.day ? '\nVenue times: ' + vb.day : '') + (dt === vb.setupDate && vb.setup ? '\nSetup day venue times: ' + vb.setup : '') + (dt === vb.rehDate && vb.reh ? '\n' + vb.reh : '') }); });
  (d.vendors || []).filter(v => !vendorReached(v) && vendorReach(v, c, d.milestones) >= today).forEach(v => ev.push({ uid: 'mk-vr-' + v.id, date: vendorReach(v, c, d.milestones),
    title: `${who}: reach out to ${v.name || 'vendor'}${v.category ? ' (' + v.category + ')' : ''}`, desc: 'Confirm arrival time, details and the timeline, then check it off on their Vendors tab so they see it.\n\n' + [v.contact, v.phone, v.email].filter(Boolean).join(' · ') + (v.arrival ? '\nArrives: ' + v.arrival : '') + '\n\nAdmin: ' + admin, url: admin }));
  d.meetings.filter(m => m.starts_at && new Date(m.starts_at) >= new Date(Date.now() - DAY)).forEach(m => ev.push({ uid: 'mk-mt-' + m.id, at: m.starts_at, mins: 45, title: `${who}: ${m.title}`, location: m.location || '', desc: m.notes || '' }));
  return ev;
}
/* ---------- Calendar tab: everything with a date, on a month calendar ---------- */
/* Events from the couple's wedding website (Zola, The Knot, WeddingWire…): rehearsal dinner, welcome party, brunch.
   Their accounts can't be connected, so Mak (or Claude for her) copies the public schedule in here, and the couple
   confirms each one. They're kept in client_about.answers.events: { id, title, date, time, place, notes, ok }. */
const wEvents = about => (Array.isArray(ans(about).events) ? ans(about).events : []).filter(x => x && x.title && x.date);
const wToConfirm = about => wEvents(about).filter(x => !x.ok);
const wSub = x => [x.time, x.place, x.notes].filter(Boolean).join(' · ');
function openWeddingEvents(c, about, { admin, preview, onSaved } = {}) {
  const site = (ans(about).vision || {}).website || '';
  let list = wEvents(about).map(x => Object.assign({}, x)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const blank = () => ({ id: uid(), title: '', date: '', time: '', place: '', notes: '', ok: !admin });
  if (!list.length) list.push(blank());
  const who = admin ? 'their' : 'your';
  const m = modal(`<header><div><div class="eyebrow">From ${who} wedding website</div><h2>${admin ? 'Wedding events for ' + esc(coupleNames(c).join(' & ')) : 'Your wedding events'}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <p class="dim" style="margin:0">${admin
      ? 'Copy the schedule from their wedding website: rehearsal dinner, welcome party, brunch, anything with a date. They’ll get a “Please confirm” on their portal, and confirmed events show on their calendar.'
      : 'Mak added these from your wedding website so everything lives on one calendar. Check each date, time and place, fix anything that’s off, then tap <b>Looks right</b>.'}</p>
    ${site ? `<a class="btn sm" href="${esc(/^https?:\/\//i.test(site) ? site : 'https://' + site)}" target="_blank" rel="noopener" style="align-self:flex-start">${ICONS.link.replace('<svg', '<svg width="18" height="18"')} Open ${who} wedding website</a>` : admin ? '<p class="dim" style="margin:0;font-size:14px">No wedding website link yet. It’s on their About page under Your colors, vision &amp; venue.</p>' : ''}
    <div id="wevList" class="wev-list"></div>
    <button class="btn sm" id="wevAdd" style="align-self:flex-start">+ Add an event</button>
    <div class="actions"><button class="btn primary block" id="wevGo" style="white-space:normal">${admin ? 'Save and ask them to confirm' : 'Looks right'}</button></div>`);
  const draw = () => {
    m.querySelector('#wevList').innerHTML = list.map((x, i) => `<div class="wev" data-i="${i}">
      <div class="wev-top"><span class="pill ${x.ok ? 'ok' : 'amber'}">${x.ok ? 'Confirmed' : 'To confirm'}</span><button class="btn ghost sm" data-wdel="${i}" aria-label="Remove this event">Remove</button></div>
      <div class="form-grid">
        <label class="f">Event<input type="text" data-wk="title" value="${esc(x.title)}" placeholder="Rehearsal dinner"></label>
        <label class="f">Date<input type="date" data-wk="date" value="${esc(String(x.date || '').slice(0, 10))}"></label>
        <label class="f">Time<input type="text" data-wk="time" value="${esc(x.time)}" placeholder="6:30 PM"></label>
        <label class="f">Where<input type="text" data-wk="place" value="${esc(x.place)}" placeholder="Place and city"></label>
      </div>
      <label class="f">Notes<input type="text" data-wk="notes" value="${esc(x.notes)}" placeholder="Dress code, who's invited…"></label>
    </div>`).join('') || '<p class="dim" style="margin:0">No events yet.</p>';
    m.querySelectorAll('[data-wk]').forEach(inp => inp.addEventListener('input', () => { const x = list[+inp.closest('.wev').dataset.i]; x[inp.dataset.wk] = inp.value; if (admin) x.ok = false; }));
    m.querySelectorAll('[data-wdel]').forEach(b => b.addEventListener('click', () => { list.splice(+b.dataset.wdel, 1); draw(); }));
  };
  draw();
  m.querySelector('#wevAdd').addEventListener('click', () => { list.push(blank()); draw(); const ins = m.querySelectorAll('.wev:last-child input'); if (ins[0]) ins[0].focus(); });
  m.querySelector('#wevGo').addEventListener('click', async () => {
    if (preview) { toast('Preview only: your client confirms these from their own login.'); return; }
    const clean = list.map(x => ({ id: x.id || uid(), title: String(x.title || '').trim(), date: String(x.date || '').slice(0, 10), time: String(x.time || '').trim(), place: String(x.place || '').trim(), notes: String(x.notes || '').trim(), ok: admin ? !!x.ok : true }))
      .filter(x => x.title || x.date);
    if (clean.some(x => !x.title || !x.date)) { toast('Each event needs a name and a date.'); return; }
    const a = JSON.parse(JSON.stringify(ans(about))); a.events = clean;
    const row = Object.assign({ client_id: c.id, answers: a, updated_at: new Date().toISOString(), updated_by: admin ? 'mak' : 'client' }, about ? { photo: about.photo, photo_thumb: about.photo_thumb } : {});
    try { const saved = await DB.saveAbout(row); pingNotify(); closeModal(); toast(admin ? 'Saved. They’ll see “Please confirm” in their portal.' : 'Thank you! They’re on your calendar now.'); if (onSaved) onSaved(saved); }
    catch (e) { toast(aboutErr(e, admin)); }
  });
}

let calMonth = null, calDay = null;   // 'YYYY-MM' showing, and the day tapped
const CAL_KIND = { big: ['red', 'The big day'], meet: ['ok', 'Meeting'], pay: ['amber', 'Payment'], todo: ['', 'Your to-do'], mak: ['dim', 'Mak’s handling this'], wevt: ['wev', 'Wedding event'] };
function calendarItems(c, d, stepGo) {
  const items = [], ev = c.event_date ? String(c.event_date).slice(0, 10) : '', vb = venueBits(c, d.about, d.milestones);
  (d.milestones || []).filter(m => m.due_date && !bookPending(m)).forEach(m => {
    const date = String(m.due_date).slice(0, 10), big = ev && date === ev && /day!/i.test(m.title || '');
    items.push({ date, kind: big ? 'big' : m.owner === 'client' ? 'todo' : 'mak', title: m.title, sub: withNote(venueNoteFor(vb, m, big), m.detail || ''), done: !!m.done, late: stepState(m) === 'late', go: (g => g && g[0] === 'cal' ? null : g)(stepGo(m)), pay: paymentForStep(m, d.payments) });
  });
  (d.payments || []).filter(p => p.due_date && Number(p.amount) > 0).forEach(p => {
    const date = String(p.due_date).slice(0, 10);
    items.push({ date, kind: 'pay', title: `${p.label} · ${money(p.amount)}`, sub: p.paid_on ? 'Paid ' + fmtDate(p.paid_on) + (p.method ? ' · ' + p.method : '') : 'Payment due to Mak', done: !!p.paid_on, late: !p.paid_on && daysUntil(date) < 0, go: ['pay'], pay: p.paid_on ? null : p });
  });
  vendorDues(d.vendors).forEach(x => items.push({ date: x.due.slice(0, 10), kind: 'pay', title: `Pay ${x.v.name || 'your vendor'}’s balance${x.bal ? ' · ' + x.bal : ''}`, sub: 'Paid straight to them', late: daysUntil(x.due.slice(0, 10)) < 0, go: ['vendors', 'vendors'] }));
  (d.meetings || []).filter(m => m.starts_at).forEach(m => items.push({ date: localISO(new Date(m.starts_at)), at: m.starts_at, kind: 'meet', title: m.title,
    sub: [new Date(m.starts_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), m.location, m.notes].filter(Boolean).join(' · '), done: new Date(m.starts_at) < new Date() }));
  wEvents(d.about).forEach(x => items.push({ date: String(x.date).slice(0, 10), kind: 'wevt', title: x.title, sub: wSub(x), confirm: !x.ok, wev: true, done: false }));
  (d.vendors || []).forEach(v => { const w = vendorReach(v, c, d.milestones), dn = vendorReached(v); if (w) items.push({ date: w, kind: 'mak', title: `Mak confirms everything with ${v.name || 'your vendor'}`, sub: dn ? '✓ Reached out ' + shortDay(v.details.reached) + (v.details.reachNote ? ' · ' + v.details.reachNote : '') : [v.category, v.contact].filter(Boolean).join(' · '), done: dn, go: ['vendors', 'vendors'] }); });
  if (ev && !items.some(i => i.kind === 'big')) items.push({ date: ev, kind: 'big', title: isWedding(c) ? 'Your wedding day!' : 'Your big day!', sub: withNote(c.venue || '', venueNoteFor(vb, null, true)) });
  const order = { big: 0, wevt: 1, meet: 2, pay: 3, todo: 4, mak: 5 };
  return items.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || String(a.at || '').localeCompare(String(b.at || '')));
}
const monthKey = (y, m) => { const dt = new Date(y, m, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; };
// One-tap links that open a single date, already filled in, in Google Calendar or Outlook (works on any phone or computer).
const gcalDate = e => e.at ? [icsUtc(e.at), icsUtc(new Date(new Date(e.at).getTime() + (e.mins || 60) * 6e4))].join('/') : icsDay(e.date) + '/' + icsDay(addDays(String(e.date).slice(0, 10), 1));
const googleLink = e => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: gcalDate(e), details: e.desc || '', location: e.location || '' });
const outlookLink = e => 'https://outlook.live.com/calendar/0/action/compose?' + new URLSearchParams(Object.assign({ path: '/calendar/action/compose', rru: 'addevent', subject: e.title, body: e.desc || '', location: e.location || '' },
  e.at ? { startdt: new Date(e.at).toISOString(), enddt: new Date(new Date(e.at).getTime() + (e.mins || 60) * 6e4).toISOString() } : { startdt: String(e.date).slice(0, 10), enddt: addDays(String(e.date).slice(0, 10), 1), allday: 'true' }));
function deviceKind() {
  const ua = navigator.userAgent || '', touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/Windows/.test(ua)) return 'windows';
  return 'other';
}
// Calendar subscription: a private link the client's calendar app re-checks on its own, so Mak's
// changes in the portal show up without them doing anything (served by functions/cal/[token].js).
function feedLinks(c, names) {
  if (!c || !c.cal_token) return null;
  const https = new URL('/cal/' + c.cal_token + '.ics', location.origin).href, webcal = https.replace(/^https?:/, 'webcal:');
  const name = `${names || 'My'} · MAK(e) It Happen`;
  return { https, webcal, name, google: 'https://calendar.google.com/calendar/render?cid=' + encodeURIComponent(webcal),
    outlook: 'https://outlook.live.com/calendar/0/addfromweb?' + new URLSearchParams({ url: https, name }) };
}
// "Add everything to my calendar": a sheet that fits whatever phone or computer they're on.
function openCalendarSheet(c, ev, names) {
  const feed = feedLinks(c, names);
  if (!ev.length && !feed) return toast('Nothing coming up to add yet.');
  const dev = deviceKind(), ios = dev === 'ios', homeApp = ios && (navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  const iosOther = ios && /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent || '');
  const file = fileSafe(`${names || 'My'} ${isWedding(c) ? 'wedding' : 'event'} calendar`) + '.ics';
  const ics = buildICS(`${names || 'My'} · MAK(e) It Happen`, ev);
  const opts = {
    apple: { title: 'Apple Calendar', who: 'iPhone, iPad or Mac', btn: 'Add all to Apple Calendar',
      how: dev === 'mac' ? 'The file opens in Calendar. Click OK to add everything.'
        : homeApp ? 'Open makeithappenmoments.com/portal in Safari and tap this again. The home-screen app can’t open calendar files.'
        : iosOther ? 'Open makeithappenmoments.com/portal in Safari and tap this again: only Safari hands calendar files straight to your Calendar.'
        : 'Tap Download if Safari asks, then tap the file in Safari’s downloads (the ↓ by the address bar) and tap Add All.' },
    google: { title: 'Google Calendar', who: 'Android, Chromebook or any computer', btn: 'Download the calendar file',
      how: dev === 'android' ? 'Open the file from your notification or Downloads and choose Google Calendar (or Samsung Calendar). If your phone can’t open it, use the one-tap list below: each date opens in Google Calendar ready to save.'
        : 'Easiest: use the one-tap list below, each date opens in Google Calendar ready to save. On a computer you can also import the file: Google Calendar → Settings → Import & export.' },
    outlook: { title: 'Outlook', who: 'Windows, Outlook app or Outlook.com', btn: 'Download the calendar file',
      how: 'Open the file: Outlook or the Windows Calendar app adds every date. On Outlook.com, use the one-tap list below.' },
  };
  const order = dev === 'android' ? ['google', 'apple', 'outlook'] : dev === 'windows' ? ['outlook', 'google', 'apple'] : ['apple', 'google', 'outlook'];
  const when = e => e.at ? fmtDateTime(e.at) : fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  if (feed) {
    const sub = {
      apple: { title: 'Apple Calendar', who: 'iPhone, iPad or Mac', btn: 'Subscribe in Apple Calendar', href: feed.webcal, blank: false,
        how: dev === 'mac' ? 'Calendar opens. Click Subscribe, set Auto-refresh to “Every 15 minutes,” then click OK.' : 'Tap Subscribe, then Add. Your dates show up as their own calendar.' },
      google: { title: 'Google Calendar', who: 'Android, Chromebook or any computer', btn: 'Subscribe in Google Calendar', href: feed.google, blank: true,
        how: 'Google Calendar opens: tap Add. It then shows in the Google Calendar app on your phone. If your phone won’t add it, copy your link below and add it on a computer at calendar.google.com (Other calendars → From URL).' },
      outlook: { title: 'Outlook', who: 'Outlook.com, Outlook app or Windows', btn: 'Subscribe in Outlook', href: feed.outlook, blank: true,
        how: 'Outlook.com opens: click Import. In the Outlook app on a computer, copy your link below and choose Add calendar → From internet.' },
    };
    const m = modal(`<header><div><div class="eyebrow">Updates automatically</div><h2>Add everything to your calendar</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <p class="muted" style="margin:0">Subscribe once and you’re set: when Mak adds or changes a date, your calendar updates on its own. Your to-dos, payments, our calls and your big day are all in it.</p>
      ${order.map((k, i) => { const o = sub[k]; return `<div class="cal-opt${i ? '' : ' first'}"><div class="cal-opt-h"><b>${o.title}</b><span>${o.who}${i === 0 && dev !== 'other' ? ' · <em>best for this device</em>' : ''}</span></div>
        <a class="btn ${i ? '' : 'primary'} block" href="${esc(o.href)}"${o.blank ? ' target="_blank" rel="noopener"' : ''} data-sub="${k}">${ICONS.cal.replace('<svg', '<svg width="20" height="20"')} ${o.btn}</a><p class="cal-how">${esc(o.how)}</p></div>`; }).join('')}
      <div class="cal-opt"><div class="cal-opt-h"><b>Your calendar link</b><span>For any other calendar app: paste it where it says “subscribe” or “add from URL.”</span></div>
        <div class="cal-link"><input type="text" readonly value="${esc(feed.https)}" aria-label="Your calendar link"><button class="btn sm" data-copy>Copy</button></div></div>
      <p class="cal-how">Changes usually show up within an hour on iPhone, Mac and Outlook, and within a day on Google Calendar. Keep this link to yourself: anyone with it can see your dates.</p>
      ${ev.length ? `<div class="section-title" style="margin:6px 4px 0">Or add a one-time copy</div>
      <div class="cal-opt"><p class="cal-how" style="margin:0">A one-time copy doesn’t update when dates change.</p><button class="btn block" data-ics>${ICONS.cal.replace('<svg', '<svg width="20" height="20"')} Download the calendar file</button></div>` : ''}`);
    m.querySelector('[data-copy]').addEventListener('click', async () => {
      const inp = m.querySelector('.cal-link input');
      try { await navigator.clipboard.writeText(feed.https); toast('Link copied'); } catch (e) { inp.focus(); inp.select(); toast('Press and hold to copy the link'); }
    });
    m.querySelectorAll('[data-ics]').forEach(b => b.addEventListener('click', () => { downloadICS(file, ics); toast(`${ev.length} dates ready for your calendar`); }));
    return;
  }
  const m = modal(`<header><div><div class="eyebrow">${ev.length} dates · with reminders</div><h2>Add everything to your calendar</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <p class="muted" style="margin:0">Pick the calendar you use. Dates change? Come back and tap it again: your calendar updates the ones you already added.</p>
    ${order.map((k, i) => { const o = opts[k]; return `<div class="cal-opt${i ? '' : ' first'}"><div class="cal-opt-h"><b>${o.title}</b><span>${o.who}${i === 0 && dev !== 'other' ? ' · <em>best for this device</em>' : ''}</span></div>
      <button class="btn ${i ? '' : 'primary'} block" data-ics>${ICONS.cal.replace('<svg', '<svg width="20" height="20"')} ${o.btn}</button><p class="cal-how">${esc(o.how)}</p></div>`; }).join('')}
    <div class="section-title" style="margin:6px 4px 0">Or add one date at a time</div>
    <div class="list">${ev.map(e => `<div class="row"><span class="grow"><b>${esc(e.title)}</b><span class="sub">${esc(when(e))}</span></span><span class="cal-one"><a class="btn sm" href="${esc(googleLink(e))}" target="_blank" rel="noopener">Google</a><a class="btn sm" href="${esc(outlookLink(e))}" target="_blank" rel="noopener">Outlook</a></span></div>`).join('')}</div>`);
  m.querySelectorAll('[data-ics]').forEach(b => b.addEventListener('click', () => { downloadICS(file, ics); toast(`${ev.length} dates ready for your calendar`); }));
}
// Client to-dos past their due date (payments have their own alerts).
const overdueSteps = (ms, payments) => ms.filter(m => !m.done && m.owner === 'client' && m.due_date && !bookPending(m) && daysUntil(m.due_date) < 0 && !paymentForStep(m, payments));

/* =====================================================================
   CLIENT VIEW
   ===================================================================== */
// A little celebration each time a client opens their portal: confetti pops up from both bottom corners, floats
// up slowly and flutters back down, in the brand's black, white and turquoise. About 6 seconds, never blocks a tap,
// and it's skipped for anyone whose phone or computer asks for reduced motion. Timed in seconds, not frames, so it
// runs at the same gentle speed on 60 Hz and 120 Hz screens.
function celebrate() {
  try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
  const cv = document.createElement('canvas'); cv.className = 'celebrate'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const cx = cv.getContext('2d'); if (!cx) { cv.remove(); return; }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0, H = 0;
  const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size);
  const COLORS = ['#4FC9C0', '#2A9D93', '#111111', '#FFFFFF', '#9FE3DD', '#111111', '#4FC9C0'];
  const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
  const G = 240;                                     // gravity, px/s²: low, so it floats
  const sx = Math.min(2, Math.max(0.8, W / 420));    // wider screens throw a little farther sideways
  const n = Math.round(Math.min(160, Math.max(70, W / 5))), parts = [];
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0, rise = rnd(0.32, 0.72) * H;   // how high this piece gets, from the bottom
    parts.push({ kind: Math.random() < 0.3 ? 'dot' : 'bit', c: pick(COLORS),
      x: left ? rnd(-12, 28) : rnd(W - 28, W + 12), y: H + rnd(4, 24),
      vx: (left ? 1 : -1) * rnd(40, 200) * sx, vy: -Math.sqrt(2 * G * rise),
      term: rnd(55, 105),                              // slow, papery fall speed
      r: rnd(3.5, 6.5), rot: rnd(0, 6.28), vr: rnd(-3, 3), ph: rnd(0, 6.28), fr: rnd(2.5, 5), sw: rnd(6, 18),
      wait: i < n / 2 ? rnd(0, 0.25) : rnd(0.45, 0.8) });    // two gentle waves
  }
  const start = performance.now(), LIFE = 6.5, FADE = 1.5;
  let last = start;
  const draw = now => {
    const t = (now - start) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    const fade = t > LIFE - FADE ? Math.max(0, (LIFE - t) / FADE) : 1;
    cx.clearRect(0, 0, W, H);
    parts.forEach(p => {
      if (t < p.wait) return;
      p.vy = p.vy < 0 ? p.vy + G * dt : Math.min(p.vy + G * dt, p.term);
      p.vx *= Math.pow(0.45, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.ph += p.fr * dt; p.rot += p.vr * dt;
      if (p.y > H + 30 && p.vy > 0) return;
      const sway = p.vy > 0 ? Math.sin(p.ph) * p.sw : 0;
      cx.save(); cx.globalAlpha = fade; cx.translate(p.x + sway, p.y); cx.rotate(p.rot); cx.fillStyle = p.c;
      if (p.c === '#FFFFFF') { cx.shadowColor = 'rgba(0,0,0,.2)'; cx.shadowBlur = 3; }
      if (p.kind === 'dot') { cx.beginPath(); cx.arc(0, 0, p.r * 0.6, 0, 6.28); cx.fill(); }
      else { const w = p.r * 2 * Math.max(0.15, Math.abs(Math.cos(p.ph))); cx.fillRect(-w / 2, -p.r * 0.45, w, p.r * 0.9); }
      cx.restore();
    });
    if (t < LIFE) requestAnimationFrame(draw); else { removeEventListener('resize', size); cv.remove(); }
  };
  requestAnimationFrame(draw);
}
let celebrated = false;
async function startClient() {
  const root = $('#app');
  const head = $('#top');
  const drawHead = user => {
    head.innerHTML = `<div class="wrap">${brandHTML('MOMENTS, LLC')}${EXAMPLE ? '' : user ? `<div class="who"><button class="btn ghost sm" id="out">Sign out</button></div>` : ''}</div>`;
    const o = $('#out'); if (o) o.addEventListener('click', async () => { await DB.signOut(); go(); });
  };
  async function go() {
    const user = await DB.getUser();
    drawHead(user);
    if (!user) return authScreen(root, { title: 'Welcome to your portal', sub: 'Client portal', onIn: go });
    root.innerHTML = '<div class="wrap"><p class="empty" style="padding:40px 0">Opening your portal…</p></div>';
    try {
      let client = await DB.myClient(user.email), preview = EXAMPLE ? { example: true, all: [] } : null;
      // Mak signed in here sees a labeled preview and picks which client's portal to look at.
      if (!client && DB.mode === 'live' && await DB.isAdmin()) {
        const all = (await DB.list('clients')).sort((a, b) => String(a.name).localeCompare(String(b.name)));
        if (all.length) {
          const as = new URLSearchParams(location.search).get('as'); // a preview link opens that client first; the picker still works after
          if (as && !go.asUsed) { go.asUsed = true; sessionStorage.setItem('mak-preview-client', as); }
          const pick = sessionStorage.getItem('mak-preview-client');
          client = all.find(x => x.id === pick) || all[0];
          preview = { all, email: user.email };
        }
      }
      // Sample mode only: lets the tests open the sample couple the way Mak sees a client's portal (signed in as her).
      if (client && !preview && DB.mode === 'demo') { try { if (sessionStorage.getItem('mak-demo-preview')) preview = { all: [client], email: user.email }; } catch (e) {} }
      if (client && client.status === 'lead' && !preview) client = null;
      if (!client) {
        root.innerHTML = `<div class="auth"><div class="card"><div class="eyebrow">Almost there</div><h1>Your portal isn't ready yet</h1><p class="muted" style="margin:0">Mak sets up your portal once your agreement is signed. If you've booked already, make sure you signed up with the same email address that's on your agreement, or text Mak at ${esc(CFG.PHONE)}.</p><button class="btn" id="out2">Sign out</button></div></div>`;
        $('#out2').addEventListener('click', async () => { await DB.signOut(); go(); });
        return;
      }
      const [milestones, reviews, comments, payments, meetings, vendors, files] = await Promise.all(['milestones', 'reviews', 'comments', 'payments', 'meetings', 'vendors', 'files'].map(t => DB.list(t, client.id)));
      // The Planning Hub is extra: if its tables aren't set up yet, the rest of the portal still opens.
      const [hub, links] = await Promise.all([DB.list('hub_items').catch(() => []), DB.list('client_links', client.id).catch(() => [])]);
      // Getting to know you + family: if the tables aren't set up yet, the rest of the portal still opens.
      const [people, about] = await Promise.all([DB.list('client_people', client.id).catch(() => []), DB.getAbout(client.id).catch(() => null)]);
      renderClient(root, client, { milestones, reviews, comments, payments, meetings, vendors, files, hub, links, people, about }, go, preview);
      if (!celebrated) { celebrated = true; setTimeout(celebrate, 250); }
    } catch (e) { root.innerHTML = `<div class="wrap"><p class="empty" style="padding:40px 0">Could not open your portal: ${esc(errMsg(e))}</p></div>`; }
  }
  go();
}

// The client view is a simple app: five tabs along the bottom, one thing per screen.
const ICONS = {
  reh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="15" r="5.5"/><circle cx="15" cy="15" r="5.5"/><path d="M12 2.5l2 2.2-2 2.3-2-2.3z"/></svg>',
  contacts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17.5a5 5 0 0 1 9 0"/><path d="M2 8h2M2 12h2M2 16h2"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/></svg>',
  timeline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4M7.5 13.5h3M7.5 17h6"/></svg>',
  review: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m9 14 2 2 4-4"/></svg>',
  pay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/></svg>',
  files: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg>',
  call: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4M12 13v4M10 15h4"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.5L12 16l-1.8-5.5L4.5 9l5.7-1.4zM19 15l.9 2.3 2.1.7-2.1.8L19 21l-.9-2.2-2.1-.8 2.1-.7zM5 15l.7 1.7 1.8.6-1.8.6L5 20l-.7-2.1-1.8-.6 1.8-.6z"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
};
ICONS.vendors = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.3c2.6-.4 4.6 1.2 5 4.2"/></svg>';
const CLIENT_TABS = [['home', 'Home'], ['timeline', 'Timeline'], ['vendors', 'Team'], ['plan', 'Resources'], ['review', 'Review'], ['pay', 'Payments'], ['files', 'Files'], ['cal', 'Calendar']];
// Weddings also get a Rehearsal tab, right after Timeline.
const clientTabsFor = c => isWedding(c) ? [...CLIENT_TABS.slice(0, 2), ['reh', 'Rehearsal'], ...CLIENT_TABS.slice(2)] : CLIENT_TABS;
// Calendar tab: a line calendar icon, gray like the rest and teal when selected.
ICONS.cal = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path stroke-width="2.6" d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17.2h.01M12 17.2h.01"/></svg>';
// Search (top bar) and Add (the round + button above the tab bar), Dec 16, 2026.
ICONS.search = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';
ICONS.plus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
ICONS.person = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
// Timeline is the run of show (the day, hour by hour), so it gets a clock and doesn't look like Calendar.
ICONS.timeline = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>';
// Vendor contract details live in vendors.details (jsonb). Mak and the client both see and edit these.
const VENDOR_BASE = [['name', 'Vendor', 'text'], ['category', 'Type (photo, DJ, bar…)', 'text'], ['contact', 'Point of contact', 'text'], ['phone', 'Phone', 'tel'], ['email', 'Email', 'email'], ['arrival', 'Arrives / load-in', 'text']];
const VENDOR_DETAILS = [['role', 'Contact’s role', 'text'], ['dayof', 'Day-of phone (if different)', 'tel'], ['web', 'Website or Instagram', 'text'], ['signed', 'Contract signed on', 'date'], ['total', 'Contract total', 'text'], ['deposit', 'Deposit paid', 'text'], ['balance', 'Balance owed', 'text'], ['due', 'Balance due on', 'date'], ['tip', 'Tip or cash due on the day', 'text'], ['hours', 'Hours of coverage', 'text'], ['out', 'Breakdown / leave by', 'text'], ['meal', 'Vendor meal needed?', 'text'], ['coi', 'Insurance certificate sent to venue?', 'text'], ['file', 'Where the contract is saved', 'text'], ['terms', 'Cancellation, overtime and key terms', 'text'], ['notes', 'Notes', 'text']];
// Contracts uploaded for a vendor are files tagged 'vendor:<vendor id>'.
const vendorTag = v => 'vendor:' + v.id;
const vendorFiles = (v, files) => v && v.id ? (files || []).filter(f => f.tag === vendorTag(v)) : [];
/* Vendor folders (Mak, Dec 16, 2026): on the Files tab every vendor with uploaded files gets one shared folder named for the
   vendor (e.g. "Cakeoholics"), holding that vendor's contract and documents (files tagged 'vendor:<id>'). Mak and the client both see it. */
const inVendorFolder = (f, vendors) => /^vendor:/.test((f && f.tag) || '') && (vendors || []).some(v => f.tag === vendorTag(v));
const vendorFolders = d => (d.vendors || []).map(v => ({ v, fs: vendorFiles(v, d.files).sort(byDate('created_at')).reverse() })).filter(x => x.fs.length);
const vendorHasContact = v => !!(v.contact && (v.phone || v.email));
/* Family or friend vendors (Mak, Dec 17, 2026), like a sister doing makeup: "No contract needed" (details.noContract)
   takes away the contract section and the contract to-do, and they don't get an insurance check. */
const vendorNoContract = v => !!(v && (v.details || {}).noContract);
const vendorHasContract = (v, n) => !!(n || (v.details || {}).signed || vendorNoContract(v));
const vendorStatus = (v, n) => { const x = v.details || {}; return [vendorHasContact(v) ? 'Contact added' : 'Contact needed', vendorNoContract(v) ? 'No contract needed' : x.signed ? 'Contract signed ' + fmtDate(x.signed) : n ? 'Contract uploaded' : (x.total || x.deposit) ? 'Contract details added, upload the contract' : 'Contract needed'].join(' · '); };
function vendorFilesHTML(v, files, who) {
  const fs = vendorFiles(v, files);
  return `<div class="eyebrow" style="margin:16px 0 6px">Contract and files</div>
    ${fs.length ? `<div class="list" style="margin-bottom:10px">${fs.map(f => `<button class="row" data-vfo="${esc(f.id)}"><span class="grow"><b style="overflow-wrap:anywhere">${esc(f.name)}</b><span class="sub">From ${f.uploaded_by === 'client' ? (who === 'client' ? 'you' : 'client') : (who === 'client' ? 'Mak' : 'you')} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}</span></span><span class="chev"></span></button>`).join('')}</div>` : ''}
    <label class="btn block" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="20" height="20"')} ${fs.length ? 'Upload another file' : 'Upload their contract'}<input type="file" data-vup multiple hidden accept="image/*,application/pdf,.doc,.docx"></label>`;
}
/* Vendor confirmations (Dec 2026): Mak's reach-out to each vendor, kept in vendors.details:
   reach (the day Mak reaches out to confirm everything; blank = 2 weeks before the event, or a month before for the venue), reached (the day she checked it off) and reachNote (her notes from the call).
   The client sees the date, the check and the notes, and gets a "Done by Mak" note on Home; only Mak can change them. */
// Mak (Dec 6, 2026): she calls every vendor about 2 weeks before the event, and the venue a month before
// (confirm everything and ask about on-site insurance). Mak can still change any one vendor's date.
function vendorReachDefault(c, ms, v) {
  const ev = c && c.event_date ? String(c.event_date).slice(0, 10) : '';
  if (!ev) return '';
  return addDays(ev, v && /venue/i.test(v.category || '') ? -30 : -14);
}
// Some "vendors" are just a place, like an after-party spot (Erin & Tyler's Rodeo Exchange): nothing for Mak to confirm,
// so no confirm date, no check and no insurance box (Mak, Dec 11, 2026). Kept in details.noConfirm.
const vendorNoConfirm = v => !!(v && (v.details || {}).noConfirm);
const vendorReach = (v, c, ms) => vendorNoConfirm(v) ? '' : (v.details || {}).reach || vendorReachDefault(c, ms, v);
const vendorReached = v => !!(v && (v.details || {}).reached);
// Insurance (Mak, Dec 6, 2026): a second check under "Mak to confirm" for every vendor working on site
// (venue, photo, DJ, bar, hair and makeup…), kept in details.insured. Dress and attire shops aren't on site, so they don't get one.
const vendorNeedsInsurance = v => !!v && !vendorNoConfirm(v) && !vendorNoContract(v) && !/attire|dress|gown|bridal shop|tux|suit/i.test(v.category || '') && !/david'?s bridal/i.test(v.name || '');
const vendorInsured = v => !!(v && (v.details || {}).insured);
const shortDay = iso => fmtDate(iso, { weekday: 'short', month: 'short', day: 'numeric' });
function vendorReachHTML(v, c, ms, admin) {
  if (!v || !v.id) return '';
  const x = v.details || {}, when = vendorReach(v, c, ms), done = vendorReached(v);
  const noConfirmBox = on => `<label class="c vreach-check"><input type="checkbox" data-r="noConfirm" ${on ? 'checked' : ''}>Nothing to confirm with this one (just a place, like an after-party spot): no confirm date and no insurance check</label>`;
  if (admin && vendorNoConfirm(v)) return `<div class="vreach done" id="vReach"><div class="vreach-top"><b>Nothing for you to confirm with this one</b></div>${noConfirmBox(true)}</div>`;
  if (vendorNoConfirm(v)) return '';
  if (admin) return `<div class="vreach${done ? ' done' : ''}" id="vReach">
      <div class="vreach-top"><b>Confirm with this vendor</b>${done ? `<span class="pill ok">✓ Reached out ${esc(shortDay(x.reached))}</span>` : when ? `<span class="pill ${daysUntil(when) < 0 ? 'red' : 'amber'}">${daysUntil(when) < 0 ? 'Past due' : 'Due'} ${esc(shortDay(when))}</span>` : ''}</div>
      <label class="f">Reach out to confirm everything on<input type="date" data-r="reach" value="${esc(when)}"></label>
      <label class="c vreach-check"><input type="checkbox" data-r="reached" ${done ? 'checked' : ''}>I reached out and confirmed everything</label>
      ${vendorNeedsInsurance(v) ? `<label class="c vreach-check"><input type="checkbox" data-r="insured" ${vendorInsured(v) ? 'checked' : ''}>Insurance confirmed for working on site${vendorInsured(v) ? ` <span class="pill ok">✓ ${esc(shortDay(x.insured))}</span>` : ''}</label>` : ''}
      <label class="f">Notes from the call <span class="dim">(${esc(firstName(c.name) || 'your client')} sees these)</span><textarea data-r="reachNote" rows="2" placeholder="Empty until you add a note: arrival time, anything they need">${esc(x.reachNote || '')}</textarea></label>
      <span class="dim" style="font-size:13px">Checking the box saves right away and tells ${esc(firstName(c.name) || 'your client')} in their portal that you reached out.</span>
      ${noConfirmBox(false)}</div>`;
  return `<div class="vreach${done ? ' done' : ''}">
      <div class="vreach-top"><b>${done ? `✓ Mak reached out on ${esc(shortDay(x.reached))}` : when ? `Mak confirms everything with them on ${esc(shortDay(when))}` : 'Mak confirms everything with them before your day'}</b></div>
      <span class="dim" style="font-size:14px">${done ? 'She confirmed everything with them, so you don’t have to.' : 'Arrival time, details and your timeline. You don’t have to do a thing.'}</span>
      ${x.reachNote ? `<div class="vreach-note"><span class="eyebrow">Mak’s notes</span><p>${esc(x.reachNote)}</p></div>` : ''}</div>`;
}
// Tap cues (Mak, Dec 14, 2026): every vendor card and every person row shows a small button-style cue, so clients can see
// they can tap in to fill it out or adjust it. "todo" makes it solid (still something to fill in); otherwise it's outlined.
const tapCueHTML = (label, todo) => `<span class="tap-cue${todo ? ' todo' : ''}" aria-hidden="true">${esc(label)}<span class="chev"></span></span>`;
// Placeholder people (Mak adds "Add your sister", "Add Tyler's son"… for the couple to fill in) start with "Add".
const personIsPlaceholder = p => /^add\b/i.test(String((p && p.name) || '').trim());
// Team tab: each vendor is a card with a "Mak to confirm" box beside it (the date and a check) and Mak's note under both.
// Clients see it; Mak, looking at their portal while signed in as herself, can check it off and type the note right there.
function vendorCardHTML(v, c, d, mak) {
  const x = v.details || {}, when = vendorReach(v, c, d.milestones), done = vendorReached(v), n = vendorFiles(v, d.files).length;
  const note = mak ? `<label class="vc-note"><span class="eyebrow">Note for ${esc(firstName(c.name) || 'them')}</span><textarea rows="2" data-reachnote="${esc(v.id)}" placeholder="Empty until you add a note. Type one for ${esc(firstName(c.name) || 'them')} after you talk to this vendor.">${esc(x.reachNote || '')}</textarea></label>`
    : x.reachNote ? `<div class="vc-note"><span class="eyebrow">Mak’s note</span><p>${esc(x.reachNote)}</p></div>` : '';
  const nc = vendorNoConfirm(v);
  return `<div class="vcard${done ? ' done' : ''}${nc ? ' noconfirm' : ''}">
    <button class="vc-main" data-vend="${esc(v.id)}"><b>${esc(v.name || 'Vendor')}</b><span class="sub">${[v.category, v.contact, v.phone].filter(Boolean).map(esc).join(' · ') || 'Tap to add their contact'}</span>
      <span class="sub">${vendorHasContact(v) && vendorHasContract(v, n) ? '<span class="pill ok">Done</span> ' : '<span class="pill amber">To do</span> '}${esc(vendorStatus(v, n))}</span>
      ${tapCueHTML(vendorHasContact(v) && vendorHasContract(v, n) ? 'View or adjust' : 'Tap to fill out', !(vendorHasContact(v) && vendorHasContract(v, n)))}</button>
    ${nc ? '' : `<div class="vc-mak"><span class="vc-lbl">Mak to confirm</span><span class="vc-date">${when ? esc(shortDay(when)) : 'Before your day'}</span>
      ${mak ? `<label class="vc-box"><input type="checkbox" data-reach="${esc(v.id)}" ${done ? 'checked' : ''} aria-label="Confirmed with ${esc(v.name || 'this vendor')}"><span>${done ? 'Confirmed' : 'Check it off'}</span></label>`
        : `<span class="vc-box" role="img" aria-label="${done ? 'Mak confirmed everything' : 'Not confirmed yet'}"><span class="check${done ? ' done' : ''}"></span><span>${done ? 'Confirmed ' + esc(fmtDate(x.reached, { month: 'short', day: 'numeric' })) : 'Not yet'}</span></span>`}
      ${vendorNeedsInsurance(v) ? `<span class="vc-ins${vendorInsured(v) ? ' done' : ''}"><span class="vc-lbl">Insurance</span>${mak ? `<label class="vc-box"><input type="checkbox" data-insure="${esc(v.id)}" ${vendorInsured(v) ? 'checked' : ''} aria-label="${esc(v.name || 'This vendor')}’s insurance confirmed"><span>${vendorInsured(v) ? 'Confirmed' : 'Check it off'}</span></label>`
        : `<span class="vc-box" role="img" aria-label="${vendorInsured(v) ? 'Insurance confirmed' : 'Insurance not confirmed yet'}"><span class="check${vendorInsured(v) ? ' done' : ''}"></span><span>${vendorInsured(v) ? 'Confirmed' : 'Not yet'}</span></span>`}</span>` : ''}</div>`}
    ${note}</div>`;
}
function vendorFormHTML(v, mid = '', reach = '') {
  const det = v.details || {};
  const nc = vendorNoContract(v);
  return `<div class="form-grid">${VENDOR_BASE.map(f => inputHTML(f, v[f[0]], 'data-f')).join('')}</div>
    <label class="c" style="margin:10px 0 4px"><input type="checkbox" data-d="noContract" ${nc ? 'checked' : ''}>No contract needed (family or a friend helping, like a sister doing makeup)</label>${reach}<div ${nc ? 'hidden' : ''}>${mid}
    <div class="eyebrow" style="margin:16px 0 6px">Contract details</div>
    <div class="form-grid">${VENDOR_DETAILS.map(f => inputHTML(f, det[f[0]], 'data-d')).join('')}</div></div>`;
}
const DB_UPDATE_MSG = 'The portal database needs its vendor-contract update first. Run the SQL Claude gave you in Supabase.';
const needsUpdate = e => /details|added_by|status|column|schema cache|policy|permission|row-level/i.test(errMsg(e));
let clientTab = (location.hash.replace('#', '') === 'payments' ? 'pay' : location.hash.replace('#', '')) || 'home';
// The Team tab has sections: Vendors, Family & VIPs and Wedding party (weddings) or VIPs (other events).
let teamSeg = 'vendors';
let openFolder = '';
if (['family', 'party', 'vip'].includes(clientTab)) { teamSeg = clientTab; clientTab = 'vendors'; }

function renderClient(root, c, d, reload, preview) {
  const showDrafts = preview && !preview.example && /[?&]drafts\b/.test(location.search); // Mak only: ?as=<client id>&drafts
  d = Object.assign({}, d, { reviews: (d.reviews || []).filter(x => clientVisible(x) || showDrafts).map(x => showDrafts && x.status === 'draft' ? Object.assign({}, x, { status: 'pending', title: x.title + ' (draft, only you see it)' }) : x) });
  d.comments = (d.comments || []).filter(cm => d.reviews.some(r => r.id === cm.review_id));
  const tabs = clientTabsFor(c);
  if (!tabs.some(t => t[0] === clientTab) && clientTab !== 'about') clientTab = 'home';
  d.people = d.people || [];
  const know = aboutStatus(c, d.about, d.people, d.files);
  // To-dos about getting to know you, family and vendors open the page where they get done.
  const stepGo = m => /venue coordinator/i.test(m.title) ? ['about', '', 'venue'] : /get to know you/i.test(m.title) ? ['about'] : /special moments/i.test(m.title) ? ['about', '', 'moments']
    : isWedding(c) && /rehearsal(?! dinner)/i.test(m.title) ? ['reh']
    : /family|wedding party|\bVIPs\b/i.test(m.title) ? ['vendors', isWedding(c) ? 'family' : 'vip'] : /vendors' contacts|vendor contracts/i.test(m.title) ? ['vendors', 'vendors']
    : /run of show/i.test(m.title) ? ['timeline'] : /^book your/i.test(m.title) ? ['vendors', 'vendors'] : ['cal', '', '', m.due_date && !bookPending(m) ? String(m.due_date).slice(0, 10) : ''];
  const goAttrs = g => `data-go="${g[0]}"${g[1] ? ` data-seg="${g[1]}"` : ''}${g[2] ? ` data-anchor="${g[2]}"` : ''}${g[3] ? ` data-date="${g[3]}"` : ''}`;
  const days = c.event_date ? daysUntil(c.event_date) : null;
  const names = [firstName(c.name), firstName(c.partner)].filter(Boolean).join(' & ');
  const ms = [...d.milestones].sort(byDate('due_date'));
  const weekOf = c.event_date && daysUntil(c.event_date) >= 0 && daysUntil(c.event_date) <= 10;
  // Wedding (or event) week: show every step left until the big day, not just the next three.
  const upcoming = ms.filter(m => !m.done).filter((m, i) => i < 3 || (weekOf && m.due_date <= c.event_date));
  const pending = d.reviews.filter(r => r.status === 'pending');
  const payAlerts = paymentAlerts(d.payments);
  const vDone = d.vendors.filter(v => vendorHasContact(v) && vendorHasContract(v, vendorFiles(v, d.files).length)).length;
  const vendorTodo = d.vendors.length && vDone < d.vendors.length ? { done: vDone, total: d.vendors.length } : null;
  // "Let Mak get to know you" leads Needs your attention for every client until it's all filled in, and opens it (Mak, Dec 10, 2026).
  const knowStep = ms.find(m => /get to know you/i.test(m.title));
  const knowTodo = know.left && !(knowStep && knowStep.done) ? { done: know.rows.length - know.left, total: know.rows.length, step: knowStep } : null;
  const late = overdueSteps(ms, d.payments).filter(m => !(vendorTodo && /vendors' contacts/i.test(m.title)) && !(knowTodo && /get to know you/i.test(m.title)));
  // A deadline to book a vendor ("Book your florist", Erin & Tyler, Mak Dec 11, 2026) shows in Needs your attention from 2 weeks
  // before it's due, so it's on Home and not only on the calendar. Once it's late it shows with the other late steps.
  const bookSoon = ms.filter(m => !m.done && m.owner === 'client' && /^book your/i.test(m.title) && m.due_date && !late.includes(m) && daysUntil(m.due_date) >= 0 && daysUntil(m.due_date) <= 14);
  const wConfirm = wToConfirm(d.about).length;
  const attnN = () => (knowTodo ? 1 : 0) + late.length + bookSoon.length + vDue.length + payAlerts.length + (pending.length ? 1 : 0) + (vendorTodo ? 1 : 0) + (wConfirm ? 1 : 0);
  const knowRow = () => {
    const st = knowTodo.step, dd = st && st.due_date && !st.done ? daysUntil(st.due_date) : null, day = st && fmtDate(st.due_date, { weekday: 'short', month: 'short', day: 'numeric' });
    const when = dd === null ? '' : dd < 0 ? `<span class="pill red">Past due</span> Was due ${esc(day)} · ` : `Due ${esc(day)} · `;
    return `<button class="row with-icon" data-go="about" data-attn="know"><span class="ico${dd !== null && dd < 0 ? ' red' : ''}">${ICONS.spark}</span><span class="grow"><b>Let Mak get to know you</b><span class="sub">${when}${knowTodo.done} of ${knowTodo.total} done · your photo, 5 fun questions, your people, your colors and more</span></span><span class="chev"></span></button>`;
  };
  const vDue = vendorDues(d.vendors).map(x => Object.assign(x, { dd: daysUntil(x.due) })).filter(x => x.dd >= 0 && x.dd <= 14);
  const stepPay = m => { const p = paymentForStep(m, d.payments); return p ? `<span style="display:block;margin-top:8px">${payNowBtn(p)}</span>` : ''; };
  const total = d.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0), paid = d.payments.filter(p => p.paid_on).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const nowIdx = ms.findIndex(m => !m.done);
  const meetings = [...d.meetings].filter(m => !m.starts_at || new Date(m.starts_at) >= new Date(Date.now() - DAY)).sort(byDate('starts_at'));
  const chip = iso => `<div class="datechip"><span>${esc(fmtDate(iso, { month: 'short' }))}</span><b>${esc(fmtDate(iso, { day: 'numeric' }))}</b></div>`;
  const title = (h, sub, eb) => `<div class="large-title">${eb ? `<p class="eyebrow">${eb}</p>` : ''}<h1>${h}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`;
  const banner = (DB.mode === 'demo' ? `<div class="demo-banner" style="margin-top:14px">Sample mode: this is a pretend client so you can see the portal.</div>` : '') +
    (preview && preview.example ? `<div class="demo-banner example-banner" style="margin-top:14px"><b>Example portal.</b> Meet Sarah &amp; James, a pretend couple, so you can see everything your own portal includes. Tap around all you like; nothing here can be changed. <a href="https://makeithappenmoments.com/#inquire">Check your date with Mak</a></div>` :
    preview ? `<div class="demo-banner" style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center"><span><b>Admin preview:</b> this is what your client sees.</span>
      <select id="pvPick" style="min-height:38px;padding:6px 34px 6px 10px;width:auto;font-size:15px">${preview.all.map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : '');

  const screens = {
    home: () => `<div class="hero-photo"><img src="img/portal-hero.jpg" alt="" aria-hidden="true"><div class="hero-in"><p class="eyebrow">${isWedding(c) ? 'Your wedding portal' : 'Your event portal'}</p><div class="hello"><button class="avatar lg" data-go="about" aria-label="${d.about && d.about.photo ? 'About you' : 'Add your photo'}">${d.about && d.about.photo ? `<img alt="" src="${esc(d.about.photo)}">` : `<span>${esc(initials(c))}</span>`}${d.about && d.about.photo ? '' : `<span class="cam">${ICONS.upload.replace('<svg', '<svg width="14" height="14"')}</span>`}</button>
        <div class="large-title"><h1>Hi <em>${esc(names || 'there')}</em>!</h1>${days === null && c.venue ? `<p>${esc(c.venue)}</p>` : ''}</div></div></div></div>
      ${days !== null ? `<div class="count-card ticket">
        <div class="tk-main"><span class="tk-label">${isWedding(c) ? 'Your wedding day' : 'Your big day'}</span><b class="tk-date">${esc(fmtDate(c.event_date, { weekday: 'long' }))},<br>${esc(fmtDate(c.event_date, { month: 'long', day: 'numeric', year: 'numeric' }))}</b>${c.venue ? `<span class="tk-venue">${esc(c.venue)}</span>` : ''}${c.guests ? `<span class="tk-venue">${esc(c.guests)} guests</span>` : ''}</div>
        <div class="tk-stub"><b>${days > 0 ? days : days === 0 ? '🎉' : '✓'}</b><span>${days > 1 ? 'days to go' : days === 1 ? 'day to go' : days === 0 ? 'Today is the day!' : 'Thank you for celebrating with me!'}</span></div>
      </div>` : ''}
      <button class="srch-bar" data-search aria-label="Search your portal">${ICONS.search}<span>Search your portal</span></button>
      ${attnN() ? `<section class="attn" aria-labelledby="attnH"><div class="attn-head"><h2 id="attnH"><span class="attn-hl">Needs your attention</span></h2><span class="attn-n" aria-label="${attnN()} item${attnN() === 1 ? '' : 's'}">${attnN()}</span>${ATTN_ARROW}</div><div class="list attn-list">
        ${knowTodo ? knowRow() : ''}
        ${bookSoon.map(m => `<button class="row with-icon" ${goAttrs(stepGo(m))} data-attn="book"><span class="ico amber">${ICONS.vendors}</span><span class="grow"><b>${esc(m.title)}</b><span class="sub">Due ${esc(fmtDate(m.due_date, { weekday: 'short', month: 'short', day: 'numeric' }))}${daysUntil(m.due_date) <= 1 ? (daysUntil(m.due_date) === 0 ? ' · today' : ' · tomorrow') : ` · ${daysUntil(m.due_date)} days left`}</span></span><span class="chev"></span></button>`).join('')}
        ${late.map(m => `<button class="row with-icon" ${goAttrs(stepGo(m))}><span class="ico red">${ICONS.timeline}</span><span class="grow"><b>${esc(m.title)}</b><span class="sub"><span class="pill red">Past due</span> Was due ${esc(fmtDate(m.due_date, { weekday: 'short', month: 'short', day: 'numeric' }))}</span></span><span class="chev"></span></button>`).join('')}
        ${vDue.map(x => `<button class="row with-icon" data-go="vendors" data-seg="vendors"><span class="ico amber">${ICONS.pay}</span><span class="grow"><b>Pay ${esc(x.v.name || 'your vendor')}’s balance${x.bal ? ' · ' + esc(x.bal) : ''}</b><span class="sub">${payDueText(x.dd)} · paid straight to them</span></span><span class="chev"></span></button>`).join('')}
        ${payAlerts.map(({ p, d: dd }) => `<div class="row with-icon" data-go="pay" role="link" tabindex="0" style="cursor:pointer"><span class="ico ${dd !== null && dd < 0 ? 'red' : 'amber'}">${ICONS.pay}</span><span class="grow"><b>${esc(p.label)} · ${money(p.amount)}</b><span class="sub">${payDueText(dd)}</span></span>${payNowBtn(p)}</div>`).join('')}
        ${wConfirm ? `<button class="row with-icon" data-wev><span class="ico">${ICONS.cal}</span><span class="grow"><b>Confirm ${wConfirm} event${wConfirm === 1 ? '' : 's'} from your wedding website</b><span class="sub">Mak added them to your calendar. Check the dates, times and places.</span></span><span class="chev"></span></button>` : ''}
        ${pending.length ? `<button class="row with-icon" data-go="review"><span class="ico">${ICONS.review}</span><span class="grow"><b>${pending.length} thing${pending.length === 1 ? '' : 's'} to review</b><span class="sub">Tap to look and approve</span></span><span class="chev"></span></button>` : ''}
        ${vendorTodo ? `<button class="row with-icon" data-go="vendors" data-seg="vendors"><span class="ico amber">${ICONS.vendors}</span><span class="grow"><b>Add your vendors' contacts and contracts</b><span class="sub">${vendorTodo.done} of ${vendorTodo.total} vendors done · tap a vendor to add their contact and upload their contract</span></span><span class="chev"></span></button>` : ''}
      ${ATTN_BURST}</div></section>` : ''}
      ${(() => { const done = (d.vendors || []).filter(v => vendorReached(v) && daysUntil(v.details.reached) >= -21).sort((a, b) => String(b.details.reached).localeCompare(String(a.details.reached)));
        return done.length ? `<div class="section-title">Done by Mak</div><div class="list mak-done">${done.map(v => `<button class="row with-icon" data-go="vendors" data-seg="vendors"><span class="check done"></span><span class="grow"><b>Mak reached out to ${esc(v.name || 'your vendor')}</b><span class="sub">${esc(shortDay(v.details.reached))}${v.category ? ' · ' + esc(v.category) : ''} · She confirmed everything, so you don’t have to.${v.details.reachNote ? `<br><i>“${esc(v.details.reachNote)}”</i>` : ''}</span></span><span class="chev"></span></button>`).join('')}</div>` : ''; })()}
      ${know.left ? `<div class="section-title">Let Mak get to know you · ${know.rows.length - know.left} of ${know.rows.length} done</div>
        <div class="list">${know.rows.map(r => `<button class="row with-icon" ${goAttrs([r.go, r.seg, r.anchor])}><span class="check ${r.done ? 'done' : ''}"></span><span class="grow"><b style="${r.done ? 'color:var(--muted);font-weight:500' : ''}">${esc(r.title)}</b><span class="sub">${esc(r.sub)}</span></span><span class="chev"></span></button>`).join('')}</div>
        <p class="hub-note">Your coffee order, favorite flowers, your people: the little things, so I can take care of you on the big day.</p>` : ''}
      <div class="section-title">${weekOf ? (isWedding(c) ? 'Your wedding week' : 'Your event week') : 'Coming up next'}</div>
      ${upcoming.length ? `<div class="list">${upcoming.map(m => `<div class="row${m.owner === 'client' && !bookPending(m) ? ' is-todo' : ''}" ${goAttrs(stepGo(m))} role="link" tabindex="0" style="cursor:pointer">${bookPending(m) ? '' : chip(m.due_date)}<span class="grow"><b>${esc(m.title)}</b><span class="sub">${m.owner === 'client' ? '<span class="pill todo">Your to-do</span> ' : ''}${esc(bookPending(m) ? BOOK_WAIT : m.detail || (m.owner === 'client' ? 'Something I need from you.' : "Mak's handling this."))}</span>${stepPay(m)}${isReviewStep(m) && days !== null && days <= 0 ? reviewBtn() : ''}</span><span class="chev"></span></div>`).join('')}</div>` : '<div class="list"><div class="row"><span class="grow muted">Everything is checked off. Enjoy!</span></div></div>'}
      ${calCTA()}
      ${meetings.length ? `<div class="section-title">Meetings</div><div class="list">${meetings.map(m => `<div class="row">${m.starts_at ? chip(String(m.starts_at).slice(0, 10)) : ''}<span class="grow"><b>${esc(m.title)}</b><span class="sub">${esc(fmtDateTime(m.starts_at))}${m.location ? ' · ' + esc(m.location) : ''}${m.notes ? '<br>' + esc(m.notes) : ''}</span></span></div>`).join('')}</div>` : ''}
      <div class="mak-note"><p class="eyebrow">A note from Mak</p>
        <div class="mn-head"><div class="mn-frame"><img src="img/mak.jpg" alt="Makenzie (Mak) Kahan" loading="lazy"></div><h2>Hi, I’m <em>Mak.</em></h2></div>
        <p>I’m so excited to be part of your ${isWedding(c) ? 'wedding day' : 'big day'}! Everything we’re planning lives right here: your to-dos, your timeline, your payments and your people. Check things off as you go, text me anytime, and I’ll take care of the rest.</p>
        <p class="mn-sign">xo, Mak</p></div>
      <div class="section-title">Need Mak?</div>
      <div class="list">
        <a class="row with-icon" href="sms:${esc(String(CFG.PHONE || '').replace(/\D/g, ''))}"><span class="ico green">${ICONS.text}</span><span class="grow"><b>Text Mak</b><span class="sub">${esc(CFG.PHONE)}</span></span><span class="chev"></span></a>
        <a class="row with-icon" href="mailto:${esc(CFG.EMAIL)}"><span class="ico blue">${ICONS.mail}</span><span class="grow"><b>Email Mak</b></span><span class="chev"></span></a>
        ${CFG.BOOK_CALL_URL ? `<a class="row with-icon" href="${esc(CFG.BOOK_CALL_URL)}" target="_blank" rel="noopener"><span class="ico">${ICONS.call}</span><span class="grow"><b>Book a call</b></span><span class="chev"></span></a>` : ''}
      </div>`,
    // The Timeline tab is the run of show only: the day-of timeline, hour by hour. Planning steps live on Calendar.
    timeline: () => {
      const wed = isWedding(c), dayWord = wed ? 'wedding day' : 'event day';
      const ros = [...d.reviews].filter(r => r.kind === 'run-of-show').sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0];
      const rd = !ros && ans(d.about).rosDraft, rosD = rd && Array.isArray(rd.rows) && rd.rows.length ? { body: { rows: rd.rows } } : null, rosSrc = ros || rosD;
      const rosRows = rosSrc && Array.isArray((rosSrc.body || {}).rows) ? rosSrc.body.rows.filter(x => x.time || x.title) : [];
      const [rv, ra] = venueSplit(c.venue), rt = rosRows.map(x => x.time).filter(x => toMin(x) !== null);
      const rosTl = { title: wed ? 'Wedding day timeline' : 'Event day timeline', names: wed ? coupleNames(c).join(' & ') : [c.name, c.partner].filter(Boolean).join(' & '),
        day: c.event_date ? fmtDate(c.event_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '', hours: rt.length > 1 ? rt[0] + ' – ' + rt[rt.length - 1] : '', sunset: wed && c.event_date ? sunsetTime(c.event_date, 32.78, venueLng(c)) : '', venue: rv, address: ra, rows: rosRows };
      if (rosSrc && rosRows.length) DL.ros = { file: wed ? 'Wedding Day Timeline' : 'Event Timeline', tl: rosTl }; else delete DL.ros;
      const rosHTML = rosD ? `<p class="hub-note" style="margin-top:0">A first look from Mak. She’ll send it to your Review tab when it’s ready for you to approve.</p>
        ${timelineCardHTML(rosTl)}
        <button class="btn block dl-btn" data-dl="ros" style="margin-top:10px">${ICONS.files.replace('<svg', '<svg width="20" height="20"')} Download your timeline (PDF)</button>`
        : ros ? `<p class="hub-note" style="margin-top:0">${esc(ros.title)} · ${statusPill(ros.status)}${ros.version > 1 ? ` <span class="pill dim">Version ${esc(ros.version)}</span>` : ''}</p>
        ${timelineCardHTML(rosTl)}
        ${rosRows.length ? `<button class="btn block dl-btn" data-dl="ros" style="margin-top:10px">${ICONS.files.replace('<svg', '<svg width="20" height="20"')} Download your timeline (PDF)</button>` : ''}
        <button class="btn ${ros.status === 'pending' ? 'primary' : ''} block" data-review="${esc(ros.id)}" style="margin-top:10px">${ros.status === 'pending' ? 'Review and approve your timeline' : ros.status === 'changes' ? 'See your requested changes' : 'Open your timeline and comments'}</button>`
        : `<div class="list"><div class="row with-icon"><span class="ico">${ICONS.timeline}</span><span class="grow"><b>Your ${dayWord} timeline goes here</b><span class="sub">This is your run of show: every moment of your ${dayWord}, hour by hour, from ${wed ? 'hair and makeup to your send-off' : 'setup to the last guest out'}. Once you’ve added your details on Home (Let Mak get to know you) and your Team tab, Mak builds it and shares it here for you to review and approve.</span></span></div></div>`;
      const schHTML = scheduleDropdownsHTML(c, d, rosTl);
      return `${title('Your <em>timeline</em>', `Your ${dayWord}, hour by hour.`, 'The big day')}
        <div class="section-title">Your ${dayWord} timeline</div>
        ${wed && c.event_date && !rosRows.length ? `<p class="hub-note" style="margin-top:0">Sunset on your wedding day: ${esc(sunsetTime(c.event_date, 32.78, venueLng(c)))}. Mak plans your portraits around it.</p>` : ''}
        ${rosHTML}
        ${schHTML}
        <div class="section-title">Your venue times</div>
        ${venueTimesRows(c, d.about, d.milestones, false)}
        <div class="section-title">Your spaces</div>
        ${spacesRows(c, d.about, false)}`;
    },
    reh: () => {
      const plan = [...d.reviews].filter(r => r.kind === 'rehearsal').sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0];
      const b = (plan && plan.body) || {};
      // When and where: a meeting called "Rehearsal", else the rehearsal step on their timeline, plus the start time from the plan.
      const mt = d.meetings.filter(m => /rehears/i.test(m.title || '') && !/dinner/i.test(m.title || '')).sort(byDate('starts_at'))[0];
      const st = ms.find(m => /^(ceremony )?rehearsal\b/i.test(m.title || '') && m.due_date);
      const when = mt && mt.starts_at ? fmtDateTime(mt.starts_at) : [st ? fmtDate(st.due_date, { weekday: 'long', month: 'long', day: 'numeric' }) : '', (b.start || (ans(d.about).venue || {}).rehStart) ? 'starts at ' + (b.start || ans(d.about).venue.rehStart) : ''].filter(Boolean).join(' · ');
      const party = d.people.filter(p => ['party', 'little', 'ceremony'].includes(p.grp));
      // The wedding party is the same list as Team → Wedding party: adding or editing someone here or there updates both.
      const paired = new Set(((plan && plan.body && plan.body.pairs) || []).flatMap(x => [x.a, x.b]).filter(Boolean));
      const notPaired = plan && (plan.body || {}).pairs ? d.people.filter(p => p.grp === 'party' && !paired.has(p.id)) : [];
      const partyHTML = `<div class="section-title" id="rehParty">Your wedding party${party.length ? ' · ' + party.length : ''}</div>
          <p class="hub-note" style="margin-top:0">Tap a group to open it. It’s the same list as your Team tab: add or change someone here or there and it updates in both places.</p>
          ${notPaired.length ? `<div class="tip-card"><b>Not in your pairs yet: ${esc(notPaired.map(p => walkName(p)).join(', '))}</b><span class="dim">Mak sees this and will add ${notPaired.length === 1 ? 'them' : 'everyone'} to an updated plan for you to approve.</span></div>` : ''}
          ${peopleHTML(c, d.people, d.about, 'party', false, true, { reh: true })}`;
      const whenHTML = when || (mt && mt.location) ? `<div class="list"><div class="row with-icon"><span class="ico">${ICONS.cal}</span><span class="grow"><b>${esc(when || 'Rehearsal')}</b><span class="sub">${esc((mt && mt.location) || c.venue || '')}${mt && mt.notes ? '<br>' + esc(mt.notes) : ''}</span></span></div></div>` : '';
      // The walking order chart: the shared plan's pairs once there is one, otherwise paired up live from their wedding party.
      const planPairs = plan && Array.isArray(b.pairs) && b.pairs.length ? b.pairs : null;
      const pairs = planPairs || autoPairs(c, d.people);
      const walkHTML = `<div class="section-title" id="rehWalk">Your walking order</div>
          <p class="hub-note" style="margin-top:0">Everyone who walks down the aisle, first to last. ${planPairs ? 'The pairs come from your rehearsal plan.' : 'Anyone you said walks together stays together, and the rest are paired up for you. Mak sends the final version to your Review tab to approve.'} Tap anyone to add their photo or details.</p>
          ${walkingOrderHTML(c, d.people, pairs)}`;
      // The rehearsal timeline (Mak, Dec 16, 2026): the plan's once Mak shares it, otherwise the standard rehearsal,
      // minute by minute from their start time, plus the rehearsal dinner from their wedding website.
      const mtTime = mt && mt.starts_at ? new Date(mt.starts_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
      const rehStart = b.start || (ans(d.about).venue || {}).rehStart || mtTime;
      const planRows = plan && Array.isArray(b.rows) && b.rows.length ? b.rows : null;
      const tlRows = planRows ? planRows.map(x => Object.assign({}, x)) : defaultRehearsalRows(rehStart || '5:00 PM');
      const rDin = (ans(d.about).events || []).find(x => /rehearsal dinner/i.test(x.title || ''));
      if (!planRows && rDin) tlRows.push({ time: rDin.time || '', title: 'Rehearsal dinner', notes: [rDin.place, rDin.notes].filter(Boolean).join(' · ') });
      const tlDay = st ? fmtDate(st.due_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : mt && mt.starts_at ? fmtDate(mt.starts_at, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'The day before the wedding';
      const [vName, vAddr] = venueSplit((mt && mt.location) || c.venue);
      const tArr = tlRows.find(x => /^everyone arrives/i.test(x.title || '')) || tlRows[0], tEnd = tlRows.find(x => /wraps/i.test(x.title || '')) || tlRows[tlRows.length - 1];
      const tl = { title: 'Rehearsal timeline', names: coupleNames(c).join(' & '), day: tlDay, hours: tArr && tEnd && tArr.time && tEnd.time ? tArr.time + ' – ' + tEnd.time : '', sunset: st && st.due_date ? sunsetTime(st.due_date) : c.event_date ? sunsetTime(new Date(new Date(String(c.event_date).slice(0, 10) + 'T12:00:00Z').getTime() - 864e5).toISOString()) : '', venue: vName, address: vAddr, rows: tlRows };
      const timelineHTML = `<div class="section-title" id="rehTimeline">Your rehearsal timeline</div>
          <p class="hub-note" style="margin-top:0">${planRows ? 'From your rehearsal plan.' : (rehStart ? '' : 'Times are based on a 5:00 PM start and move once your rehearsal time is set. ') + 'Mak sends the final version to your Review tab to approve.'}</p>
          ${timelineCardHTML(tl)}`;
      DL.reh = { file: 'Rehearsal Plan', title: 'Rehearsal plan', tl, walk: walkSteps(c, d.people, pairs), rec: plan && Array.isArray(b.rec) && b.rec.length ? b.rec : defaultRecessional(c, d.people, pairs) };
      const planHTML = plan ? `<div class="section-title">${esc(plan.title || 'Your rehearsal plan')} ${statusPill(plan.status)}${plan.version > 1 ? ` <span class="pill dim">Version ${esc(plan.version)}</span>` : ''}</div>
          ${b.text ? `<div class="tip-card"><p class="eyebrow" style="margin:0">A note from Mak</p>${String(b.text).split(/\n{2,}/).map(p => `<p style="margin:0">${esc(p)}</p>`).join('')}</div>` : ''}
          <button class="btn ${plan.status === 'pending' ? 'primary' : ''} block" data-review="${esc(plan.id)}" style="margin-top:4px">${plan.status === 'pending' ? 'Review and approve your rehearsal' : plan.status === 'changes' ? 'See your requested changes' : 'Open your rehearsal plan and comments'}</button>` : '';
      const dlHTML = `<button class="btn block dl-btn" data-dl="reh" style="margin-top:14px">${ICONS.files.replace('<svg', '<svg width="20" height="20"')} Download your rehearsal plan (PDF)</button>`;
      const body = `${whenHTML}${planHTML}${dlHTML}${walkHTML}${timelineHTML}${partyHTML}`;
      return `${title('Your <em>rehearsal</em>', 'Who walks with who, the order in and out, and how the night before goes.', 'The night before')}
        ${body}`;
    },
    cal: () => {
      const items = calendarItems(c, d, stepGo), today = todayISO(), ev = c.event_date ? String(c.event_date).slice(0, 10) : '', wed = isWedding(c);
      if (!calMonth) calMonth = today.slice(0, 7);
      if (!calDay || calDay.slice(0, 7) !== calMonth) calDay = calMonth === today.slice(0, 7) ? today : calMonth + '-01';
      const [y, mo] = calMonth.split('-').map(Number), lead = new Date(y, mo - 1, 1).getDay(), daysIn = new Date(y, mo, 0).getDate();
      const monthName = new Date(y, mo - 1, 15).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const byDay = new Map(); items.forEach(i => { if (!byDay.has(i.date)) byDay.set(i.date, []); byDay.get(i.date).push(i); });
      const cells = Array.from({ length: lead }, () => '<span class="cal-cell pad" aria-hidden="true"></span>');
      for (let n = 1; n <= daysIn; n++) {
        const ds = `${calMonth}-${String(n).padStart(2, '0')}`, list = byDay.get(ds) || [];
        const kinds = [...new Set(list.map(i => i.done ? 'done' : i.kind))].slice(0, 4);
        const cls = ['cal-cell', ds === today && 'today', ds === calDay && 'sel', ds === ev && 'big', ds < today && 'past'].filter(Boolean).join(' ');
        cells.push(`<button class="${cls}" data-calday="${ds}" aria-pressed="${ds === calDay}" aria-label="${esc(fmtDate(ds, { weekday: 'long', month: 'long', day: 'numeric' }))}${list.length ? ', ' + list.length + (list.length === 1 ? ' thing' : ' things') : ''}"><span class="n">${n}</span><span class="dots">${ds === ev ? `<em>${wed ? '💍' : '🎉'}</em>` : kinds.map(k => `<i class="k-${k}"></i>`).join('')}</span></button>`);
      }
      const row = (i, withDate) => {
        const [pc, pl] = CAL_KIND[i.kind];
        const tag = i.confirm ? `<span class="pill amber">Please confirm</span> <span class="pill ${pc}">${pl}</span>` : i.done ? `<span class="pill ok">${i.kind === 'pay' ? 'Paid ✓' : i.kind === 'meet' ? 'Done ✓' : 'Done ✓'}</span>` : i.late ? `<span class="pill red">Past due</span> <span class="pill ${pc}">${pl}</span>` : `<span class="pill ${pc}">${pl}</span>`;
        return `<div class="row cal-item k-${i.kind}${i.done ? ' is-done' : ''}" ${i.wev ? 'data-wev role="button" tabindex="0" style="cursor:pointer"' : i.go ? `${goAttrs(i.go)} role="link" tabindex="0" style="cursor:pointer"` : ''}>${withDate ? chip(i.date) : `<span class="kbar"></span>`}<span class="grow"><b>${esc(i.title)}</b><span class="sub">${tag}${i.sub ? '<br>' + esc(i.sub) : ''}</span>${i.pay && !i.done ? `<span style="display:block;margin-top:8px">${payNowBtn(i.pay)}</span>` : ''}</span>${i.go ? '<span class="chev"></span>' : ''}</div>`;
      };
      const dayList = byDay.get(calDay) || [], monthList = items.filter(i => i.date.slice(0, 7) === calMonth);
      const wl = wEvents(d.about), wn = wToConfirm(d.about).length;
      return `${title('Your <em>calendar</em>', 'Every to-do, payment, meeting and your big day, all in one place.', 'Every date')}
        ${calCTA()}
        ${wed ? `<div class="list wev-card${wn ? ' attn-soft' : ''}"><button class="row with-icon" data-wev><span class="ico">${ICONS.cal}</span><span class="grow"><b>${wl.length ? `Your wedding events · ${wl.length}` : 'Events from your wedding website'}</b><span class="sub">${wn ? `<span class="pill amber">${wn} to confirm</span> ` : ''}${wl.length ? esc(wl.slice(0, 3).map(x => x.title).join(', ')) + (wl.length > 3 ? '…' : '') : 'Rehearsal dinner, welcome party, brunch: Mak adds them from your Zola or The Knot website so everything’s on one calendar.'}</span></span><span class="chev"></span></button></div>` : ''}
        <p class="hub-note">Works with iPhone, Android, Mac and Windows: Apple Calendar, Google Calendar and Outlook. Every to-do, payment, meeting and your big day, with reminders.</p>
        <div class="cal-card">
          <div class="cal-head"><button class="cal-nav" data-calm="-1" aria-label="Previous month">‹</button><b>${esc(monthName)}</b><button class="cal-nav" data-calm="1" aria-label="Next month">›</button></div>
          <div class="cal-week" aria-hidden="true">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span>${x}</span>`).join('')}</div>
          <div class="cal-grid">${cells.join('')}</div>
          <div class="cal-legend"><span><i class="k-todo"></i>Your to-dos</span><span><i class="k-mak"></i>Mak</span><span><i class="k-pay"></i>Payments</span><span><i class="k-meet"></i>Meetings</span>${wed ? '<span><i class="k-wevt"></i>Wedding events</span>' : ''}<span><i class="k-done"></i>Done</span>${ev ? `<span>${wed ? '💍' : '🎉'} Big day</span>` : ''}</div>
          ${calMonth !== today.slice(0, 7) || (ev && calMonth !== ev.slice(0, 7)) ? `<div class="cal-jump">${calMonth !== today.slice(0, 7) ? '<button class="btn sm" data-calm="today">Back to today</button>' : ''}${ev && calMonth !== ev.slice(0, 7) ? `<button class="btn sm" data-calm="big">${wed ? '💍 Jump to your wedding day' : '🎉 Jump to your big day'}</button>` : ''}</div>` : ''}
        </div>
        <div class="section-title">${esc(fmtDate(calDay, { weekday: 'long', month: 'long', day: 'numeric' }))}${calDay === today ? ' · Today' : ''}</div>
        <div class="list">${dayList.map(i => row(i, false)).join('') || `<div class="row"><span class="grow muted">Nothing on this day. Tap a day with a dot to see what’s happening.</span></div>`}</div>
        <div class="section-title">Everything in ${esc(monthName)}</div>
        <div class="list">${monthList.map(i => row(i, true)).join('') || `<div class="row"><span class="grow muted">Nothing this month.</span></div>`}</div>`;
    },
    vendors: () => {
      const segs = isWedding(c) ? [['vendors', 'Vendors'], ['family', 'Family & VIPs'], ['party', 'Wedding party']] : [['vendors', 'Vendors'], ['vip', 'VIPs']];
      if (!segs.some(x => x[0] === teamSeg)) teamSeg = 'vendors';
      return `${title('Your <em>team</em>', isWedding(c) ? 'Your vendors, family and wedding party, all in one place.' : 'Your vendors and VIPs, all in one place.', 'Your people')}
      <div class="seg" role="tablist">${segs.map(([k, l]) => `<button role="tab" data-seg-tab="${k}" aria-selected="${teamSeg === k}">${l}</button>`).join('')}</div>
      ${teamSeg !== 'vendors' ? peopleHTML(c, d.people, d.about, teamSeg, false) : `
      <div class="section-title">${d.vendors.length ? d.vendors.length + ' vendor' + (d.vendors.length === 1 ? '' : 's') : '&nbsp;'}</div>
      <div class="vcards">${d.vendors.map(v => vendorCardHTML(v, c, d, !!(preview && !preview.example))).join('') || '<div class="list"><div class="row"><span class="grow muted">Add the vendors you’ve booked: photographer, DJ, bar, hair and makeup, caterer and anyone else.</span></div></div>'}</div>
      <button class="btn primary block" id="addVend" style="margin-top:12px">Add a vendor</button>
      <p class="hub-note">Tap each vendor to add their point of contact (name, phone and email) and upload their signed contract. Mak sees everything you add.</p>`}`;
    },
    about: () => aboutPageHTML(c, d.about, false, d.files, d.milestones),
    review: () => `${title('Ready for <em>review</em>', 'Approve what Mak shares, or ask for changes.', 'For your OK')}
      <div class="section-title">${pending.length ? `${pending.length} waiting on you` : 'All caught up'}</div>
      ${d.reviews.length ? `<div class="list">${[...d.reviews].sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || String(b.updated_at || '').localeCompare(String(a.updated_at || ''))).map(r => `<button class="row" data-review="${esc(r.id)}"><span class="grow"><b>${esc(r.title)}</b><span class="sub">${reviewKindLabel(r)}${r.version > 1 ? ' · version ' + esc(r.version) : ''}</span></span>${statusPill(r.status)}<span class="chev"></span></button>`).join('')}</div>` : `<div class="list"><div class="row"><span class="grow muted">When Mak shares your run of show or other plans, they'll show up here.</span></div></div>`}`,
    pay: () => `${title('Your <em>payments</em>', '', 'Deposit &amp; balance')}
      ${d.payments.length ? `<div class="section-title">Your balance</div><div class="pay-card"><div class="big">${money(total - paid)}</div><div class="of">left of ${money(total)} total · ${money(paid)} paid</div><div class="bar"><i style="width:${total ? Math.min(100, paid / total * 100) : 0}%"></i></div></div>
        <div class="section-title">Schedule</div>
        <div class="list">${[...d.payments].sort(byDate('due_date')).map(p => { const dd = p.due_date ? daysUntil(p.due_date) : null; return `<div class="row"><span class="grow"><b>${esc(p.label)}</b><span class="sub">${p.paid_on ? 'Paid ' + esc(fmtDate(p.paid_on)) + (p.method ? ' · ' + esc(p.method) : '') + (receiptFor(p, d.files) ? `<br><button class="btn sm" data-receipt="${esc(receiptFor(p, d.files).id)}" style="margin-top:6px">View receipt ${esc(p.receipt_no)}</button>` : '') : p.due_date ? 'Due ' + esc(fmtDate(p.due_date, { weekday: 'short', month: 'short', day: 'numeric' })) : ''}</span></span><span class="end"><b style="color:var(--ink)">${money(p.amount)}</b><br>${p.paid_on ? '<span class="pill ok">Paid</span>' : dd !== null && dd < 0 ? '<span class="pill red">Past due</span>' : dd === null || dd <= 14 ? '<span class="pill amber">' + (dd === null ? 'Due now' : 'Due soon') + '</span>' : '<span class="pill dim">Upcoming</span>'}${p.paid_on || !(Number(p.amount) > 0) ? '' : '<br>' + payNowBtn(p)}</span></div>`; }).join('')}</div>
        ${howToPayHTML()}` : '<div class="section-title spacer">&nbsp;</div><div class="list"><div class="row"><span class="grow muted">Your payment schedule will show here.</span></div></div>'}`,
    plan: () => {
      const items = (d.hub || []).filter(i => i.active !== false && (i.audience === 'all' || i.audience === audienceOf(c))).sort((a, b) => (a.sort || 0) - (b.sort || 0));
      const vendors = items.filter(i => i.section === 'vendor'), tools = items.filter(i => i.section === 'tool');
      const { now, next } = tipsFor(items.filter(i => i.section === 'tip'), days);
      const groups = list => { const m = new Map(); list.forEach(i => { const k = i.category || 'More'; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return [...m]; };
      const linkRow = i => i.url ? `<a class="row with-icon" href="${esc(i.url)}" target="_blank" rel="noopener"><span class="ico">${ICONS.link}</span><span class="grow"><b>${esc(i.title)}</b>${i.note ? `<span class="sub">${esc(i.note)}</span>` : ''}</span><span class="chev"></span></a>`
        : `<div class="row with-icon"><span class="ico">${ICONS.star}</span><span class="grow"><b>${esc(i.title)}</b>${i.note ? `<span class="sub">${esc(i.note)}</span>` : ''}</span></div>`;
      const ideas = d.files.filter(f => f.tag === 'inspiration');
      return `${title('Helpful <em>resources</em>', vendors.length ? 'Mak’s favorite vendors, helpful links, tips and a place to save your ideas.' : 'Helpful links, tips and a place to save your ideas.', vendors.length ? 'Mak’s favorites' : 'Tips &amp; links')}
        ${now ? `<div class="section-title">Tip for right now</div><div class="tip-card"><b>${esc(now.title)}</b><p>${esc(now.note || '')}</p>${next ? `<span class="tip-next">Next up: ${esc(next.title)}</span>` : ''}</div>` : ''}
        ${vendors.length ? '<div class="section-title">Mak’s preferred vendors</div>' + groups(vendors).map(([cat, list]) => `<div class="hub-cat">${esc(cat)}</div><div class="list">${list.map(linkRow).join('')}</div>`).join('') + '<p class="hub-note">Tell them Mak sent you. I only recommend people I trust to show up and do it right.</p>' : ''}
        ${tools.length ? `<div class="section-title">Helpful websites</div>${groups(tools).map(([cat, list]) => `<div class="hub-cat">${esc(cat)}</div><div class="list">${list.map(linkRow).join('')}</div>`).join('')}` : ''}
        <div class="section-title">My saved links</div>
        <div class="list">${d.links.map(l => `<div class="row with-icon"><span class="ico">${ICONS.link}</span><span class="grow">${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener"><b>${esc(l.title)}</b></a>` : `<b>${esc(l.title)}</b>`}${l.note ? `<span class="sub">${esc(l.note)}</span>` : ''}</span>${l.added_by === 'client' ? `<button class="btn sm ghost" data-ldel="${esc(l.id)}">Remove</button>` : ''}</div>`).join('') || '<div class="row"><span class="grow muted">Save your Pinterest board, your website, your registry or anything you want handy.</span></div>'}</div>
        <form class="hub-add" id="addLink" novalidate><input type="text" name="title" placeholder="Name it (e.g. Our Pinterest board)" aria-label="Link name"><input type="url" name="url" placeholder="Paste the link" aria-label="Link"><input type="text" name="note" placeholder="Note (optional)" aria-label="Note"><button class="btn primary" type="submit">Save link</button></form>
        <div class="section-title">Inspiration photos</div>
        ${ideas.length ? `<div class="idea-grid">${ideas.sort(byDate('created_at')).reverse().map(f => `<button class="idea" data-idea="${esc(f.id)}" aria-label="${esc(f.name)}"><img alt="" data-src="${esc(f.id)}"></button>`).join('')}</div>` : ''}
        <label class="btn block" style="cursor:pointer;margin-top:10px">${ICONS.upload.replace('<svg', '<svg width="22" height="22"')} Add inspiration photos<input type="file" id="ideaFile" multiple hidden accept="image/*"></label>
        <p class="hub-note">Mak can see everything you save here, so it doubles as a way to show her your vision.</p>`;
    },
    files: () => {
      const mine = f => f.uploaded_by === 'client';
      const fileRow = f => `<div class="row frow"><button class="fopen" data-file="${esc(f.id)}"><span class="grow"><b>${esc(f.name)}</b><span class="sub">${fileKind(f)}${(v => v ? 'Contract · ' + esc(v.name || 'Vendor') + ' · ' : '')(d.vendors.find(v => f.tag === vendorTag(v)))}From ${mine(f) ? 'you' : 'Mak'} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}${f.size ? ' · ' + esc(fmtSize(f.size)) : ''}</span></span></button>${mine(f) ? `<button class="tap-cue" data-fmenu="${esc(f.id)}" aria-label="Move, rename or delete ${esc(f.name)}">Edit</button>` : '<span class="chev"></span>'}</div>`;
      const shared = d.files.filter(f => sharedFile(f, d) && !inVendorFolder(f, d.vendors)).sort(byDate('created_at')).reverse();
      const vRow = f => `<div class="row frow"><button class="fopen" data-file="${esc(f.id)}"><span class="grow"><b>${esc(f.name)}</b><span class="sub">From ${mine(f) ? 'you' : 'Mak'} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}${f.size ? ' · ' + esc(fmtSize(f.size)) : ''}</span></span></button><span class="chev"></span></div>`;
      const cf = clientFolders(d);
      return `${title('Your <em>files</em>', 'Share photos, your guest list or anything else with Mak. Make your own folders to keep it organized.', 'Shared with Mak')}
      <div class="file-acts"><button class="btn primary" id="cfileBtn">${ICONS.upload.replace('<svg', '<svg width="20" height="20"')} Upload</button><button class="btn" id="newFolder">${ICONS.plus.replace('<svg', '<svg width="20" height="20"')} New folder</button></div>
      <div class="folders">${FOLDERS.map(([k, label, has, empty]) => { const fs = d.files.filter(has).sort(byDate('created_at')).reverse();
        return `<details class="folder" data-folder="${k}" ${fs.length ? 'open' : ''}><summary><span class="fold-ico">${ICONS.files}</span><span class="grow"><b>${label}</b><span class="sub">${fs.length ? fs.length + ' file' + (fs.length === 1 ? '' : 's') : 'Empty for now'} · From Mak</span></span><span class="chev"></span></summary>
          <div class="list">${fs.map(fileRow).join('') || `<div class="row"><span class="grow muted">${empty}</span></div>`}</div></details>`; }).join('')}
        ${cf.map(x => { const fs = d.files.filter(f => (folderOf(f, d) || {}).id === x.id).sort(byDate('created_at')).reverse();
          return `<details class="folder mine" data-cfolder="${esc(x.id)}" ${openFolder === x.id || fs.length ? 'open' : ''}><summary><span class="fold-ico">${ICONS.files}</span><span class="grow"><b>${esc(x.name)}</b><span class="sub">${fs.length ? fs.length + ' file' + (fs.length === 1 ? '' : 's') : 'Empty for now'} · Your folder</span></span><span class="chev"></span></summary>
          <div class="list">${fs.map(fileRow).join('')}<button class="row with-icon add-here" data-upto="${esc(x.id)}"><span class="ico">${ICONS.plus}</span><span class="grow"><b>Add files to this folder</b><span class="sub">Photos, PDFs, spreadsheets…</span></span></button></div>
          <div class="fold-acts"><button class="btn ghost sm" data-frename="${esc(x.id)}">Rename</button><button class="btn ghost sm" data-fdel="${esc(x.id)}">Delete folder</button></div></details>`; }).join('')}
        ${vendorFolders(d).map(({ v, fs }) => `<details class="folder vfolder" data-vfolder="${esc(v.id)}" open><summary><span class="fold-ico">${ICONS.files}</span><span class="grow"><b>${esc(v.name || 'Vendor')}</b><span class="sub">${fs.length} file${fs.length === 1 ? '' : 's'} · ${v.category ? esc(v.category) + ' · ' : ''}Vendor</span></span><span class="chev"></span></summary><div class="list">${fs.map(vRow).join('')}</div></details>`).join('')}</div>
      ${cf.length ? '' : `<p class="hub-note">Tip: tap <b>New folder</b> to make your own, like “Inspiration” or “Guest list.”</p>`}
      <div class="section-title">${shared.length ? 'Shared files' : ''}</div>
      ${shared.length ? `<div class="list">${shared.map(fileRow).join('')}</div>` : ''}`;
    },
  };

  root.innerHTML = `<div class="wrap app">${banner}${screens[clientTab]()}${footHTML()}</div>
    <button class="fab" id="fabAdd" aria-label="Add a vendor, a person, a file or a folder">${ICONS.plus}<span>Add</span></button>
    <nav class="tabbar" aria-label="Portal sections"><div class="in n${tabs.length}" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${clientTab === k}">${ICONS[k]}<span>${l}</span>${k === 'review' && pending.length ? `<span class="badge">${pending.length}</span>` : ''}</button>`).join('')}</div></nav>`;

  const show = (k, seg, anchor) => {
    if (d.flush) d.flush();
    if (seg) teamSeg = seg;
    clientTab = k; try { history.replaceState(null, '', '#' + (k === 'vendors' && teamSeg !== 'vendors' ? teamSeg : k)); } catch (e) {}
    renderClient(root, c, d, reload, preview);
    const el = anchor && document.getElementById(anchor);
    if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
  };
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  root.querySelectorAll('[data-go]').forEach(b => {
    const go = () => { if (b.dataset.date) { calDay = b.dataset.date; calMonth = calDay.slice(0, 7); } show(b.dataset.go, b.dataset.seg, b.dataset.anchor); };
    b.addEventListener('click', e => { if (e.target.closest('a,[data-paynow]')) return; go(); });
    b.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('a,[data-paynow]')) go(); });
  });
  root.querySelectorAll('[data-seg-tab]').forEach(b => b.addEventListener('click', () => show('vendors', b.dataset.segTab)));
  root.querySelectorAll('[data-cal]').forEach(b => b.addEventListener('click', () => openCalendarSheet(c, clientCalendar(c, d), names)));
  // After a save, refresh only these sections and stay where they were on the page.
  const softReload = async () => {
    const y = window.scrollY;
    try { const [people, about, files] = await Promise.all([DB.list('client_people', c.id), DB.getAbout(c.id), DB.list('files', c.id)]); Object.assign(d, { people, about, files }); } catch (e) {}
    renderClient(root, c, d, reload, preview); window.scrollTo(0, y);
  };
  if (clientTab === 'about' || clientTab === 'reh' || (clientTab === 'vendors' && teamSeg !== 'vendors')) wireAbout(root, c, d, { admin: false, preview, onSaved: softReload });
  root.querySelectorAll('[data-paynow]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPayNow(d.payments.find(p => p.id === b.dataset.paynow), c); }));
  root.querySelectorAll('[data-receipt]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openFile(d.files.find(f => f.id === b.dataset.receipt)); }));
  const pv = $('#pvPick'); if (pv) pv.addEventListener('change', () => { sessionStorage.setItem('mak-preview-client', pv.value); reload(); });
  root.querySelectorAll('[data-wev]').forEach(b => b.addEventListener('click', () => openWeddingEvents(c, d.about, { preview, onSaved: saved => { d.about = saved; renderClient(root, c, d, reload, preview); } })));
  root.querySelectorAll('[data-dl]').forEach(b => b.addEventListener('click', async () => {
    const was = b.innerHTML; b.disabled = true; b.textContent = 'Making your PDF…';
    try { await downloadPDF(b.dataset.dl); toast('Downloaded! Check your Downloads (or Files on your phone).'); } catch (e) { toast(errMsg(e)); }
    finally { b.disabled = false; b.innerHTML = was; }
  }));
  root.querySelectorAll('[data-review]').forEach(b => b.addEventListener('click', () => openClientReview(d.reviews.find(r => r.id === b.dataset.review), c, d, reload, preview)));
  root.querySelectorAll('[data-file]').forEach(b => b.addEventListener('click', () => openFile(d.files.find(f => f.id === b.dataset.file))));
  if (clientTab === 'plan') wirePlan(root, c, d, reload, preview);
  if (clientTab === 'cal') {
    const stay = () => { const y = window.scrollY; renderClient(root, c, d, reload, preview); window.scrollTo(0, y); };
    root.querySelectorAll('[data-calday]').forEach(b => b.addEventListener('click', () => { calDay = b.dataset.calday; stay(); }));
    root.querySelectorAll('[data-calm]').forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.calm, t = todayISO(), ev = c.event_date ? String(c.event_date).slice(0, 10) : '';
      if (v === 'today') { calMonth = t.slice(0, 7); calDay = t; }
      else if (v === 'big' && ev) { calMonth = ev.slice(0, 7); calDay = ev; }
      else {
        const [y, m] = calMonth.split('-').map(Number); calMonth = monthKey(y, m - 1 + Number(v));
        const first = calendarItems(c, d, () => null).find(i => i.date.slice(0, 7) === calMonth);
        calDay = calMonth === t.slice(0, 7) ? t : ev && calMonth === ev.slice(0, 7) ? ev : first ? first.date : calMonth + '-01';
      }
      stay();
    }));
  }
  if (clientTab === 'vendors' && teamSeg === 'vendors') {
    const open = v => {
      const m = modal(`<header><div><div class="eyebrow">${v ? 'Vendor' : 'New vendor'}</div><h2>${esc(v ? v.name : 'Add a vendor')}</h2></div><button class="btn ghost sm" data-close>Close</button></header>${vendorFormHTML(v || { details: {} }, vendorFilesHTML(v || {}, d.files, 'client'), vendorReachHTML(v, c, d.milestones, false))}
        <div class="actions"><button class="btn primary" id="vSave">Save</button>${v && v.added_by === 'client' ? '<button class="btn danger" id="vDel">Remove</button>' : ''}</div>`);
      const saveVendor = async () => {
        const row = readInputs(m, 'data-f'); row.details = Object.assign({}, v && v.details, readInputs(m, 'data-d'));
        if (!row.name) { toast('Add the vendor’s name first.'); return null; }
        return v ? DB.update('vendors', v.id, row) : DB.insert('vendors', Object.assign({ client_id: c.id, added_by: 'client' }, row));
      };
      m.querySelector('#vSave').addEventListener('click', async e => {
        if (preview) return toast('Preview only: your client edits this from their own login.');
        e.target.disabled = true;
        try { if (await saveVendor()) { closeModal(); toast('Saved. Mak can see it now.'); reload(); } else e.target.disabled = false; }
        catch (err) { e.target.disabled = false; toast(needsUpdate(err) ? 'Could not save yet. Text Mak at ' + CFG.PHONE + ' and she’ll fix it.' : errMsg(err)); }
      });
      m.querySelectorAll('[data-vfo]').forEach(b => b.addEventListener('click', () => openFile(d.files.find(f => f.id === b.dataset.vfo))));
      m.querySelector('[data-vup]').addEventListener('change', async e => {
        const list = [...e.target.files]; e.target.value = '';
        if (preview) return toast('Preview only: your client uploads from their own login.');
        if (!list.length) return;
        try {
          const saved = await saveVendor(); if (!saved) return;
          for (const file of list) { toast('Uploading ' + file.name + '…'); await DB.upload(c.id, file, 'client', vendorTag(saved)); }
          closeModal(); toast('Uploaded. Mak can see it now.'); reload();
        } catch (err) { toast(needsUpdate(err) ? 'Could not upload yet. Text Mak at ' + CFG.PHONE + ' and she’ll fix it.' : errMsg(err)); }
      });
      const del = m.querySelector('#vDel');
      if (del) del.addEventListener('click', async () => { try { await DB.remove('vendors', v.id); closeModal(); reload(); } catch (err) { toast(errMsg(err)); } });
    };
    root.querySelectorAll('[data-vend]').forEach(b => b.addEventListener('click', () => open(d.vendors.find(v => v.id === b.dataset.vend))));
    // Mak (signed in as herself, looking at their portal) checks off a vendor and leaves a note for the client.
    const saveReach = async (v, patch) => {
      const details = Object.assign({}, v.details, patch);
      const saved = await DB.update('vendors', v.id, { details }); v.details = (saved && saved.details) || details; return v;
    };
    root.querySelectorAll('[data-reach]').forEach(cb => cb.addEventListener('change', async () => {
      const v = d.vendors.find(x => x.id === cb.dataset.reach); if (!v) return;
      if (!preview || preview.example) { cb.checked = !cb.checked; return toast('Only Mak can check this off.'); }
      const nt = root.querySelector(`[data-reachnote="${cb.dataset.reach}"]`);
      try { await saveReach(v, { reached: cb.checked ? todayISO() : '', reachNote: nt ? nt.value.trim() : (v.details || {}).reachNote || '' }); toast(cb.checked ? `Checked off. ${firstName(c.name) || 'They'} can see you confirmed ${String(v.name || 'this vendor').replace(/\.+$/, '')}.` : 'Unchecked.'); const y = window.scrollY; renderClient(root, c, d, reload, preview); window.scrollTo(0, y); }
      catch (err) { cb.checked = !cb.checked; toast(errMsg(err)); }
    }));
    root.querySelectorAll('[data-insure]').forEach(cb => cb.addEventListener('change', async () => {
      const v = d.vendors.find(x => x.id === cb.dataset.insure); if (!v) return;
      if (!preview || preview.example) { cb.checked = !cb.checked; return toast('Only Mak can check this off.'); }
      try { await saveReach(v, { insured: cb.checked ? todayISO() : '' }); toast(cb.checked ? `Insurance checked off for ${String(v.name || 'this vendor').replace(/\.+$/, '')}.` : 'Unchecked.'); const y = window.scrollY; renderClient(root, c, d, reload, preview); window.scrollTo(0, y); }
      catch (err) { cb.checked = !cb.checked; toast(errMsg(err)); }
    }));
    root.querySelectorAll('[data-reachnote]').forEach(ta => { let t = 0;
      const go = async () => { clearTimeout(t); const v = d.vendors.find(x => x.id === ta.dataset.reachnote); if (!v || ta.value.trim() === ((v.details || {}).reachNote || '')) return;
        try { await saveReach(v, { reachNote: ta.value.trim() }); toast('Note saved. ' + (firstName(c.name) || 'They') + ' can see it.'); } catch (err) { toast(errMsg(err)); } };
      ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 1500); }); ta.addEventListener('blur', go); });
    $('#addVend').addEventListener('click', () => open(null));
  }
  wireExtras(root, c, d, { show, softReload, stepGo, preview, names });
}

/* ---------- Search, Add and folders in the client portal (Mak, Dec 16, 2026) ----------
   Search: the magnifying glass in the top bar (every screen) and the search bar on Home look through
   to-dos and dates, payments, meetings, vendors, family and wedding party, files and folders, and their answers.
   Add: the round + button above the tab bar adds a vendor, a person (or several from their phone), a file or a folder. */
function wireExtras(root, c, d, { show, softReload, stepGo, preview, names }) {
  const noWrite = what => { if (!preview) return false; toast(preview.example ? EXAMPLE_MSG : `Preview only: your client ${what} from their own login.`); return true; };
  const refreshFiles = async () => { try { d.files = await DB.list('files', c.id); } catch (e) {} show('files'); };
  const fd = x => x ? fmtDate(x, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const segFor = grp => !isWedding(c) ? 'vip' : (Object.keys(SEG_GROUPS).find(k => k !== 'vip' && SEG_GROUPS[k].includes(grp)) || 'family');

  // ---- uploads (into a folder, or Shared files) ----
  const uploadFiles = async (list, folderId) => {
    for (const file of list) {
      toast('Uploading ' + file.name + '…');
      try { await DB.upload(c.id, file, 'client', folderId ? 'folder:' + folderId : undefined); toast(file.name + ' shared with Mak'); } catch (err) { toast(errMsg(err)); }
    }
    if (folderId) openFolder = folderId;
    await refreshFiles();
  };
  const pickFiles = folderId => {
    if (noWrite('uploads files')) return;
    const i = document.createElement('input');
    Object.assign(i, { type: 'file', multiple: true, accept: FILE_ACCEPT, hidden: true });
    document.body.appendChild(i);
    i.addEventListener('change', () => { const list = [...i.files]; i.remove(); if (list.length) uploadFiles(list, folderId); });
    i.click();
  };
  const chooseFolderThenPick = () => {
    const cf = clientFolders(d);
    if (!cf.length) return pickFiles('');
    const m = modal(`<header><div><div class="eyebrow">Upload</div><h2>Where should it go?</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div class="list">${[['', 'Shared files', 'Mak sees it right away'], ...cf.map(x => [x.id, x.name, 'Your folder'])].map(([id, n, sub]) => `<button class="row with-icon" data-pick="${esc(id)}"><span class="ico">${ICONS.files}</span><span class="grow"><b>${esc(n)}</b><span class="sub">${esc(sub)}</span></span><span class="chev"></span></button>`).join('')}</div>`);
    m.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.pick; closeModal(); pickFiles(id); }));
  };

  // ---- folders ----
  const folderNameSheet = (head, cur, done) => {
    if (noWrite('makes folders')) return;
    const m = modal(`<header><div><div class="eyebrow">Folder</div><h2>${esc(head)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <form id="fnForm" novalidate><label class="f">Folder name<input type="text" id="fnName" value="${esc(cur)}" placeholder="Inspiration, guest list, décor…" maxlength="60" autocomplete="off" enterkeyhint="done"></label>
      ${cur ? '' : `<div class="chips" style="margin-top:12px">${['Inspiration', 'Guest list', 'Décor', 'Music', 'Attire', 'Receipts'].map(x => `<button type="button" class="chip" data-fn="${esc(x)}">${esc(x)}</button>`).join('')}</div>`}
      <button class="btn primary block" type="submit" style="margin-top:16px">Save</button></form>`);
    const inp = m.querySelector('#fnName');
    m.querySelectorAll('[data-fn]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.fn; inp.focus(); }));
    m.querySelector('#fnForm').addEventListener('submit', async e => {
      e.preventDefault();
      const name = inp.value.trim().replace(/\s+/g, ' ');
      if (!name) return toast('Give your folder a name.');
      if (clientFolders(d).some(x => x.name.toLowerCase() === name.toLowerCase() && x.name !== cur)) return toast('You already have a folder called ' + name + '.');
      closeModal();
      try { await done(name); } catch (err) { toast(errMsg(err)); }
    });
    setTimeout(() => inp.focus(), 60);
  };
  const newFolder = after => folderNameSheet('New folder', '', async name => {
    const x = { id: uid(), name };
    await saveFolders(c, d, clientFolders(d).concat(x));
    openFolder = x.id; toast('Folder “' + name + '” made');
    if (after) after(x); else show('files');
  });

  // ---- one of their own files: open, move to a folder, rename or delete ----
  const fileMenu = f => {
    const cur = folderOf(f, d), here = cur ? cur.id : '', move = movable(f, d), cf = clientFolders(d);
    const m = modal(`<header><div><div class="eyebrow">Your file</div><h2 style="overflow-wrap:anywhere">${esc(f.name)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <button class="btn primary block" id="fmOpen">Open it</button>
      ${move ? `<div><div class="section-title" style="margin:6px 4px 8px">Move to</div><div class="list">${[['', 'Shared files'], ...cf.map(x => [x.id, x.name])].map(([id, n]) => `<button class="row with-icon" data-fmove="${esc(id)}"><span class="ico">${ICONS.files}</span><span class="grow"><b>${esc(n)}</b></span>${here === id ? '<span class="pill ok">Here now</span>' : '<span class="chev"></span>'}</button>`).join('')}
        <button class="row with-icon" data-fmove="__new"><span class="ico">${ICONS.plus}</span><span class="grow"><b>A new folder</b></span><span class="chev"></span></button></div></div>`
        : `<p class="hub-note" style="margin:0 4px">${d.vendors.some(v => f.tag === vendorTag(v)) ? 'This is a vendor’s contract, so it stays with that vendor on your Team tab.' : 'This one stays where it is.'}</p>`}
      <label class="f">File name<input type="text" id="fmName" value="${esc(f.name)}" autocomplete="off"></label>
      <div class="actions"><button class="btn" id="fmRename">Save name</button><button class="btn danger" id="fmDel">Delete file</button></div>`);
    m.querySelector('#fmOpen').addEventListener('click', () => { closeModal(); openFile(f); });
    const moveTo = async id => {
      if (noWrite('organizes files')) return;
      try { await DB.update('files', f.id, { tag: id ? 'folder:' + id : null }); pingNotify(); closeModal(); if (id) openFolder = id; toast(id ? 'Moved to ' + (clientFolders(d).find(x => x.id === id) || {}).name : 'Moved to Shared files'); await refreshFiles(); }
      catch (err) { toast(needsUpdate(err) ? 'Moving files needs a quick portal update. Text Mak at ' + CFG.PHONE + '.' : errMsg(err)); }
    };
    m.querySelectorAll('[data-fmove]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.fmove;
      if (id === '__new') { closeModal(); return newFolder(x => moveTo(x.id)); }
      if (id === here) return toast('It’s already here.');
      moveTo(id);
    }));
    m.querySelector('#fmRename').addEventListener('click', async () => {
      const name = m.querySelector('#fmName').value.trim();
      if (!name || name === f.name) return closeModal();
      if (noWrite('renames files')) return;
      try { await DB.update('files', f.id, { name }); closeModal(); toast('Renamed'); await refreshFiles(); }
      catch (err) { toast(needsUpdate(err) ? 'Renaming needs a quick portal update. Text Mak at ' + CFG.PHONE + '.' : errMsg(err)); }
    });
    const del = m.querySelector('#fmDel');
    del.addEventListener('click', async () => {
      if (noWrite('deletes files')) return;
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; return; }
      try { await DB.removeFile(f); closeModal(); toast('Deleted'); await refreshFiles(); } catch (err) { toast(errMsg(err)); }
    });
  };

  // ---- Files tab buttons ----
  const ub = $('#cfileBtn'); if (ub) ub.addEventListener('click', chooseFolderThenPick);
  const nf = $('#newFolder'); if (nf) nf.addEventListener('click', () => newFolder());
  root.querySelectorAll('[data-upto]').forEach(b => b.addEventListener('click', () => pickFiles(b.dataset.upto)));
  root.querySelectorAll('[data-fmenu]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); fileMenu(d.files.find(f => f.id === b.dataset.fmenu)); }));
  root.querySelectorAll('details[data-cfolder]').forEach(el => el.addEventListener('toggle', () => { if (el.open) openFolder = el.dataset.cfolder; else if (openFolder === el.dataset.cfolder) openFolder = ''; }));
  root.querySelectorAll('[data-frename]').forEach(b => b.addEventListener('click', () => {
    const x = clientFolders(d).find(y => y.id === b.dataset.frename); if (!x) return;
    folderNameSheet('Rename folder', x.name, async name => { await saveFolders(c, d, clientFolders(d).map(y => y.id === x.id ? Object.assign({}, y, { name }) : y)); toast('Renamed'); show('files'); });
  }));
  root.querySelectorAll('[data-fdel]').forEach(b => b.addEventListener('click', async () => {
    if (noWrite('deletes folders')) return;
    const x = clientFolders(d).find(y => y.id === b.dataset.fdel); if (!x) return;
    const inside = d.files.filter(f => (folderOf(f, d) || {}).id === x.id);
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = inside.length ? `Tap again: ${inside.length} file${inside.length === 1 ? '' : 's'} move to Shared files` : 'Tap again to delete'; return; }
    try {
      for (const f of inside) { try { await DB.update('files', f.id, { tag: null }); } catch (e) {} }
      await saveFolders(c, d, clientFolders(d).filter(y => y.id !== x.id));
      toast('Folder deleted'); await refreshFiles();
    } catch (err) { toast(errMsg(err)); }
  }));

  // ---- Add: one button for everything they might think of ----
  const addPerson = seg => {
    const groups = (SEG_GROUPS[seg] || ['vip']).filter(k => PEOPLE_GROUPS[k]);
    const m = modal(`<header><div><div class="eyebrow">Add someone</div><h2>Who are you adding?</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div class="list">${groups.map(k => `<button class="row with-icon" data-pgrp="${k}"><span class="ico">${ICONS.person}</span><span class="grow"><b>${esc(PEOPLE_GROUPS[k].add.replace(/^Add (a |an |your |someone)?/i, '').replace(/^./, ch => ch.toUpperCase()) || PEOPLE_GROUPS[k].title)}</b><span class="sub">${esc(PEOPLE_GROUPS[k].note || PEOPLE_GROUPS[k].roles.slice(0, 4).join(', '))}</span></span><span class="chev"></span></button>`).join('')}
        <button class="row with-icon" data-pgrp="__contacts"><span class="ico">${ICONS.vendors}</span><span class="grow"><b>Several from my phone’s contacts</b><span class="sub">Pick them, then say who each one is</span></span><span class="chev"></span></button></div>`);
    m.querySelectorAll('[data-pgrp]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.pgrp; closeModal(); show('vendors', seg);
      if (k === '__contacts') return fillFromContacts(c, seg, { admin: false, preview, onSaved: softReload });
      openPerson({ c, grp: k, admin: false, preview, onSaved: softReload });
    }));
  };
  const openAdd = () => {
    const w = isWedding(c);
    const opts = [
      ['vendor', ICONS.vendors, 'A vendor', 'Photographer, florist, DJ… their contact and contract'],
      ['family', ICONS.person, w ? 'A family member or VIP' : 'A VIP or key person', w ? 'Parents, grandparents, godparents, a special guest…' : 'The guest of honor, a speaker, a special guest…'],
      w && ['party', ICONS.person, 'Someone in your wedding party', 'Bridesmaids, groomsmen, flower girls, your officiant…'],
      ['file', ICONS.upload, 'A photo or file', 'Your guest list, inspiration, a quote…'],
      ['folder', ICONS.files, 'A new folder', 'Keep your files organized'],
    ].filter(Boolean);
    const m = modal(`<header><div><div class="eyebrow">Add to your portal</div><h2>What are you adding?</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div class="list">${opts.map(([k, ic, t, sub]) => `<button class="row with-icon" data-addk="${k}"><span class="ico">${ic}</span><span class="grow"><b>${t}</b><span class="sub">${sub}</span></span><span class="chev"></span></button>`).join('')}</div>`);
    m.querySelectorAll('[data-addk]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.addk; closeModal();
      if (k === 'vendor') { show('vendors', 'vendors'); const a = $('#addVend'); if (a) a.click(); }
      else if (k === 'family') addPerson(w ? 'family' : 'vip');
      else if (k === 'party') addPerson('party');
      else if (k === 'file') chooseFolderThenPick();
      else if (k === 'folder') newFolder();
    }));
  };
  const fab = $('#fabAdd'); if (fab) fab.addEventListener('click', openAdd);

  // ---- Search ----
  const index = () => {
    const out = [], add = (type, t, sub, extra, act) => out.push({ type, t: String(t || ''), sub: String(sub || ''), hay: [t, sub, extra].join(' ').toLowerCase(), act });
    const w = isWedding(c);
    // Places in the portal, so "pay", "license" or "honeymoon" always lands somewhere useful.
    [['Payments and how to pay', 'pay payment deposit balance zelle venmo check invoice money due', () => show('pay')],
      ['Your agreement and invoice', 'agreement contract signed docusign invoice receipt files', () => show('files')],
      ['Let Mak get to know you', 'get to know about me favorites drink coffee flowers snack song allergies story how we met proposal photo honeymoon colors vision pinterest website invitation paperless post rsvp venue', () => show('about')],
      ['Your special moments', 'special moments first dance father daughter traditions heirlooms memorial surprises', () => show('about', '', 'moments')],
      ['Your vendors (Team)', 'vendors team photographer florist dj caterer bakery cake hair makeup venue contact contract', () => show('vendors', 'vendors')],
      [w ? 'Family & VIPs' : 'Your VIPs', 'family mom dad parents grandparents vip godparents guests', () => show('vendors', w ? 'family' : 'vip')],
      w && ['Your wedding party', 'wedding party bridesmaids groomsmen maid of honor best man flower girl ring bearer officiant ushers readers', () => show('vendors', 'party')],
      w && ['Rehearsal plan', 'rehearsal walk processional recessional pairs who walks with whom', () => show('reh')],
      ['Timeline (your day, hour by hour)', 'timeline run of show schedule day of hour by hour', () => show('timeline')],
      ['Calendar', 'calendar dates add to my calendar due dates meetings', () => show('cal')],
      ['Files and folders', 'files folders upload photos documents guest list', () => show('files')],
      ['Resources and design ideas', 'resources tips ideas design inspiration links pinterest', () => show('plan')],
      ['Things to review', 'review approve run of show changes', () => show('review')],
    ].filter(Boolean).forEach(([t, k, act]) => add('Go to', t, '', k, act));
    [...d.milestones].sort(byDate('due_date')).forEach(m => add('To-dos and dates', m.title, [m.done ? 'Done' : m.due_date && !bookPending(m) ? 'Due ' + fd(m.due_date) : '', m.owner === 'client' ? 'Your to-do' : 'Mak'].filter(Boolean).join(' · '), m.detail, () => {
      const g = stepGo(m); if (g[3]) { calDay = g[3]; calMonth = g[3].slice(0, 7); } show(g[0], g[1], g[2]); }));
    d.payments.forEach(p => add('Payments', p.label || 'Payment', [money(p.amount), p.paid_on ? 'Paid ' + fd(p.paid_on) : p.due_date ? 'Due ' + fd(p.due_date) : 'Due at signing'].join(' · '), p.method, () => show('pay')));
    d.meetings.forEach(mt => add('Meetings', mt.title, [fmtDate(mt.starts_at, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), mt.location].filter(Boolean).join(' · '), mt.notes, () => { const dt = String(mt.starts_at || '').slice(0, 10); if (dt) { calDay = dt; calMonth = dt.slice(0, 7); } show('cal'); }));
    d.vendors.forEach(v => add('Your vendors', v.name || 'Vendor', [v.category, v.contact, v.phone].filter(Boolean).join(' · '), [v.email, Object.values(v.details || {}).filter(x => typeof x === 'string').join(' ')].join(' '), () => {
      show('vendors', 'vendors'); const b = document.querySelector(`[data-vend="${CSS.escape(v.id)}"]`); if (b) b.click(); }));
    (d.people || []).forEach(p => add(w ? 'Family and wedding party' : 'Your people', p.name || 'Someone', [p.role || (PEOPLE_GROUPS[p.grp] || {}).title, p.phone].filter(Boolean).join(' · '), Object.values(p.details || {}).filter(x => typeof x === 'string').join(' '), () => {
      show('vendors', segFor(p.grp)); openPerson({ c, p, admin: false, preview, onSaved: softReload }); }));
    clientFolders(d).forEach(x => add('Files and folders', x.name, 'Your folder · ' + d.files.filter(f => (folderOf(f, d) || {}).id === x.id).length + ' files', 'folder', () => { openFolder = x.id; show('files'); }));
    d.files.filter(f => f.tag !== 'inspiration').forEach(f => add('Files and folders', f.name, [(folderOf(f, d) || {}).name, fileKind(f).replace(/ · $/, ''), 'From ' + (f.uploaded_by === 'client' ? 'you' : 'Mak')].filter(Boolean).join(' · '), 'file', () => openFile(f)));
    (d.reviews || []).forEach(r => add('To review', r.title || 'For your review', (STATUS[r.status] || [''])[0], '', () => show('review')));
    (d.links || []).forEach(l => add('Resources', l.title || l.url, l.note || '', l.url, () => show('plan')));
    // Everything they've told Mak (favorites, story, honeymoon, venue contact…), so a word they typed finds its page.
    const walk = (v, path) => { if (typeof v === 'string' && v.trim()) add('What you told Mak', v.trim().slice(0, 90), 'Let Mak get to know you', path, () => show('about')); else if (v && typeof v === 'object' && !Array.isArray(v)) Object.entries(v).forEach(([k, x]) => walk(x, path + ' ' + k)); else if (Array.isArray(v)) v.forEach(x => walk(x, path)); };
    const ans = Object.assign({}, (d.about && d.about.answers) || {}); delete ans.done; delete ans.folders; delete ans.private; walk(ans, '');
    return out;
  };
  const SUGGEST = isWedding(c) ? ['Payment', 'Marriage license', 'Photographer', 'Mom', 'Rehearsal', 'Agreement'] : ['Payment', 'Agreement', 'Vendor', 'Timeline', 'Meeting'];
  const openSearch = () => {
    const idx = index();
    const m = modal(`<header><div><div class="eyebrow">Search</div><h2>Find anything</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <label class="srch-box">${ICONS.search}<input type="search" id="srchQ" placeholder="Florist, payment, Mom…" aria-label="Search your portal" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <div id="srchOut" aria-live="polite"></div>`);
    m.classList.add('srch-modal');
    const inp = m.querySelector('#srchQ'), out = m.querySelector('#srchOut');
    const draw = () => {
      const q = inp.value.trim().toLowerCase(), toks = q.split(/\s+/).filter(Boolean);
      if (!toks.length) {
        out.innerHTML = `<p class="hub-note" style="margin:0 4px 12px">Search your to-dos and dates, payments, meetings, vendors, ${isWedding(c) ? 'family, wedding party' : 'your people'}, files, folders and everything you’ve told Mak.</p><div class="chips">${SUGGEST.map(x => `<button type="button" class="chip" data-sq="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
        out.querySelectorAll('[data-sq]').forEach(b => b.addEventListener('click', () => { inp.value = b.dataset.sq; draw(); }));
        return;
      }
      const hits = idx.map((h, i) => ({ h, i })).filter(({ h }) => toks.every(t => h.hay.includes(t)));
      if (!hits.length) { out.innerHTML = `<p class="empty" style="padding:12px 4px">Nothing found for “${esc(inp.value.trim())}.” Try another word, or text Mak at ${esc(CFG.PHONE || '')}.</p>`; return; }
      const groups = [];
      hits.slice(0, 60).forEach(x => { let g = groups.find(y => y[0] === x.h.type); if (!g) groups.push(g = [x.h.type, []]); g[1].push(x); });
      out.innerHTML = groups.map(([t, xs]) => `<div class="section-title" style="margin:14px 4px 8px">${esc(t)}</div><div class="list">${xs.map(({ h, i }) => `<button class="row" data-hit="${i}"><span class="grow"><b>${esc(h.t)}</b>${h.sub ? `<span class="sub">${esc(h.sub)}</span>` : ''}</span><span class="chev"></span></button>`).join('')}</div>`).join('');
      out.querySelectorAll('[data-hit]').forEach(b => b.addEventListener('click', () => { const h = idx[+b.dataset.hit]; closeModal(); h.act(); }));
    };
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
    draw(); setTimeout(() => inp.focus(), 60);
  };
  root.querySelectorAll('[data-search]').forEach(b => b.addEventListener('click', openSearch));
  // The magnifying glass in the top bar, on every screen.
  const hw = document.querySelector('#top .wrap');
  if (hw) {
    let box = hw.querySelector('.who');
    if (!box) { box = document.createElement('div'); box.className = 'who'; hw.appendChild(box); }
    let sb = box.querySelector('#srchTop');
    if (!sb) { sb = document.createElement('button'); sb.id = 'srchTop'; sb.className = 'icon-btn'; sb.setAttribute('aria-label', 'Search your portal'); sb.innerHTML = ICONS.search; box.prepend(sb); }
    sb.onclick = openSearch;
  }
}

/* ---------- AI Design Studio (shared by Mak's admin and the client Resources tab) ---------- */
// Any space: events, homes, offices and outdoor. Each kind has its own room picks, styles and ideas to include.
const SPACES = {
  event: { label: 'Event or venue', whatLabel: "What's the event", what: 'wedding reception', people: 'About how many guests',
    picks: ['Wedding reception', 'Wedding ceremony', 'Rehearsal dinner', 'Birthday party', 'Baby shower', 'Bridal shower', 'Graduation party', 'Corporate event', 'Holiday party', 'Gala', 'Quinceañera', 'Anniversary party'],
    styles: ['Classic elegant', 'Garden romantic', 'Modern black-tie', 'Rustic chic', 'Boho', 'Glam', 'Minimal modern', 'Whimsical', 'Vintage', 'Moody', 'Fairytale', 'Tropical', 'Coastal', 'Western ranch', 'Art deco', 'Mediterranean', 'Corporate clean'],
    ideas: ['Round guest tables', 'Long banquet tables', 'Sweetheart or head table', 'Ceremony arch', 'Ceremony chairs', 'Aisle florals', 'Dance floor', 'Stage', 'Bar', 'Lounge seating', 'Ceiling draping', 'Chandeliers', 'Uplighting', 'String lights', 'Lanterns', 'Candles', 'Tall centerpieces', 'Low centerpieces', 'Greenery garland', 'Pampas grass', 'Flower wall', 'Balloon garland', 'Photo backdrop', 'Neon sign', 'Welcome sign', 'Escort card display', 'Cake table', 'Dessert table', 'Gift table', 'Linens and chargers', 'Rugs and pillows'] },
  home: { label: 'Home', whatLabel: 'Which room', what: 'living room', people: '',
    picks: ['Living room', 'Bedroom', 'Primary bedroom', 'Kitchen', 'Dining room', 'Bathroom', 'Home office', 'Nursery', 'Kids room', 'Entryway', 'Basement', 'Game room', 'Closet', 'Laundry room'],
    styles: ['Modern', 'Contemporary', 'Transitional', 'Minimalist', 'Scandinavian', 'Japandi', 'Mid-century modern', 'Modern farmhouse', 'Coastal', 'Boho', 'Traditional', 'Industrial', 'French country', 'Mediterranean', 'Art deco', 'Luxury glam', 'Maximalist', 'Rustic', 'Biophilic', 'Cottagecore'],
    ideas: ['New sofa', 'Sectional', 'Accent chairs', 'Coffee table', 'Area rug', 'Dining table and chairs', 'Bed and bedding', 'Upholstered headboard', 'Nightstands', 'Dresser', 'Desk and chair', 'Bookshelves', 'Built-ins', 'Kitchen island', 'Bar stools', 'Pendant lights', 'Chandelier', 'Floor lamps', 'Wall art', 'Gallery wall', 'Large mirror', 'Curtains', 'Plants', 'Throw pillows and blankets', 'Accent wall', 'New paint color', 'Wallpaper', 'Wood floors', 'Fireplace makeover', 'Open shelving', 'Backsplash', 'New cabinet color'] },
  office: { label: 'Office or business', whatLabel: 'What kind of space', what: 'office', people: 'How many people use it',
    picks: ['Private office', 'Open office', 'Conference room', 'Lobby or reception', 'Break room', 'Retail store', 'Restaurant or café', 'Salon or spa', 'Studio', 'Waiting room', 'Showroom'],
    styles: ['Modern', 'Corporate clean', 'Minimalist', 'Scandinavian', 'Industrial', 'Mid-century modern', 'Warm contemporary', 'Luxury', 'Biophilic', 'Creative and colorful', 'Boutique', 'Japandi'],
    ideas: ['Desks', 'Ergonomic chairs', 'Conference table', 'Reception desk', 'Lounge seating', 'Bookshelves', 'Storage cabinets', 'Pendant lights', 'Plants and living wall', 'Wall art', 'Logo wall', 'Glass partitions', 'Acoustic panels', 'Area rugs', 'Coffee station', 'Display shelving', 'Accent wall', 'Window shades', 'Phone booth or nook', 'Retail fixtures'] },
  outdoor: { label: 'Outdoor', whatLabel: 'What is it', what: 'backyard', people: 'About how many people',
    picks: ['Backyard', 'Patio', 'Deck', 'Front porch', 'Pool area', 'Garden', 'Rooftop', 'Courtyard', 'Lawn for an event'],
    styles: ['Modern', 'Resort', 'Coastal', 'Mediterranean', 'Boho', 'Modern farmhouse', 'Tropical', 'Desert modern', 'English garden', 'Rustic', 'Garden romantic', 'Western ranch'],
    ideas: ['Patio furniture', 'Outdoor sectional', 'Dining set', 'Fire pit', 'Pergola', 'Shade sail', 'Umbrella', 'String lights', 'Lanterns', 'Path lighting', 'Planters', 'Garden beds', 'Outdoor rug', 'Pool loungers', 'Outdoor kitchen', 'Bar area', 'Hedges and greenery', 'Tent', 'Lawn games', 'Outdoor ceremony setup'] },
};
const CHANGES = [['empty', 'Empty the room', 'Removes all the furniture and decor so you see the bare space as it really is'], ['keep', 'Just decorate', 'Keep the furniture that is there'], ['restyle', 'Restyle', 'New furniture and decor'], ['full', 'Full makeover', 'Walls, floors and lighting too']];
const BRIEF_KEY = 'mak-studio-brief-v1';
// Phone photos are huge; shrink to 1600px so uploads and designs are fast and cheap.
function shrinkPhoto(file) {
  return new Promise((ok, bad) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      cv.toBlob(b => b ? ok(b) : bad(new Error('Could not read that photo.')), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('That file is not a photo this phone can open. Try a JPG or a screenshot.')); };
    img.src = url;
  });
}
function openStudio({ clientId, client, inspiration = [], byAdmin, onSaved, title = '', startPath = '' }) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(BRIEF_KEY) || '{}'); } catch (e) {}
  const kind0 = client ? 'event' : (SPACES[saved.space] ? saved.space : 'event');
  const b = { space: kind0, what: (client && (client.event_type || client.package)) || (saved.space === kind0 && saved.what) || SPACES[kind0].what,
    styles: Array.isArray(saved.styles) ? saved.styles : (saved.vibe ? [saved.vibe] : []), colors: saved.colors || '', elements: Array.isArray(saved.elements) ? saved.elements : [],
    guests: (client && client.guests) || '', change: saved.change || 'restyle', custom: Array.isArray(saved.custom) ? saved.custom : [] };
  let photo = null, refs = [];
  const m = modal(`<header><div><div class="eyebrow">Design studio</div><h2>${client ? esc(firstName(client.name)) + '’s design' : 'New design'}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <div class="studio-step"><b>1. The photo</b><span class="dim">Any room or space: a venue, a living room, an office, a backyard. Stand in a corner and capture as much of it as you can.</span>
      <img id="stPrev" class="st-prev" alt="" hidden>
      <label class="btn primary block" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="22" height="22"')} <span id="stPick">Take or choose a photo</span><input type="file" id="stFile" accept="image/*" hidden></label></div>
    <div class="studio-step"><b>2. The space</b>
      <div class="chips" id="stKind">${Object.entries(SPACES).map(([k, s]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === b.space}">${esc(s.label)}</button>`).join('')}</div>
      <div class="form-grid"><label class="f"><span id="stWhatL"></span><input type="text" id="stWhat" list="stWhatList" autocomplete="off"><datalist id="stWhatList"></datalist></label><label class="f" id="stPplL"><span id="stPplT"></span><input type="number" id="stGuests" min="0" value="${esc(b.guests)}"></label></div>
      <span class="f-label">How much to change</span><div class="chips" id="stChange">${CHANGES.map(([k, l]) => `<button type="button" class="chip" data-c="${k}" aria-pressed="${k === b.change}">${esc(l)}</button>`).join('')}</div><span class="dim" id="stChangeD" style="font-size:14px"></span>
      <label class="f"><span>Remove from the photo <span class="dim">(optional)</span></span><input type="text" id="stRemove" placeholder="the old couch, the boxes, the TV"></label></div>
    <div class="studio-step" id="stLook"><b>3. The look</b>
      <span class="f-label">Styles <span class="dim">· pick as many as you like</span></span><div class="chips" id="stVibe"></div>
      <label class="f">Colors<input type="text" id="stColors" value="${esc(b.colors)}" placeholder="sage green, ivory and warm wood"></label>
      <span class="f-label">Include <span class="dim">· tap ideas or add exactly what you want</span></span><div class="chips" id="stEls"></div>
      <div class="actions" style="margin:0;flex-wrap:nowrap"><input type="text" id="stAddT" placeholder="e.g. green velvet sofa, gold chargers" style="flex:1;min-width:0"><button type="button" class="btn sm" id="stAdd">Add</button></div>
      <label class="f">Anything else<textarea id="stNotes" placeholder="Keep the fireplace, lots of natural light, no pink"></textarea></label>
      ${inspiration.length ? `<span class="f-label">Use inspiration photos (up to 2)</span><div class="idea-grid" id="stRefs">${inspiration.slice(0, 12).map(f => `<button type="button" class="idea" data-ref="${esc(f.path)}" aria-pressed="false"><img alt="" data-path="${esc(f.path)}"></button>`).join('')}</div>` : ''}
    </div>
    <div class="actions"><button class="btn primary" id="stGo">${ICONS.spark} Design it</button></div>
    <p class="msg" id="stMsg" role="status"></p>`);
  const q = s => m.querySelector(s), uniq = a => [...new Set(a)];
  const chips = (list, on) => list.map(v => `<button type="button" class="chip" aria-pressed="${on.includes(v)}">${esc(v)}</button>`).join('');
  const drawEls = () => { const s = SPACES[b.space]; q('#stEls').innerHTML = chips(uniq([...b.custom, ...b.elements, ...s.ideas]), b.elements); };
  const drawKind = () => {
    const s = SPACES[b.space];
    m.querySelectorAll('#stKind .chip').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === b.space)));
    q('#stWhatL').textContent = s.whatLabel; q('#stWhat').value = b.what; q('#stWhat').placeholder = s.what;
    q('#stWhatList').innerHTML = s.picks.map(p => `<option value="${esc(p)}"></option>`).join('');
    q('#stPplL').hidden = !s.people; q('#stPplT').textContent = s.people;
    q('#stVibe').innerHTML = chips(uniq([...s.styles, ...b.styles]), b.styles);
    q('#stChangeD').textContent = (CHANGES.find(c => c[0] === b.change) || CHANGES[2])[2] + '.';
    q('#stLook').hidden = b.change === 'empty';
    drawEls();
  };
  drawKind();
  if (startPath) DB.pathUrl(startPath).then(u => { const pv = q('#stPrev'); pv.src = u; pv.hidden = false; q('#stPick').textContent = 'Use a different photo'; }).catch(() => {});
  m.querySelectorAll('img[data-path]').forEach(async img => { try { img.src = await DB.pathUrl(img.dataset.path); } catch (e) {} });
  q('#stKind').addEventListener('click', e => {
    const c = e.target.closest('[data-k]'); if (!c || c.dataset.k === b.space) return;
    const old = SPACES[b.space]; if (!b.what || b.what === old.what) b.what = SPACES[c.dataset.k].what;
    b.space = c.dataset.k; const s = SPACES[b.space];
    b.styles = b.styles.filter(x => s.styles.includes(x)); b.elements = b.elements.filter(x => b.custom.includes(x));
    drawKind();
  });
  q('#stWhat').addEventListener('input', e => { b.what = e.target.value; });
  q('#stGuests').addEventListener('input', e => { b.guests = e.target.value; });
  q('#stChange').addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (!c) return; b.change = c.dataset.c; m.querySelectorAll('#stChange .chip').forEach(x => x.setAttribute('aria-pressed', String(x === c))); drawKind(); });
  const toggle = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
  q('#stVibe').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; b.styles = toggle(b.styles, c.textContent); c.setAttribute('aria-pressed', String(b.styles.includes(c.textContent))); });
  q('#stEls').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; b.elements = toggle(b.elements, c.textContent); c.setAttribute('aria-pressed', String(b.elements.includes(c.textContent))); });
  const add = () => {
    const v = q('#stAddT').value.trim().replace(/\s+/g, ' ').slice(0, 80); if (!v) return toast('Type what you want to include.');
    b.custom = uniq([v, ...b.custom]).slice(0, 30); b.elements = uniq([...b.elements, v]); q('#stAddT').value = ''; drawEls();
  };
  q('#stAdd').addEventListener('click', add);
  q('#stAddT').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  const rf = q('#stRefs');
  if (rf) rf.addEventListener('click', e => { const c = e.target.closest('[data-ref]'); if (!c) return; const on = c.getAttribute('aria-pressed') !== 'true'; if (on && refs.length >= 2) return toast('Pick up to 2 inspiration photos.'); c.setAttribute('aria-pressed', String(on)); refs = [...rf.querySelectorAll('[aria-pressed="true"]')].map(x => x.dataset.ref); });
  q('#stFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { photo = await shrinkPhoto(f); const pv = q('#stPrev'); pv.src = URL.createObjectURL(photo); pv.hidden = false; q('#stPick').textContent = 'Use a different photo'; }
    catch (err) { toast(errMsg(err)); }
  });
  q('#stGo').addEventListener('click', async e => {
    if (!photo && !startPath) return toast('Add a photo of the space first.');
    const what = b.what.trim() || SPACES[b.space].what;
    const brief = { space: b.space, what, event: what, guests: SPACES[b.space].people ? String(b.guests || '').trim() : '', styles: b.styles, vibe: b.styles.join(', '), colors: q('#stColors').value.trim(), elements: b.elements, change: b.change, remove: q('#stRemove').value.trim(), notes: q('#stNotes').value.trim() };
    try { localStorage.setItem(BRIEF_KEY, JSON.stringify(Object.assign({}, brief, { notes: '', guests: '', remove: '', change: b.change === 'empty' ? 'restyle' : b.change, custom: b.custom }))); } catch (err) {}
    const btn = e.target.closest('button'), msg = m.querySelector('#stMsg'); btn.disabled = true;
    const t0 = Date.now(), tick = setInterval(() => { msg.textContent = `Designing your space… ${Math.round((Date.now() - t0) / 1000)}s (usually 10–40 seconds)`; }, 1000);
    try {
      const room_path = photo ? await DB.putImage(clientId || 'studio', photo) : startPath;
      const design = await DB.design({ client_id: clientId, room_path, ref_paths: refs, brief, title: title || (b.change === 'empty' ? 'Empty ' : '') + (b.change === 'empty' ? what : what.charAt(0).toUpperCase() + what.slice(1)) });
      clearInterval(tick); closeModal(); if (onSaved) onSaved(); showDesign(design, { byAdmin, onChange: onSaved });
    } catch (err) { clearInterval(tick); btn.disabled = false; msg.textContent = errMsg(err); msg.className = 'msg bad'; }
  });
}
// One design: before/after, tweak it, and (for Mak) share it with the client.
async function showDesign(dz, { byAdmin, onChange }) {
  if (!dz) return;
  const br = dz.brief || {};
  const m = modal(`<header><div><div class="eyebrow">${esc(fmtDate(dz.created_at, { month: 'short', day: 'numeric' }))}${br.vibe ? ' · ' + esc(br.vibe) : ''}</div><h2>${esc(dz.title || 'Design')}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
    <div class="chips" role="tablist"><button class="chip" data-v="after" aria-pressed="true">Design</button><button class="chip" data-v="before" aria-pressed="false">Original photo</button></div>
    <img class="st-result" id="dzImg" alt="AI design of the room">
    <p class="dim" style="margin:0;font-size:14px">${esc([br.colors, (br.elements || []).join(', '), br.tweak && 'Change: ' + br.tweak].filter(Boolean).join(' · '))}</p>
    <label class="f">Change something<input type="text" id="dzTweak" placeholder="Remove the rug, make the sofa green, add more candles"></label>
    <div class="chips" id="dzQuick"><button type="button" class="chip" data-t="Remove all the furniture, decor and clutter so the space is completely empty, like a real estate photo before move-in">Empty the room</button><button type="button" class="chip" data-t="Remove all clutter and personal items and tidy the space">Remove clutter</button><button type="button" class="chip" data-t="Make it brighter with more natural light">Brighter</button><button type="button" class="chip" data-t="Make it evening with warm, glowing lighting">Evening lighting</button></div>
    <div class="actions"><button class="btn primary" id="dzGo">${ICONS.spark} Make this change</button><a class="btn" id="dzOpen" target="_blank" rel="noopener">Open full size</a>${byAdmin ? '<button class="btn" id="dzFresh">Redesign from this picture</button>' : ''}
<button class="btn danger" id="dzDel">Delete</button></div>
    ${byAdmin ? `<div class="studio-step"><b>Send to a client for approval</b><span class="dim">It shows up under Review in their portal, and they get an email to approve it or ask for changes.</span>
      ${dz.client_id ? '' : `<label class="f">Client<select id="dzClient"><option value="">Choose a client</option></select></label>`}
      <label class="f">Title<input type="text" id="dzTitle" value="${esc(dz.title && dz.title !== 'Design' ? dz.title + ' design' : 'Reception design')}"></label>
      <label class="f">Note to them<textarea id="dzNote" placeholder="Here's the look we talked about! Tell me what you love or want changed."></textarea></label>
      <div class="actions"><button class="btn primary" id="dzSend">Send for approval</button></div></div>` : ''}
    <p class="msg" id="dzMsg" role="status"></p>`);
  const urls = {};
  const show = async v => { m.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v))); const p = v === 'after' ? dz.result_path : dz.room_path; try { urls[p] = urls[p] || await DB.pathUrl(p); m.querySelector('#dzImg').src = urls[p]; m.querySelector('#dzOpen').href = urls[p]; } catch (e) {} };
  show('after');
  const fresh = m.querySelector('#dzFresh');
  if (fresh) fresh.addEventListener('click', () => { closeModal(); openStudio({ clientId: dz.client_id, client: null, byAdmin, onSaved: onChange, startPath: dz.result_path }); });
  m.querySelector('#dzQuick').addEventListener('click', e => { const c = e.target.closest('[data-t]'); if (!c) return; m.querySelector('#dzTweak').value = c.dataset.t; m.querySelector('#dzGo').click(); });
  m.querySelectorAll('[data-v]').forEach(x => x.addEventListener('click', () => show(x.dataset.v)));
  m.querySelector('#dzGo').addEventListener('click', async e => {
    const tweak = m.querySelector('#dzTweak').value.trim(); if (!tweak) return toast('Type what you want changed.');
    const btn = e.target.closest('button'), msg = m.querySelector('#dzMsg'); btn.disabled = true;
    const t0 = Date.now(), tick = setInterval(() => { msg.textContent = `Making the change… ${Math.round((Date.now() - t0) / 1000)}s`; }, 1000);
    try {
      const next = await DB.design({ client_id: dz.client_id, room_path: dz.result_path, parent_id: dz.id, brief: Object.assign({}, br, { tweak }), title: dz.title });
      clearInterval(tick); if (onChange) onChange(); showDesign(next, { byAdmin, onChange });
    } catch (err) { clearInterval(tick); btn.disabled = false; msg.textContent = errMsg(err); msg.className = 'msg bad'; }
  });
  const pickC = m.querySelector('#dzClient');
  if (pickC) DB.list('clients').then(cs => { pickC.innerHTML += cs.sort((a, b) => String(a.name).localeCompare(String(b.name))).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''); }).catch(() => {});
  const send = m.querySelector('#dzSend');
  if (send) send.addEventListener('click', async () => {
    const cid = dz.client_id || (pickC && pickC.value);
    if (!cid) return toast('Choose which client to send it to.');
    send.disabled = true;
    try {
      // Venue designs live in Mak's private folder; copy into the client's folder so they can see it.
      let img = dz.result_path;
      if (!img.startsWith(cid + '/')) { const to = cid + '/design-' + uid() + img.slice(img.lastIndexOf('.')); await DB.copyPath(img, to); img = to; }
      const note = m.querySelector('#dzNote').value.trim();
      const rv = await DB.insert('reviews', { client_id: cid, title: m.querySelector('#dzTitle').value.trim() || 'Design', kind: 'design', status: 'pending', version: 1, link: '', body: { image_path: img, text: note }, updated_at: new Date().toISOString() });
      if (note) await DB.insert('comments', { review_id: rv.id, author: 'mak', body: note });
      await DB.update('designs', dz.id, { shared: true }); dz.shared = true;
      closeModal(); toast('Sent! It shows under Review in their portal, and they get an email.'); if (onChange) onChange();
    } catch (e) { send.disabled = false; toast(errMsg(e)); }
  });
  const del = m.querySelector('#dzDel');
  del.addEventListener('click', async () => {
    if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; return; }
    try { await DB.remove('designs', dz.id); closeModal(); toast('Design deleted'); if (onChange) onChange(); } catch (e) { toast(errMsg(e)); }
  });
}
const audienceOf = c => /wedding/i.test((c.package || '') + ' ' + (c.event_type || '')) ? 'wedding' : 'event';
// Tips are tied to "months out". The current tip is the one whose window has opened most recently.
function tipsFor(tips, days) {
  if (!tips.length) return {};
  const sorted = [...tips].sort((a, b) => (Number(b.months_out) || 0) - (Number(a.months_out) || 0));
  if (days === null) return { now: sorted[0], next: sorted[1] };
  if (days < 0) return {};
  const left = days / 30.4;
  const open = sorted.filter(t => (Number(t.months_out) || 0) >= left);
  const now = open[open.length - 1] || null, next = sorted.find(t => (Number(t.months_out) || 0) < left && (!now || t !== now));
  return { now: now || sorted[0], next: now ? next : sorted[1] };
}
function wirePlan(root, c, d, reload, preview) {
  root.querySelectorAll('img[data-src]').forEach(async img => {
    const f = d.files.find(x => x.id === img.dataset.src);
    try { img.src = await DB.fileUrl(f); } catch (e) {}
  });
  root.querySelectorAll('[data-idea]').forEach(b => b.addEventListener('click', () => openFile(d.files.find(f => f.id === b.dataset.idea))));
  const form = $('#addLink');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (preview) return toast('Preview only: your client saves links from their own login.');
    const f = new FormData(form), url = String(f.get('url') || '').trim(), t = String(f.get('title') || '').trim();
    if (!t && !url) return toast('Add a name or paste a link.');
    if (url && !/^https?:\/\//i.test(url)) return toast('Links start with https://');
    try { await DB.insert('client_links', { client_id: c.id, title: t || url.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0], url, note: String(f.get('note') || '').trim(), added_by: 'client' }); toast('Saved'); reload(); }
    catch (err) { toast(errMsg(err)); }
  });
  root.querySelectorAll('[data-ldel]').forEach(b => b.addEventListener('click', async () => {
    if (preview) return toast('Preview only.');
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Remove'; } }, 3000); return; }
    try { await DB.remove('client_links', b.dataset.ldel); reload(); } catch (err) { toast(errMsg(err)); }
  }));
  const fi = $('#ideaFile');
  fi.addEventListener('change', async e => {
    if (preview) { toast('Preview only.'); return; }
    for (const file of [...e.target.files]) {
      toast('Uploading ' + file.name + '…');
      try { await uploadInspiration(c.id, file, 'client'); } catch (err) { toast(errMsg(err)); }
    }
    toast('Added to your inspiration'); reload();
  });
}
// The sections a client can leave a note on: each run-of-show line, each paragraph of a document, or the design itself.
function reviewSections(r, people) {
  if (r.kind === 'rehearsal') return rehearsalSections(r, people);
  const b = r.body || {}, out = [];
  if (hasRows(r) && Array.isArray(b.rows)) b.rows.forEach((x, i) => out.push({ key: 'row' + i, label: [x.time, x.title].filter(Boolean).join(' · ') || 'Line ' + (i + 1), html: `<span style="flex:none;width:86px;font-weight:700;color:var(--tint);font-variant-numeric:tabular-nums">${esc(x.time)}</span><span class="grow"><b>${esc(x.title)}</b>${x.notes ? `<span class="sub">${esc(x.notes)}</span>` : ''}</span>` }));
  if (b.image_path) out.push({ key: 'design', label: r.kind === 'seating-plan' ? 'The room plan' : 'The design', html: `<img class="st-result" data-path="${esc(b.image_path)}" alt="${r.kind === 'seating-plan' ? 'Room and seating plan for your review' : 'Design for your review'}">` });
  if (b.text) String(b.text).split(/\n{2,}/).filter(p => p.trim()).forEach((p, i) => { const w = p.trim().split(/\s+/); out.push({ key: 'p' + i, label: '“' + w.slice(0, 7).join(' ') + (w.length > 7 ? '…' : '') + '”', html: `<span class="grow doc-p">${esc(p)}</span>` }); });
  return out;
}
/* OPTIONS TO PICK FROM (Mak, Dec 23, 2026): a review document the client can tap through, laid out like Mak's options PDF.
   Every option has a photo and a "See it and order" link, a Yes and a No box and its own note. The picks go to Mak as one
   message (the same way notes do), so nothing new is needed in the database. It lives in body.picks on a 'document' review. */
const pickSafeUrl = u => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const pickImg = u => pickSafeUrl(u) || (/^data:image\/(png|jpe?g|webp);base64,/i.test(String(u || '')) ? String(u) : '');
const pickLines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const pickItems = p => (p.groups || []).flatMap((g, gi) => (g.items || []).map((x, i) => Object.assign({ key: gi + '-' + i }, x)));
// What was already sent, read back from the client's last message, so the boxes stay checked afterwards.
function sentPicks(r, comments) {
  const p = r.body.picks, last = [...(comments || [])].filter(c => c.author === 'client').sort(byDate('created_at')).pop(), out = { a: {}, n: {} };
  if (!last) return out;
  const lines = String(last.body || '').split('\n');
  pickItems(p).forEach(x => { lines.forEach((l, i) => {
    const m = l.startsWith('• ' + x.name + ': ') && l.slice(x.name.length + 4).match(/^(YES|NO|No answer yet)$/);
    if (m) { if (m[1] !== 'No answer yet') out.a[x.key] = m[1] === 'YES' ? 'yes' : 'no'; const nx = (lines[i + 1] || '').match(/^   Note: (.*)$/); if (nx) out.n[x.key] = nx[1]; }
  }); });
  lines.forEach(l => { const o = l.match(/^Ordering: (.*)$/), d = l.match(/^Another idea: (.*)$/); if (o) out.order = o[1]; if (d) out.n.idea = d[1]; });
  return out;
}
function picksHTML(r, st, locked) {
  const p = r.body.picks, a = st.a || {}, n = st.n || {}, dis = locked ? 'disabled' : '';
  const box = (key, v, lbl, name) => `<button type="button" class="pk-box ${v}" data-pk="${esc(key)}" data-v="${v}" aria-pressed="${a[key] === v}" aria-label="${lbl}: ${esc(name)}" ${dis}><i aria-hidden="true"></i>${lbl}</button>`;
  let num = 0;
  const card = (g, gi) => (x, i) => {
    const key = gi + '-' + i, url = pickSafeUrl(x.link), img = pickImg(x.img); if (url) num++;
    return `<div class="pk-card" data-card="${key}">
      ${img ? (url ? `<a class="pk-img" href="${esc(url)}" target="_blank" rel="noopener" aria-label="See ${esc(x.name)}">` : '<span class="pk-img">') + `<img src="${esc(img)}" alt="${esc(x.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()">` + (url ? '</a>' : '</span>') : ''}
      <div class="pk-main"><h4>${url ? `<span class="pk-n">${num}</span>` : ''}${esc(x.name)}</h4>
        ${x.shop || x.price ? `<p class="pk-shop">${esc(x.shop || '')}${x.shop && x.price ? ' · ' : ''}<b>${esc(x.price || '')}</b></p>` : ''}
        ${x.text ? `<p>${esc(x.text)}</p>` : ''}${x.tip ? `<p class="pk-tip">${esc(x.tip)}</p>` : ''}
        ${url ? `<a class="btn sm pk-link" href="${esc(url)}" target="_blank" rel="noopener">See it and order ↗</a>` : ''}</div>
      <div class="pk-ans">${box(key, 'yes', 'Yes', x.name)}${box(key, 'no', 'No', x.name)}</div>
      ${locked ? (n[key] ? `<p class="pk-sent"><b>Note:</b> ${esc(n[key])}</p>` : '') : `<input class="pk-note" type="text" data-pn="${key}" value="${esc(n[key] || '')}" placeholder="Add a note (optional)" aria-label="Note on ${esc(x.name)}">`}</div>`;
  };
  const row = l => { const [t, ...rest] = l.split('|').map(x => x.trim()); return `<li><b>${esc(t)}</b><span>${esc(rest.join(' | '))}</span></li>`; };
  const bud = pickLines(p.budget).map(l => l.split('|').map(x => x.trim())), orders = pickLines(p.orders);
  return `<div class="pk">
    <div class="pk-top"><div><b>${esc(p.who || '')}</b>${p.where ? `<span>${esc(p.where)}</span>` : ''}${p.when ? `<span>${esc(p.when)}</span>` : ''}</div>${p.pdf && p.pdf.path ? `<button type="button" class="btn sm" data-pdf>Open the PDF</button>` : ''}</div>
    ${p.intro ? `<p class="pk-intro">${esc(p.intro)}</p>` : ''}
    ${(p.groups || []).map((g, gi) => `<div class="pk-h"><b>${esc(g.title)}</b><span>${esc(g.hint || '')}</span></div>${(g.items || []).map(card(g, gi)).join('')}`).join('')}
    ${pickLines(p.plan).length ? `<div class="pk-h"><b>The plan at a glance</b></div><ul class="pk-plan">${pickLines(p.plan).map(row).join('')}</ul>` : ''}
    ${bud.length > 1 ? `<div class="pk-h"><b>Budget for your guest count</b><span>${esc(p.budgetHint || '')}</span></div><div class="pk-scroll" tabindex="0"><table><thead><tr>${bud[0].map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${bud.slice(1).map(l => `<tr>${l.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${p.budgetNote ? `<p class="pk-fine">${esc(p.budgetNote)}</p>` : ''}` : ''}
    ${pickLines(p.good).length ? `<div class="pk-h"><b>Good to know</b></div><ul class="pk-good">${pickLines(p.good).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="pk-h"><b>Have another idea?</b></div>
    ${locked ? `<p class="pk-sent">${esc(n.idea || 'None sent.')}</p>` : `<textarea data-pn="idea" rows="2" placeholder="Tell me here and I’ll look into it" aria-label="Your idea">${esc(n.idea || '')}</textarea>`}
    ${orders.length ? `<div class="pk-h"><b>Ordering</b><span>Pick one</span></div>${p.orderText ? `<p class="pk-p">${esc(p.orderText)}</p>` : ''}<div class="pk-orders">${orders.map(o => `<button type="button" class="pk-box yes" data-po="${esc(o)}" aria-pressed="${st.order === o}" ${dis}><i aria-hidden="true"></i>${esc(o)}</button>`).join('')}</div>` : ''}
  </div>`;
}
const wirePdf = (m, p) => { const b = m.querySelector('[data-pdf]'); if (b) b.addEventListener('click', () => openFile(p.pdf)); };
function picksMessage(p, st) {
  const out = ['My picks:'];
  (p.groups || []).forEach((g, gi) => { out.push('', g.title); (g.items || []).forEach((x, i) => { const k = gi + '-' + i; out.push('• ' + x.name + ': ' + (st.a[k] === 'yes' ? 'YES' : st.a[k] === 'no' ? 'NO' : 'No answer yet')); if (st.n[k]) out.push('   Note: ' + st.n[k]); }); });
  if (st.order || st.n.idea) out.push('');
  if (st.order) out.push('Ordering: ' + st.order);
  if (st.n.idea) out.push('Another idea: ' + st.n.idea.replace(/\s*\n\s*/g, ' '));
  return out.join('\n');
}
function openPicksReview(r, c, d, reload, preview) {
  const p = r.body.picks, comments = d.comments.filter(x => x.review_id === r.id), open = r.status === 'pending', items = pickItems(p), key = reviewDraftKey(r) + '-picks';
  let st = open ? { a: {}, n: {}, order: '' } : sentPicks(r, comments);
  if (open && !preview) try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s && s.a && s.n) st = s; } catch (e) {}
  const who = esc(firstName(c.name) || 'your client');
  const m = modal(`<header><div><div class="eyebrow">For your review${r.version > 1 ? ' · version ' + esc(r.version) : ''}</div><h2>${esc(r.title)}</h2><div style="margin-top:8px">${statusPill(r.status)}</div></div><button class="btn sm" data-close>Done</button></header>
    ${preview ? `<div class="tip-card" style="margin:0"><b>Preview: this is exactly what ${who} sees.</b><span class="dim">Try the links, boxes and notes. Nothing is saved or sent from here.</span></div>` : ''}
    ${picksHTML(r, st, !open)}
    ${threadHTML(open ? comments : comments.filter(x => x.author !== 'client'), c.name)}
    ${open ? `<div class="pk-foot"><p class="dim" id="pkCount" role="status" style="margin:0"></p><button class="btn primary block" id="pkSend">Send my picks to Mak</button></div>`
      : `<p class="muted" style="margin:0">Mak has your picks. Need to change something? Text her at ${esc(CFG.PHONE)}.</p>`}`);
  wirePdf(m, p);
  if (!open) return;
  const send = m.querySelector('#pkSend');
  const sync = () => {
    m.querySelectorAll('[data-pk]').forEach(b => b.setAttribute('aria-pressed', String(st.a[b.dataset.pk] === b.dataset.v)));
    m.querySelectorAll('[data-po]').forEach(b => b.setAttribute('aria-pressed', String(st.order === b.dataset.po)));
    m.querySelectorAll('[data-card]').forEach(x => { x.classList.toggle('is-yes', st.a[x.dataset.card] === 'yes'); x.classList.toggle('is-no', st.a[x.dataset.card] === 'no'); });
    m.querySelector('#pkCount').textContent = `${items.filter(x => st.a[x.key]).length} of ${items.length} answered`;
    delete send.dataset.sure; send.textContent = 'Send my picks to Mak';
    if (!preview) try { localStorage.setItem(key, JSON.stringify(st)); } catch (e) {}
  };
  sync();
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-pk]'), o = e.target.closest('[data-po]');
    if (b) { st.a[b.dataset.pk] = st.a[b.dataset.pk] === b.dataset.v ? '' : b.dataset.v; sync(); }
    if (o) { st.order = st.order === o.dataset.po ? '' : o.dataset.po; sync(); }
  });
  m.addEventListener('input', e => { if (e.target.matches('[data-pn]')) { st.n[e.target.dataset.pn] = e.target.value.trim(); sync(); } });
  send.addEventListener('click', async () => {
    const left = items.filter(x => !st.a[x.key]).length, yes = items.some(x => st.a[x.key] === 'yes');
    if (left === items.length && !st.n.idea) return toast('Tap Yes or No on the options first.');
    if (left && !send.dataset.sure) { send.dataset.sure = '1'; send.textContent = `${left} still blank. Tap again to send anyway`; return; }
    if (preview) return toast(preview.example ? EXAMPLE_MSG : `Preview only: when ${firstName(c.name) || 'your client'} taps this, the picks go to you and you get an email.`);
    send.disabled = true;
    // At least one Yes finishes the review; all No's or just an idea comes back to Mak as "Changes requested".
    try { await DB.respond(r.id, yes ? 'approved' : 'changes', picksMessage(p, st)); pingNotify(); try { localStorage.removeItem(key); } catch (e) {} closeModal(); toast('Sent! Mak just got your picks by email.'); reload(); }
    catch (e) { send.disabled = false; toast(errMsg(e)); }
  });
}
// Mak's editor for an options document: everything on it can be changed, added to or removed.
function picksEditor(box, start) {
  const p = JSON.parse(JSON.stringify(start || { groups: [{ title: '1 · Your options', hint: 'Pick one', items: [{}] }] }));
  const F = [['name', 'Option'], ['shop', 'Shop'], ['price', 'Price'], ['link', 'Link to see it and order (https://)'], ['img', 'Photo link (optional)'], ['text', 'Description', 1], ['tip', 'Teal tip line (optional)', 1]];
  const T = [['who', 'Names at the top'], ['where', 'Place'], ['when', 'Date and time'], ['intro', 'Intro', 1], ['plan', 'Plan at a glance (one per line: 8:15 PM | Send-off!)', 1], ['budget', 'Budget table (first line is the headings, | between columns)', 1], ['budgetHint', 'Budget side note'], ['budgetNote', 'Budget small print', 1], ['good', 'Good to know (one per line)', 1], ['orderText', 'Ordering message', 1], ['orders', 'Ordering choices (one per line)', 1]];
  const fld = (at, v, l, big) => `<label class="f">${esc(l)}${big ? `<textarea ${at} rows="2">${esc(v || '')}</textarea>` : `<input type="text" ${at} value="${esc(v || '')}">`}</label>`;
  const photo = v => /^data:/.test(v || '') ? '(photo already added)' : v;
  const draw = () => {
    box.innerHTML = `${p.groups.map((g, gi) => `<div class="pk-ed"><div class="form-grid">${fld(`data-g="${gi}" data-gf="title"`, g.title, 'Section title')}${fld(`data-g="${gi}" data-gf="hint"`, g.hint, 'Side note (Pick one…)')}</div>
      ${(g.items || []).map((x, i) => `<details class="pk-edi" ${x.name ? '' : 'open'}><summary>${esc(x.name || 'New option')}</summary><div class="form-grid">${F.map(([k, l, big]) => fld(`data-g="${gi}" data-i="${i}" data-if="${k}"`, k === 'img' ? photo(x[k]) : x[k], l, big)).join('')}</div><button type="button" class="btn sm danger" data-del="${gi}-${i}">Remove this option</button></details>`).join('')}
      <div class="actions"><button type="button" class="btn sm" data-addi="${gi}">Add an option</button><button type="button" class="btn sm danger" data-delg="${gi}">Remove section</button></div></div>`).join('')}
      <button type="button" class="btn sm" data-addg>Add a section</button>
      <details class="pk-edi"><summary>Everything else on the page</summary>${T.map(([k, l, big]) => fld(`data-tf="${k}"`, p[k], l, big)).join('')}</details>`;
  };
  box.addEventListener('input', e => { const x = e.target.dataset, v = e.target.value;
    if (x.tf) p[x.tf] = v; else if (x.gf) p.groups[+x.g][x.gf] = v;
    else if (x.if && !(x.if === 'img' && v === '(photo already added)')) p.groups[+x.g].items[+x.i][x.if] = v; });
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
    if (x.addi !== undefined) (p.groups[+x.addi].items = p.groups[+x.addi].items || []).push({});
    else if (x.addg !== undefined) p.groups.push({ title: '', hint: '', items: [{}] });
    else if ((x.del !== undefined || x.delg !== undefined) && !x.sure) { x.sure = '1'; b.textContent = 'Tap again to remove'; return; }
    else if (x.del !== undefined) { const [g, i] = x.del.split('-'); p.groups[+g].items.splice(+i, 1); }
    else if (x.delg !== undefined) p.groups.splice(+x.delg, 1); else return;
    draw(); });
  draw();
  return () => { const o = JSON.parse(JSON.stringify(p)); o.groups = o.groups.map(g => Object.assign(g, { items: (g.items || []).filter(x => String(x.name || '').trim()).map(x => Object.assign(x, { name: x.name.trim() })) })).filter(g => g.items.length); return o; };
}
/* TABLE LAYOUTS (Mak, Dec 30, 2026): any seating chart shared for review lists every table with its people and a small note box.
   Clients fix names, move people to another table, add someone or take someone off, and send it all to Mak as one message.
   It lives in body.tables on a 'seating-plan' or 'document' review: [{ n: 'Table 1', sub: 'Erin’s family', seats: 8, g: ['Name', { n: 'Name', h: 1 }] }]
   (h = no reply yet), plus body.unseated: names without a table. Nothing new is needed in the database. */
const hasTables = r => !!(r && r.body && Array.isArray(r.body.tables) && r.body.tables.length);
const tbClean = s => String(s || '').replace(/[;\n\r]+/g, ' ').replace(/\s+/g, ' ').trim();
function tbStart(b) {
  const st = { t: [], g: [], general: '' }; let id = 0;
  const add = (x, at) => { const n = tbClean(typeof x === 'string' ? x : x && x.n); if (n) st.g.push({ id: ++id, n, o: n, from: at, at, h: x && x.h ? 1 : 0 }); };
  (b.tables || []).forEach((t, i) => { st.t.push({ n: tbClean(t.n).replace(/:/g, '') || 'Table ' + (i + 1), sub: String(t.sub || ''), seats: Number(t.seats) || 0, note: '' }); (t.g || []).forEach(x => add(x, i)); });
  (b.unseated || []).forEach(x => add(x, -1));
  st.next = id; return st;
}
const tbAt = (st, i) => st.g.filter(x => x.at === i);
const tbNamed = st => st.g.filter(x => tbClean(x.n));
function tbDiff(st) {
  const g = st.g, name = i => i < 0 ? 'no table' : st.t[i].n;
  const d = { moved: g.filter(x => x.o && x.from !== x.at && x.at >= 0), renamed: g.filter(x => x.o && x.at >= 0 && tbClean(x.n) && tbClean(x.n) !== x.o), added: g.filter(x => !x.o && tbClean(x.n) && x.at >= 0), off: g.filter(x => x.o && (x.at < 0 && x.from >= 0 || !tbClean(x.n))), notes: st.t.filter(t => tbClean(t.note)) };
  const hit = new Set(); d.moved.forEach(x => { if (x.from >= 0) hit.add(x.from); hit.add(x.at); }); d.renamed.forEach(x => hit.add(x.at)); d.added.forEach(x => hit.add(x.at)); d.off.forEach(x => { if (x.from >= 0) hit.add(x.from); if (x.at >= 0) hit.add(x.at); });
  d.tables = [...hit].sort((a, b) => a - b); d.name = name; d.seating = d.tables.length > 0; d.any = d.seating || d.notes.length > 0;
  return d;
}
// One message: notes and changes first, then the full list for each table that changed (which is also how the portal reads it back).
function tablesMessage(st) {
  const d = tbDiff(st), sec = (h, l) => l.length ? [h, ...l.map(x => '• ' + x), ''] : [];
  const notes = sec('Notes by table:', d.notes.map(t => t.n + ': ' + tbClean(t.note)));
  const steps = [...sec('Moved:', d.moved.map(x => `${tbClean(x.n) || x.o}: ${d.name(x.from)} to ${d.name(x.at)}`)), ...sec('Names:', d.renamed.map(x => `${x.o} is ${tbClean(x.n)}`)), ...sec('Added:', d.added.map(x => `${tbClean(x.n)} at ${d.name(x.at)}`)), ...sec('Taken off:', d.off.map(x => `${x.o} (was at ${d.name(x.from)})`))];
  const now = d.tables.length ? ['Tables now:', ...d.tables.map(i => st.t[i].n + ': ' + (tbNamed(st).filter(x => x.at === i).map(x => tbClean(x.n)).join('; ') || '(empty)')), ''] : [];
  const gen = tbClean(st.general) ? ['Anything else: ' + tbClean(st.general)] : [];
  const full = [...notes, ...gen, ...(gen.length ? [''] : []), ...steps, ...now].join('\n').trim();
  return full.length <= 3900 ? full : [...notes, ...gen, ...(gen.length ? [''] : []), ...now].join('\n').trim();
}
// The answer that belongs to this version: it's saved at the same moment the status changes.
const tbAnswer = (r, comments) => r.status === 'pending' || r.status === 'draft' ? null : [...(comments || [])].filter(c => c.author === 'client' && Math.abs(new Date(c.created_at) - new Date(r.updated_at)) < 60000).sort(byDate('created_at')).pop() || null;
function sentTables(r, comments) {
  const st = tbStart(r.body), a = tbAnswer(r, comments); if (!a) return st;
  let mode = ''; const lists = {}, find = l => { let k = -1; st.t.forEach((t, i) => { if (l.startsWith(t.n + ': ') && (k < 0 || t.n.length > st.t[k].n.length)) k = i; }); return k; };
  String(a.body || '').split('\n').forEach(l => {
    if (/^(Notes by table|Moved|Names|Added|Taken off|Tables now):$/.test(l)) { mode = l.slice(0, -1); return; }
    const e = l.match(/^Anything else: (.*)$/); if (e) { st.general = e[1]; return; }
    if (mode === 'Notes by table' && l.startsWith('• ')) { const i = find(l.slice(2)); if (i >= 0) st.t[i].note = l.slice(st.t[i].n.length + 4); }
    if (mode === 'Tables now') { const i = find(l); if (i >= 0) { const v = l.slice(st.t[i].n.length + 2); lists[i] = v === '(empty)' ? [] : v.split('; '); } }
    if (mode === 'Names' && l.startsWith('• ')) { const g = st.g.find(x => !x.used && l.startsWith('• ' + x.o + ' is ')); if (g) { g.n = l.slice(g.o.length + 6); g.used = 1; } }
  });
  if (Object.keys(lists).length) {
    const pool = st.g.filter(x => x.from < 0 || lists[x.from]), out = st.g.filter(x => !pool.includes(x));
    Object.keys(lists).forEach(k => lists[k].forEach(n => { const i = +k; let j = pool.findIndex(x => x.n === n && x.from === i); if (j < 0) j = pool.findIndex(x => x.n === n && !(lists[x.from] || []).includes(n)); const x = j < 0 ? { id: ++st.next, n, o: '', from: -1, h: 0 } : pool.splice(j, 1)[0]; x.at = i; out.push(x); }));
    pool.forEach(x => { x.at = -1; out.push(x); }); st.g = out;
  }
  return st;
}
function tablesHTML(st, locked, admin) {
  const opts = cur => `<option value="">Move…</option>${st.t.map((t, i) => i === cur ? '' : `<option value="${i}">${esc(t.n)}${t.seats ? ` (${Math.max(0, t.seats - tbAt(st, i).length)} open)` : ''}</option>`).join('')}${cur >= 0 ? '<option value="-1">Take off the tables</option>' : ''}`;
  const tag = x => (x.h ? '<span class="tb-tag">No reply yet</span>' : '') + (admin === 'edit' ? '' : !x.o ? '<span class="tb-tag new">Added</span>' : x.from !== x.at && x.at >= 0 ? `<span class="tb-tag new">${x.from >= 0 ? 'Was at ' + esc(st.t[x.from].n) : 'New seat'}</span>` : '');
  const row = x => locked ? `<li><span class="tb-n">${esc(x.n)}${x.o && x.n !== x.o ? ` <small>(was ${esc(x.o)})</small>` : ''}</span>${tag(x)}</li>`
    : `<li data-g="${x.id}"><span class="tb-grip" draggable="true" aria-hidden="true">⠿</span><span class="tb-in"><input type="text" data-gn="${x.id}" value="${esc(x.n)}" placeholder="Name" aria-label="Guest name" autocomplete="off">${tag(x)}</span><select data-gm="${x.id}" aria-label="Move ${esc(x.n || 'this person')} to another table">${opts(x.at)}</select></li>`;
  const off = tbAt(st, -1);
  return `<div class="tb">${st.t.map((t, i) => { const g = tbAt(st, i), over = t.seats && g.length > t.seats; return `<section class="tb-card" data-t="${i}"><div class="tb-h">${admin === 'edit' ? `<input type="text" data-tn="${i}" value="${esc(t.n)}" aria-label="Table name"><label>Seats <input type="number" min="0" max="60" data-ts="${i}" value="${t.seats || ''}"></label>` : `<h3>${esc(t.n)}</h3><span class="${over ? 'tb-over' : ''}">${g.length}${t.seats ? ' of ' + t.seats : ''}${over ? ' · ' + (g.length - t.seats) + ' too many' : ''}</span>`}</div>
    ${admin === 'edit' ? `<input type="text" data-tsub="${i}" value="${esc(t.sub)}" placeholder="Small line under the name (optional)" aria-label="Line under ${esc(t.n)}">` : t.sub ? `<p class="tb-sub">${esc(t.sub)}</p>` : ''}
    <ul>${g.map(row).join('') || '<li class="tb-empty">No one here yet</li>'}</ul>
    ${locked ? (t.note ? `<p class="tb-note"><b>Note:</b> ${esc(t.note)}</p>` : '') : `<div class="tb-foot"><button type="button" class="link" data-tadd="${i}">+ Add a person</button>${admin === 'edit' ? `<button type="button" class="link tb-del" data-tdel="${i}">Remove table</button>` : ''}</div>
    ${admin === 'edit' ? '' : `<textarea data-tnote="${i}" rows="1" placeholder="Notes for ${esc(t.n)} (optional)" aria-label="Notes for ${esc(t.n)}">${esc(t.note)}</textarea>`}`}</section>`; }).join('')}
    ${off.length ? `<section class="tb-card tb-off" data-t="-1"><div class="tb-h"><h3>Not at a table</h3><span>${off.length}</span></div><ul>${off.map(row).join('')}</ul></section>` : ''}</div>`;
}
// Typing, moving (the Move menu on a phone, or dragging on a computer), adding. onChange runs after every change.
function wireTables(box, st, edit, onChange) {
  const draw = () => { const y = box.closest('.modal'), top = y ? y.scrollTop : 0; box.innerHTML = tablesHTML(st, false, edit ? 'edit' : ''); if (y) y.scrollTop = top; onChange(); };
  const move = (id, to) => { const k = st.g.findIndex(x => x.id === id); if (k < 0 || st.g[k].at === to) return; const x = st.g.splice(k, 1)[0]; if (to < 0 && (!x.o || edit)) { draw(); return; } x.at = to; st.g.push(x); draw(); toast(to < 0 ? (x.n || 'They') + ' came off the tables' : (x.n || 'They') + ' moved to ' + st.t[to].n); };
  box.addEventListener('input', e => { const x = e.target.dataset, v = e.target.value;
    if (x.gn) st.g.find(g => g.id === +x.gn).n = v; else if (x.tnote) st.t[+x.tnote].note = v; else if (x.tn) st.t[+x.tn].n = v; else if (x.ts) st.t[+x.ts].seats = Number(v) || 0; else if (x.tsub) st.t[+x.tsub].sub = v; else return; onChange(); });
  box.addEventListener('change', e => { const x = e.target.dataset; if (x.gm && e.target.value !== '') move(+x.gm, +e.target.value); });
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
    if (x.tadd) { const id = ++st.next; st.g.push({ id, n: '', o: '', from: -1, at: +x.tadd, h: 0 }); draw(); box.querySelector(`[data-gn="${id}"]`).focus(); }
    if (x.tdel) { if (!x.sure) { x.sure = '1'; b.textContent = 'Tap again to remove'; return; } const i = +x.tdel; st.t.splice(i, 1); st.g.forEach(g => { if (g.at === i) g.at = -1; else if (g.at > i) g.at--; }); draw(); } });
  let drag = 0;
  box.addEventListener('dragstart', e => { const l = e.target.closest && e.target.closest('[data-g]'); if (!l) return; drag = +l.dataset.g; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(l, 10, 10); });
  box.addEventListener('dragover', e => { const t = e.target.closest('[data-t]'); box.querySelectorAll('.drop').forEach(x => { if (x !== t) x.classList.remove('drop'); }); if (drag && t) { e.preventDefault(); t.classList.add('drop'); } });
  box.addEventListener('drop', e => { const t = e.target.closest('[data-t]'); if (!drag || !t) return; e.preventDefault(); const id = drag; drag = 0; move(id, +t.dataset.t); });
  box.addEventListener('dragend', () => { drag = 0; box.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); });
  draw(); return draw;
}
const tbExtras = r => { const b = r.body; return `${b.text ? `<div class="doc">${String(b.text).split(/\n{2,}/).map(p => `<p style="white-space:pre-line">${esc(p)}</p>`).join('')}</div>` : ''}${b.image_path ? `<img class="st-result" data-path="${esc(b.image_path)}" alt="The room plan">` : ''}${r.link ? `<div><a class="btn sm" href="${esc(r.link)}" target="_blank" rel="noopener">Open the full document</a></div>` : ''}`; };
function openTablesReview(r, c, d, reload, preview) {
  const comments = d.comments.filter(x => x.review_id === r.id), open = r.status === 'pending', key = reviewDraftKey(r) + '-tables', who = esc(firstName(c.name) || 'your client');
  let st = open ? tbStart(r.body) : sentTables(r, comments);
  if (open && !preview) try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s && s.t && s.g && s.t.length === st.t.length) st = s; } catch (e) {}
  const ans = tbAnswer(r, comments);
  const m = modal(`<header><div><div class="eyebrow">For your review${r.version > 1 ? ' · version ' + esc(r.version) : ''}</div><h2>${esc(r.title)}</h2><div style="margin-top:8px">${statusPill(r.status)}</div></div><button class="btn sm" data-close>Done</button></header>
    ${preview ? `<div class="tip-card" style="margin:0"><b>Preview: this is exactly what ${who} sees.</b><span class="dim">Try moving people and adding notes. Nothing is saved or sent from here.</span></div>` : ''}
    ${tbExtras(r)}
    <div class="pk-h"><b>Who’s at each table</b></div>
    ${open ? `<p class="dim rn-help">Tap a name to change it. Use <b>Move</b> to send someone to another table, and add a note to any table. Mak gets it all when you tap send.</p><div id="tbBox"></div>` : tablesHTML(st, true)}
    ${threadHTML(comments.filter(x => x !== ans), c.name)}
    ${open ? `<div style="display:flex;flex-direction:column;gap:12px"><label class="f">Anything else for Mak?<textarea id="tbGen" placeholder="Example: Can my grandparents be closer to the front?">${esc(st.general)}</textarea></label>
      <p class="dim" id="tbCount" role="status" style="margin:0"></p>
      <button class="btn primary block" data-act="approved">Looks perfect, approve</button><button class="btn block" data-act="changes">Send my changes to Mak</button></div>`
      : `${st.general ? `<p class="tb-note"><b>Anything else:</b> ${esc(st.general)}</p>` : ''}<p class="muted" style="margin:0">${r.status === 'changes' ? 'Thanks! Mak has your changes and is updating this. She’ll share the new version right here.' : 'You approved this.'} Need something else? Text Mak at ${esc(CFG.PHONE)}.</p>`}`);
  if (!open) return;
  const ok = m.querySelector('[data-act="approved"]'), ch = m.querySelector('[data-act="changes"]');
  const sync = () => {
    const x = tbDiff(st), n = x.moved.length + x.renamed.length + x.added.length + x.off.length + x.notes.length;
    m.querySelector('#tbCount').textContent = n ? `${n} ${n === 1 ? 'change or note' : 'changes and notes'} ready to send` : 'No changes yet';
    ok.hidden = x.seating; ok.textContent = x.any || tbClean(st.general) ? 'Approve with my notes' : 'Looks perfect, approve'; ch.classList.toggle('primary', x.seating);
    if (!preview) try { if (x.any || st.general) localStorage.setItem(key, JSON.stringify(st)); else localStorage.removeItem(key); } catch (e) {}
  };
  m.querySelector('#tbGen').addEventListener('input', e => { st.general = e.target.value; sync(); });
  wireTables(m.querySelector('#tbBox'), st, false, sync);
  [ok, ch].forEach(b => b.addEventListener('click', async () => {
    const act = b.dataset.act, msg = tablesMessage(st);
    if (act === 'changes' && !msg) return toast('Move someone or add a note first.');
    if (msg.length > 3950) return toast('That’s a lot of notes! Please shorten a few so they all send.');
    if (preview) return toast(preview.example ? EXAMPLE_MSG : `Preview only: when ${firstName(c.name) || 'your client'} taps this, it goes to you and you get an email.`);
    ok.disabled = ch.disabled = true;
    try { await DB.respond(r.id, act, msg); pingNotify(); try { localStorage.removeItem(key); } catch (e) {} closeModal(); toast(act === 'approved' ? 'Approved! Mak just got an email.' : 'Sent! Mak just got your table changes by email.'); reload(); }
    catch (e) { ok.disabled = ch.disabled = false; toast(errMsg(e)); }
  }));
}
// Mak's editor: the same tables, plus table names, seats, adding or removing tables, and a paste box.
function tablesEditor(box, body) {
  const st = tbStart(body.tables && body.tables.length ? body : { tables: [{ n: 'Table 1', seats: 8, g: [] }] });
  box.innerHTML = `<p class="dim" style="margin:0 0 10px">Your client can fix names, move people between these tables and leave a note on each one.</p><div data-tb></div><div class="actions" style="margin-top:12px"><button type="button" class="btn sm" data-taddt>Add a table</button></div>
    <details class="pk-edi" style="margin-top:10px"><summary>Paste a list instead</summary><label class="f">One table per line. This replaces the tables above.<textarea rows="5" data-tpaste placeholder="Table 1: Karen McCall, Randy McCall&#10;Table 2: Michael McCall, Maddi McCall"></textarea></label><button type="button" class="btn sm" data-tpgo>Use this list</button></details>`;
  const draw = wireTables(box.querySelector('[data-tb]'), st, true, () => {});
  box.querySelector('[data-taddt]').addEventListener('click', () => { const last = st.t[st.t.length - 1]; let k = st.t.length + 1; while (st.t.some(t => t.n === 'Table ' + k)) k++; st.t.push({ n: 'Table ' + k, sub: '', seats: last ? last.seats : 8, note: '' }); draw(); });
  box.querySelector('[data-tpgo]').addEventListener('click', () => { const l = box.querySelector('[data-tpaste]').value.split('\n').map(x => x.match(/^\s*([^:]+):\s*(.*)$/)).filter(Boolean); if (!l.length) return toast('Start each line with the table name and a colon.');
    const n = tbStart({ tables: l.map(x => ({ n: x[1], seats: (st.t.find(t => t.n === x[1].trim()) || {}).seats || 8, g: x[2].split(/[,;]/) })) }); st.t = n.t; st.g = n.g; st.next = n.next; draw(); });
  return () => ({ tables: st.t.map((t, i) => ({ n: tbClean(t.n).replace(/:/g, '') || 'Table ' + (i + 1), sub: tbClean(t.sub), seats: t.seats || 0, g: tbAt(st, i).filter(x => tbClean(x.n)).map(x => x.h ? { n: tbClean(x.n), h: 1 } : tbClean(x.n)) })), unseated: tbAt(st, -1).filter(x => tbClean(x.n)).map(x => tbClean(x.n)) });
}
// What Mak starts from when she edits: the client's own version once they've answered.
const tablesNow = (r, comments) => { if (!hasTables(r)) return (r && r.body) || {}; const st = sentTables(r, comments); return { tables: st.t.map((t, i) => ({ n: t.n, sub: t.sub, seats: t.seats, g: tbAt(st, i).map(x => ({ n: x.n, h: x.h })) })), unseated: tbAt(st, -1).filter(x => x.from < 0).map(x => x.n) }; };
const reviewDraftKey = r => 'mak-review-notes-' + r.id + '-v' + (r.version || 1);
// In Mak's client preview it opens exactly what the client sees: she can tap Add a note and the buttons, but nothing is saved or sent.
function openClientReview(r, c, d, reload, preview) {
  if (!r) return;
  if ((r.body || {}).picks) return openPicksReview(r, c, d, reload, preview);
  if (hasTables(r)) return openTablesReview(r, c, d, reload, preview);
  const comments = d.comments.filter(x => x.review_id === r.id), open = r.status === 'pending', secs = reviewSections(r, d.people);
  let draft = {}; if (!preview) try { draft = JSON.parse(localStorage.getItem(reviewDraftKey(r)) || '{}') || {}; } catch (e) {}
  const pvNote = preview ? `<div class="tip-card" style="margin:0"><b>Preview: this is exactly what ${esc(firstName(c.name) || 'your client')} sees.</b><span class="dim">Try Add a note and the buttons. Nothing is saved or sent from here; notes and approvals only count from ${esc(firstName(c.name) || 'their')}’s own login.</span></div>` : '';
  const noteBox = (key, label) => `<div class="rn" data-rn="${esc(key)}" ${draft[key] ? '' : 'hidden'}><textarea data-note="${esc(key)}" data-label="${esc(label)}" rows="2" placeholder="Your note or change for this part">${esc(draft[key] || '')}</textarea></div>`;
  const body = open && secs.length ? `<p class="dim rn-help">Tap <b>Add a note</b> on any part to ask for a change. Mak gets your notes by email the moment you send them.</p>
      ${r.kind === 'rehearsal' && (r.body || {}).text ? `<div class="doc">${String(r.body.text).split(/\n{2,}/).map(p => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
      ${sectionsHTML(secs, s => `<div class="row rn-sec" style="align-items:flex-start;flex-wrap:wrap">${s.html}<button class="rn-add link" data-rn-add="${esc(s.key)}">${draft[s.key] ? 'Edit note' : '+ Add a note'}</button>${noteBox(s.key, s.label)}</div>`, 'list rn-list')}
      ${r.link ? `<div><a class="btn sm" href="${esc(r.link)}" target="_blank" rel="noopener">Open the full document</a></div>` : ''}`
    : reviewBodyHTML(r, d.people);
  const m = modal(`<header><div><div class="eyebrow">${hasRows(r) || r.kind === 'rehearsal' ? reviewKindLabel(r) : 'For your review'}${r.version > 1 ? ' · version ' + esc(r.version) : ''}</div><h2>${esc(r.title)}</h2><div style="margin-top:8px">${statusPill(r.status)}</div></div><button class="btn sm" data-close>Done</button></header>
    ${pvNote}
    ${body}
    ${threadHTML(comments, c.name)}
    ${open ? `<div style="display:flex;flex-direction:column;gap:12px">
      <label class="f">${secs.length ? 'Anything else for Mak?' : 'Want something changed? Tell Mak here:'}<textarea data-note="general" data-label="" placeholder="Example: Can we move the first look to 2:00?">${esc(draft.general || '')}</textarea></label>
      <button class="btn primary block" data-act="approved">👍  <span id="apLbl">Looks perfect, approve</span></button>
      <button class="btn block" data-act="changes">Send my changes to Mak</button></div>`
    : r.status === 'changes' ? `<p class="muted" style="margin:0">Thanks! Mak got your notes and is updating this. She’ll share the new version right here.</p>` : `<p class="muted" style="margin:0">You approved this. Need a change anyway? Text Mak at ${esc(CFG.PHONE)}.</p>`}`);
  if (!open) return;
  const notes = () => [...m.querySelectorAll('[data-note]')].map(t => ({ key: t.dataset.note, label: t.dataset.label, text: t.value.trim() })).filter(x => x.text);
  const sync = () => {
    const n = notes(), lbl = m.querySelector('#apLbl'); if (lbl) lbl.textContent = n.length ? 'Approve with my notes' : 'Looks perfect, approve';
    if (!preview) try { const o = {}; n.forEach(x => { o[x.key] = x.text; }); if (n.length) localStorage.setItem(reviewDraftKey(r), JSON.stringify(o)); else localStorage.removeItem(reviewDraftKey(r)); } catch (e) {}
  };
  m.addEventListener('input', e => { if (e.target.matches('[data-note]')) sync(); });
  sync();
  m.querySelectorAll('[data-rn-add]').forEach(b => b.addEventListener('click', () => { const box = m.querySelector(`[data-rn="${b.dataset.rnAdd}"]`); box.hidden = false; b.textContent = 'Edit note'; box.querySelector('textarea').focus(); }));
  m.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', async () => {
    const n = notes();
    if (b.dataset.act === 'changes' && !n.length) { toast('Add a note on the part you want changed first.'); const t = m.querySelector('[data-note="general"]'); if (t) t.focus(); return; }
    if (preview) return toast(preview.example ? EXAMPLE_MSG : `Preview only: when ${firstName(c.name) || 'your client'} taps this, ${b.dataset.act === 'approved' ? 'it’s approved' : 'the notes go to you'} and you get an email.`);
    const parts = n.filter(x => x.key !== 'general'), gen = n.find(x => x.key === 'general');
    const note = (parts.length ? 'Notes by section:\n' + parts.map(x => '• ' + x.label + ': ' + x.text).join('\n') : '') + (gen ? (parts.length ? '\n\nAnything else: ' : '') + gen.text : '');
    m.querySelectorAll('[data-act]').forEach(x => { x.disabled = true; });
    try {
      await DB.respond(r.id, b.dataset.act, note); pingNotify();
      try { localStorage.removeItem(reviewDraftKey(r)); } catch (e) {}
      closeModal(); toast(b.dataset.act === 'approved' ? (n.length ? 'Approved! Mak just got your notes by email.' : 'Approved! Mak just got an email.') : 'Sent! Mak just got your notes by email.'); reload();
    } catch (e) { m.querySelectorAll('[data-act]').forEach(x => { x.disabled = false; }); toast(errMsg(e)); }
  }));
}

/* =====================================================================
   ADMIN VIEW (Mak)
   ===================================================================== */
const FIELDS = {
  milestones: [['title', 'Step', 'text'], ['due_date', 'Date', 'date'], ['owner', 'Whose job', 'select', [['mak', 'Mak'], ['client', 'Client to-do']]], ['detail', 'Note for the client', 'text'], ['done', 'Done', 'check']],
  payments: [['label', 'Payment', 'text'], ['amount', 'Amount', 'number'], ['due_date', 'Due', 'date'], ['paid_on', 'Paid on', 'date'], ['method', 'Paid by', 'text']],
  meetings: [['title', 'Meeting', 'text'], ['starts_at', 'When', 'datetime-local'], ['location', 'Where or link', 'text'], ['notes', 'Notes', 'text']],
  vendors: [['category', 'Type', 'text'], ['name', 'Vendor', 'text'], ['contact', 'Contact', 'text'], ['phone', 'Phone', 'text'], ['email', 'Email', 'text'], ['arrival', 'Arrives', 'text']],
};
const BLANK = {
  milestones: () => ({ title: 'New step', due_date: todayISO(), owner: 'mak', detail: '', done: false, sort: 99 }),
  payments: () => ({ label: 'Payment', amount: 0, due_date: todayISO(), paid_on: null, method: '' }),
  meetings: () => ({ title: 'Meeting', starts_at: todayISO() + 'T12:00', location: '', notes: '' }),
  vendors: () => ({ category: '', name: 'New vendor', contact: '', phone: '', email: '', arrival: '' }),
};
const inviteStatus = c => !c.invite_requested_at ? 'Not emailed yet'
  : c.invited_at && c.invited_at >= c.invite_requested_at ? 'Welcome email sent ' + fmtDate(c.invited_at)
  : 'Welcome email is on its way (goes out within about 5 minutes)';
const CLIENT_FIELDS = [['status', 'Status', 'select', [['booked', 'Booked'], ['lead', 'Lead (not signed yet, can’t open the portal)']]], ['name', 'Client name', 'text'], ['partner', 'Partner or company contact', 'text'], ['email', 'Email (their login)', 'email'], ['partner_email', 'Partner’s email (their own login to this same portal, optional)', 'email'], ['phone', 'Phone', 'text'], ['event_type', 'Event type', 'text'], ['package', 'Package', 'select', PACKAGE_NAMES.map(p => [p, p])], ['event_date', 'Event date', 'date'], ['venue', 'Venue', 'text'], ['guests', 'Guests', 'number'], ['total_fee', 'Total fee', 'number'], ['agreement_signed_on', 'Agreement signed on (DocuSign fills this in)', 'date'], ['booked_on', 'Timeline start (becomes the booking date)', 'date']];
// Official booking = signed agreement + paid deposit. The database sets officially_booked_on and checks "You're booked!".
function bookingLine(c, payments) {
  if (c.officially_booked_on) return `<b style="color:var(--ink)">Officially booked ${esc(fmtDate(c.officially_booked_on, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}.</b> "You're booked!" is checked on their timeline with that date.`;
  const dep = [...(payments || [])].filter(p => Number(p.amount) > 0).sort((a, b) => (/deposit/i.test(b.label) ? 1 : 0) - (/deposit/i.test(a.label) ? 1 : 0) || String(a.due_date || '9').localeCompare(String(b.due_date || '9')))[0];
  const need = [c.agreement_signed_on ? '' : 'their signed agreement', dep && !dep.paid_on ? `the ${esc(dep.label)} payment (mark it paid on the Payments tab)` : ''].filter(Boolean);
  return `<b style="color:var(--ink)">Not officially booked yet.</b> Waiting on ${need.join(' and ') || 'the deposit'}. "You're booked!" checks itself, with the date, once both are in.`;
}

function inputHTML([key, label, type, opts], val, attr = 'data-k') {
  const v = val ?? '';
  if (type === 'check') return `<label class="c"><input type="checkbox" ${attr}="${key}" ${v ? 'checked' : ''}>${esc(label)}</label>`;
  if (type === 'select') return `<label class="f">${esc(label)}<select ${attr}="${key}">${opts.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(v) === ov ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select></label>`;
  const shown = type === 'datetime-local' && v ? String(v).slice(0, 16) : type === 'date' && v ? String(v).slice(0, 10) : v;
  return `<label class="f">${esc(label)}<input type="${type}" ${attr}="${key}" value="${esc(shown)}" ${type === 'number' ? 'step="any"' : ''}></label>`;
}
function readInputs(el, attr = 'data-k') {
  const out = {};
  el.querySelectorAll(`[${attr}]`).forEach(i => {
    const k = i.getAttribute(attr);
    out[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : (i.type === 'date' || i.type === 'datetime-local') ? (i.value || null) : i.value.trim();
  });
  return out;
}

async function startAdmin() {
  const root = $('#app'), head = $('#top');
  const state = { clients: [], cur: null, tab: 'overview', data: null, q: '', view: 'clients', hub: [], studioFor: '' };
  const drawHead = user => {
    head.innerHTML = `<div class="wrap wide">${brandHTML('Client portal · Admin')}<div class="who">${CFG.TOOLKIT_URL ? `<a class="btn ghost sm" href="${esc(CFG.TOOLKIT_URL)}">Toolkit</a>` : ''}<button class="btn ghost sm" id="studioBtn">Design studio</button><button class="btn ghost sm" id="hubBtn">Client resources</button><a class="btn ghost sm" href="./">Client view</a>${user ? '<button class="btn ghost sm" id="out">Sign out</button>' : ''}</div></div>`;
    const o = $('#out'); if (o) o.addEventListener('click', async () => { await DB.signOut(); go(); });
    const hb = $('#hubBtn'), sb2 = $('#studioBtn');
    const label = () => { hb.textContent = state.view === 'hub' ? 'Clients' : 'Client resources'; sb2.textContent = state.view === 'studio' ? 'Clients' : 'Design studio'; };
    if (hb) { hb.hidden = !user; hb.addEventListener('click', () => { state.view = state.view === 'hub' ? 'clients' : 'hub'; label(); draw(); }); }
    if (sb2) { sb2.hidden = !user; sb2.addEventListener('click', () => { state.view = state.view === 'studio' ? 'clients' : 'studio'; label(); draw(); }); }
    if (user && location.hash === '#studio') { state.view = 'studio'; label(); }
  };
  async function go() {
    const user = await DB.getUser();
    drawHead(user);
    if (!user) return authScreen(root, { title: 'Mak, sign in', sub: 'Client portal admin', admin: true, onIn: go });
    if (!(await DB.isAdmin())) { root.innerHTML = `<div class="auth"><div class="card"><h1>Not an admin account</h1><p class="muted" style="margin:0">This page is only for Mak. Clients sign in on the client portal.</p><a class="btn" href="./">Go to the client portal</a></div></div>`; return; }
    await loadClients();
  }
  async function loadClients(keepId) {
    try { state.clients = (await DB.list('clients')).sort(byDate('event_date')); }
    catch (e) { root.innerHTML = `<div class="wrap"><p class="empty" style="padding:40px 0">Could not load clients: ${esc(errMsg(e))}</p></div>`; return; }
    const id = keepId || (state.cur && state.cur.id) || (state.clients[0] && state.clients[0].id);
    state.cur = state.clients.find(c => c.id === id) || null;
    if (state.cur) await loadData(); else state.data = null;
    draw();
  }
  async function loadData() {
    const id = state.cur.id;
    const [milestones, reviews, comments, payments, meetings, vendors, files, notes] = await Promise.all(['milestones', 'reviews', 'comments', 'payments', 'meetings', 'vendors', 'files'].map(t => DB.list(t, id)).concat(DB.getNotes(id)));
    const links = await DB.list('client_links', id).catch(() => []);
    const [people, about] = await Promise.all([DB.list('client_people', id).catch(() => []), DB.getAbout(id).catch(() => null)]);
    state.data = { milestones, reviews, comments: comments.filter(cm => reviews.some(r => r.id === cm.review_id)), payments, meetings, vendors, files, notes, links, people, about };
  }
  // Rehearsal plan (Mak, Dec 16, 2026): once a wedding client's party is in, Mak gets a "ready to send" flag. She checks the
  // pairs and timeline and taps Send; it goes to their Review tab and they get an email. Never sent without her tap.
  function rehReady(c, d) {
    if (!isWedding(c) || !d || !d.people) return null;
    const party = d.people.filter(p => p.grp === 'party'), plan = [...(d.reviews || [])].filter(r => r.kind === 'rehearsal').sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0];
    if (!plan) {
      const sides = new Set(party.map(p => p.side === 'p2' ? 'p2' : 'p1'));
      if (!(sides.size > 1 || (party.length && (ans(d.about).done || {}).people))) return null;
      return { plan: null, title: 'Rehearsal plan ready to send', text: `${firstName(c.name)}’s wedding party is in (${party.length}). Check the pairs and the rehearsal timeline, then send it to their Review tab. They get an email to approve it or add notes.`, btn: 'Check and send' };
    }
    const paired = new Set(((plan.body || {}).pairs || []).flatMap(x => [x.a, x.b]).filter(Boolean)), ids = new Set(d.people.map(p => p.id));
    const added = party.filter(p => !paired.has(p.id)), gone = ((plan.body || {}).pairs || []).some(x => (x.a && !ids.has(x.a)) || (x.b && !ids.has(x.b)));
    return added.length || gone ? { plan, title: 'Wedding party changed since the rehearsal plan', text: `${added.length ? 'Not paired yet: ' + added.map(p => p.name).join(', ') + '. ' : ''}${gone ? 'Someone in the plan was removed. ' : ''}Tap Pair them up for me, check it, and share a new version.`, btn: 'Update the plan' } : null;
  }
  function clientFlags(c) {
    const late = c.id === (state.cur && state.cur.id) && state.data ? overdueSteps(state.data.milestones, state.data.payments).length : 0;
    return c.id === (state.cur && state.cur.id) && state.data ? [state.data.reviews.some(r => r.status === 'changes') && '<span class="pill red">Changes requested</span>', paymentAlerts(state.data.payments).some(x => x.d < 0) && '<span class="pill red">Payment past due</span>', late && `<span class="pill red">${late} to-do${late === 1 ? '' : 's'} past due</span>`, rehReady(c, state.data) && '<span class="pill amber">Rehearsal plan ready</span>'].filter(Boolean).join(' ') : '';
  }
  function draw() {
    if (state.view === 'hub') return drawHub();
    if (state.view === 'studio') return drawStudio();
    const ql = state.q.toLowerCase();
    const list = state.clients.filter(c => !ql || [c.name, c.partner, c.email, c.venue].some(v => String(v || '').toLowerCase().includes(ql)));
    root.innerHTML = `<div class="wrap wide">
      ${DB.mode === 'demo' ? `<div class="demo-banner" style="margin-top:16px">Sample mode: changes save only in this browser. Connect Supabase to make it real. <button class="link" id="resetDemo">Reset sample data</button></div>` : ''}
      <div class="admin">
        <aside class="panel"><header><h2>Clients</h2><span class="actions" style="gap:6px"><button class="btn sm" id="impc">Import</button><button class="btn primary sm" id="newc">New client</button></span></header>
          <input type="text" id="cq" placeholder="Search clients" value="${esc(state.q)}" style="margin-bottom:10px">
          <div class="clist">${list.map(c => `<button class="crow" data-c="${esc(c.id)}" aria-current="${state.cur && c.id === state.cur.id}"><b>${esc(c.name)}${c.partner ? ' & ' + esc(firstName(c.partner)) : ''}${c.status === 'lead' ? ' <span class="pill amber">Lead</span>' : ''}</b><span>${c.event_date ? esc(fmtDate(c.event_date)) + ' · ' : ''}${esc(c.package || '')}</span></button>`).join('') || '<p class="empty">No clients yet. Add your first one.</p>'}</div>
        </aside>
        <main id="detail">${state.cur ? detailHTML() : '<section class="panel"><p class="empty">Choose a client, or add a new one when someone books.</p></section>'}</main>
      </div></div>`;
    $('#newc').addEventListener('click', newClient);
    $('#impc').addEventListener('click', importClient);
    $('#cq').addEventListener('input', e => { state.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = $('#cq'); i.focus(); i.setSelectionRange(pos, pos); });
    root.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', async () => { state.cur = state.clients.find(c => c.id === b.dataset.c); state.tab = 'overview'; await loadData(); draw(); }));
    const rd = $('#resetDemo'); if (rd) rd.addEventListener('click', () => { Demo.resetSample(); state.cur = null; loadClients(); });
    if (state.cur) wireDetail();
  }
  // Design studio: Mak's AI designs for venues (no client) and for any client.
  async function drawStudio() {
    let all = [];
    try { all = await DB.list('designs'); }
    catch (e) { root.innerHTML = `<div class="wrap wide"><section class="panel" style="margin-top:16px"><p class="empty">The design studio isn't set up yet (${esc(errMsg(e))}).</p></section></div>`; return; }
    const pick = state.studioFor ?? '';
    const forClient = pick ? state.clients.find(c => c.id === pick) : null;
    const list = all.filter(x => (x.client_id || '') === pick);
    root.innerHTML = `<div class="wrap wide"><section class="panel glow" style="margin-top:16px"><header><div><div class="eyebrow">AI, powered by Google Gemini</div><h2 style="font-size:clamp(24px,4vw,34px)">Design studio</h2><div class="dim" style="margin-top:4px">Only you can use this. Snap any space (a venue, a home, an office, a backyard), pick the styles and see a photo-realistic redesign. Send the ones you love to a client's portal for approval.</div></div></header>
      <div class="actions" style="margin:12px 0"><label class="f" style="min-width:240px">Designing for<select id="stFor"><option value="">My own projects (not a client)</option>${state.clients.map(c => `<option value="${esc(c.id)}" ${c.id === pick ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><button class="btn primary" id="stNew">${ICONS.spark} New design</button><label class="btn" for="stUp" style="cursor:pointer">Upload a mockup</label><input type="file" id="stUp" accept="image/*" hidden></div>
      <p class="dim" style="margin:0 0 12px;font-size:14px">Made a mockup on your free Design Board? Upload the saved picture here, open it and send it for approval.</p>
      ${list.length ? `<div class="idea-grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">${list.map(x => `<button class="idea" data-dz="${esc(x.id)}" aria-label="Open design"><img alt="" data-path="${esc(x.result_path)}">${x.shared ? '<span class="idea-tag">Sent for approval</span>' : ''}</button>`).join('')}</div>` : '<p class="empty">No designs here yet. Tap New design and snap a photo of any space.</p>'}
      </section></div>`;
    root.querySelectorAll('img[data-path]').forEach(async img => { try { img.src = await DB.pathUrl(img.dataset.path); } catch (e) {} });
    $('#stFor').addEventListener('change', e => { state.studioFor = e.target.value; drawStudio(); });
    $('#stNew').addEventListener('click', async () => {
      let insp = [];
      if (forClient) { try { insp = (await DB.list('files', forClient.id)).filter(f => f.tag === 'inspiration'); } catch (e) {} }
      openStudio({ clientId: forClient ? forClient.id : null, client: forClient, inspiration: insp, byAdmin: true, onSaved: drawStudio });
    });
    // Mockups from the toolkit Design Board come in as finished pictures (no AI call).
    $('#stUp').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      toast('Uploading your mockup…');
      try {
        const path = await DB.putImage(forClient ? forClient.id : 'studio', await shrinkPhoto(f));
        const title = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/\s*mockup$/i, '').trim() || 'Mockup';
        const dz = await DB.insert('designs', { client_id: forClient ? forClient.id : null, title, room_path: path, result_path: path, brief: { source: 'design-board' }, created_by: 'mak', shared: false });
        await drawStudio(); showDesign(dz, { byAdmin: true, onChange: drawStudio });
      } catch (err) { toast(errMsg(err)); }
    });
    root.querySelectorAll('[data-dz]').forEach(b => b.addEventListener('click', () => showDesign(list.find(x => x.id === b.dataset.dz), { byAdmin: true, onChange: drawStudio })));
  }
  // Planning Hub: one list Mak keeps for every client. Clients see the items for their event type.
  const HUB_SECTIONS = [['vendor', 'Your preferred vendors', 'Shows first. Add the vendors you refer (and earn your 10% on).'], ['tool', 'Helpful websites', 'Websites and tools grouped by category.'], ['tip', 'Tips by months out', 'Each client sees the tip for where they are in planning. "Months out" = when it starts showing.']];
  const HUB_FIELDS = s => [['title', s === 'tip' ? 'Tip headline' : 'Name', 'text'], ...(s === 'tip' ? [['months_out', 'Months out', 'number']] : [['category', 'Category', 'text'], ['url', 'Link (https://)', 'url']]), ['note', s === 'tip' ? 'Tip' : 'Short note for clients', 'text'], ['audience', 'Who sees it', 'select', [['all', 'Everyone'], ['wedding', 'Weddings'], ['event', 'Other events']]], ['sort', 'Order', 'number'], ['active', 'Showing', 'check']];
  async function drawHub() {
    try { state.hub = await DB.list('hub_items'); }
    catch (e) { root.innerHTML = `<div class="wrap wide"><section class="panel" style="margin-top:16px"><p class="empty">Client resources aren't set up in the database yet (${esc(errMsg(e))}).</p></section></div>`; return; }
    root.innerHTML = `<div class="wrap wide"><section class="panel glow" style="margin-top:16px"><header><div><div class="eyebrow">Every client</div><h2 style="font-size:clamp(24px,4vw,34px)">Client resources</h2><div class="dim" style="margin-top:4px">What shows on the Resources tab in your clients' portals.</div></div></header>
      ${HUB_SECTIONS.map(([s, label, help]) => { const rows = state.hub.filter(i => i.section === s).sort((a, b) => (a.sort || 0) - (b.sort || 0)); return `<h3 style="margin:22px 0 4px">${esc(label)} <span class="dim" style="font-size:14px;font-weight:500">${rows.length}</span></h3><p class="dim" style="margin:0 0 10px;font-size:14px">${esc(help)}</p>
        <div class="erows">${rows.map(r => `<div class="erow" data-hrow="${esc(r.id)}">${HUB_FIELDS(s).map(f => inputHTML(f, r[f[0]], 'data-f')).join('')}<div class="actions"><button class="btn sm primary" data-hsave>Save</button><button class="btn sm danger" data-hdel>Delete</button></div></div>`).join('') || '<p class="empty">Nothing here yet.</p>'}</div>
        <div class="actions" style="margin-top:10px"><button class="btn" data-hadd="${s}">Add ${s === 'vendor' ? 'a vendor' : s === 'tool' ? 'a website' : 'a tip'}</button></div>`; }).join('')}
      </section></div>`;
    root.querySelectorAll('[data-hrow]').forEach(row => {
      row.querySelector('[data-hsave]').addEventListener('click', async () => {
        const patch = readInputs(row, 'data-f');
        if (patch.url && !/^https?:\/\//i.test(patch.url)) return toast('Links start with https://');
        try { await DB.update('hub_items', row.dataset.hrow, patch); toast('Saved'); drawHub(); } catch (e) { toast(errMsg(e)); }
      });
      const del = row.querySelector('[data-hdel]');
      del.addEventListener('click', async () => {
        if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Delete'; } }, 3000); return; }
        try { await DB.remove('hub_items', row.dataset.hrow); drawHub(); } catch (e) { toast(errMsg(e)); }
      });
    });
    root.querySelectorAll('[data-hadd]').forEach(b => b.addEventListener('click', async () => {
      const s = b.dataset.hadd, max = Math.max(0, ...state.hub.filter(i => i.section === s).map(i => i.sort || 0));
      try { await DB.insert('hub_items', { section: s, audience: s === 'vendor' ? 'all' : 'wedding', category: s === 'vendor' ? 'Florist' : s === 'tool' ? 'Planning' : null, title: s === 'vendor' ? 'New vendor' : s === 'tool' ? 'New website' : 'New tip', url: '', note: '', months_out: s === 'tip' ? 3 : null, sort: max + 1, active: true }); drawHub(); }
      catch (e) { toast(errMsg(e)); }
    }));
  }
  const TABS = [['overview', 'Overview'], ['about', 'About & family'], ['timeline', 'Timeline'], ['reviews', 'For review'], ['payments', 'Payments'], ['meetings', 'Meetings'], ['vendors', 'Vendors'], ['files', 'Files']];
  function detailHTML() {
    const c = state.cur, d = state.data;
    const portalURL = new URL('./', location.href).href;
    const tabBody = {
      overview: () => `<div class="form-grid" id="cform">${CLIENT_FIELDS.map(f => inputHTML(f, c[f[0]])).join('')}</div>
        <label class="f" style="margin-top:12px">Private notes (only you ever see these)<textarea id="pnotes" placeholder="Family dynamics, must-haves, anything to remember">${esc(d.notes || '')}</textarea></label>
        <div class="actions" style="margin-top:14px"><button class="btn primary" id="saveC">Save details</button><button class="btn" id="sendInvite">${c.invite_requested_at ? 'Email the welcome again' : 'Email their welcome + portal link'}</button><button class="btn" id="invite">Copy invite to text</button><button class="btn danger" id="delC">Delete client</button></div>
        <p class="dim" style="margin:10px 0 0;font-size:13px">${bookingLine(c, d.payments)}</p>
        <p class="dim" style="margin:6px 0 0;font-size:13px">Portal welcome email: ${esc(inviteStatus(c))}</p>
        <div class="copybox" style="margin-top:14px" id="inviteText">Hi ${esc(firstName(c.name))}! Your MAK(e) It Happen client portal is ready. This is where you'll see your timeline, review your run of show, and keep track of payments.\n\nCreate your account here with ${esc(c.email)}:\n${esc(portalURL)}?signup</div>`,
      timeline: () => `${rosDraftAdminHTML(c, d)}${adminTimelinesHTML(c, d)}<div class="section-title" style="margin-top:0">Venue times</div>${venueTimesRows(c, d.about, d.milestones, true)}${isWedding(c) && c.event_date ? `<p class="dim" style="margin:8px 0 0;font-size:13px">Sunset on the wedding day: ${esc(sunsetTime(c.event_date, 32.78, venueLng(c)))} (Dallas–Fort Worth). It shows on their timelines too.</p>` : ''}
        <div class="section-title">Spaces</div>${spacesRows(c, d.about, true)}
        <div class="actions" style="margin:14px 0 12px"><button class="btn primary" id="makCal">${ICONS.call.replace('<svg', '<svg width="20" height="20"')} Add to my calendar</button><button class="btn" id="addMissing">Add new template steps</button></div>
        <p class="dim" style="margin:0 0 14px;font-size:13px">Add to my calendar: their to-dos (so you can check they’re done), payments due to you, meetings and your own wedding-week checklist (license, rings, coordinator kit), each with a reminder. Add new template steps: adds any steps from the package template they don’t have yet, without touching the rest.</p>`
        + crudHTML('milestones', [...d.milestones].sort(byDate('due_date')), r => `<button class="btn sm" data-hide-step="${esc(r.id)}">Hide from ${esc(firstName(c.name) || 'them')}</button>`) + savedStepsHTML(c, d) + `<div class="actions" style="margin-top:12px"><button class="btn" id="rebuild">Rebuild from package template</button></div>`,
      reviews: () => `<div class="actions" style="margin-bottom:12px"><button class="btn primary" id="newR">Share something for review</button>${isWedding(c) ? '<button class="btn" id="newReh">Plan the rehearsal</button>' : ''}</div>
        ${(() => { const plan = [...d.reviews].filter(r => r.kind === 'rehearsal').sort((a, b) => (Number(b.version) || 0) - (Number(a.version) || 0))[0];
          if (!plan || !(plan.body || {}).pairs) return '';
          const paired = new Set(plan.body.pairs.flatMap(x => [x.a, x.b]).filter(Boolean)), ids = new Set((d.people || []).map(p => p.id));
          const added = (d.people || []).filter(p => p.grp === 'party' && !paired.has(p.id)), gone = plan.body.pairs.flatMap(x => [[x.a, x.an], [x.b, x.bn]]).filter(([id]) => id && !ids.has(id)).map(([, n]) => n).filter(Boolean);
          return added.length || gone.length ? `<div class="tip-card" style="margin-bottom:12px"><b>Their wedding party changed since “${esc(plan.title)}”</b><span class="dim">${added.length ? 'Not paired yet: ' + esc(added.map(p => p.name).join(', ')) + '. ' : ''}${gone.length ? 'Removed from their party: ' + esc(gone.join(', ')) + '. ' : ''}Open the plan, tap Edit and share a new version, then Pair them up for me.</span></div>` : ''; })()}
        <div class="items">${[...d.reviews].sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''))).map(r => `<button class="item" data-r="${esc(r.id)}"><span class="t"><b>${esc(r.title)}</b><span>${reviewKindLabel(r)} · v${esc(r.version || 1)} · ${d.comments.filter(x => x.review_id === r.id).length} message(s)</span></span>${statusPill(r.status, true)}</button>`).join('') || '<p class="empty">Nothing shared yet.</p>'}</div>`,
      // Everything they've shared about themselves, their family and their wedding party. Mak can fill in or fix anything.
      about: () => `${aboutPageHTML(c, d.about, true, d.files, d.milestones)}
        ${isWedding(c) ? `<h3 style="margin:30px 0 0;font-size:22px">Family & VIPs</h3>${peopleHTML(c, d.people, d.about, 'family', true, true)}
          <h3 style="margin:30px 0 0;font-size:22px">Wedding party</h3>${peopleHTML(c, d.people, d.about, 'party', true)}`
        : `<h3 style="margin:30px 0 0;font-size:22px">VIPs</h3>${peopleHTML(c, d.people, d.about, 'vip', true)}`}`,
      payments: () => crudHTML('payments', [...d.payments].sort(byDate('due_date'))),
      meetings: () => `${isWedding(c) ? (() => { const wl = wEvents(d.about), wn = wToConfirm(d.about).length, site = (ans(d.about).vision || {}).website;
          return `<div class="panel-sub wev-admin"><div><b>Wedding website events</b><span class="dim">${wl.length ? `${wl.length} on their calendar${wn ? ` · ${wn} waiting for them to confirm` : ' · all confirmed'}` : 'None yet.'}${site ? ` · <a href="${esc(/^https?:\/\//i.test(site) ? site : 'https://' + site)}" target="_blank" rel="noopener">their website</a>` : ' · no website link yet'}</span>
            ${wl.length ? `<ul>${wl.sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => `<li>${esc(fmtDate(x.date, { weekday: 'short', month: 'short', day: 'numeric' }))} · <b>${esc(x.title)}</b>${wSub(x) ? ' · ' + esc(wSub(x)) : ''} <span class="pill ${x.ok ? 'ok' : 'amber'}">${x.ok ? 'Confirmed' : 'To confirm'}</span></li>`).join('')}</ul>` : ''}</div>
            <button class="btn" id="wevEdit">${wl.length ? 'Edit wedding events' : 'Add events from their wedding website'}</button></div>`; })() : ''}
        ${crudHTML('meetings', [...d.meetings].sort(byDate('starts_at')))}`,
      vendors: () => {
        const vs = d.vendors, cur = vs.find(v => v.id === state.vend) || vs[0], vc = vs.filter(v => !vendorNoConfirm(v));
        const byReach = [...vc].sort((a, b) => (vendorReached(a) - vendorReached(b)) || String(vendorReach(a, c, d.milestones) || '9999').localeCompare(String(vendorReach(b, c, d.milestones) || '9999')));
        return `${vs.length ? `<div class="section-title" style="margin-top:0">Vendor reach-outs · ${vc.filter(vendorReached).length} of ${vc.length} done</div>
          <div class="list vreach-list" style="margin-bottom:16px">${byReach.map(v => { const w = vendorReach(v, c, d.milestones), dn = vendorReached(v);
            return `<button class="row" data-vt="${esc(v.id)}"><span class="check ${dn ? 'done' : ''}"></span><span class="grow"><b>${esc(v.name || 'Vendor')}</b><span class="sub">${[v.category, v.contact, v.phone].filter(Boolean).map(esc).join(' · ')}</span></span>${dn ? `<span class="pill ok">✓ ${esc(shortDay(v.details.reached))}</span>` : w ? `<span class="pill ${daysUntil(w) < 0 ? 'red' : 'amber'}">${esc(shortDay(w))}</span>` : ''}${vendorNeedsInsurance(v) ? ` <span class="pill ${vendorInsured(v) ? 'ok' : 'dim'}">${vendorInsured(v) ? '✓ Insurance' : 'Insurance'}</span>` : ''}</button>`; }).join('')}</div>` : ''}
          <div class="actions" style="margin-bottom:12px;flex-wrap:wrap">${vs.map(v => `<button class="btn sm ${cur && v.id === cur.id ? 'primary' : ''}" data-vt="${esc(v.id)}">${esc(v.name || 'Vendor')}${vendorReached(v) ? ' ✓' : ''}${v.added_by === 'client' ? ' · from client' : ''}</button>`).join('')}<button class="btn sm" id="vAdd">+ Add vendor</button></div>
          ${cur ? `<div class="vform" id="vForm"><div class="dim" style="font-size:14px;margin-bottom:8px">${esc(vendorStatus(cur, vendorFiles(cur, d.files).length))} · your client can see and edit this vendor</div>${vendorFormHTML(cur, vendorFilesHTML(cur, d.files, 'mak'), vendorReachHTML(cur, c, d.milestones, true))}<div class="actions" style="margin-top:12px"><button class="btn sm primary" id="vSave">Save</button><button class="btn sm danger" id="vDel">Delete</button></div></div>` : '<p class="empty">No vendors yet. Add one, or your client can add them from her portal.</p>'}`;
      },
      files: () => `<div class="actions" style="margin-bottom:12px;flex-wrap:wrap"><label class="btn primary" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="18" height="18"')} Add to Agreement<input type="file" class="afile" data-ftag="agreement" multiple hidden accept="application/pdf,image/*,.doc,.docx"></label><label class="btn primary" style="cursor:pointer">${ICONS.upload.replace('<svg', '<svg width="18" height="18"')} Add to Invoice<input type="file" class="afile" data-ftag="invoice" multiple hidden accept="application/pdf,image/*,.doc,.docx"></label><label class="btn" style="cursor:pointer">Upload other files<input type="file" id="afile" class="afile" multiple hidden></label></div>
        <p class="dim" style="margin:0 0 14px;font-size:13px">Agreement: the signed agreement once they sign. Invoice: the invoice, and the receipt once they pay. Each vendor with uploaded files (their contract and documents) gets its own folder named for the vendor. Your client sees all the folders on their Files tab, and everything else under Shared files.</p>
        ${FOLDERS.map(([k, label, has, , emptyA]) => { const fs = d.files.filter(has).sort(byDate('created_at')).reverse();
          return `<h3 class="fold-h" data-afolder="${k}">${ICONS.files.replace('<svg', '<svg width="18" height="18"')} ${label} <span class="dim">· ${fs.length}</span></h3><ul class="mini">${fs.map(f => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="min-width:0"><b style="overflow-wrap:anywhere">${esc(f.name)}</b><span>${fileKind(f)}${f.uploaded_by === 'client' ? 'From client' : 'From you'} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}${f.size ? ' · ' + esc(fmtSize(f.size)) : ''}</span></span><span class="actions"><button class="btn sm" data-fo="${esc(f.id)}">Open</button><button class="btn sm" data-fr="${esc(f.id)}">Rename</button><button class="btn sm danger" data-fd="${esc(f.id)}">Delete</button></span></li>`).join('') || `<p class="empty">${emptyA}</p>`}</ul>`; }).join('')}
        ${vendorFolders(d).map(({ v, fs }) => `<h3 class="fold-h" data-afolder="v-${esc(v.id)}">${ICONS.files.replace('<svg', '<svg width="18" height="18"')} ${esc(v.name || 'Vendor')} <span class="dim">· ${fs.length}</span></h3><ul class="mini">${fs.map(f => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="min-width:0"><b style="overflow-wrap:anywhere">${esc(f.name)}</b><span>${fileKind(f)}${f.uploaded_by === 'client' ? 'From client' : 'From you'} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}${f.size ? ' · ' + esc(fmtSize(f.size)) : ''}</span></span><span class="actions"><button class="btn sm" data-fo="${esc(f.id)}">Open</button><button class="btn sm" data-fr="${esc(f.id)}">Rename</button><button class="btn sm danger" data-fd="${esc(f.id)}">Delete</button></span></li>`).join('')}</ul>`).join('')}
        <h3 class="fold-h">Everything else</h3>
        <ul class="mini">${[...d.files].filter(f => !inFolder(f) && !inVendorFolder(f, d.vendors)).sort(byDate('created_at')).reverse().map(f => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="min-width:0"><b style="overflow-wrap:anywhere">${esc(f.name)}</b><span>${f.tag === 'inspiration' ? 'Inspiration photo · ' : ''}${(x => x ? 'In their folder “' + esc(x.name) + '” · ' : '')(folderOf(f, d))}${fileKind(f)}${(v => v ? 'Contract · ' + esc(v.name || 'Vendor') + ' · ' : '')(d.vendors.find(v => f.tag === vendorTag(v)))}${f.uploaded_by === 'client' ? 'From client' : 'From you'} · ${esc(fmtDate(f.created_at, { month: 'short', day: 'numeric' }))}${f.size ? ' · ' + esc(fmtSize(f.size)) : ''}</span></span><span class="actions"><button class="btn sm" data-fo="${esc(f.id)}">Open</button><button class="btn sm" data-fr="${esc(f.id)}">Rename</button><button class="btn sm danger" data-fd="${esc(f.id)}">Delete</button></span></li>`).join('') || '<p class="empty">No files yet.</p>'}</ul>
        <h3 style="margin:22px 0 8px">Their saved links</h3>
        <ul class="mini">${(d.links || []).map(l => `<li><b style="overflow-wrap:anywhere">${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title)}</a>` : esc(l.title)}</b><span>${esc(l.note || '')}${l.note ? ' · ' : ''}${esc(fmtDate(l.created_at, { month: 'short', day: 'numeric' }))}</span></li>`).join('') || '<p class="empty">They haven\'t saved any links yet. They add them on the Resources tab.</p>'}</ul>`,
    };
    return `<section class="panel glow"><header><div style="display:flex;gap:14px;align-items:center;min-width:0">${d.about && d.about.photo ? avatarHTML(d.about.photo, '', 'lg', 'data-tab="about" role="button" style="cursor:pointer"') : ''}<div><div class="eyebrow">${esc(c.package || '')}</div><h2 style="font-size:clamp(24px,4vw,34px)">${esc(c.name)}${c.partner ? ' & ' + esc(c.partner) : ''}</h2>
      <div class="dim" style="margin-top:4px">${c.event_date ? esc(fmtDate(c.event_date, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })) + ' · ' + (daysUntil(c.event_date) >= 0 ? daysUntil(c.event_date) + ' days out' : 'past') : 'No date yet'} ${clientFlags(c)}</div></div></div></header>
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${state.tab === k}">${l}</button>`).join('')}</div>
      ${(() => { const rr = rehReady(c, d); return rr ? `<div class="tip-card" style="margin:0 0 14px"><b>${esc(rr.title)}</b><span class="dim">${esc(rr.text)}</span><div class="actions" style="margin-top:8px"><button class="btn primary sm" id="rehReadyGo">${esc(rr.btn)}</button></div></div>` : ''; })()}
      <div id="tabBody">${tabBody[state.tab]()}</div></section>`;
  }
  function crudHTML(table, rows, extra) {
    return `<div class="erows">${rows.map(r => `<div class="erow" data-row="${esc(r.id)}">${FIELDS[table].map(f => inputHTML(f, r[f[0]], 'data-f')).join('')}<div class="actions"><button class="btn sm primary" data-save>Save</button><button class="btn sm danger" data-del>Delete</button>${extra ? extra(r) : ''}</div></div>`).join('') || '<p class="empty">Nothing here yet.</p>'}</div>
      <div class="actions" style="margin-top:12px"><button class="btn" data-add="${table}">Add</button></div>`;
  }
  function wireDetail() {
    const c = state.cur, d = state.data, tb = $('#tabBody');
    root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (d.flush) d.flush(); state.tab = b.dataset.tab; draw();
      const el = b.dataset.anchor && document.getElementById(b.dataset.anchor); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }));
    const table = { timeline: 'milestones', payments: 'payments', meetings: 'meetings' }[state.tab];
    if (state.tab === 'vendors') {
      tb.querySelectorAll('[data-vt]').forEach(b => b.addEventListener('click', () => { state.vend = b.dataset.vt; draw(); }));
      $('#vAdd').addEventListener('click', async () => { try { const v = await DB.insert('vendors', Object.assign({ client_id: c.id }, BLANK.vendors())); state.vend = v.id; await loadData(); draw(); } catch (e) { toast(errMsg(e)); } });
      const f = $('#vForm');
      if (f) {
        const cur = d.vendors.find(v => v.id === state.vend) || d.vendors[0];
        const rb = f.querySelector('#vReach');
        const readReach = () => { if (!rb || !rb.querySelector('[data-r="reach"]')) return {}; const w = rb.querySelector('[data-r="reach"]').value; return { reach: w && w !== vendorReachDefault(c, d.milestones, cur) ? w : '', reachNote: rb.querySelector('[data-r="reachNote"]').value.trim() }; };
        const insCb = rb && rb.querySelector('[data-r="insured"]');
        if (insCb) insCb.addEventListener('change', async e => {
          const on = e.target.checked, details = Object.assign({}, cur.details, readReach(), { insured: on ? todayISO() : '' });
          try { await DB.update('vendors', cur.id, { details }); toast(on ? `Insurance checked off for ${String(cur.name || 'this vendor').replace(/\.+$/, '')}.` : 'Unchecked.'); await loadData(); draw(); }
          catch (err) { e.target.checked = !on; toast(errMsg(err)); }
        });
        const ncCb = rb && rb.querySelector('[data-r="noConfirm"]');
        if (ncCb) ncCb.addEventListener('change', async e => {
          const on = e.target.checked, details = Object.assign({}, cur.details, readReach(), { noConfirm: on });
          try { await DB.update('vendors', cur.id, { details }); toast(on ? `No confirm date or insurance check for ${String(cur.name || 'this vendor').replace(/\.+$/, '')}.` : 'Back on your reach-out list.'); await loadData(); draw(); }
          catch (err) { e.target.checked = !on; toast(errMsg(err)); }
        });
        if (rb && rb.querySelector('[data-r="reached"]')) rb.querySelector('[data-r="reached"]').addEventListener('change', async e => {
          const on = e.target.checked, details = Object.assign({}, cur.details, readReach(), { reached: on ? todayISO() : '' });
          try { await DB.update('vendors', cur.id, { details }); toast(on ? `Done! ${firstName(c.name) || 'Your client'} can see you reached out to ${String(cur.name || 'this vendor').replace(/\.+$/, '')}.` : 'Unchecked. It shows as not done yet.'); await loadData(); draw(); }
          catch (err) { e.target.checked = !on; toast(errMsg(err)); }
        });
        $('#vSave').addEventListener('click', async () => {
          const row = readInputs(f, 'data-f');
          if ('details' in cur) row.details = Object.assign({}, cur.details, readInputs(f, 'data-d'), readReach());
          try { await DB.update('vendors', cur.id, row); toast('details' in cur ? 'Saved' : 'Saved the contact. ' + DB_UPDATE_MSG); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
        });
        f.querySelectorAll('[data-vfo]').forEach(b => b.addEventListener('click', () => openFile(d.files.find(x => x.id === b.dataset.vfo))));
        f.querySelector('[data-vup]').addEventListener('change', async e => {
          const list = [...e.target.files]; e.target.value = '';
          for (const file of list) { toast('Uploading ' + file.name + '…'); try { await DB.upload(c.id, file, 'mak', vendorTag(cur)); } catch (err) { toast(errMsg(err)); } }
          toast('Uploaded'); await loadData(); draw();
        });
        const del = $('#vDel');
        del.addEventListener('click', async () => {
          if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Delete'; } }, 3000); return; }
          try { await DB.remove('vendors', cur.id); state.vend = ''; await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
        });
      }
    }
    if (table) {
      tb.querySelectorAll('[data-row]').forEach(row => {
        row.querySelector('[data-save]').addEventListener('click', async () => { try { await DB.update(table, row.dataset.row, readInputs(row, 'data-f')); toast('Saved'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); } });
        const del = row.querySelector('[data-del]');
        del.addEventListener('click', async () => {
          if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Delete'; } }, 3000); return; }
          try { await DB.remove(table, row.dataset.row); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
        });
      });
      tb.querySelector('[data-add]').addEventListener('click', async () => { try { await DB.insert(table, Object.assign({ client_id: c.id }, BLANK[table]())); await loadData(); draw(); } catch (e) { toast(errMsg(e)); } });
    }
    if ($('#rehReadyGo')) $('#rehReadyGo').addEventListener('click', () => { const rr = rehReady(c, d); if (rr) editRehearsal(rr.plan); });
    if (state.tab === 'overview') {
      $('#saveC').addEventListener('click', async () => { const patch = readInputs($('#cform')); if (!patch.name || !patch.email) return toast('Name and email are required.'); patch.email = patch.email.trim().toLowerCase(); patch.partner_email = String(patch.partner_email || '').trim().toLowerCase() || null; if (patch.partner_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.partner_email)) return toast('Check the partner’s email.'); if (patch.partner_email === patch.email) return toast('The partner needs a different email from the client’s.'); if (!('partner_email' in c)) delete patch.partner_email; if (!('status' in c)) delete patch.status; try { await DB.update('clients', c.id, patch); await DB.saveNotes(c.id, $('#pnotes').value.trim()); toast('Saved'); await loadClients(c.id); } catch (e) { toast(errMsg(e)); } });
      $('#invite').addEventListener('click', () => copyText($('#inviteText').textContent, 'Invite copied. Paste it into a text or email.'));
      $('#sendInvite').addEventListener('click', () => welcomeEditor(c));
      const del = $('#delC');
      del.addEventListener('click', async () => {
        if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete everything for this client'; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = 'Delete client'; } }, 4000); return; }
        try { for (const f of d.files) await DB.removeFile(f); await DB.remove('clients', c.id); state.cur = null; toast('Client deleted'); await loadClients(); } catch (e) { toast(errMsg(e)); }
      });
    }
    if (state.tab === 'timeline') {
      tb.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => adminReview(d.reviews.find(r => r.id === b.dataset.r))));
      tb.querySelectorAll('[data-add-ros]').forEach(b => b.addEventListener('click', () => editReview(null, { kind: 'run-of-show', title: 'Wedding day timeline' })));
      tb.querySelectorAll('[data-add-sch]').forEach(b => b.addEventListener('click', () => { const ns = coupleNames(c), w = b.dataset.addSch, n = (w === 'p1' ? ns[0] : ns[1]) || ''; editReview(null, { kind: 'schedule', who: w, name: n, title: (n ? n + '’s' : 'Personal') + ' wedding day schedule' }); }));
      const rds = $('#rosDraftSend');
      if (rds) rds.addEventListener('click', async () => {
        if (!rds.dataset.sure) { rds.dataset.sure = '1'; rds.textContent = 'Tap again to send it to ' + (firstName(c.name) || 'them'); return; }
        const a = JSON.parse(JSON.stringify(ans(d.about))), rd = a.rosDraft; if (!rd || !Array.isArray(rd.rows)) return;
        rds.disabled = true;
        try {
          await DB.insert('reviews', { client_id: c.id, version: 1, title: rd.title || 'Wedding day timeline', kind: 'run-of-show', status: 'pending', link: '', body: { text: rd.text || '', rows: rd.rows }, updated_at: new Date().toISOString() });
          delete a.rosDraft;
          await DB.saveAbout({ client_id: c.id, answers: a, updated_by: 'mak', updated_at: new Date().toISOString() });
          pingNotify(); toast('Sent! It’s on their Review tab now, and they’ll get an email to approve it.'); await loadData(); draw();
        } catch (e) { rds.disabled = false; toast(errMsg(e)); }
      });
      const rdd = $('#rosDraftDel');
      if (rdd) rdd.addEventListener('click', async () => {
        if (!rdd.dataset.sure) { rdd.dataset.sure = '1'; rdd.textContent = 'Tap again to remove it'; return; }
        const a = JSON.parse(JSON.stringify(ans(d.about))); delete a.rosDraft;
        try { await DB.saveAbout({ client_id: c.id, answers: a, updated_by: 'mak', updated_at: new Date().toISOString() }); toast('Draft removed from their Timeline tab.'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      });
      const rde = $('#rosDraftEdit');
      if (rde) rde.addEventListener('click', () => {
        const rd0 = ans(d.about).rosDraft || {};
        let rows = Array.isArray(rd0.rows) && rd0.rows.length ? rd0.rows.map(x => ({ time: x.time || '', title: x.title || '', notes: x.notes || '' })) : [{ time: '', title: '', notes: '' }];
        const m = modal(`<header><div><div class="eyebrow">Their Timeline tab only · no email</div><h2>${esc(firstName(c.name) || 'Their')}’s timeline draft</h2></div><button class="btn ghost sm" data-close>Close</button></header>
          <label class="f">Title<input type="text" id="rdt" value="${esc(rd0.title || (isWedding(c) ? 'Wedding day timeline' : 'Event day timeline'))}"></label>
          <div id="rdBox"></div><div class="actions" style="margin:8px 0 14px"><button class="btn sm" id="rdAdd">+ Add a line</button></div>
          <p class="dim" style="font-size:13px;margin:0 0 12px">Lines sort themselves by time when you save.</p>
          <div class="actions"><button class="btn primary" id="rdSave">Save draft</button></div>`);
        const box = m.querySelector('#rdBox');
        const drawRows = () => {
          box.innerHTML = `<div class="ros-edit"><div class="dim" style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">Time · What's happening · Notes</div>${rows.map((x, i) => `<div class="r" data-i="${i}"><input type="text" data-rf="time" value="${esc(x.time)}" placeholder="4:30 PM"><input type="text" data-rf="title" value="${esc(x.title)}" placeholder="What’s happening"><input type="text" data-rf="notes" value="${esc(x.notes)}" placeholder="Notes"><button class="btn sm danger" data-rx="${i}" aria-label="Remove">✕</button></div>`).join('')}</div>`;
          box.querySelectorAll('[data-rf]').forEach(inp => inp.addEventListener('input', () => { rows[+inp.closest('[data-i]').dataset.i][inp.dataset.rf] = inp.value; }));
          box.querySelectorAll('[data-rx]').forEach(btn => btn.addEventListener('click', () => { rows.splice(+btn.dataset.rx, 1); if (!rows.length) rows.push({ time: '', title: '', notes: '' }); drawRows(); }));
        };
        drawRows();
        m.querySelector('#rdAdd').addEventListener('click', () => { rows.push({ time: '', title: '', notes: '' }); drawRows(); const ins = box.querySelectorAll('[data-rf="time"]'); ins[ins.length - 1].focus(); });
        m.querySelector('#rdSave').addEventListener('click', async () => {
          let keep = rows.map(x => ({ time: x.time.trim(), title: x.title.trim(), notes: x.notes.trim() })).filter(x => x.time || x.title || x.notes);
          if (keep.length && keep.every(x => toMin(x.time) !== null)) keep = keep.map((x, i) => [x, i]).sort((p, q) => (toMin(p[0].time) - toMin(q[0].time)) || (p[1] - q[1])).map(p => p[0]);
          const a = JSON.parse(JSON.stringify(ans(d.about)));
          if (keep.length) a.rosDraft = { title: m.querySelector('#rdt').value.trim() || 'Wedding day timeline', rows: keep, updated: new Date().toISOString() }; else delete a.rosDraft;
          try { await DB.saveAbout({ client_id: c.id, answers: a, updated_by: 'mak', updated_at: new Date().toISOString() }); closeModal(); toast(keep.length ? 'Saved. It’s on their Timeline tab, not their Review tab.' : 'Draft cleared.'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
        });
      });
      $('#makCal').addEventListener('click', () => {
        const ev = makCalendar(c, d);
        if (!ev.length) return toast('Nothing coming up for this client.');
        downloadICS(fileSafe(`${c.name}${c.partner ? ' and ' + c.partner : ''} reminders`) + '.ics', buildICS(`MAK · ${c.name}`, ev));
        toast(`${ev.length} reminders ready for your calendar`);
      });
      $('#addMissing').addEventListener('click', async () => {
        const have = new Set(d.milestones.concat(savedSteps(d.about)).map(m => String(m.title || '').trim().toLowerCase()));
        const plan = buildPlan(c.id, c.package, c.event_date, c.booked_on, 0, c.event_type).milestones.filter(m => !have.has(m.title.trim().toLowerCase()));
        if (!plan.length) return toast('They already have every template step.');
        plan.forEach(m => { if (m.due_date < todayISO()) m.due_date = addDays(todayISO(), 3); });
        try { await DB.insertMany('milestones', plan); toast(`Added ${plan.length} step${plan.length === 1 ? '' : 's'}: ${plan.map(m => m.title).join(', ')}`); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      });
      // Hide a step from the client (saved for later), or put a saved one back (Mak, Dec 17, 2026).
      const saveSteps = async list => { const a = JSON.parse(JSON.stringify(ans(d.about))); if (list.length) a.savedSteps = list; else delete a.savedSteps; await DB.saveAbout({ client_id: c.id, answers: a, updated_by: 'mak', updated_at: new Date().toISOString() }); };
      tb.querySelectorAll('[data-hide-step]').forEach(b => b.addEventListener('click', async () => {
        const m = d.milestones.find(x => x.id === b.dataset.hideStep); if (!m) return;
        try { await saveSteps(savedSteps(d.about).concat({ title: m.title, detail: m.detail || '', due_date: m.due_date || null, owner: m.owner === 'mak' ? 'mak' : 'client', sort: Number(m.sort) || 0, done: !!m.done })); await DB.remove('milestones', m.id); toast(`Hidden from ${firstName(c.name) || 'them'}. It’s under Saved for later.`); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      }));
      tb.querySelectorAll('[data-show-step]').forEach(b => b.addEventListener('click', async () => {
        const list = savedSteps(d.about), i = +b.dataset.showStep, x = list[i]; if (!x) return;
        try { await DB.insert('milestones', { id: uid(), client_id: c.id, title: x.title, detail: x.detail || '', owner: x.owner === 'mak' ? 'mak' : 'client', due_date: x.due_date || null, done: !!x.done, sort: Number(x.sort) || 0 }); await saveSteps(list.filter((_, j) => j !== i)); toast('Back on their timeline.'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      }));
      tb.querySelectorAll('[data-drop-step]').forEach(b => b.addEventListener('click', async () => {
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 4000); return; }
        const i = +b.dataset.dropStep; try { await saveSteps(savedSteps(d.about).filter((_, j) => j !== i)); toast('Deleted.'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      }));
      const rb = $('#rebuild');
      rb.addEventListener('click', async () => {
        if (!rb.dataset.armed) { rb.dataset.armed = '1'; rb.textContent = 'Tap again: replaces this timeline'; setTimeout(() => { if (rb.isConnected) { delete rb.dataset.armed; rb.textContent = 'Rebuild from package template'; } }, 4000); return; }
        try { for (const m of d.milestones) await DB.remove('milestones', m.id); await DB.insertMany('milestones', buildPlan(c.id, c.package, c.event_date, c.booked_on, 0, c.event_type).milestones); toast('Timeline rebuilt'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      });
    }
    if (state.tab === 'about') {
      if (state.data.flush) state.data.flush();
      wireAbout(tb, c, d, { admin: true, onSaved: async () => { const y = window.scrollY; await loadData(); draw(); window.scrollTo(0, y); } });
    }
    if (state.tab === 'meetings' && $('#wevEdit')) $('#wevEdit').addEventListener('click', () => openWeddingEvents(c, d.about, { admin: true, onSaved: async () => { await loadData(); draw(); } }));
    if (state.tab === 'reviews') {
      $('#newR').addEventListener('click', () => editReview(null));
      if ($('#newReh')) $('#newReh').addEventListener('click', () => editRehearsal(null));
      tb.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => adminReview(d.reviews.find(r => r.id === b.dataset.r))));
    }
    if (state.tab === 'files') {
      tb.querySelectorAll('.afile').forEach(inp => inp.addEventListener('change', async e => { const tag = inp.dataset.ftag || null; for (const f of [...e.target.files]) { toast('Uploading ' + f.name + '…'); try { await DB.upload(c.id, f, 'mak', tag); } catch (err) { toast(errMsg(err)); } } toast('Uploaded'); await loadData(); draw(); }));
      tb.querySelectorAll('[data-fo]').forEach(b => b.addEventListener('click', () => openFile(d.files.find(f => f.id === b.dataset.fo))));
      // Rename (Mak, Dec 14, 2026): label any file in plain words, e.g. "Hair and Makeup Invoice - Southern Veils.pdf". The client sees the new name too.
      tb.querySelectorAll('[data-fr]').forEach(b => b.addEventListener('click', () => {
        const f = d.files.find(x => x.id === b.dataset.fr); const nameEl = b.closest('li') && b.closest('li').querySelector('b');
        if (!f || !nameEl) return;
        const ext = (String(f.name).match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
        const inp = document.createElement('input'); inp.type = 'text'; inp.value = f.name; inp.setAttribute('aria-label', 'File name');
        inp.style.cssText = 'width:100%;font:inherit;font-weight:600;padding:6px 8px;border:1px solid var(--line);border-radius:8px';
        nameEl.replaceWith(inp); inp.focus(); inp.setSelectionRange(0, ext ? f.name.length - ext.length : f.name.length);
        b.textContent = 'Save'; b.classList.add('primary');
        const save = async () => {
          let name = inp.value.trim(); if (name && ext && !/\.[a-z0-9]{2,5}$/i.test(name)) name += ext;
          if (!name || name === f.name) { draw(); return; }
          try { await DB.update('files', f.id, { name }); toast('Renamed'); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
        };
        b.addEventListener('click', save);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') draw(); });
      }, { once: true }));
      tb.querySelectorAll('[data-fd]').forEach(b => b.addEventListener('click', async () => {
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 3000); return; }
        try { await DB.removeFile(d.files.find(f => f.id === b.dataset.fd)); await loadData(); draw(); } catch (e) { toast(errMsg(e)); }
      }));
    }
  }
  function adminReview(r) {
    const d = state.data, comments = d.comments.filter(x => x.review_id === r.id);
    const m = modal(`<header><div><div class="eyebrow">${reviewKindLabel(r)} · v${esc(r.version || 1)}</div><h2>${esc(r.title)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div>${statusPill(r.status, true)}</div>${reviewBodyHTML(r, d.people, comments)}${threadHTML(comments, state.cur.name)}
      ${r.status === 'draft' ? `<div class="tip-card"><b>Draft: only you can see this.</b><span class="dim">${esc(firstName(state.cur.name) || 'Your client')} can’t see it and no email has gone out. When it’s ready, share it: it shows on their Timeline and Review tabs and they get an email to look it over.</span></div>
      <div class="actions"><button class="btn primary" id="shareDraft">Share with ${esc(firstName(state.cur.name) || 'them')}</button><button class="btn" id="edit">Edit the draft</button><button class="btn danger" id="del">Delete</button></div>`
      : `<label class="f">Message to your client<textarea id="reply" placeholder="Updated the first look to 2:00!"></textarea></label>
      <div class="actions"><button class="btn primary" id="send">Send message</button><button class="btn" id="edit">Edit and share a new version</button><button class="btn danger" id="del">Delete</button></div>`}`);
    if ((r.body || {}).picks) wirePdf(m, r.body.picks);
    const sh = m.querySelector('#shareDraft');
    if (sh) sh.addEventListener('click', async () => {
      if (!sh.dataset.sure) { sh.dataset.sure = '1'; sh.textContent = 'Tap again to share it and email ' + (firstName(state.cur.name) || 'them'); return; }
      sh.disabled = true;
      try { await DB.update('reviews', r.id, { status: 'pending', updated_at: new Date().toISOString() }); pingNotify(); closeModal(); toast('Shared! It’s on their Timeline and Review tabs, and they’ll get an email.'); await loadData(); draw(); }
      catch (e) { sh.disabled = false; toast(errMsg(e)); }
    });
    if (m.querySelector('#send')) m.querySelector('#send').addEventListener('click', async () => { const body = m.querySelector('#reply').value.trim(); if (!body) return toast('Write a message first.'); try { await DB.insert('comments', { review_id: r.id, author: 'mak', body }); pingNotify(); toast('Added to their Review tab. No email goes out for messages.'); await loadData(); adminReview(r); draw(); } catch (e) { toast(errMsg(e)); } });
    m.querySelector('#edit').addEventListener('click', () => r.kind === 'rehearsal' ? editRehearsal(r) : editReview(r));
    const del = m.querySelector('#del');
    del.addEventListener('click', async () => { if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again'; return; } try { await DB.remove('reviews', r.id); closeModal(); await loadData(); draw(); } catch (e) { toast(errMsg(e)); } });
  }
  // Mak's rehearsal planner: pairs (with faces), processional, recessional and the rehearsal timeline, shared for approval.
  function editRehearsal(r) {
    const c = state.cur, d = state.data, people = d.people || [], isNew = !r, b = (r && r.body) || {};
    const party = people.filter(p => p.grp === 'party');
    const rehStep = d.milestones.find(x => /rehears/i.test(x.title || ''));
    let pairs = Array.isArray(b.pairs) ? b.pairs.map(x => Object.assign({}, x)) : autoPairs(c, people);
    let proc = Array.isArray(b.proc) ? b.proc.map(x => Object.assign({}, x)) : defaultProcessional(c, people);
    let rec = Array.isArray(b.rec) ? b.rec.map(x => Object.assign({}, x)) : defaultRecessional(c, people, pairs);
    const vStart = (ans(d.about).venue || {}).rehStart || '';
    let rows = Array.isArray(b.rows) ? b.rows.map(x => Object.assign({}, x)) : defaultRehearsalRows(b.start || vStart || '5:00 PM');
    const byId = {}; people.forEach(p => { byId[p.id] = p; });
    const opt = (sel) => `<option value="">Walks solo</option>${party.map(p => `<option value="${esc(p.id)}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.role || 'Wedding party')})</option>`).join('')}`;
    const requests = party.map(p => { const x = p.details || {}; return [x.walks && `${p.name} wants to walk with ${x.walks}`, x.together && `${p.name} is with ${x.together}`].filter(Boolean).join(' · '); }).filter(Boolean);
    const m = modal(`<header><div><div class="eyebrow">${isNew ? 'Plan the rehearsal' : 'New version'}</div><h2>${isNew ? 'Rehearsal for ' + esc(coupleNames(c).join(' & ')) : esc(r.title)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      ${party.length ? '' : `<p class="dim" style="margin:0">No wedding party yet. Pairs fill in once ${esc(firstName(c.name))} adds bridesmaids and groomsmen on the Team tab (or you add them under About & family).</p>`}
      <div class="form-grid"><label class="f">Title<input type="text" id="rhT" value="${esc(r ? r.title : 'Rehearsal plan')}"></label>
        <label class="f">Rehearsal starts at<input type="text" id="rhS" value="${esc(b.start || vStart || '5:00 PM')}" placeholder="5:00 PM"></label></div>
      ${vStart && !b.start ? `<p class="dim" style="margin:0;font-size:13px">From their venue times: rehearsal starts at ${esc(vStart)}.</p>` : ''}
      ${rehStep ? `<p class="dim" style="margin:0;font-size:13px">On their timeline: ${esc(rehStep.title)}${rehStep.due_date ? ' · ' + esc(fmtDate(rehStep.due_date, { weekday: 'long', month: 'long', day: 'numeric' })) : ''}</p>` : ''}
      <h3 class="rh-h">Walking together <span class="dim">(pair 1 walks first)</span></h3>
      ${requests.length ? `<p class="dim" style="margin:0;font-size:13px"><b>Their requests:</b> ${esc(requests.join(' · '))}</p>` : ''}
      <div id="rhPairs"></div>
      <div class="actions"><button class="btn sm" id="rhAuto">Pair them up for me</button><button class="btn sm" id="rhAddP">Add a pair</button></div>
      <h3 class="rh-h">Processional</h3><div id="rhProc"></div>
      <div class="actions"><button class="btn sm" data-add-step="proc">Add a step</button><button class="btn sm" id="rhProcRe">Rebuild from their people</button></div>
      <h3 class="rh-h">Recessional</h3><div id="rhRec"></div>
      <div class="actions"><button class="btn sm" data-add-step="rec">Add a step</button></div>
      <h3 class="rh-h">Rehearsal timeline</h3><div id="rhRows"></div>
      <div class="actions"><button class="btn sm" data-add-step="rows">Add a row</button><button class="btn sm" id="rhRowsRe">Fill in the standard rehearsal</button></div>
      <label class="f">Note for ${esc(firstName(c.name))}<textarea id="rhX" placeholder="Anything you want them to read">${esc(b.text || 'Here’s how your rehearsal will go and who walks with who. Tap “Add a note” on anything you’d like changed, then approve!' + (vStart ? '' : '\n\nThe times are based on a 5:00 PM start, so let me know if your rehearsal time is different!'))}</textarea></label>
      ${isNew ? '' : `<label class="f">Message about this version<input type="text" id="rhM" placeholder="What changed?"></label>`}
      <div class="actions"><button class="btn primary" id="rhGo">${isNew ? 'Share for approval' : 'Share new version'}</button></div>`);
    const faceSm = id => { const p = byId[id]; return avatarHTML(p && (p.photo_thumb || p.photo), p ? (p.name || '?')[0] : '–', 'sm'); };
    const drawPairs = () => {
      const box = m.querySelector('#rhPairs'), inPair = new Set(pairs.flatMap(x => [x.a, x.b]).filter(Boolean));
      const left = party.filter(p => !inPair.has(p.id));
      box.innerHTML = `<div class="rh-pairs">${pairs.map((x, i) => `<div class="rh-pair" data-i="${i}"><span class="pair-n">${i + 1}</span>
          <span class="rh-p">${faceSm(x.a)}<select data-pk="a" aria-label="Pair ${i + 1}, first person">${opt(x.a)}</select></span><span class="amp">&amp;</span>
          <span class="rh-p">${faceSm(x.b)}<select data-pk="b" aria-label="Pair ${i + 1}, second person">${opt(x.b)}</select></span>
          <span class="rh-btns"><button class="btn sm ghost" data-mv="-1" aria-label="Move up">↑</button><button class="btn sm ghost" data-mv="1" aria-label="Move down">↓</button><button class="btn sm danger" data-px aria-label="Remove pair">✕</button></span></div>`).join('') || '<p class="dim" style="margin:0">No pairs yet.</p>'}</div>
        ${left.length ? `<p class="dim" style="margin:6px 0 0;font-size:13px"><b>Not paired yet:</b> ${esc(left.map(p => p.name).join(', '))}</p>` : ''}`;
      box.querySelectorAll('[data-pk]').forEach(sel => sel.addEventListener('change', () => {
        const i = +sel.closest('[data-i]').dataset.i, v = sel.value;
        if (v) pairs.forEach((x, j) => { ['a', 'b'].forEach(k => { if ((j !== i || k !== sel.dataset.pk) && x[k] === v) x[k] = ''; }); });
        pairs[i][sel.dataset.pk] = v; drawPairs();
      }));
      box.querySelectorAll('[data-mv]').forEach(btn => btn.addEventListener('click', () => { const i = +btn.closest('[data-i]').dataset.i, j = i + Number(btn.dataset.mv); if (j < 0 || j >= pairs.length) return; [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; drawPairs(); }));
      box.querySelectorAll('[data-px]').forEach(btn => btn.addEventListener('click', () => { pairs.splice(+btn.closest('[data-i]').dataset.i, 1); drawPairs(); }));
    };
    const lists = { proc: () => proc, rec: () => rec, rows: () => rows };
    const drawList = (key, hasTime) => {
      const box = m.querySelector(key === 'proc' ? '#rhProc' : key === 'rec' ? '#rhRec' : '#rhRows'), list = lists[key]();
      box.innerHTML = `<div class="ros-edit">${list.map((x, i) => `<div class="r ${hasTime ? '' : 'nt'}" data-i="${i}">${hasTime ? `<input type="text" data-sf="time" value="${esc(x.time || '')}" placeholder="5:00 PM">` : `<span class="pair-n">${i + 1}</span>`}<input type="text" data-sf="title" value="${esc(x.title || '')}" placeholder="${hasTime ? 'What’s happening' : 'Who walks'}"><input type="text" data-sf="notes" value="${esc(x.notes || '')}" placeholder="Notes"><button class="btn sm danger" data-sx aria-label="Remove">✕</button></div>`).join('')}</div>`;
      box.querySelectorAll('[data-sf]').forEach(inp => inp.addEventListener('input', () => { list[+inp.closest('[data-i]').dataset.i][inp.dataset.sf] = inp.value; }));
      box.querySelectorAll('[data-sx]').forEach(btn => btn.addEventListener('click', () => { list.splice(+btn.closest('[data-i]').dataset.i, 1); drawList(key, hasTime); }));
    };
    const drawAll = () => { drawPairs(); drawList('proc'); drawList('rec'); drawList('rows', true); };
    drawAll();
    m.querySelector('#rhAuto').addEventListener('click', e => {
      if (pairs.some(x => x.a || x.b) && !e.target.dataset.armed) { e.target.dataset.armed = '1'; e.target.textContent = 'Tap again to redo the pairs'; return; }
      delete e.target.dataset.armed; e.target.textContent = 'Pair them up for me';
      pairs = autoPairs(c, people); drawPairs(); toast(party.length ? 'Paired! Their requests first, honor attendants last.' : 'No wedding party to pair yet.');
    });
    m.querySelector('#rhAddP').addEventListener('click', () => { pairs.push({ a: '', b: '' }); drawPairs(); });
    m.querySelector('#rhProcRe').addEventListener('click', () => { proc = defaultProcessional(c, people); rec = defaultRecessional(c, people, pairs); drawList('proc'); drawList('rec'); });
    m.querySelector('#rhRowsRe').addEventListener('click', () => { rows = defaultRehearsalRows(m.querySelector('#rhS').value); drawList('rows', true); });
    m.querySelectorAll('[data-add-step]').forEach(btn => btn.addEventListener('click', () => { const k = btn.dataset.addStep; lists[k]().push(k === 'rows' ? { time: '', title: '', notes: '' } : { title: '', notes: '' }); drawList(k, k === 'rows'); }));
    m.querySelector('#rhGo').addEventListener('click', async () => {
      const title = m.querySelector('#rhT').value.trim() || 'Rehearsal plan';
      const snap = id => byId[id] ? { n: byId[id].name, r: byId[id].role } : { n: '', r: '' };
      const body = { text: m.querySelector('#rhX').value.trim(), start: m.querySelector('#rhS').value.trim(),
        pairs: pairs.filter(x => x.a || x.b).map(x => ({ a: x.a || '', b: x.b || '', an: snap(x.a).n, ar: snap(x.a).r, bn: snap(x.b).n, br: snap(x.b).r })),
        proc: proc.filter(x => x.title || x.notes), rec: rec.filter(x => x.title || x.notes), rows: rows.filter(x => x.time || x.title || x.notes) };
      const patch = { title, kind: 'rehearsal', body, link: '', status: 'pending', updated_at: new Date().toISOString() };
      try {
        if (isNew) await DB.insert('reviews', Object.assign({ client_id: c.id, version: 1 }, patch));
        else {
          await DB.update('reviews', r.id, Object.assign(patch, { version: (r.version || 1) + 1 }));
          const msg = m.querySelector('#rhM').value.trim();
          await DB.insert('comments', { review_id: r.id, author: 'mak', body: msg || `Shared version ${(r.version || 1) + 1}.` });
        }
        pingNotify(); closeModal(); toast(isNew ? 'Shared! It shows as "Needs your review" in their portal, and they’ll get an email.' : 'New version shared on their Review tab. No email goes out for updates.'); await loadData(); draw();
      } catch (e) { toast(errMsg(e)); }
    });
  }
  function editReview(r, preset) {
    const isNew = !r, b = (r && r.body) || (preset ? { who: preset.who, name: preset.name } : {}), wasDraft = r && r.status === 'draft';
    const ns = coupleNames(state.cur), whoName = w => (w === 'p1' ? ns[0] : ns[1]) || (w === 'p1' ? 'Bride' : 'Groom');
    let rows = Array.isArray(b.rows) ? b.rows.map(x => Object.assign({}, x)) : [{ time: '', title: '', notes: '' }];
    const m = modal(`<header><div><div class="eyebrow">${isNew ? 'Share for review' : 'New version'}</div><h2>${isNew ? 'Share something with ' + esc(firstName(state.cur.name)) : esc(r.title)}</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div class="form-grid"><label class="f">Title<input type="text" id="rt" value="${esc(r ? r.title : (preset && preset.title) || 'Run of show')}"></label>
      <label class="f">Type<select id="rk"><option value="run-of-show" ${(r ? r.kind : (preset && preset.kind) || 'run-of-show') === 'run-of-show' ? 'selected' : ''}>Run of show (time-by-time)</option><option value="schedule" ${(r ? r.kind : preset && preset.kind) === 'schedule' ? 'selected' : ''}>One person’s schedule (bride or groom)</option><option value="document" ${r && r.kind === 'document' && !b.picks && !b.tables ? 'selected' : ''}>Document or note</option><option value="tables" ${b.tables || (r && r.kind === 'seating-plan') ? 'selected' : ''}>Table layout (seating chart clients can move around)</option><option value="picks" ${b.picks ? 'selected' : ''}>Options to pick from (Yes / No boxes and links)</option></select></label>
      <label class="f" id="whoBox">Whose schedule<select id="rw"><option value="p1" ${b.who !== 'p2' ? 'selected' : ''}>${esc(whoName('p1'))}</option><option value="p2" ${b.who === 'p2' ? 'selected' : ''}>${esc(whoName('p2'))}</option></select></label></div>
      <div id="rosBox"></div><div id="pkBox"></div><div id="tbEd"></div>
      <label class="f" id="rxBox">Note or details<textarea id="rx" placeholder="Anything you want them to read">${esc(b.text || '')}</textarea></label>
      <label class="f">Link (Canva, Google Doc, PDF) <input type="url" id="rl" value="${esc(r ? r.link || '' : '')}" placeholder="https://"></label>
      ${isNew ? '' : `<label class="f">Message about this version<input type="text" id="rm" placeholder="What changed?"></label>`}
      <div class="actions"><button class="btn primary" id="rs">${isNew || wasDraft ? 'Share for review' : 'Share new version'}</button><button class="btn" id="rdft">${wasDraft ? 'Save the draft' : 'Save as a draft (only you see it)'}</button></div>`);
    const box = m.querySelector('#rosBox'), kind = m.querySelector('#rk'), whoBox = m.querySelector('#whoBox');
    const pkBox = m.querySelector('#pkBox'), readPicks = picksEditor(pkBox, b.picks);
    const tbEd = m.querySelector('#tbEd'), readTables = tablesEditor(tbEd, r ? tablesNow(r, state.data.comments.filter(x => x.review_id === r.id)) : {});
    const drawRows = () => {
      pkBox.hidden = kind.value !== 'picks'; tbEd.hidden = kind.value !== 'tables'; m.querySelector('#rxBox').hidden = kind.value === 'picks';
      box.hidden = kind.value !== 'run-of-show' && kind.value !== 'schedule'; whoBox.hidden = kind.value !== 'schedule';
      box.innerHTML = `<div class="ros-edit"><div class="dim" style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">Time · What's happening · Notes</div>${rows.map((x, i) => `<div class="r" data-i="${i}"><input type="text" data-rf="time" value="${esc(x.time)}" placeholder="4:30 PM"><input type="text" data-rf="title" value="${esc(x.title)}" placeholder="Guests arrive"><input type="text" data-rf="notes" value="${esc(x.notes)}" placeholder="Notes"><button class="btn sm danger" data-rx="${i}" aria-label="Remove row">✕</button></div>`).join('')}<div><button class="btn sm" id="addRow">Add a row</button></div></div>`;
      box.querySelectorAll('[data-rf]').forEach(inp => inp.addEventListener('input', () => { rows[+inp.closest('[data-i]').dataset.i][inp.dataset.rf] = inp.value; }));
      box.querySelectorAll('[data-rx]').forEach(btn => btn.addEventListener('click', () => { rows.splice(+btn.dataset.rx, 1); if (!rows.length) rows.push({ time: '', title: '', notes: '' }); drawRows(); }));
      box.querySelector('#addRow').addEventListener('click', () => { rows.push({ time: '', title: '', notes: '' }); drawRows(); const ins = box.querySelectorAll('[data-rf="time"]'); ins[ins.length - 1].focus(); });
    };
    kind.addEventListener('change', drawRows); drawRows();
    const save = async draft => {
      const title = m.querySelector('#rt').value.trim(); if (!title) return toast('Add a title.');
      const body = { text: m.querySelector('#rx').value.trim() };
      if (kind.value === 'run-of-show' || kind.value === 'schedule') body.rows = rows.filter(x => x.time || x.title || x.notes);
      if (kind.value === 'schedule') { body.who = m.querySelector('#rw').value; body.name = whoName(body.who); }
      if (kind.value === 'picks') { body.picks = readPicks(); if (!body.picks.groups.length) return toast('Add at least one option.'); }
      if (kind.value === 'tables') { Object.assign(body, readTables()); if (!body.tables.length) return toast('Add at least one table.'); if (r) ['image_path', 'event', 'date', 'venue'].forEach(k => { if (b[k]) body[k] = b[k]; }); }
      const patch = { title, kind: kind.value === 'picks' ? 'document' : kind.value === 'tables' ? (r && hasTables(r) ? r.kind : 'seating-plan') : kind.value, body, link: m.querySelector('#rl').value.trim(), status: draft ? 'draft' : 'pending', updated_at: new Date().toISOString() };
      if (r && r.kind === 'design') { patch.kind = 'design'; body.image_path = b.image_path; }
      try {
        if (draft || wasDraft) {
          if (isNew) await DB.insert('reviews', Object.assign({ client_id: state.cur.id, version: 1 }, patch));
          else await DB.update('reviews', r.id, patch);
          if (!draft) pingNotify();
          closeModal(); toast(draft ? 'Saved as a draft. Only you can see it.' : 'Shared! They’ll get an email.'); await loadData(); draw(); return;
        }
        if (isNew) await DB.insert('reviews', Object.assign({ client_id: state.cur.id, version: 1 }, patch));
        else {
          await DB.update('reviews', r.id, Object.assign(patch, { version: (r.version || 1) + 1 }));
          const msg = m.querySelector('#rm').value.trim();
          await DB.insert('comments', { review_id: r.id, author: 'mak', body: msg || `Shared version ${(r.version || 1) + 1}.` });
        }
        pingNotify(); closeModal(); toast(isNew ? 'Shared. It shows as "Needs your review" in their portal, and they’ll get an email.' : 'New version shared on their Review tab. No email goes out for updates.'); await loadData(); draw();
      } catch (e) { toast(errMsg(e)); }
    };
    m.querySelector('#rs').addEventListener('click', () => save(false));
    m.querySelector('#rdft').addEventListener('click', () => save(true));
  }
  // Mak personalizes the welcome email (name, event, date) and sees exactly what will be sent.
  function welcomeEditor(c) {
    const defName = [firstName(c.name), firstName(c.partner)].filter(Boolean).join(' & ');
    const defEvent = /wedding/i.test((c.package || '') + ' ' + (c.event_type || '')) ? 'wedding' : 'event';
    const defDate = c.event_date ? fmtDate(c.event_date, { month: 'long', day: 'numeric', year: 'numeric' }) : '';
    const v = { name: c.welcome_name || defName, event: c.welcome_event || defEvent, date: c.welcome_date ?? defDate };
    const preview = () => {
      const eventLine = `Welcome to the MAK(e) It Happen family! I'm so excited to be part of your ${v.event || 'event'}${v.date ? ' on ' + v.date : ''}!`;
      return `<div class="copybox" style="white-space:normal;color:var(--ink);background:#fff;color:#22262A;border-style:solid">
        <p style="margin:0 0 4px;color:#587073;font-size:13px"><b>To:</b> ${esc(c.email)}<br><b>Subject:</b> Welcome to MAK(e) It Happen! Your client portal is ready</p><hr style="border:0;border-top:1px solid #ddd;margin:10px 0">
        <p style="margin:0 0 10px">Hi ${esc(v.name || 'there')},</p>
        <p style="margin:0 0 10px">${esc(eventLine)}</p>
        <p style="margin:0 0 10px">I've set up your own private client portal. It's where you'll see your timeline and what's coming up next, review and approve your run of show, keep track of payments, and share files with me, all in one place.</p>
        <p style="margin:0 0 10px"><span style="display:inline-block;background:#4FC9C0;color:#22262A;font-weight:700;padding:9px 20px;border-radius:999px">Create my portal login</span></p>
        <p style="margin:0 0 10px">Be sure to create your login with this email address (${esc(c.email)}). You'll get a quick email to confirm your account, and then you're all set!</p>
        <p style="margin:0 0 10px">Questions anytime? Text me at ${esc(CFG.PHONE)}.</p>
        <p style="margin:0">Can't wait to MAK(e) it happen!<br>Mak<br><span style="color:#888;font-size:12px">[your email signature]</span></p></div>`;
    };
    const m = modal(`<header><div><div class="eyebrow">Welcome email</div><h2>Personalize ${esc(firstName(c.name) || 'their')} welcome</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <div class="form-grid">
        <label class="f">Name(s) after "Hi"<input type="text" id="wName" value="${esc(v.name)}" placeholder="Sarah & James"></label>
        <label class="f">Their event<input type="text" id="wEvent" value="${esc(v.event)}" placeholder="wedding"></label>
        <label class="f">Date (as you want it written)<input type="text" id="wDate" value="${esc(v.date)}" placeholder="Saturday, May 1, 2027"></label>
      </div>
      <p class="dim" style="margin:0;font-size:13px">Leave the date blank to skip it. This is exactly what ${esc(c.email)} will get:</p>
      <div id="wPrev">${preview()}</div>
      <div class="actions"><button class="btn primary" id="wSend">${c.invite_requested_at ? 'Send welcome email again' : 'Send welcome email'}</button><button class="btn ghost" data-close>Not now</button></div>`);
    ['wName', 'wEvent', 'wDate'].forEach(id => m.querySelector('#' + id).addEventListener('input', () => {
      v.name = m.querySelector('#wName').value.trim(); v.event = m.querySelector('#wEvent').value.trim(); v.date = m.querySelector('#wDate').value.trim();
      m.querySelector('#wPrev').innerHTML = preview();
    }));
    m.querySelector('#wSend').addEventListener('click', async e => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email || '')) return toast('Add their email on the Overview tab first.');
      e.target.disabled = true;
      try {
        await DB.update('clients', c.id, { welcome_name: v.name, welcome_event: v.event, welcome_date: v.date, invite_requested_at: new Date().toISOString() });
        closeModal(); toast('Welcome email queued. It goes out within about 5 minutes.'); await loadClients(c.id);
      } catch (err) { e.target.disabled = false; toast(errMsg(err)); }
    });
  }
  // Import: Claude preps a client file (research, vendors, quote) as JSON; Mak pastes it here to create the whole portal at once.
  function importClient() {
    const m = modal(`<header><div><div class="eyebrow">From Claude</div><h2>Import a client</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <p class="muted" style="margin:0">Paste the client file Claude prepared (the “Copy for portal” button on their profile). It creates the client, timeline, payment schedule, vendors and your private notes. Nothing is emailed to the client.</p>
      <label class="f">Client file<textarea id="impTxt" style="min-height:180px;font-family:ui-monospace,monospace;font-size:13px" placeholder='{"client": {...}, "vendors": [...]}'></textarea></label>
      <div class="actions"><button class="btn primary" id="impGo">Import client</button></div>`);
    m.querySelector('#impGo').addEventListener('click', async e => {
      let f; try { f = JSON.parse(m.querySelector('#impTxt').value); } catch (err) { return toast('That isn’t a complete client file. Copy it again and paste the whole thing.'); }
      const src = f && f.client;
      if (!src || !src.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(src.email || '')) return toast('The client file needs a name and email.');
      const email = src.email.toLowerCase();
      if (state.clients.some(x => String(x.email || '').toLowerCase() === email)) return toast('A client with ' + email + ' is already in your portal.');
      const keys = CLIENT_FIELDS.map(x => x[0]), row = {};
      keys.forEach(k => { if (src[k] !== undefined && src[k] !== '') row[k] = src[k]; });
      row.email = email; row.booked_on = row.booked_on || todayISO(); if (row.status === 'booked') delete row.status;
      e.target.disabled = true; e.target.textContent = 'Importing…';
      let c;
      try {
        c = await DB.insert('clients', row);
        const plan = buildPlan(c.id, c.package, c.event_date, c.booked_on, c.total_fee, c.event_type);
        if (f.balance_due) plan.milestones.forEach(x => { if (/final payment due/i.test(x.title)) { x.due_date = f.balance_due; x.detail = 'Your remaining balance is due ' + fmtDate(f.balance_due, { month: 'long', day: 'numeric', year: 'numeric' }) + '.'; } });
        (f.milestones || []).forEach((x, i) => plan.milestones.push({ id: uid(), client_id: c.id, title: x.title, detail: x.detail || '', owner: x.owner === 'client' ? 'client' : 'mak', due_date: x.due_date, done: !!x.done, sort: 50 + i }));
        await DB.insertMany('milestones', plan.milestones);
        const pays = Array.isArray(f.payments) && f.payments.length ? f.payments.map(p => ({ id: uid(), client_id: c.id, label: p.label, amount: Number(p.amount) || 0, due_date: p.due_date || null, paid_on: null, method: '' })) : plan.payments;
        await DB.insertMany('payments', pays);
        if (f.notes) await DB.saveNotes(c.id, String(f.notes));
        const mt = (f.meetings || []).filter(x => x && x.title).map(x => ({ client_id: c.id, title: x.title, starts_at: x.starts_at || null, location: x.location || '', notes: x.notes || '' }));
        if (mt.length) await DB.insertMany('meetings', mt);
        const vb = VENDOR_BASE.map(x => x[0]);
        for (const v of (f.vendors || [])) {
          const vr = { client_id: c.id }; vb.forEach(k => { vr[k] = v[k] || ''; });
          vr.details = v.details || {};
          try { await DB.insert('vendors', vr); } catch (err) { delete vr.details; await DB.insert('vendors', vr); toast(DB_UPDATE_MSG); }
        }
        // Family, wedding party and "getting to know you" answers from the client file, if Claude included them.
        for (const [i, p] of (f.people || []).entries()) {
          if (!p || !p.name) continue;
          try { await DB.insert('client_people', { client_id: c.id, grp: PEOPLE_GROUPS[p.grp] ? p.grp : 'vip', side: p.side || null, role: p.role || '', name: p.name, phone: p.phone || '', pronounce: p.pronounce || '', details: p.details || {}, sort: i, added_by: 'mak' }); } catch (err) {}
        }
        if (f.about && typeof f.about === 'object') { try { await DB.saveAbout({ client_id: c.id, answers: f.about.answers || f.about, updated_by: 'mak', updated_at: new Date().toISOString() }); } catch (err) {} }
        closeModal(); state.tab = 'overview'; await loadClients(c.id); toast('Imported ' + c.name + '. Nothing was sent to them.');
      } catch (err) {
        e.target.disabled = false; e.target.textContent = 'Import client';
        if (c) { toast('Partly imported: ' + errMsg(err) + '. Check the client before importing again.'); await loadClients(c.id); }
        else toast(needsUpdate(err) ? DB_UPDATE_MSG : errMsg(err));
      }
    });
  }
  function newClient() {
    const blank = { status: 'booked', name: '', partner: '', email: '', phone: '', event_type: '', package: 'Day-of coordination: events', event_date: '', venue: '', guests: '', total_fee: '', booked_on: todayISO(), notes: '' };
    const m = modal(`<header><div><div class="eyebrow">Just booked</div><h2>New client portal</h2></div><button class="btn ghost sm" data-close>Close</button></header>
      <p class="muted" style="margin:0">Their timeline and payment schedule fill in from the package, the event date and the total fee. You can edit everything after.</p>
      <div class="form-grid" id="ncf">${CLIENT_FIELDS.map(f => inputHTML(f, blank[f[0]])).join('')}</div>
      <label class="c"><input type="checkbox" id="ncInvite" checked>Write their welcome email + portal link next</label>
      <div class="actions"><button class="btn primary" id="ncs">Create portal</button></div>`);
    m.querySelector('#ncs').addEventListener('click', async e => {
      const v = readInputs(m.querySelector('#ncf'));
      if (!v.name) return toast('Add the client name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || '')) return toast('Add their email. It becomes their login.');
      e.target.disabled = true;
      try {
        v.email = v.email.toLowerCase(); v.partner_email = String(v.partner_email || '').trim().toLowerCase(); if (!v.partner_email || v.partner_email === v.email) delete v.partner_email; v.booked_on = v.booked_on || todayISO(); if (v.status === 'booked') delete v.status;
        const writeWelcome = m.querySelector('#ncInvite').checked;
        const c = await DB.insert('clients', v);
        const plan = buildPlan(c.id, c.package, c.event_date, c.booked_on, c.total_fee, c.event_type);
        await DB.insertMany('milestones', plan.milestones);
        await DB.insertMany('payments', plan.payments);
        closeModal(); state.tab = 'overview'; await loadClients(c.id);
        if (writeWelcome) welcomeEditor(state.cur); else toast('Portal created. Email or copy their invite when you are ready.');
      } catch (err) { e.target.disabled = false; toast(errMsg(err)); }
    });
  }
  go();
}

window.Portal = { startClient, startAdmin, buildPlan, PLANS };
})();

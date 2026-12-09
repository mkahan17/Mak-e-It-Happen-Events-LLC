// Client portal settings. Fill in the two Supabase values to switch from sample data to real logins.
window.PORTAL_CONFIG = {
  // Supabase → Project Settings → API. The "anon public" key is meant to be public; never put the service_role key here.
  SUPABASE_URL: 'https://eiyqqnrpntcsengursdn.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVpeXFxbnJwbnRjc2VuZ3Vyc2RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNzM2MTksImV4cCI6MjEwODk0OTYxOX0.tkM76gTeBUq8sPvk43RFBFrvHMMv0Xtxd06N3f7UwX8',

  BUSINESS: 'MAK(e) It Happen Moments',
  PHONE: '817-458-8699',
  EMAIL: 'hello@makeithappenmoments.com',

  // How clients pay you. Leave a value blank to hide that option.
  // Zelle is on the LLC's business bank account, enrolled with the business Gmail (Dec 9, 2026).
  // Never Mak's cell number: that one is tied to her personal Zelle.
  ZELLE: 'makeithappenevents.dfw@gmail.com',
  VENMO: 'makeithappenmoments',              // Venmo business profile (Mak(e) It Happen Moments LLC), not Mak's personal Venmo
  CHECK_PAYABLE: 'Make It Happen Moments LLC', // LLC's legal name, matching the business bank account

  // "Book a call" button. Swap in your Google booking page link when it's ready.
  BOOK_CALL_URL: 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ3nmdGiS3_OdkQ5Wr7W_3gdbD8kR8ORMGcqXQGPZPwvhzD59j_BwQnw7PRMaL_du3wX9Ova3kJn',
  SITE_URL: 'https://makeithappenmoments.com/',
  REVIEW_URL: 'https://g.page/r/CY07g4Axvu8hEBM/review',  // Google Business review page
  TOOLKIT_URL: 'https://claude.ai/artifact/MoGf8GU53ZkJKmgojBSJri',

  // Emails go out within 5 minutes on their own. With this link (the email script's web app), approvals,
  // review notes and replies go out right away. Leave blank to skip.
  NOTIFY_URL: '',
  // "Tell it in your own words" on the Team tab. Turn on once the AI key is added in Cloudflare (ANTHROPIC_API_KEY).
  AI_FILL: false,
};

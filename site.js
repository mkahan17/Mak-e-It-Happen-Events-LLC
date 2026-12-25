// Mobile menu, inquiry form and review form. Forms send through Web3Forms to Mak's inbox.
(function () {
  var KEY = "76e190de-1d31-439b-95f6-00a21030977a";
  var EMAIL = "hello@makeithappenmoments.com";

  var menu = document.querySelector(".menu-btn"), nav = document.querySelector(".nav");
  if (menu && nav) menu.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", open ? "true" : "false");
  });

  function send(fields) {
    return fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(Object.assign({ access_key: KEY, from_name: "MAK(e) It Happen website", botcheck: "" }, fields))
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res || String(res.success) !== "true") throw new Error("not sent");
    });
  }
  function val(f, k) { return String(new FormData(f).get(k) || "").trim(); }

  // ---- Spam protection ----
  // Known fake submissions. To block another one, add it to a list below.
  var BLOCK_PHONES = ["8908743", "3151046"];            // last 7 digits of the phone number
  var BLOCK_EMAILS = ["fdgfhb@gmail.com", "fdgvhb@gmail.com"];
  var BLOCK_DOMAINS = ["team.delandfirm.co", "team.briershaw.co"];
  var BLOCK_VENUES = ["dcvb"];                          // only an exact match is blocked
  var BLOCKED_MSG = "This form couldn't be sent. Please text 817-458-8699 or email " + EMAIL + " instead.";
  function isBlocked(phone, email, venue) {
    var p = String(phone || "").replace(/\D/g, ""), m = String(email || "").trim().toLowerCase(), v = String(venue || "").trim().toLowerCase();
    return (p.length >= 7 && BLOCK_PHONES.indexOf(p.slice(-7)) > -1) || BLOCK_EMAILS.indexOf(m) > -1 ||
      BLOCK_DOMAINS.indexOf(m.split("@")[1] || "") > -1 || BLOCK_VENUES.indexOf(v) > -1;
  }

  // "I am human" check (hCaptcha). This is the shared site key Web3Forms gives free accounts.
  var CAPTCHA_KEY = "50b2fe65-b00b-4b9e-ad62-3ba471098be2", captchaLoad = null;
  function loadCaptcha() {
    if (!captchaLoad) captchaLoad = new Promise(function (ok, fail) {
      window.mihCaptchaReady = function () { ok(window.hcaptcha); };
      var s = document.createElement("script");
      s.src = "https://js.hcaptcha.com/1/api.js?render=explicit&onload=mihCaptchaReady";
      s.async = true; s.onerror = function () { captchaLoad = null; s.remove(); fail(new Error("captcha")); };
      document.head.appendChild(s);
    });
    return captchaLoad;
  }
  // Adds the check above a form's button. It loads only once someone opens or starts the form.
  function addCaptcha(form, before, theme) {
    var box = document.createElement("div"), id = null, started = false;
    box.className = "human-check"; box.style.cssText = "min-height:78px;margin:0 0 16px";
    before.parentNode.insertBefore(box, before);
    function start() {
      if (started) return; started = true;
      loadCaptcha().then(function (h) { id = h.render(box, { sitekey: CAPTCHA_KEY, theme: theme, size: box.clientWidth && box.clientWidth < 303 ? "compact" : "normal" }); }).catch(function () { started = false; });
    }
    form.addEventListener("focusin", start); form.addEventListener("pointerdown", start);
    var drop = form.closest("details");
    if (drop) { drop.addEventListener("toggle", function () { if (drop.open) start(); }); if (drop.open) start(); }
    return {
      ready: function () { start(); return id !== null; },
      token: function () { return id === null ? "" : window.hcaptcha.getResponse(id); },
      reset: function () { if (id !== null) window.hcaptcha.reset(id); }
    };
  }
  function captchaMsg(c) {
    return c.ready() ? "Please check the \"I am human\" box above the button."
      : "The \"I am human\" check is still loading. Please try again in a moment, or email " + EMAIL + ".";
  }
  // ---- End spam protection ----

  var form = document.getElementById("inquiry");
  if (form) {
    var status = document.getElementById("inquiry-status");
    var human = addCaptcha(form, form.querySelector("button[type=submit]"), "dark");
    var REQ = [["name", "your name"], ["phone", "your phone number"], ["email", "your email"], ["type", "the event type"], ["date", "the event date"], ["guests", "the guest count"], ["venue", "the city or venue"], ["budget", "your budget"]];
    form.addEventListener("input", function (e) { if (e.target.setAttribute) e.target.setAttribute("aria-invalid", "false"); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (val(form, "botcheck")) return;
      var missing = [], first = null;
      REQ.forEach(function (p) {
        var el = form.elements.namedItem(p[0]), bad = !el || !String(el.value || "").trim();
        if (el) el.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad) { missing.push(p[1]); first = first || el; }
      });
      var em = val(form, "email");
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { missing.push("a valid email"); first = first || form.elements.namedItem("email"); }
      if (missing.length) { status.textContent = "Please add " + missing.join(", ") + "."; if (first) first.focus(); return; }
      if (isBlocked(val(form, "phone"), em, val(form, "venue"))) { status.textContent = BLOCKED_MSG; return; }
      var token = human.token();
      if (!token) { status.textContent = captchaMsg(human); return; }
      var d = {
        "Name": val(form, "name"), "Phone": val(form, "phone"), "Email": em, "Event type": val(form, "type"),
        "Event date": val(form, "date"), "Guest count": val(form, "guests"), "City or venue": val(form, "venue"),
        "Budget": val(form, "budget"), "How they heard about you": val(form, "source"),
        "Agreed to Privacy Policy": "Yes", "SMS opt-in": form.elements.namedItem("consent").checked ? "Yes" : "No", "Sent by": "Website form", "Anything else": val(form, "notes") || "(nothing added)"
      };
      var subject = "New event inquiry: " + d["Event type"] + " on " + d["Event date"] + " (" + d["Name"] + ")";
      var btn = form.querySelector("button[type=submit]");
      btn.disabled = true; status.textContent = "Sending your details...";
      send(Object.assign({ subject: subject, replyto: em, "h-captcha-response": token }, d)).then(function () {
        status.textContent = "Thank you, " + d["Name"].split(" ")[0] + "! Your details are on their way, and I'll be in touch within a day.";
        form.reset();
      }).catch(function () {
        var body = Object.keys(d).map(function (k) { return k + ": " + d[k]; }).join("\n");
        status.innerHTML = "My form is having trouble, but nothing is lost. <a href=\"mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body) + "\">Email me your details</a> or text 817-458-8699.";
      }).then(function () { btn.disabled = false; human.reset(); });
    });
  }

  var gf = document.getElementById("guide-form");
  if (gf) {
    var gs = document.getElementById("guide-status");
    var ghuman = addCaptcha(gf, gf.querySelector("button[type=submit]"), "light");
    gf.addEventListener("submit", function (e) {
      e.preventDefault();
      if (val(gf, "botcheck")) return;
      var name = val(gf, "gname"), mail = val(gf, "gemail");
      if (!name) { gs.textContent = "Please add your name."; gf.elements.namedItem("gname").focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { gs.textContent = "Please add a valid email."; gf.elements.namedItem("gemail").focus(); return; }
      if (isBlocked(val(gf, "gphone"), mail, "")) { gs.textContent = BLOCKED_MSG; return; }
      var token = ghuman.token();
      if (!token) { gs.textContent = captchaMsg(ghuman); return; }
      var btn = gf.querySelector("button[type=submit]");
      btn.disabled = true; gs.textContent = "One moment...";
      var show = function () { gs.textContent = "Thank you, " + name.split(" ")[0] + "! Your template is ready."; document.getElementById("guide-download").hidden = false; btn.hidden = true; gf.querySelector(".human-check").hidden = true; };
      var type = val(gf, "gtype"), date = val(gf, "gdate");
      // Same subject format as the inquiry form, so the Client Book imports it as a new lead.
      send({ subject: "New event inquiry: " + (type || "Free timeline download") + " on " + (date || "date TBD") + " (" + name + ")", replyto: mail, "h-captcha-response": token,
        "Name": name, "Phone": val(gf, "gphone"), "Email": mail, "Event type": type || "Free timeline download", "Event date": date,
        "How they heard about you": "Free timeline template download", "Agreed to Privacy Policy": "Yes", "SMS opt-in": gf.elements.namedItem("gconsent").checked ? "Yes" : "No", "Sent by": "Free timeline template form",
        "Anything else": "Downloaded the free Day-of Timeline template from the website." })
        .then(show).catch(show).then(function () { btn.disabled = false; });
    });
  }

  // Photos show in black and white; tapping one opens it in full color.
  var figs = Array.prototype.slice.call(document.querySelectorAll(".grid6 figure, .gallery figure"));
  if (figs.length) {
    var lb = document.createElement("div");
    lb.className = "lightbox"; lb.hidden = true; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Photo");
    lb.innerHTML = '<button class="lb-close" aria-label="Close">&times;</button><button class="lb-prev" aria-label="Previous photo">&larr;</button><figure><img alt=""><figcaption></figcaption></figure><button class="lb-next" aria-label="Next photo">&rarr;</button>';
    document.body.appendChild(lb);
    var cur = 0, li = lb.querySelector("img"), lc = lb.querySelector("figcaption"), last = null;
    var open = function (i) {
      cur = (i + figs.length) % figs.length;
      var im = figs[cur].querySelector("img"), cap = figs[cur].querySelector("figcaption");
      li.src = im.getAttribute("data-full") || im.getAttribute("src"); li.alt = im.alt; lc.textContent = cap ? cap.textContent : im.alt;
      if (lb.hidden) { last = document.activeElement; lb.hidden = false; document.body.style.overflow = "hidden"; lb.querySelector(".lb-close").focus(); }
    };
    var close = function () { lb.hidden = true; document.body.style.overflow = ""; if (last) last.focus(); };
    figs.forEach(function (f, i) {
      f.tabIndex = 0; f.setAttribute("role", "button"); f.setAttribute("aria-label", "Open photo: " + (f.querySelector("img").alt || ""));
      f.addEventListener("click", function () { open(i); });
      f.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(i); } });
    });
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { open(cur - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { open(cur + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (lb.hidden) return;
      if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") open(cur - 1); else if (e.key === "ArrowRight") open(cur + 1);
    });
  }

  // Links to the inquiry form or free template open their dropdown.
  function openDrop(id) { var s = document.getElementById(id); var d = s && s.querySelector("details.drop"); if (d) d.open = true; }
  function onHash() { var h = location.hash.slice(1); if (h === "inquire" || h === "free-timeline") openDrop(h); }
  window.addEventListener("hashchange", onHash); onHash();
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href$="#inquire"], a[href$="#free-timeline"]');
    if (a) openDrop(a.getAttribute("href").split("#")[1]);
  });

  var rv = document.getElementById("review-form");
  if (rv) {
    var rs = document.getElementById("review-status");
    rv.addEventListener("submit", function (e) {
      e.preventDefault();
      if (val(rv, "botcheck")) return;
      if (!val(rv, "rtext")) { rs.textContent = "Please write a few words for your review."; return; }
      if (!rv.elements.namedItem("rconsent").checked) { rs.textContent = "Please check the box to agree to the Privacy Policy."; return; }
      var n = val(rv, "stars") || "5", name = val(rv, "rname"), mail = val(rv, "remail");
      var fields = { subject: "New review: " + n + " stars" + (name ? " from " + name : ""), "Stars": n + " of 5", "Name": name || "(not given)", "Event": val(rv, "revent") || "(not given)", "Email": mail || "(not given)", "Agreed to Privacy Policy": "Yes", "Review": val(rv, "rtext") };
      if (mail) fields.replyto = mail;
      rs.textContent = "Sending your review...";
      send(fields).then(function () { rs.textContent = "Thank you so much! Your review is on its way to me."; rv.reset(); })
        .catch(function () { rs.textContent = "Something went wrong. Please email " + EMAIL + " instead."; });
    });
  }
})();

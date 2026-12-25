/* ============================================================
   فيزياء كل يوم — التطبيق بيقرأ المحتوى من ملف واحد على النت
   عشان تضيف درس جديد: عدّل الملف ده بس (feed.json) ومش محتاج
   تبني الـAPK تاني ولا تعيد التثبيت.
   ============================================================ */
var FEED_URL = "https://raw.githubusercontent.com/ahmedmostafa-hq/physics-daily/main/feed.json";
var CACHE_KEY = "phys_feed_v2";
var TS_KEY    = "phys_feed_ts_v2";
var PROG_KEY  = "phys_progress_v2";

var STATE = { feed: null, source: "?", lessonId: null };

/* ---------- storage ---------- */
function readJSON(k, dflt) {
  try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; }
}
function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function prog() { var p = readJSON(PROG_KEY, null); if (!p || !p.done) p = { done: {}, ans: {} }; return p; }
function saveProg(p) { writeJSON(PROG_KEY, p); }

/* ---------- feed ---------- */
function fetchFeed() {
  return new Promise(function (resolve) {
    var done = false;
    var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 9000);
    try {
      fetch(FEED_URL + "?t=" + Date.now(), { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
        .then(function (txt) {
          var j = JSON.parse(txt);
          if (!j || !j.lessons || !j.lessons.length) throw new Error("bad feed");
          localStorage.setItem(CACHE_KEY, txt);
          localStorage.setItem(TS_KEY, new Date().toISOString());
          if (!done) { done = true; clearTimeout(timer); resolve(j); }
        })
        .catch(function () { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    } catch (e) { if (!done) { done = true; clearTimeout(timer); resolve(null); } }
  });
}

function cachedFeed() {
  var txt = localStorage.getItem(CACHE_KEY);
  if (txt) { try { var j = JSON.parse(txt); if (j && j.lessons && j.lessons.length) return j; } catch (e) {} }
  return null;
}

function boot() {
  var cached = cachedFeed();
  fetchFeed().then(function (fresh) {
    if (fresh) { STATE.feed = fresh; STATE.source = "remote"; }
    else if (cached) { STATE.feed = cached; STATE.source = "cache"; }
    else { STATE.feed = window.FALLBACK_FEED; STATE.source = "bundled"; }
    route();
  });
}

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
var AR_DIGITS = ["٠","١","٢","٣","٤","٥","٦","٧","٨","٩"];
function ar(n) {
  return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
}
function fmtDate(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  var months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  return ar(d.getDate()) + " " + months[d.getMonth()] + " " + ar(d.getFullYear());
}
function lessons() { return (STATE.feed && STATE.feed.lessons) || []; }
function lessonById(id) {
  var ls = lessons();
  for (var i = 0; i < ls.length; i++) if (ls[i].id === id) return ls[i];
  return null;
}
function todayLesson() {
  var p = prog(), ls = lessons();
  for (var i = 0; i < ls.length; i++) if (!p.done[ls[i].id]) return { lesson: ls[i], index: i, allDone: false };
  return ls.length ? { lesson: ls[ls.length - 1], index: ls.length - 1, allDone: true } : null;
}
function setHash(h) {
  try { if (history && history.replaceState) history.replaceState(null, "", h); } catch (e) {}
}
function go(lessonId) { STATE.lessonId = lessonId; setHash(lessonId ? "#l=" + lessonId : "#"); render(); }

/* ---------- render ---------- */
function render() {
  var v = document.getElementById("view");
  if (!STATE.feed) { return; }
  if (STATE.lessonId) v.innerHTML = lessonHTML(lessonById(STATE.lessonId));
  else v.innerHTML = homeHTML();
  window.scrollTo(0, 0);
  renderChrome();
}

function renderChrome() {
  var p = prog(), ls = lessons();
  var doneCount = 0;
  for (var i = 0; i < ls.length; i++) if (p.done[ls[i].id]) doneCount++;
  var pct = ls.length ? Math.round(doneCount / ls.length * 100) : 0;
  var ring = document.getElementById("ring");
  ring.style.background = "conic-gradient(#40E0D0 " + (pct * 3.6) + "deg, #223349 0deg)";
  document.getElementById("ringTxt").textContent = ar(doneCount) + "/" + ar(ls.length);

  var f = STATE.feed || {};
  var srcLabel = STATE.source === "remote" ? "متصل" : (STATE.source === "cache" ? "من الكاش" : "نسخة مدمجة");
  var srcClass = STATE.source === "remote" ? "live" : "cache";
  document.getElementById("foot").innerHTML =
    '<div><span class="pill ' + srcClass + '">' + srcLabel + '</span> ' +
    '<span class="pill">آخر تحديث: ' + esc(fmtDate(f.updated) || "—") + '</span></div>' +
    '<div style="margin-top:8px">المحتوى بيتحدث لوحده من غير تحديث التطبيق.<br>' +
    'مصدر الدروس: <code>' + esc(FEED_URL) + '</code></div>' +
    '<div style="margin-top:8px">' + esc((f.course && f.course.credit) || "") + '</div>';
}

function homeHTML() {
  var p = prog(), ls = lessons(), t = todayLesson();
  if (!t) return '<div class="empty">مفيش دروس في الملف لسه.</div>';
  var L = t.lesson;
  var doneCount = 0;
  for (var i = 0; i < ls.length; i++) if (p.done[ls[i].id]) doneCount++;
  var pct = ls.length ? Math.round(doneCount / ls.length * 100) : 0;

  var hero =
    '<div class="card hero">' +
      '<p class="eyebrow">' + (t.allDone ? "خلصت كل الدروس المتاحة 👏" : "درس النهاردة") + '</p>' +
      '<h2>' + esc(L.title) + '</h2>' +
      '<p class="chapter">' + esc(L.chapter || "") + '</p>' +
      '<div class="meta">' +
        '<span class="chip">الدرس ' + ar(t.index + 1) + ' من ' + ar(ls.length) + '</span>' +
        (L.duration ? '<span class="chip">' + esc(L.duration) + '</span>' : '') +
        ((L.questions || []).length ? '<span class="chip">' + ar(L.questions.length) + ' أسئلة</span>' : '') +
        (p.done[L.id] ? '<span class="chip gold">خلصته ✓</span>' : '') +
      '</div>' +
      (t.allDone ? '<p class="note">استنى درس بكرة، هينزل لوحده أول ما أضيفه.</p>' : '') +
      '<div class="btn-row">' +
        '<button class="btn btn-main" data-act="open" data-id="' + esc(L.id) + '">افتح الدرس</button>' +
      '</div>' +
    '</div>';

  var progress =
    '<div class="card">' +
      '<div style="display:flex;justify-content:space-between;font-size:13px;color:#93A6BF">' +
        '<span>تقدمك في الكورس</span><span>' + ar(doneCount) + ' من ' + ar(ls.length) + ' درس</span>' +
      '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
    '</div>';

  var rows = "";
  for (var k = 0; k < ls.length; k++) {
    var l = ls[k];
    rows +=
      '<div class="row ' + (p.done[l.id] ? "done" : "") + '" data-act="open" data-id="' + esc(l.id) + '">' +
        '<div class="num">' + (p.done[l.id] ? "✓" : ar(k + 1)) + '</div>' +
        '<div class="t"><b>' + esc(l.title) + '</b><span>' + esc(l.chapter || "") + '</span></div>' +
      '</div>';
  }

  return hero + progress + '<h3 class="sec">كل الدروس</h3><div class="list">' + rows + '</div>';
}

function lessonHTML(L) {
  if (!L) return '<div class="empty">الدرس مش موجود.</div>';
  var p = prog();
  var ans = p.ans[L.id] || {};
  var h = '<button class="back" data-act="home">→ رجوع للرئيسية</button>';
  h += '<div class="card">' +
        '<h2 style="margin:0 0 6px;font-size:20px">' + esc(L.title) + '</h2>' +
        '<p class="chapter" style="margin:0;color:#93A6BF;font-size:13px">' + esc(L.chapter || "") + '</p>' +
        (L.video ? '<div class="btn-row"><a class="btn btn-main" href="' + esc(L.video) + '">▶ اتفرج على الشرح</a></div>' +
          '<p class="note">' + esc(L.video_title || "") + (L.duration ? " · " + esc(L.duration) : "") + '</p>' : '') +
       '</div>';

  if (L.links && L.links.length) {
    h += '<div class="card"><h3 style="margin:0 0 10px;font-size:15px;color:#40E0D0">فيديوهات تانية للدرس</h3>';
    for (var li = 0; li < L.links.length; li++) {
      var lk = L.links[li];
      h += '<a class="btn btn-ghost btn-sm" style="margin-bottom:8px" href="' + esc(lk.url) + '">▶ ' + esc(lk.label) + '</a>';
    }
    h += '</div>';
  }

  if (L.summary && L.summary.length) {
    h += '<div class="card"><h3 style="margin:0 0 10px;font-size:15px;color:#40E0D0">الملخص</h3><ul class="sum">';
    for (var i = 0; i < L.summary.length; i++) h += '<li>' + esc(L.summary[i]) + '</li>';
    h += '</ul></div>';
  }

  if (L.formulas && L.formulas.length) {
    h += '<div class="card"><h3 style="margin:0 0 10px;font-size:15px;color:#40E0D0">القوانين</h3><div class="formulas">';
    for (var f = 0; f < L.formulas.length; f++) h += '<span class="fm">' + esc(L.formulas[f]) + '</span>';
    h += '</div></div>';
  }

  var qs = L.questions || [];
  if (qs.length) {
    h += '<h3 class="sec">أسئلة على الدرس (' + ar(qs.length) + ')</h3>';
    for (var qi = 0; qi < qs.length; qi++) {
      var q = qs[qi];
      var chosen = (ans[qi] !== undefined) ? ans[qi] : null;
      var answered = chosen !== null;
      h += '<div class="q"><div class="qh"><div class="qn">' + ar(qi + 1) + '</div>' +
           '<div class="qt">' + esc(q.q) + '</div></div>';
      for (var c = 0; c < (q.choices || []).length; c++) {
        var cls = "opt";
        if (answered) {
          if (c === q.answer) cls += " right";
          else if (c === chosen) cls += " wrong";
        }
        h += '<button class="' + cls + '" data-act="ans" data-id="' + esc(L.id) + '" data-q="' + qi + '" data-c="' + c + '"' +
             (answered ? " disabled" : "") + '>' +
             '<span class="k">' + ["أ","ب","ج","د","هـ"][c] + '</span><span>' + esc(q.choices[c]) + '</span></button>';
      }
      if (answered) {
        var ok = chosen === q.answer;
        h += '<div class="exp">' + (ok ? '<span class="tag-ok">صح ✓</span> ' : '<span class="tag-no">غلط ✗</span> ') +
             '<b>الإجابة الصح:</b> ' + esc(["أ","ب","ج","د","هـ"][q.answer]) + ' — ' + esc(q.choices[q.answer]) +
             '<br>' + esc(q.explain || "") + '</div>';
      }
      h += '</div>';
    }
  }

  var doneBtn = p.done[L.id]
    ? '<button class="btn btn-ghost" data-act="undone" data-id="' + esc(L.id) + '">رجّعها كـ «لسه مخلصتهاش»</button>'
    : '<button class="btn btn-main" data-act="done" data-id="' + esc(L.id) + '">خلصت الدرس ✓</button>';
  h += '<div class="card">' + doneBtn + '</div>';
  return h;
}

/* ---------- events ---------- */
document.addEventListener("click", function (ev) {
  var el = ev.target;
  while (el && el !== document.body && !el.getAttribute("data-act")) el = el.parentNode;
  if (!el || el === document.body) return;
  var act = el.getAttribute("data-act");
  var id = el.getAttribute("data-id");

  if (act === "open") { go(id); }
  else if (act === "home") { go(null); }
  else if (act === "ans") {
    var qi = +el.getAttribute("data-q"), ci = +el.getAttribute("data-c");
    var p = prog();
    if (!p.ans[id]) p.ans[id] = {};
    if (p.ans[id][qi] === undefined) { p.ans[id][qi] = ci; saveProg(p); render(); }
  }
  else if (act === "done") {
    var p2 = prog(); p2.done[id] = true; saveProg(p2); go(null);
  }
  else if (act === "undone") {
    var p3 = prog(); delete p3.done[id]; saveProg(p3); render();
  }
}, false);

/* ---------- start ---------- */
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

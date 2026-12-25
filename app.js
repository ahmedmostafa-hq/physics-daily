/* ============================================================
   فيزياء كل يوم + إنجليزي — التطبيق بيقرأ المحتوى من ملف واحد على النت
   عشان تضيف درس جديد: عدّل الملف ده بس (feed.json) ومش محتاج
   تبني الـAPK تاني ولا تعيد التثبيت.
   ============================================================ */
var FEED_URL = (typeof window !== "undefined" && typeof window.FEED_OVERRIDE === "string" && window.FEED_OVERRIDE)
  ? window.FEED_OVERRIDE
  : "https://raw.githubusercontent.com/ahmedmostafa-hq/physics-daily/main/feed.json";

var CACHE_KEY = "phys_feed_v3";
var TS_KEY    = "phys_feed_ts_v3";
var PROG_KEY  = "phys_progress_v3";
var SUBJ_KEY  = "phys_subject_v1";

var STATE = { feed: null, source: "?", subject: "phys", lessonId: null, themeOpen: false };

var THEMES = [
  { id: "light",    name: "فاتح",            dots: ["#FBFAF8", "#2743C7", "#15181E"] },
  { id: "sepia",    name: "ورقي",            dots: ["#F5EDDF", "#9C4A16", "#2A2115"] },
  { id: "mist",     name: "رمادي هادي",      dots: ["#F3F5F7", "#0F6B6B", "#181C21"] },
  { id: "olive",    name: "أخضر فاتح",        dots: ["#F2F6F0", "#2F6B3A", "#17231A"] },
  { id: "night",    name: "ليلي",            dots: ["#12161F", "#6C8CFF", "#E9EEF6"] },
  { id: "oled",     name: "أسود",            dots: ["#000000", "#FFB020", "#F2F2F2"] },
  { id: "midnight", name: "أزرق داكن",        dots: ["#0E1A2B", "#38BDF8", "#E8F1FB"] },
  { id: "violet",   name: "بنفسجي",          dots: ["#17111F", "#B388FF", "#F0E8FA"] },
  { id: "ember",    name: "بني دافئ",         dots: ["#1B1613", "#E0A46B", "#F5ECE2"] },
  { id: "contrast", name: "تباين عالي",       dots: ["#FFFFFF", "#0033CC", "#000000"] }
];
var THEME_KEY = "phys_theme_v1";

function applyTheme(id) {
  var ok = false;
  for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) ok = true;
  if (!ok) id = "light";
  document.documentElement.setAttribute("data-theme", id);
  try { localStorage.setItem(THEME_KEY, id); } catch (e) {}
  STATE.theme = id;
}

/* ---------- storage ---------- */
function readJSON(k, dflt) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dflt; } catch (e) { return dflt; } }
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
  var savedTheme = localStorage.getItem(THEME_KEY);
  applyTheme(savedTheme || "light");
  var savedSubj = localStorage.getItem(SUBJ_KEY);
  if (savedSubj === "eng" || savedSubj === "phys") STATE.subject = savedSubj;
  fetchFeed().then(function (fresh) {
    if (fresh) { STATE.feed = fresh; STATE.source = "remote"; }
    else if (cached) { STATE.feed = cached; STATE.source = "cache"; }
    else { STATE.feed = window.FALLBACK_FEED; STATE.source = "bundled"; }
    render();
  });
}

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
var AR_DIGITS = ["٠","١","٢","٣","٤","٥","٦","٧","٨","٩"];
function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; }); }
function fmtDate(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  var months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  return ar(d.getDate()) + " " + months[d.getMonth()] + " " + ar(d.getFullYear());
}
function listFor(subj) {
  if (!STATE.feed) return [];
  if (subj === "eng") return (STATE.feed.english && STATE.feed.english.lessons) || [];
  return STATE.feed.lessons || [];
}
function lessonById(id) {
  var all = listFor("phys").concat(listFor("eng"));
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}
function subjectOfLesson(L) { return L && String(L.id).indexOf("en-") === 0 ? "eng" : "phys"; }
function todayLesson(subj) {
  var p = prog(), ls = listFor(subj);
  for (var i = 0; i < ls.length; i++) if (!p.done[ls[i].id]) return { lesson: ls[i], index: i, allDone: false };
  return ls.length ? { lesson: ls[ls.length - 1], index: ls.length - 1, allDone: true } : null;
}
function doneCountFor(subj) {
  var p = prog(), ls = listFor(subj), n = 0;
  for (var i = 0; i < ls.length; i++) if (p.done[ls[i].id]) n++;
  return n;
}
function go(lessonId) { STATE.lessonId = lessonId; render(); }
function setSubject(s) { STATE.subject = s; STATE.lessonId = null; localStorage.setItem(SUBJ_KEY, s); render(); }

/* ---------- render ---------- */
function render(keepScroll) {
  var v = document.getElementById("view");
  if (!STATE.feed) return;
  var tabs = tabsHTML();
  if (STATE.lessonId) v.innerHTML = tabs + lessonHTML(lessonById(STATE.lessonId));
  else v.innerHTML = tabs + homeHTML();
  if (STATE.themeOpen) v.innerHTML += sheetHTML();
  if (!keepScroll) window.scrollTo(0, 0);
  renderChrome();
}

function tabsHTML() {
  var eng = listFor("eng").length;
  return '<div class="tabs">' +
    '<button data-act="subj" data-subj="phys" class="' + (STATE.subject === "phys" ? "on" : "") + '">فيزياء</button>' +
    '<button data-act="subj" data-subj="eng" class="' + (STATE.subject === "eng" ? "on" : "") + '"' +
      (eng ? "" : ' disabled style="opacity:.45"') + '>إنجليزي</button>' +
    '</div>';
}

function renderChrome() {
  var ls = listFor(STATE.subject), n = doneCountFor(STATE.subject);
  var pct = ls.length ? Math.round(n / ls.length * 100) : 0;
  document.getElementById("ringTxt").textContent = ar(n) + " / " + ar(ls.length) + " درس";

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

function sheetHTML() {
  var h = '<div class="sheet-wrap" data-act="theme-close"><div class="sheet" data-act="none">' +
          '<h4>الثيم</h4><p class="hint">اختار اللي يريح عينك. اختيارك بيتحفظ على الجهاز.</p>';
  for (var i = 0; i < THEMES.length; i++) {
    var t = THEMES[i];
    h += '<button class="thm ' + (STATE.theme === t.id ? "on" : "") + '" data-act="pick" data-theme="' + t.id + '">' +
         '<span>' + esc(t.name) + '</span><span class="dots">' +
         '<i style="background:' + t.dots[0] + '"></i><i style="background:' + t.dots[1] + '"></i><i style="background:' + t.dots[2] + '"></i>' +
         '</span></button>';
  }
  return h + '</div></div>';
}

function homeHTML() {
  var subj = STATE.subject;
  var ls = listFor(subj), t = todayLesson(subj);
  if (!t) return '<div class="empty">مفيش دروس في القسم ده لسه.</div>';
  var L = t.lesson, p = prog();
  var n = doneCountFor(subj), pct = ls.length ? Math.round(n / ls.length * 100) : 0;
  var label = subj === "eng" ? "إنجليزي النهاردة" : "درس النهاردة";

  var hero =
    '<div class="card hero">' +
      '<p class="eyebrow">' + (t.allDone ? "خلصت كل الدروس المتاحة 👏" : label) + '</p>' +
      '<h2>' + esc(L.title) + '</h2>' +
      '<p class="chapter">' + esc(L.chapter || "") + '</p>' +
      '<div class="meta">' +
        '<span class="chip">الدرس ' + ar(t.index + 1) + ' من ' + ar(ls.length) + '</span>' +
        (L.duration ? '<span class="chip">' + esc(L.duration) + '</span>' : '') +
        ((L.questions || []).length ? '<span class="chip">' + ar(L.questions.length) + ' أسئلة</span>' : '') +
        ((L.words || []).length ? '<span class="chip">' + ar(L.words.length) + ' كلمة</span>' : '') +
        (p.done[L.id] ? '<span class="chip gold">خلصته ✓</span>' : '') +
      '</div>' +
      (t.allDone ? '<p class="note">استنى درس بكرة، هينزل لوحده أول ما أضيفه.</p>' : '') +
      '<div class="btn-row"><button class="btn btn-main" data-act="open" data-id="' + esc(L.id) + '">افتح الدرس</button></div>' +
    '</div>';

  var progress =
    '<div class="card">' +
      '<div class="progress-top">' +
        '<span>' + (subj === "eng" ? "تقدمك في الإنجليزي" : "تقدمك في الفيزياء") + '</span>' +
        '<span>' + ar(n) + ' من ' + ar(ls.length) + ' درس</span>' +
      '</div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
    '</div>';

  var rows = "";
  for (var k = 0; k < ls.length; k++) {
    var l = ls[k];
    rows += '<div class="row ' + (p.done[l.id] ? "done" : "") + '" data-act="open" data-id="' + esc(l.id) + '">' +
        '<div class="num">' + (p.done[l.id] ? "✓" : ar(k + 1)) + '</div>' +
        '<div class="t"><b>' + esc(l.title) + '</b><span>' + esc(l.chapter || "") + '</span></div>' +
      '</div>';
  }
  return hero + progress + '<h3 class="sec">كل الدروس</h3><div class="list">' + rows + '</div>';
}

function wordsHTML(words) {
  var h = '<div class="card" style="padding:6px 12px"><h3 style="margin:12px 0 6px;font-size:15px;color:#40E0D0">كلمات النهاردة</h3>';
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    h += '<div class="word"><span class="en">' + esc(w.en) + '</span>' +
         '<span class="ar">' + esc(w.ar) + '</span>' +
         (w.ex ? '<span class="ex">' + esc(w.ex) + '</span>' : '') + '</div>';
  }
  return h + '</div>';
}

function lessonHTML(L) {
  if (!L) return '<div class="empty">الدرس مش موجود.</div>';
  var p = prog(), ans = p.ans[L.id] || {};
  var h = '<button class="back" data-act="home">→ رجوع للرئيسية</button>';

  h += '<div class="card">' +
        '<h2 style="margin:0 0 6px;font-size:20px">' + esc(L.title) + '</h2>' +
        '<p class="chapter" style="margin:0;color:#93A6BF;font-size:13px">' + esc(L.chapter || "") + '</p>' +
        (L.video ? '<div class="btn-row"><a class="btn btn-main" href="' + esc(L.video) + '">▶ اتفرج على الشرح</a></div>' +
          '<p class="note">' + esc(L.video_title || "") + (L.duration ? " · " + esc(L.duration) : "") + '</p>' : '') +
       '</div>';

  if (L.words && L.words.length) h += wordsHTML(L.words);

  if (L.explain) {
    var paras = (typeof L.explain === "string") ? [L.explain] : L.explain;
    h += '<div class="card"><h3 class="h3card">الشرح</h3>';
    for (var pi = 0; pi < paras.length; pi++) h += '<p class="para">' + esc(paras[pi]) + '</p>';
    h += '</div>';
  }

  if (L.patterns && L.patterns.length) {
    h += '<div class="card"><h3 class="h3card">أفكار الحل</h3>';
    for (var ti = 0; ti < L.patterns.length; ti++) {
      var pat = L.patterns[ti];
      h += '<div class="pat"><b>' + esc(pat.title || "") + '</b>';
      if (pat.steps && pat.steps.length) {
        h += '<ol class="steps">';
        for (var si = 0; si < pat.steps.length; si++) h += '<li>' + esc(pat.steps[si]) + '</li>';
        h += '</ol>';
      }
      h += '</div>';
    }
    h += '</div>';
  }

  if (L.solved && L.solved.length) {
    h += '<h3 class="sec">مسائل محلولة (' + ar(L.solved.length) + ')</h3>';
    for (var wi = 0; wi < L.solved.length; wi++) {
      var sv = L.solved[wi];
      h += '<div class="card"><div class="qtext">' + esc(sv.q || "") + '</div>';
      if (sv.steps && sv.steps.length) {
        h += '<ol class="steps">';
        for (var sj = 0; sj < sv.steps.length; sj++) h += '<li>' + esc(sv.steps[sj]) + '</li>';
        h += '</ol>';
      }
      if (sv.answer) h += '<div class="exp" style="margin-top:12px;padding-top:12px">' + esc(sv.answer) + '</div>';
      h += '</div>';
    }
  }

  if (L.links && L.links.length) {
    h += '<div class="card"><h3 style="margin:0 0 10px;font-size:15px;color:#40E0D0">فيديوهات تانية للدرس</h3>';
    for (var li = 0; li < L.links.length; li++)
      h += '<a class="btn btn-ghost btn-sm" style="margin-bottom:8px" href="' + esc(L.links[li].url) + '">▶ ' + esc(L.links[li].label) + '</a>';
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
    h += '<h3 class="sec">' + (L.words ? "اختبر نفسك" : "أسئلة على الدرس") + ' (' + ar(qs.length) + ')</h3>';
    for (var qi = 0; qi < qs.length; qi++) {
      var q = qs[qi];
      var chosen = (ans[qi] !== undefined) ? ans[qi] : null;
      var answered = chosen !== null;
      h += '<div class="q"><div class="qh"><div class="qn">' + ar(qi + 1) + '</div><div class="qt">' + esc(q.q) + '</div></div>';
      for (var c = 0; c < (q.choices || []).length; c++) {
        var cls = "opt";
        if (answered) { if (c === q.answer) cls += " right"; else if (c === chosen) cls += " wrong"; }
        h += '<button class="' + cls + '" data-act="ans" data-id="' + esc(L.id) + '" data-q="' + qi + '" data-c="' + c + '"' +
             (answered ? " disabled" : "") + '>' +
             '<span class="k">' + ["أ","ب","ج","د","هـ"][c] + '</span><span>' + esc(q.choices[c]) + '</span></button>';
      }
      if (answered) {
        var ok = chosen === q.answer;
        h += '<div class="exp">' + (ok ? '<span class="tag-ok">إجابة صح ✓</span>' : '<span class="tag-no">إجابة غلط ✗</span>') +
             '<div style="margin-top:6px"><b>الإجابة الصح:</b> ' + esc(["أ","ب","ج","د","هـ"][q.answer]) + ' — ' + esc(q.choices[q.answer]) + '</div>' +
             '<div style="margin-top:8px">' + esc(q.explain || "") + '</div></div>';
      }
      h += '</div>';
    }
  }

  h += '<div class="actionbar">' + (p.done[L.id]
    ? '<button class="btn btn-ghost" data-act="undone" data-id="' + esc(L.id) + '">رجّعها كـ «لسه مخلصتهاش»</button>'
    : '<button class="btn btn-main" data-act="done" data-id="' + esc(L.id) + '">خلصت الدرس ✓</button>') + '</div>';
  return h;
}

/* ---------- events ---------- */
document.addEventListener("click", function (ev) {
  var el = ev.target;
  while (el && el !== document.body && !el.getAttribute("data-act")) el = el.parentNode;
  if (!el || el === document.body) return;
  var act = el.getAttribute("data-act");
  var id = el.getAttribute("data-id");

  if (act === "theme") { STATE.themeOpen = true; render(true); }
  else if (act === "theme-close") {
    if (ev.target === el) { STATE.themeOpen = false; render(true); }
  }
  else if (act === "none") { }
  else if (act === "pick") {
    applyTheme(el.getAttribute("data-theme"));
    STATE.themeOpen = false;
    render(true);
  }
  else if (act === "subj") { setSubject(el.getAttribute("data-subj")); }
  else if (act === "open") {
    var L = lessonById(id);
    STATE.subject = subjectOfLesson(L);
    localStorage.setItem(SUBJ_KEY, STATE.subject);
    go(id);
  }
  else if (act === "home") { go(null); }
  else if (act === "ans") {
    var qi = +el.getAttribute("data-q"), ci = +el.getAttribute("data-c");
    var p = prog();
    if (!p.ans[id]) p.ans[id] = {};
    if (p.ans[id][qi] === undefined) {
      p.ans[id][qi] = ci; saveProg(p);
      var y = window.scrollY; render(true); window.scrollTo(0, y);
    }
  }
  else if (act === "done") { var p2 = prog(); p2.done[id] = true; saveProg(p2); go(null); }
  else if (act === "undone") { var p3 = prog(); delete p3.done[id]; saveProg(p3); render(); }
}, false);

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

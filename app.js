/* ============================================================
   فيزياء كل يوم + إنجليزي — التطبيق بيقرأ المحتوى من ملف واحد على النت
   عشان تضيف درس جديد: عدّل الملف ده بس (feed.json) ومش محتاج
   تبني الـAPK تاني ولا تعيد التثبيت.
   ============================================================ */
var FEED_URL = (typeof window !== "undefined" && typeof window.FEED_OVERRIDE === "string" && window.FEED_OVERRIDE)
  ? window.FEED_OVERRIDE
  : "https://raw.githubusercontent.com/ahmedmostafa-hq/physics-daily/main/feed.json";

var INDEX_URL = (typeof window !== "undefined" && typeof window.INDEX_OVERRIDE === "string" && window.INDEX_OVERRIDE)
  ? window.INDEX_OVERRIDE
  : "https://raw.githubusercontent.com/ahmedmostafa-hq/physics-daily/main/index.json";
var IDX_KEY = "phys_index_v1";
var LESSON_KEY = "phys_lesson_v1:";
var CACHE_KEY = "phys_feed_v3";
var TS_KEY    = "phys_feed_ts_v3";
var PROG_KEY  = "phys_progress_v3";
var SUBJ_KEY  = "phys_subject_v1";

var STATE = { feed: null, source: "?", subject: "phys", lessonId: null, setId: null, themeOpen: false };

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

/* ---------- الفهرس + ملف لكل درس ---------- */
function fetchText(url, ms) {
  return new Promise(function (resolve) {
    var done = false;
    var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms || 9000);
    try {
      fetch(url + (url.indexOf("?") >= 0 ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.text(); })
        .then(function (t) { if (!done) { done = true; clearTimeout(timer); resolve(t); } })
        .catch(function () { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    } catch (e) { if (!done) { done = true; clearTimeout(timer); resolve(null); } }
  });
}
function entryVersion(e) {
  if (e.version !== undefined) return String(e.version);
  if (e.hash !== undefined) return String(e.hash);
  if (e.v !== undefined) return String(e.v);
  return "";
}
function lessonUrl(e) {
  try {
    if (e.file) return new URL(e.file, INDEX_URL).href;
    return new URL("lessons/" + e.id + ".json", INDEX_URL).href;
  } catch (err) { return "lessons/" + e.id + ".json"; }
}
function cacheGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function cacheSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

function orderOf(l) {
  var o = l && l.order;
  if (o === null || o === undefined || o === "") return null;
  var n = Number(o);
  return isNaN(n) ? null : n;
}
function sortLessons(arr) {
  arr = arr || [];
  var any = false, i;
  for (i = 0; i < arr.length; i++) if (orderOf(arr[i]) !== null) { any = true; break; }
  if (!any) return arr;
  var box = [];
  for (i = 0; i < arr.length; i++) box.push({ l: arr[i], i: i, o: orderOf(arr[i]) });
  box.sort(function (a, b) {
    var ao = a.o === null ? 1e9 : a.o, bo = b.o === null ? 1e9 : b.o;
    if (ao !== bo) return ao - bo;
    return a.i - b.i;
  });
  var out = [];
  for (i = 0; i < box.length; i++) out.push(box[i].l);
  return out;
}
function normalizeFeed(f) {
  if (!f) return f;
  f.lessons = sortLessons(f.lessons || []);
  if (f.english) f.english.lessons = sortLessons(f.english.lessons || []);
  return f;
}

function assembleFeed(idx, dataById) {
  var phys = [], eng = [];
  for (var i = 0; i < idx.lessons.length; i++) {
    var e = idx.lessons[i], d = dataById[e.id];
    if (!d) continue;
    if (!d.id) d.id = e.id;
    if (!d.title && e.title) d.title = e.title;
    if (!d.chapter && e.chapter) d.chapter = e.chapter;
    var isEng = (e.kind === "english") || String(e.id).indexOf("en-") === 0;
    if (isEng) eng.push(d); else phys.push(d);
  }
  if (!phys.length && !eng.length) return null;
  return normalizeFeed({ updated: idx.updated || "", course: idx.course || {}, lessons: phys, english: { lessons: eng } });
}

function loadFromIndex() {
  return fetchText(INDEX_URL, 9000).then(function (txt) {
    if (!txt) return null;
    var idx;
    try { idx = JSON.parse(txt); } catch (e) { return null; }
    if (!idx || !idx.lessons || !idx.lessons.length) return null;
    cacheSet(IDX_KEY, idx);

    var dataById = {}, need = [], i;
    for (i = 0; i < idx.lessons.length; i++) {
      var e = idx.lessons[i], ver = entryVersion(e), c = cacheGet(LESSON_KEY + e.id);
      if (c && c.data && (ver === "" || c.ver === ver)) dataById[e.id] = c.data;
      else need.push(e);
    }
    if (!need.length) return assembleFeed(idx, dataById);

    function loadOne(e) {
      return fetchText(lessonUrl(e), 12000).then(function (t) {
        if (!t) { var c2 = cacheGet(LESSON_KEY + e.id); return c2 ? c2.data : null; }
        var d;
        try { d = JSON.parse(t); } catch (err) { return null; }
        cacheSet(LESSON_KEY + e.id, { ver: entryVersion(e), data: d });
        return d;
      });
    }
    return new Promise(function (resolve) {
      var active = 0, next = 0, left = need.length;
      function pump() {
        while (active < 3 && next < need.length) {
          (function (e2) {
            active++;
            loadOne(e2).then(function (d) { if (d) dataById[e2.id] = d; })
              .then(function () { active--; left--; if (!left) resolve(assembleFeed(idx, dataById)); else pump(); });
          })(need[next++]);
        }
      }
      pump();
    });
  });
}

function feedFromCacheOnly() {
  var idx = cacheGet(IDX_KEY);
  if (!idx || !idx.lessons || !idx.lessons.length) return null;
  var dataById = {};
  for (var i = 0; i < idx.lessons.length; i++) {
    var c = cacheGet(LESSON_KEY + idx.lessons[i].id);
    if (c && c.data) dataById[idx.lessons[i].id] = c.data;
  }
  return assembleFeed(idx, dataById);
}

function boot() {
  var cached = cachedFeed();
  var savedTheme = localStorage.getItem(THEME_KEY);
  applyTheme(savedTheme || "light");
  var savedSubj = localStorage.getItem(SUBJ_KEY);
  if (savedSubj === "eng" || savedSubj === "phys" || savedSubj === "qs") STATE.subject = savedSubj;
  loadFromIndex().then(function (indexed) {
    if (indexed) { STATE.feed = indexed; STATE.source = "index"; render(); return; }
    var cachedIdxFeed = feedFromCacheOnly();
    if (cachedIdxFeed) { STATE.feed = cachedIdxFeed; STATE.source = "cache"; render(); return; }
    fetchFeed().then(function (fresh) {
      if (fresh) { STATE.feed = fresh; STATE.source = "remote"; }
      else if (cached) { STATE.feed = cached; STATE.source = "cache"; }
      else { STATE.feed = window.FALLBACK_FEED; STATE.source = "bundled"; }
      render();
    });
  });
}

/* ---------- السلسلة اليومية ---------- */
function localDate(d) {
  d = d || new Date();
  var m = d.getMonth() + 1, dd = d.getDate();
  return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (dd < 10 ? "0" + dd : dd);
}
function dayKeyOffset(n) { var d = new Date(); d.setDate(d.getDate() - n); return localDate(d); }
function markDay() {
  var p = prog(); if (!p.days) p.days = {};
  p.days[localDate()] = 1; saveProg(p);
}
function streakInfo() {
  var p = prog(), days = p.days || {};
  var activeToday = !!days[dayKeyOffset(0)];
  var count = 0, grace = false, any = false;
  for (var k in days) if (days.hasOwnProperty(k)) { any = true; break; }
  if (activeToday) { var i = 0; while (days[dayKeyOffset(i)]) { count++; i++; } }
  else if (days[dayKeyOffset(1)]) { grace = true; var j = 1; while (days[dayKeyOffset(j)]) { count++; j++; } }
  return { count: count, grace: grace, activeToday: activeToday, any: any };
}
function weekStripHTML() {
  var p = prog(), days = p.days || {};
  var names = ["ح","ن","ث","ر","خ","ج","س"];
  var h = '<div class="week">';
  for (var i = 6; i >= 0; i--) {
    var d = new Date(); d.setDate(d.getDate() - i);
    var cls = "wd";
    if (i === 0) cls += " today";
    if (days[localDate(d)]) cls += " on";
    h += '<div class="' + cls + '"><i></i><span>' + names[d.getDay()] + '</span></div>';
  }
  return h + '</div>';
}
function streakHTML() {
  var s = streakInfo(), txt;
  if (s.count > 0 && s.grace) txt = ar(s.count) + " أيام ورا بعض · متبقي يوم";
  else if (s.count > 0) txt = ar(s.count) + (s.count === 1 ? " يوم" : " أيام") + " ورا بعض";
  else if (s.any) txt = "ابدأ من جديد";
  else txt = "ابدأ سلسلتك النهاردة";
  return '<div class="streak"><div class="streak-t"><span class="spark"></span>' + txt + '</div>' + weekStripHTML() + '</div>';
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
function go(lessonId) { STATE.lessonId = lessonId; STATE.setId = null; render(); }
function openSet(id) { STATE.setId = id; STATE.lessonId = null; render(); }
function setSubject(s) { STATE.subject = s; STATE.lessonId = null; STATE.setId = null; localStorage.setItem(SUBJ_KEY, s); render(); }

/* ---------- render ---------- */
function render(keepScroll) {
  var v = document.getElementById("view");
  if (!STATE.feed) return;
  normalizeFeed(STATE.feed);
  var tabs = tabsHTML();
  if (STATE.setId) v.innerHTML = tabs + setPageHTML(setById(STATE.setId));
  else if (STATE.subject === "qs") v.innerHTML = tabs + setsListHTML();
  else if (STATE.lessonId) v.innerHTML = tabs + lessonHTML(lessonById(STATE.lessonId));
  else v.innerHTML = tabs + homeHTML();
  if (STATE.themeOpen) v.innerHTML += sheetHTML();
  if (!keepScroll) window.scrollTo(0, 0);
  var simNodes = v.querySelectorAll(".sim");
  for (var si3 = 0; si3 < simNodes.length; si3++) simRecalc(simNodes[si3]);
  renderChrome();
}

function tabsHTML() {
  var eng = listFor("eng").length;
  return '<div class="tabs">' +
    '<button data-act="subj" data-subj="phys" class="' + (STATE.subject === "phys" ? "on" : "") + '">فيزياء</button>' +
    '<button data-act="subj" data-subj="qs" class="' + (STATE.subject === "qs" ? "on" : "") + '">أسئلة</button>' +
    '<button data-act="subj" data-subj="eng" class="' + (STATE.subject === "eng" ? "on" : "") + '"' +
      (eng ? "" : ' disabled style="opacity:.45"') + '>إنجليزي</button>' +
    '</div>';
}

function renderChrome() {
  if (STATE.subject === "qs") {
    var setsR = allSets(), ansR = 0, totR = 0;
    for (var ri = 0; ri < setsR.length; ri++) { ansR += answeredIn(setsR[ri].id); totR += setsR[ri].questions.length; }
    document.getElementById("ringTxt").textContent = ar(ansR) + " / " + ar(totR) + " سؤال";
    return;
  }
  var ls = listFor(STATE.subject), n = doneCountFor(STATE.subject);
  var pct = ls.length ? Math.round(n / ls.length * 100) : 0;
  document.getElementById("ringTxt").textContent = ar(n) + " / " + ar(ls.length) + " درس";

  var f = STATE.feed || {};
  var srcLabel = STATE.source === "index" ? "مفهرس" : (STATE.source === "remote" ? "متصل" : (STATE.source === "cache" ? "من الكاش" : "نسخة مدمجة"));
  var srcClass = (STATE.source === "index" || STATE.source === "remote") ? "live" : "cache";
  document.getElementById("foot").innerHTML =
    '<div><span class="pill ' + srcClass + '">' + srcLabel + '</span> ' +
    '<span class="pill">آخر تحديث: ' + esc(fmtDate(f.updated) || "—") + '</span></div>' +
    '<div style="margin-top:8px">المحتوى بيتحدث لوحده من غير تحديث التطبيق.<br>' +
    'مصدر الدروس: <code>' + esc(STATE.source === "index" ? INDEX_URL : FEED_URL) + '</code></div>' +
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
      streakHTML() +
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

function levelBadge(lv) {
  if (!lv) return "";
  var cls = "lv";
  if (lv.indexOf("سهل") === 0) cls += " easy";
  else if (lv.indexOf("متوسط") === 0) cls += " mid";
  else if (lv.indexOf("صعب") === 0) cls += " hard";
  return '<span class="' + cls + '">' + esc(lv) + '</span>';
}

/* شكل السؤال: مسار نسبي من نفس قاعدة index.json (زي "figures/fig-2026-1-q3.png") */
function figureURL(p) {
  try { return new URL(String(p), INDEX_URL).href; } catch (e) { return String(p); }
}
function figureHTML(q) {
  if (!q || !q.figure) return "";
  var cap = q.figure_caption ? String(q.figure_caption) : "";
  return '<figure class="qfig"><img src="' + esc(figureURL(q.figure)) + '" alt="' + esc(cap || "شكل السؤال") +
         '" decoding="async" onerror="var f=this.closest(\'figure\');if(f)f.style.display=\'none\'">' +
         (cap ? '<figcaption class="figcap">' + esc(cap) + '</figcaption>' : '') + '</figure>';
}

function qHTML(id, qi, q, chosen) {
  var answered = (chosen !== null && chosen !== undefined);
  var h = '<div class="q"><div class="qh"><div class="qn">' + ar(qi + 1) + '</div>' +
          '<div class="qt">' + esc(q.q) + '</div></div>';
  if (q.level || q.source) {
    h += '<div class="qmeta">' + levelBadge(q.level) +
         (q.source ? '<span class="src">' + esc(q.source) + '</span>' : '') + '</div>';
  }
  h += figureHTML(q);
  for (var c = 0; c < (q.choices || []).length; c++) {
    var cls = "opt";
    if (answered) { if (c === q.answer) cls += " right"; else if (c === chosen) cls += " wrong"; }
    h += '<button class="' + cls + '" data-act="ans" data-id="' + esc(id) + '" data-q="' + qi + '" data-c="' + c + '"' +
         (answered ? " disabled" : "") + '>' +
         '<span class="k">' + ["أ","ب","ج","د","هـ"][c] + '</span><span>' + esc(q.choices[c]) + '</span></button>';
  }
  if (answered) {
    var ok = chosen === q.answer;
    h += '<div class="exp">' + (ok ? '<span class="tag-ok">إجابة صح ✓</span>' : '<span class="tag-no">إجابة غلط ✗</span>') +
         '<div style="margin-top:6px"><b>الإجابة الصح:</b> ' + esc(["أ","ب","ج","د","هـ"][q.answer]) + ' — ' + esc(q.choices[q.answer]) + '</div>' +
         '<div style="margin-top:8px">' + esc(q.explain || "") + '</div></div>';
  }
  return h + '</div>';
}

function questionsHTML(L, qs, ans, id) {
  if (!qs || !qs.length) return "";
  id = id || L.id;
  var answeredCount = 0;
  var h = '<h3 class="sec">' + (L.words ? "اختبر نفسك" : "أسئلة على الدرس") + ' (' + ar(qs.length) + ')</h3>';
  for (var qi = 0; qi < qs.length; qi++) {
    var chosen = (ans[qi] !== undefined) ? ans[qi] : null;
    if (chosen !== null) answeredCount++;
    h += qHTML(id, qi, qs[qi], chosen);
  }
  h += '<div class="qfoot"><span class="qprog">' + ar(answeredCount) + ' من ' + ar(qs.length) + '</span>' +
       (answeredCount ? '<button class="reset" data-act="reset" data-id="' + esc(id) + '">↺ أعد الحل</button>' : '') +
       '</div>';
  return h;
}

function lessonSets(L) {
  var out = [], bs = L.blocks || [];
  for (var j = 0; j < bs.length; j++) {
    var b = bs[j];
    if (b && b.type === "questions" && b.sets && b.sets.length) {
      for (var k = 0; k < b.sets.length; k++) {
        var st = b.sets[k], qs = st.items || st.questions || [];
        if (!qs.length) continue;
        out.push({ id: L.id + "#s" + (k + 1), title: st.title || (L.title + " — مجموعة " + ar(k + 1)), questions: qs });
      }
    }
  }
  return out;
}

function lessonQuestionsHTML(L) {
  var sets = lessonSets(L);
  if (!sets.length) return "";
  var h = '<h3 class="sec">أسئلة المحاضرة</h3>';
  for (var i = 0; i < sets.length; i++) {
    var st = sets[i], ans = prog().ans[st.id] || {};
    var done = answeredIn(st.id), total = st.questions.length;
    var pct = total ? Math.round(done / total * 100) : 0;
    h += '<div class="card sethead"><b>' + esc(st.title) + '</b>' +
         '<div class="progress-top" style="margin-top:8px"><span>حليت</span><span>' + ar(done) + ' من ' + ar(total) + '</span></div>' +
         '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    for (var qi = 0; qi < total; qi++) {
      var chosen = (ans[qi] !== undefined) ? ans[qi] : null;
      h += qHTML(st.id, qi, st.questions[qi], chosen);
    }
    h += '<div class="qfoot"><span class="qprog">' + ar(done) + ' من ' + ar(total) + '</span>' +
         (done ? '<button class="reset" data-act="reset" data-id="' + esc(st.id) + '">↺ أعد الحل</button>' : '') + '</div>';
  }
  return h;
}

function allSets() {
  var out = [], ls = listFor("phys");
  for (var i = 0; i < ls.length; i++) {
    var L = ls[i], bs = L.blocks || [], found = false;
    for (var j = 0; j < bs.length; j++) {
      var b = bs[j];
      if (b && b.type === "questions") {
        found = true;
        var sets = b.sets || [];
        if (sets.length) {
          for (var k = 0; k < sets.length; k++) {
            var st = sets[k], qs = st.items || st.questions || [];
            if (!qs.length) continue;
            out.push({ id: L.id + "#s" + (k + 1), title: st.title || (L.title + " — مجموعة " + ar(k + 1)),
                       chapter: L.chapter || "", lessonTitle: L.title, questions: qs });
          }
        } else {
          var flat = b.items || L.questions || [];
          if (flat.length) out.push({ id: L.id + "#bank", title: L.title, chapter: L.chapter || "", lessonTitle: L.title, questions: flat });
        }
      }
    }
    if (!found && L.questions && L.questions.length) {
      out.push({ id: L.id + "#bank", title: L.title, chapter: L.chapter || "", lessonTitle: L.title, questions: L.questions });
    }
  }
  return out;
}
function setById(id) {
  var all = allSets();
  for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
  return null;
}
function answeredIn(id) {
  var p = prog(), a = p.ans[id] || {}, n = 0;
  for (var k in a) if (a.hasOwnProperty(k)) n++;
  return n;
}
function setsListHTML() {
  var sets = allSets(), p = prog();
  if (!sets.length) return '<div class="empty">مفيش مجموعات أسئلة لسه.</div>';
  var h = '<div class="card"><div class="progress-top"><span>أسئلة المحاضرات</span><span>' + ar(sets.length) + ' مجموعات</span></div>' +
          '<div class="note">الأسئلة موجودة كمان في آخر كل محاضرة. من هنا توصلها بسرعة.</div></div>';
  var lastLesson = null;
  for (var i = 0; i < sets.length; i++) {
    var s = sets[i], done = answeredIn(s.id), total = s.questions.length;
    var pct = total ? Math.round(done / total * 100) : 0;
    if (s.lessonTitle !== lastLesson) {
      lastLesson = s.lessonTitle;
      h += '<h3 class="sec">' + esc(s.lessonTitle || "") + '</h3><div class="list">';
    }
    h += '<div class="row setrow" data-act="open-set" data-id="' + esc(s.id) + '">' +
         '<div class="t"><b>' + esc(s.title) + '</b>' +
         '<div class="bar mini"><i style="width:' + pct + '%"></i></div></div>' +
         '<div class="setprog">' + (p.done[s.id] ? "✓ " : "") + ar(done) + ' من ' + ar(total) + '</div></div>';
    var next = sets[i + 1];
    if (!next || next.lessonTitle !== s.lessonTitle) h += '</div>';
  }
  return h;
}
function setPageHTML(set) {
  if (!set) return '<div class="empty">المجموعة مش موجودة.</div>';
  var p = prog(), ans = p.ans[set.id] || {};
  var done = answeredIn(set.id), total = set.questions.length;
  var pct = total ? Math.round(done / total * 100) : 0;
  var h = '<button class="back" data-act="sets">→ كل المجموعات</button>';
  h += '<div class="card"><h2 style="margin:0 0 6px;font-size:20px">' + esc(set.title) + '</h2>' +
       '<p class="chapter" style="margin:0 0 12px;color:var(--ink2);font-size:13px">' + esc(set.chapter) + '</p>' +
       '<div class="progress-top"><span>حليت</span><span>' + ar(done) + ' من ' + ar(total) + '</span></div>' +
       '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
  h += '<h3 class="sec">الأسئلة (' + ar(total) + ')</h3>';
  for (var qi = 0; qi < set.questions.length; qi++) {
    var chosen = (ans[qi] !== undefined) ? ans[qi] : null;
    h += qHTML(set.id, qi, set.questions[qi], chosen);
  }
  h += '<div class="qfoot"><span class="qprog">' + ar(done) + ' من ' + ar(total) + '</span>' +
       (done ? '<button class="reset" data-act="reset" data-id="' + esc(set.id) + '">↺ أعد الحل</button>' : '') + '</div>';
  h += '<div class="actionbar">' + (p.done[set.id]
    ? '<button class="btn btn-ghost" data-act="undone-set" data-id="' + esc(set.id) + '">رجّعها كـ «لسه مخلصتهاش»</button>'
    : '<button class="btn btn-main" data-act="done-set" data-id="' + esc(set.id) + '">خلصت المجموعة ✓</button>') + '</div>';
  return h;
}

/* ---------- محرّكات تفاعلية ---------- */
var SIMS = {
  ohm_I: {
    formula: "I = V ÷ R", outLabel: "شدة التيار", outUnit: "أمبير",
    inputs: [
      { key: "V", label: "فرق الجهد V", unit: "فولت", min: 0, max: 24, step: 0.5, def: 12 },
      { key: "R", label: "المقاومة R", unit: "أوم", min: 1, max: 100, step: 1, def: 20 }
    ],
    calc: function (v) { return v.V / v.R; }
  },
  ohm_V: {
    formula: "V = I × R", outLabel: "فرق الجهد", outUnit: "فولت",
    inputs: [
      { key: "I", label: "شدة التيار I", unit: "أمبير", min: 0, max: 5, step: 0.1, def: 0.5 },
      { key: "R", label: "المقاومة R", unit: "أوم", min: 1, max: 100, step: 1, def: 20 }
    ],
    calc: function (v) { return v.I * v.R; }
  },
  ohm_R: {
    formula: "R = V ÷ I", outLabel: "المقاومة", outUnit: "أوم",
    inputs: [
      { key: "V", label: "فرق الجهد V", unit: "فولت", min: 0, max: 24, step: 0.5, def: 12 },
      { key: "I", label: "شدة التيار I", unit: "أمبير", min: 0.1, max: 5, step: 0.1, def: 0.5 }
    ],
    calc: function (v) { return v.V / v.I; }
  },
  p_vi: {
    formula: "P = V × I", outLabel: "القدرة", outUnit: "وات",
    inputs: [
      { key: "V", label: "فرق الجهد V", unit: "فولت", min: 0, max: 24, step: 0.5, def: 12 },
      { key: "I", label: "شدة التيار I", unit: "أمبير", min: 0, max: 5, step: 0.1, def: 2 }
    ],
    calc: function (v) { return v.V * v.I; }
  },
  p_i2r: {
    formula: "P = I² × R", outLabel: "القدرة", outUnit: "وات",
    inputs: [
      { key: "I", label: "شدة التيار I", unit: "أمبير", min: 0, max: 5, step: 0.1, def: 2 },
      { key: "R", label: "المقاومة R", unit: "أوم", min: 1, max: 100, step: 1, def: 10 }
    ],
    calc: function (v) { return v.I * v.I * v.R; }
  },
  series_r: {
    formula: "R_eq = R₁ + R₂", outLabel: "المقاومة المكافئة", outUnit: "أوم",
    inputs: [
      { key: "R1", label: "المقاومة الأولى R₁", unit: "أوم", min: 1, max: 100, step: 1, def: 10 },
      { key: "R2", label: "المقاومة التانية R₂", unit: "أوم", min: 1, max: 100, step: 1, def: 20 }
    ],
    calc: function (v) { return v.R1 + v.R2; }
  },
  parallel_r: {
    formula: "R_eq = (R₁ × R₂) ÷ (R₁ + R₂)", outLabel: "المقاومة المكافئة", outUnit: "أوم",
    inputs: [
      { key: "R1", label: "المقاومة الأولى R₁", unit: "أوم", min: 1, max: 100, step: 1, def: 10 },
      { key: "R2", label: "المقاومة التانية R₂", unit: "أوم", min: 1, max: 100, step: 1, def: 20 }
    ],
    calc: function (v) { return (v.R1 * v.R2) / (v.R1 + v.R2); }
  },
  resistivity: {
    formula: "R = ρ × L ÷ A", outLabel: "المقاومة", outUnit: "أوم",
    inputs: [
      { key: "rho", label: "المقاومة النوعية ρ (×١٠⁻⁸ أوم·متر)", unit: "", min: 1, max: 110, step: 0.1, def: 1.7 },
      { key: "L", label: "الطول L", unit: "متر", min: 0.5, max: 50, step: 0.5, def: 2 },
      { key: "A", label: "مساحة المقطع A", unit: "مم²", min: 0.1, max: 10, step: 0.1, def: 1 }
    ],
    calc: function (v) { return (v.rho * 1e-8 * v.L) / (v.A * 1e-6); }
  },
  flux: {
    formula: "Φ = B × A × sin θ", outLabel: "الفيض المغناطيسي", outUnit: "ملي ويبر (mWb)",
    svg: true,
    inputs: [
      { key: "B", label: "كثافة الفيض B", unit: "تسلا", min: 0.05, max: 1, step: 0.05, def: 0.4 },
      { key: "A", label: "مساحة الملف A", unit: "سم²", min: 10, max: 200, step: 10, def: 100 },
      { key: "th", label: "الزاوية θ بين الملف والمجال", unit: "°", min: 0, max: 90, step: 1, def: 30 }
    ],
    calc: function (v) { return v.B * (v.A / 10000) * Math.sin(v.th * Math.PI / 180) * 1000; },
    draw: function (v, root) {
      var svg = root.querySelector(".flux-svg");
      if (!svg) return;
      var th = Math.max(0, Math.min(90, v.th));
      var rad = th * Math.PI / 180;
      var cx = 160, cy = 100;
      var len = 46 + (v.A / 200) * 84;
      var half = len / 2;
      var r = 54;
      var ax = cx + r * Math.cos(rad), ay = cy - r * Math.sin(rad);
      var o = [];
      for (var i = 0; i < 5; i++) {
        var y = 20 + i * 32;
        o.push('<line class="fl" x1="6" y1="' + y + '" x2="296" y2="' + y + '"/>');
        o.push('<path class="flh" d="M304 ' + y + ' l-10 -4.5 l0 9 z"/>');
      }
      o.push('<text class="lab" x="300" y="13" text-anchor="end">B</text>');
      o.push('<path class="arc" d="M' + (cx + r) + ' ' + cy + ' A' + r + ' ' + r + ' 0 0 0 ' +
             ax.toFixed(1) + ' ' + ay.toFixed(1) + '"/>');
      o.push('<text class="lab theta" direction="ltr" x="' + (cx + r + 10) + '" y="' + (cy + 6) + '">θ = ' + ar(th) + '°</text>');
      o.push('<g transform="rotate(' + (-th) + ' ' + cx + ' ' + cy + ')">' +
             '<rect class="coil" x="' + (cx - half) + '" y="' + (cy - 11) + '" width="' + len + '" height="22" rx="11"/>');
      for (var w = 1; w <= 3; w++) {
        var wx = cx - half + (len / 4) * w;
        o.push('<line class="coil-w" x1="' + wx.toFixed(1) + '" y1="' + (cy - 8) + '" x2="' + wx.toFixed(1) + '" y2="' + (cy + 8) + '"/>');
      }
      o.push('</g>');
      svg.innerHTML = o.join("");
    }
  }
};

function fmtNum(n) {
  if (!isFinite(n)) return "—";
  var a = Math.abs(n);
  var d = (a >= 100) ? 1 : (a >= 1 ? 2 : 4);
  return String(parseFloat(n.toFixed(d)));
}

function simHTML(b) {
  var key = b.formula || "";
  if (!SIMS[key]) {
    var known = [];
    for (var kk in SIMS) if (SIMS.hasOwnProperty(kk)) known.push(kk);
    return '<div class="card sim-unknown">' +
      (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '') +
      '<p class="unk">محاكي غير معروف: <code>' + esc(key || "(فاضي)") + '</code></p>' +
      '<p class="note">المحاكيات المتاحة: <code>' + esc(known.join(" · ")) + '</code></p></div>';
  }
  var S = SIMS[key];
  var h = '<div class="card sim" data-formula="' + key + '">' +
    '<h3 class="h3card">' + esc(b.title || "جرّب بنفسك") + '</h3>' +
    '<div class="sim-formula">' + esc(S.formula) + '</div>';
  if (S.svg) h += '<div class="simflux"><svg class="flux-svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg></div>';
  for (var i = 0; i < S.inputs.length; i++) {
    var inp = S.inputs[i];
    var d = (b["def_" + inp.key] !== undefined) ? b["def_" + inp.key] : inp.def;
    h += '<div class="sim-row">' +
      '<div class="sim-lab"><span>' + esc(inp.label) + '</span><b class="sim-val" data-k="' + inp.key + '">' + esc(String(d)) + ' ' + esc(inp.unit) + '</b></div>' +
      '<input type="range" class="sim-range" data-k="' + inp.key + '" min="' + inp.min + '" max="' + inp.max + '" step="' + inp.step + '" value="' + d + '">' +
      '</div>';
  }
  h += '<div class="sim-out"><span>النتيجة</span><strong class="sim-res">—</strong><span class="sim-unit">' + esc(S.outUnit) + '</span></div>' +
    (S.svg ? '<p class="note simhint">θ بتتقاس بين مستوى الملف والمجال، مش بين المجال والعمودي على الملف: عند ٠° الملف موازي للمجال والفيض صفر، وعند ٩٠° الملف عمودي على المجال والفيض أقصى.</p>' : '') +
    (b.caption ? '<p class="note">' + esc(b.caption) + '</p>' : '') +
    '</div>';
  return h;
}

function simRecalc(root) {
  if (!root) return;
  var key = root.getAttribute("data-formula");
  var S = SIMS[key];
  if (!S) return;
  var vals = {};
  var ranges = root.querySelectorAll(".sim-range");
  for (var i = 0; i < ranges.length; i++) {
    var k = ranges[i].getAttribute("data-k");
    vals[k] = parseFloat(ranges[i].value);
    var lab = root.querySelector('.sim-val[data-k="' + k + '"]');
    if (lab) {
      for (var j = 0; j < S.inputs.length; j++) if (S.inputs[j].key === k) lab.textContent = ranges[i].value + " " + S.inputs[j].unit;
    }
  }
  var out = root.querySelector(".sim-res");
  if (out) out.textContent = fmtNum(S.calc(vals));
  if (S.draw) S.draw(vals, root);
}

function stepsHTML(b, bi) {
  var steps = b.steps || b.items || [];
  if (typeof steps === "string") steps = [steps];
  if (!steps.length) return "";
  var problem = b.q || b.problem || "";
  var answer = b.answer || "";
  var h = '<div class="card steps-card" data-block="' + bi + '">' +
    '<h3 class="h3card">' + esc(b.title || "خطوة بخطوة") + '</h3>' +
    (problem ? '<div class="qtext">' + esc(problem) + '</div>' : '') +
    '<div class="step-list">';
  for (var i = 0; i < steps.length; i++) {
    h += '<div class="step' + (i === 0 ? " on" : "") + '" data-step="' + i + '">' +
         '<span class="step-n">' + ar(i + 1) + '</span><span class="step-t">' + esc(steps[i]) + '</span></div>';
  }
  h += '</div>' +
       (answer ? '<div class="step-ans" style="display:none"><b>الإجابة:</b> ' + esc(answer) + '</div>' : '') +
       '<div class="step-ctl">' +
       '<button class="btn btn-main btn-sm" data-act="step-next" data-block="' + bi + '">التالي ←</button>' +
       '<span class="step-count"><b class="step-cur">١</b> من ' + ar(steps.length) + '</span>' +
       '</div></div>';
  return h;
}

function diagramHTML(b) {
  var inner = "";
  if (b.svg) inner = b.svg;
  else if (b.src) inner = '<img src="' + esc(b.src) + '" alt="' + esc(b.caption || "") + '" style="max-width:100%;height:auto;border-radius:12px">';
  if (!inner) return "";
  return '<div class="card diagram">' +
    (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '') +
    '<div class="diagram-inner">' + inner + '</div>' +
    (b.caption ? '<p class="note">' + esc(b.caption) + '</p>' : '') +
    '</div>';
}

function blockHTML(b, bi, L) {
  if (!b || !b.type) return "";
  var t = b.type;
  if (t === "text") {
    var bodySrc = (b.body !== undefined && b.body !== null) ? b.body : (b.items || []);
    var paras = (typeof bodySrc === "string") ? [bodySrc] : (bodySrc || []);
    var h = '<div class="card">' + (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '');
    for (var i = 0; i < paras.length; i++) h += '<p class="para">' + esc(paras[i]) + '</p>';
    return h + '</div>';
  }
  if (t === "diagram") return diagramHTML(b);
  if (t === "steps") return stepsHTML(b, bi);
  if (t === "sim") return simHTML(b);
  if (t === "summary") {
    var items = b.items || [];
    var hs = '<div class="card">' + (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '<h3 class="h3card">الملخص</h3>') + '<ul class="sum">';
    for (var si = 0; si < items.length; si++) hs += '<li>' + esc(items[si]) + '</li>';
    return hs + '</ul></div>';
  }
  if (t === "formulas") {
    var fs = b.items || [];
    var hf = '<div class="card">' + (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '<h3 class="h3card">القوانين</h3>') + '<div class="formulas">';
    for (var fi = 0; fi < fs.length; fi++) hf += '<span class="fm">' + esc(fs[fi]) + '</span>';
    return hf + '</div></div>';
  }
  if (t === "patterns") {
    var ps = b.items || [];
    var hp = '<div class="card">' + (b.title ? '<h3 class="h3card">' + esc(b.title) + '</h3>' : '<h3 class="h3card">أفكار الحل</h3>');
    for (var pi2 = 0; pi2 < ps.length; pi2++) {
      hp += '<div class="pat"><b>' + esc(ps[pi2].title || "") + '</b>';
      if (ps[pi2].steps && ps[pi2].steps.length) {
        hp += '<ol class="steps">';
        for (var pj = 0; pj < ps[pi2].steps.length; pj++) hp += '<li>' + esc(ps[pi2].steps[pj]) + '</li>';
        hp += '</ol>';
      }
      var chk = ps[pi2].check || ps[pi2].question;
      if (chk) {
        var pid = (L ? L.id : "x") + "|pat" + pi2;
        var pans = prog().ans[pid] || {};
        hp += '<div class="patq"><span class="patq-l">جرّب بنفسك على الفكرة دي</span>' +
              qHTML(pid, 0, chk, (pans[0] !== undefined ? pans[0] : null)) + '</div>';
      }
      hp += '</div>';
    }
    return hp + '</div>';
  }
  if (t === "solved") {
    var svs = b.items || [];
    var hv = '<h3 class="sec">مسائل محلولة (' + ar(svs.length) + ')</h3>';
    for (var vi = 0; vi < svs.length; vi++) {
      hv += '<div class="card"><div class="qtext">' + esc(svs[vi].q || "") + '</div>';
      if (svs[vi].steps && svs[vi].steps.length) {
        hv += '<ol class="steps">';
        for (var vj = 0; vj < svs[vi].steps.length; vj++) hv += '<li>' + esc(svs[vi].steps[vj]) + '</li>';
        hv += '</ol>';
      }
      if (svs[vi].answer) hv += '<div class="exp" style="margin-top:12px;padding-top:12px">' + esc(svs[vi].answer) + '</div>';
      hv += '</div>';
    }
    return hv;
  }
  return "";
}

function lessonHTML(L) {
  if (!L) return '<div class="empty">الدرس مش موجود.</div>';
  var p = prog(), ans = p.ans[L.id] || {};
  var h = '<button class="back" data-act="home">→ رجوع للرئيسية</button>';
  h += '<div class="card">' +
        '<h2 style="margin:0 0 6px;font-size:20px">' + esc(L.title) + '</h2>' +
        '<p class="chapter" style="margin:0;color:var(--ink2);font-size:13px">' + esc(L.chapter || "") + '</p>' +
        (L.video ? '<div class="btn-row"><a class="btn btn-main" href="' + esc(L.video) + '">▶ اتفرج على الشرح</a></div>' +
          '<p class="note">' + esc(L.video_title || "") + (L.duration ? " · " + esc(L.duration) : "") + '</p>' : '') +
       '</div>';

  if (L.words && L.words.length) h += wordsHTML(L.words);

  if (L.blocks && L.blocks.length) {
    var hasQ = false, hasSets = lessonSets(L).length > 0;
    for (var bi = 0; bi < L.blocks.length; bi++) {
      var b = L.blocks[bi];
      if (b && b.type === "questions") {
        if (hasSets) continue;
        hasQ = true;
        h += questionsHTML(L, b.items || L.questions || [], ans);
      } else h += blockHTML(b, bi, L);
    }
    if (hasSets) h += lessonQuestionsHTML(L);
    else if (!hasQ && L.questions && L.questions.length) h += questionsHTML(L, L.questions, ans);
  } else {
    if (L.explain) {
      var paras = (typeof L.explain === "string") ? [L.explain] : L.explain;
      h += '<div class="card"><h3 class="h3card">الشرح</h3>';
      for (var pi3 = 0; pi3 < paras.length; pi3++) h += '<p class="para">' + esc(paras[pi3]) + '</p>';
      h += '</div>';
    }
    if (L.patterns && L.patterns.length) h += blockHTML({ type: "patterns", items: L.patterns }, 0, L);
    if (L.solved && L.solved.length) h += blockHTML({ type: "solved", items: L.solved }, 0, L);
    if (L.links && L.links.length) {
      h += '<div class="card"><h3 class="h3card">فيديوهات تانية للدرس</h3>';
      for (var li = 0; li < L.links.length; li++)
        h += '<a class="btn btn-ghost btn-sm" style="margin-bottom:8px" href="' + esc(L.links[li].url) + '">▶ ' + esc(L.links[li].label) + '</a>';
      h += '</div>';
    }
    if (L.summary && L.summary.length) h += blockHTML({ type: "summary", items: L.summary }, 0);
    if (L.formulas && L.formulas.length) h += blockHTML({ type: "formulas", items: L.formulas }, 0);
    h += questionsHTML(L, L.questions || [], ans);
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

  if (act === "step-next") {
    var card = el.parentNode ? el.closest(".steps-card") : null;
    if (card) {
      var steps = card.querySelectorAll(".step");
      var cur = -1;
      for (var si2 = 0; si2 < steps.length; si2++) if (steps[si2].className.indexOf("on") >= 0) cur = si2;
      if (cur >= 0 && cur < steps.length - 1) {
        steps[cur].className = "step done";
        steps[cur + 1].className = "step on";
        var cc = card.querySelector(".step-cur");
        if (cc) cc.textContent = ar(cur + 2);
        if (cur + 2 === steps.length) {
          el.textContent = "خلصت الخطوات ✓";
          var ansel = card.querySelector(".step-ans");
          if (ansel) ansel.style.display = "block";
        }
      }
    }
    return;
  }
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
  else if (act === "open-set") { openSet(el.getAttribute("data-id")); }
  else if (act === "sets") { STATE.setId = null; STATE.subject = "qs"; localStorage.setItem(SUBJ_KEY, "qs"); render(); }
  else if (act === "reset") {
    var pr = prog(); pr.ans[el.getAttribute("data-id")] = {}; saveProg(pr);
    var y2 = window.scrollY; render(true); window.scrollTo(0, y2);
  }
  else if (act === "done-set") {
    var pds = prog(); pds.done[el.getAttribute("data-id")] = true; saveProg(pds); markDay();
    STATE.setId = null; STATE.subject = "qs"; render();
  }
  else if (act === "undone-set") {
    var pus = prog(); delete pus.done[el.getAttribute("data-id")]; saveProg(pus); render(true);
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
  else if (act === "done") { var p2 = prog(); p2.done[id] = true; saveProg(p2); markDay(); go(null); }
  else if (act === "undone") { var p3 = prog(); delete p3.done[id]; saveProg(p3); render(); }
}, false);

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

/* المحاكي: أي حركة في المؤشر بتحسب النتيجة فورًا */
document.addEventListener("input", function (ev) {
  var el = ev.target;
  if (!el || el.tagName !== "INPUT" || el.type !== "range") return;
  var box = el.parentNode;
  while (box && box !== document.body && !(box.getAttribute && box.getAttribute("data-formula"))) box = box.parentNode;
  if (box && box.getAttribute && box.getAttribute("data-formula")) simRecalc(box);
}, false);

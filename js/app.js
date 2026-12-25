// app.js — the whole of it. No framework, no analytics, and this script
// makes no network requests.
//
// What IS stored (locally, on this device only):
//   • which questions you've already seen, so you don't repeat
//     until you've worked through every one;
//   • today's chosen question, so reopening the app today shows the same one;
//   • whether you've turned the die on, and the day you last rolled it.
// What is NEVER stored: your answers. Those live in your notebook.

(function () {
  "use strict";

  var SEEN_KEY = "reflection.seen";   // JSON array of question texts seen this cycle
  var TODAY_KEY = "reflection.today"; // { date: "YYYY-MM-DD", text: "…" }
  var DICE_KEY = "reflection.dice";   // { on: true, rolled: "YYYY-MM-DD" }

  // --- tiny, forgiving storage helpers (private mode can throw) --------
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function todayStamp() {
    // Local date, not UTC — "today" should mean the user's today.
    var d = new Date();
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  // --- choose the question for today -----------------------------------
  // Questions are remembered by their text, not their position, so adding,
  // removing or reordering entries in questions.js doesn't scramble history.
  function findByText(text) {
    for (var i = 0; i < QUESTIONS.length; i++) {
      if (QUESTIONS[i].text === text) return QUESTIONS[i];
    }
    return null;
  }

  // Earlier versions stored array indices. Translate those on first load.
  function toText(entry) {
    if (typeof entry !== "number") return entry;
    return QUESTIONS[entry] ? QUESTIONS[entry].text : null;
  }

  function pickFor(stamp) {
    var today = load(TODAY_KEY, null) || {};
    var last = findByText(toText("text" in today ? today.text : today.index));

    // Already chosen a question today? Keep showing it.
    if (today.date === stamp && last) return last;

    var seen = load(SEEN_KEY, []);
    if (!Array.isArray(seen)) seen = [];
    seen = seen.map(toText).filter(findByText);

    // Which questions are still unseen this cycle?
    var remaining = QUESTIONS.filter(function (q) {
      return seen.indexOf(q.text) === -1;
    });
    // Seen them all — start a fresh cycle, but never with yesterday's question.
    if (remaining.length === 0) {
      seen = [];
      remaining = QUESTIONS.filter(function (q) { return q !== last; });
      if (remaining.length === 0) remaining = QUESTIONS;
    }

    var picked = remaining[Math.floor(Math.random() * remaining.length)];
    seen.push(picked.text);

    save(SEEN_KEY, seen);
    save(TODAY_KEY, { date: stamp, text: picked.text });
    return picked;
  }

  // --- render ----------------------------------------------------------
  var shownFor = null; // the date currently on screen
  var shown = null;    // and its question

  function render() {
    var stamp = todayStamp();
    if (stamp === shownFor) return;
    shownFor = stamp;

    var longDate = new Date().toLocaleDateString(undefined, {
      weekday: "long", month: "long", day: "numeric"
    });
    document.getElementById("date").textContent = longDate;
    document.title = "Reflection — " + longDate;

    var category = document.getElementById("category");
    var question = document.getElementById("question");

    // questions.js is meant to be edited, so expect it to be empty or broken.
    if (typeof QUESTIONS === "undefined" || !QUESTIONS.length) {
      category.hidden = true;
      document.getElementById("dice").hidden = true;
      question.textContent = "No questions found. Check js/questions.js.";
      return;
    }

    shown = pickFor(stamp);
    category.textContent = shown.category;
    question.textContent = shown.text;

    // One roll a day. After that, the question is simply here.
    if (dice.on && dice.rolled !== stamp) {
      document.body.classList.add("table"); // keep the question out of sight
      roll();
    }
  }

  // --- dice mode -------------------------------------------------------
  var dice = load(DICE_KEY, null) || {};

  // The question is already on the page underneath. If die.js can't load,
  // uncovering it is all there is to do.
  function roll() {
    var stamp = shownFor;
    function go() {
      window.ReflectionDie.open({
        heading: document.getElementById("question"),
        category: shown.category,
        categories: QUESTIONS.map(function (q) { return q.category; }),
        onDone: function () { dice.rolled = stamp; save(DICE_KEY, dice); }
      });
    }
    if (window.ReflectionDie) return go();
    var script = document.createElement("script");
    script.src = "js/die.js";
    script.onload = go;
    script.onerror = function () { document.body.classList.remove("table"); };
    document.body.appendChild(script);
  }

  function wireDice() {
    var button = document.getElementById("dice");
    function sync() { button.setAttribute("aria-pressed", String(!!dice.on)); }
    button.addEventListener("click", function () {
      dice.on = !dice.on;
      save(DICE_KEY, dice);
      sync();
      if (dice.on) roll(); // lands on today's question, never a new one
    });
    sync();
  }

  // An installed app is usually resumed, not reloaded, so check the date
  // whenever it comes back into view. There's deliberately no midnight timer:
  // the question shouldn't change while someone is sitting with it.
  function wireRollover() {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") render();
    });
    window.addEventListener("pageshow", render);
  }

  // --- calendar reminder (.ics with a daily recurrence) ----------------
  function pad(n) { return String(n).padStart(2, "0"); }

  // RFC 5545: content lines are at most 75 bytes; longer ones continue on
  // the next line after a single space.
  function fold(line) {
    var out = "", width = 0;
    Array.from(line).forEach(function (ch) {
      var size = new TextEncoder().encode(ch).length;
      if (width + size > 75) { out += "\r\n "; width = 1; }
      out += ch;
      width += size;
    });
    return out;
  }

  function buildIcs(hhmm) {
    var parts = (hhmm || "21:00").split(":");
    var hour = parseInt(parts[0], 10) || 0;
    var min = parseInt(parts[1], 10) || 0;

    var now = new Date();
    // First occurrence: today at the chosen time. If that has already
    // passed, the daily rule makes tomorrow the next one.
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, min, 0);
    var end = new Date(start.getTime() + 15 * 60 * 1000); // a gentle 15 minutes

    function fmtLocal(d) {
      return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) +
        "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
    }
    function fmtUtc(d) {
      return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) +
        "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z";
    }

    var url = location.href.split("#")[0];
    var uid = "reflection-" + Date.now() + "@" + (location.hostname || "local");

    // Floating local time (no TZID) so it fires at the same wall-clock
    // time wherever the person happens to be.
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Reflection//Daily Question//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + fmtUtc(now),
      "DTSTART:" + fmtLocal(start),
      "DTEND:" + fmtLocal(end),
      "RRULE:FREQ=DAILY",
      "TRANSP:TRANSPARENT", // don't show the person as busy every day
      "SUMMARY:A moment with yourself",
      "DESCRIPTION:Open your question\\, then answer it in your notebook — not on a screen.\\n" + url,
      "URL:" + url,
      "BEGIN:VALARM",
      "TRIGGER:PT0M",
      "ACTION:DISPLAY",
      "DESCRIPTION:A moment with yourself",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  function downloadIcs(hhmm) {
    var blob = new Blob([buildIcs(hhmm)], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "reflection-reminder.ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // --- sheet wiring ----------------------------------------------------
  function wireSheet() {
    // A native <dialog>: the browser handles focus, Escape and the inert page.
    var backdrop = document.getElementById("backdrop");
    var open = document.getElementById("openReminder");
    var close = document.getElementById("closeReminder");
    var dl = document.getElementById("downloadIcs");
    var time = document.getElementById("time");

    function show() { backdrop.showModal(); }
    function hide() { backdrop.close(); }

    open.addEventListener("click", show);
    close.addEventListener("click", hide);
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) hide();
    });
    dl.addEventListener("click", function () {
      if (!time.value) { time.focus(); return; }
      downloadIcs(time.value);
      hide();
    });
  }

  // --- go --------------------------------------------------------------
  render();
  wireRollover();
  wireDice();
  wireSheet();
})();

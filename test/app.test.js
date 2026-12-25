// Runs the real js/app.js against a fake clock, DOM and localStorage.
// No dependencies: `node --test`
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const APP = fs.readFileSync(path.join(__dirname, "../js/app.js"), "utf8");
const REAL_QUESTIONS = require("../js/questions.js");

const DAY = 24 * 60 * 60 * 1000;
const START = new Date(2026, 0, 10, 21, 0).getTime();
const list = (n) => Array.from({ length: n }, (_, i) => ({ category: "c", text: "q" + i }));

function open({ questions, store = {}, now = START, random = Math.random, brokenStorage = false }) {
  const clock = { now };
  const elements = {};
  const blobs = [];
  const scripts = [];
  const bodyClasses = new Set();

  function element() {
    const handlers = {};
    return {
      hidden: false, value: "", textContent: "",
      addEventListener: (type, fn) => { handlers[type] = fn; },
      fire: (type) => handlers[type]({}),
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      showModal() {}, close() {}, focus() {}, click() {}
    };
  }
  class FakeDate extends Date {
    constructor(...args) { args.length ? super(...args) : super(clock.now); }
    static now() { return clock.now; }
  }
  const FakeMath = Object.create(Math);
  FakeMath.random = random;

  const listeners = {};
  const listen = (type, fn) => { listeners[type] = fn; };
  const context = {
    Date: FakeDate, Math: FakeMath, TextEncoder, setTimeout() {},
    Blob: class { constructor(parts) { blobs.push(parts.join("")); } },
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    location: { href: "https://example.github.io/reflection/", hostname: "example.github.io" },
    localStorage: {
      getItem(k) { if (brokenStorage) throw new Error("denied"); return k in store ? store[k] : null; },
      setItem(k, v) { if (brokenStorage) throw new Error("denied"); store[k] = v; }
    },
    document: {
      visibilityState: "visible",
      body: {
        appendChild(node) { if (node.src) scripts.push(node); },
        removeChild() {},
        classList: { add: (c) => bodyClasses.add(c), remove: (c) => bodyClasses.delete(c) }
      },
      createElement: element,
      getElementById: (id) => (elements[id] ??= element()),
      addEventListener: listen
    },
    addEventListener: listen
  };
  if (questions) context.QUESTIONS = questions;
  context.window = context;
  vm.runInNewContext(APP, context);

  return {
    store, elements, scripts, bodyClasses, context,
    question: () => elements.question.textContent,
    resumeAt(time) { clock.now = time; listeners.visibilitychange(); },
    ics(time) {
      elements.time.value = time;
      elements.downloadIcs.fire("click");
      return blobs[0];
    }
  };
}

test("question list is well formed, with no duplicates", () => {
  for (const q of REAL_QUESTIONS) assert.ok(q.category && q.text);
  assert.equal(new Set(REAL_QUESTIONS.map((q) => q.text)).size, REAL_QUESTIONS.length);
});

test("reopening on the same day shows the same question", () => {
  const store = {};
  const first = open({ questions: list(20), store }).question();
  assert.equal(open({ questions: list(20), store }).question(), first);
});

test("resuming an open app on a new day shows a new question", () => {
  const app = open({ questions: list(20) });
  const first = app.question();
  app.resumeAt(START + 60 * 1000);
  assert.equal(app.question(), first);
  app.resumeAt(START + DAY);
  assert.notEqual(app.question(), first);
});

test("resuming keeps today's question when storage is blocked", () => {
  const app = open({ questions: list(500), brokenStorage: true });
  const first = app.question();
  app.resumeAt(START + 60 * 1000);
  assert.equal(app.question(), first);
});

test("no repeats within a cycle, nor across its boundary", () => {
  for (let run = 0; run < 200; run++) {
    const store = {};
    const shown = [];
    for (let d = 0; d < 6; d++) {
      shown.push(open({ questions: list(5), store, now: START + d * DAY }).question());
    }
    assert.equal(new Set(shown.slice(0, 5)).size, 5);
    assert.notEqual(shown[5], shown[4]);
  }
});

test("adding a question at the top doesn't bring back a seen one", () => {
  const store = {};
  const first = open({ questions: list(3), store }).question();
  const edited = [{ category: "c", text: "new" }, ...list(3)];
  for (let d = 1; d <= 3; d++) {
    assert.notEqual(open({ questions: edited, store, now: START + d * DAY }).question(), first);
  }
});

test("history saved by the old index-based version carries over", () => {
  const store = {
    "reflection.seen": "[0,2]",
    "reflection.today": JSON.stringify({ date: "2026-01-10", index: 2 })
  };
  assert.equal(open({ questions: list(4), store }).question(), "q2");
  open({ questions: list(4), store, now: START + DAY });
  const seen = JSON.parse(store["reflection.seen"]);
  assert.deepEqual(seen.slice(0, 2), ["q0", "q2"]);
  assert.equal(new Set(seen).size, 3);
});

test("a one-question list works; empty or missing lists explain themselves", () => {
  const store = {};
  open({ questions: list(1), store });
  assert.equal(open({ questions: list(1), store, now: START + DAY }).question(), "q0");
  assert.match(open({ questions: [] }).question(), /questions\.js/);
  assert.match(open({}).question(), /questions\.js/);
});

test("reminder repeats daily at the chosen time without marking you busy", () => {
  const ics = open({ questions: list(3) }).ics("07:30");
  assert.match(ics, /\r\nDTSTART:20260110T073000\r\n/);
  assert.match(ics, /\r\nRRULE:FREQ=DAILY\r\n/);
  assert.match(ics, /\r\nTRANSP:TRANSPARENT\r\n/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(ics.replace(/\r\n /g, "").includes("not on a screen.\\nhttps://example.github.io/reflection/"));
});

test("pages, styles and service worker load nothing from other sites", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  for (const file of ["index.html", "about.html"]) {
    const loaded = read(file).match(/<(?:link|script|img|iframe)\b[^>]*>/g);
    for (const tag of loaded) assert.doesNotMatch(tag, /(?:src|href)="(?:https?:)?\/\//, tag);
  }
  assert.doesNotMatch(read("css/style.css"), /@import|url\(["']?(?:https?:)?\/\//);
  assert.doesNotMatch(read("sw.js"), /https?:/);
});

test("every file the service worker precaches exists", () => {
  const sw = fs.readFileSync(path.join(__dirname, "../sw.js"), "utf8");
  const core = sw.match(/const CORE = (\[[\s\S]*?\]);/)[1];
  for (const file of JSON.parse(core)) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", file)), file);
  }
});

// --- dice mode ----------------------------------------------------------

// Stands in for js/die.js arriving, and remembers what it was asked to do.
function deliverDie(app) {
  const rolls = [];
  app.context.ReflectionDie = { open: (options) => rolls.push(options) };
  app.scripts[0].onload();
  return rolls;
}
const DICE_ON = () => ({ "reflection.dice": JSON.stringify({ on: true }) });

test("the die is off, and not even downloaded, until asked for", () => {
  const app = open({ questions: list(5) });
  assert.equal(app.scripts.length, 0);
  assert.equal(app.bodyClasses.has("table"), false);
  assert.equal(app.elements.dice.attributes["aria-pressed"], "false");
});

test("turning the die on rolls to today's question, not a new one", () => {
  const app = open({ questions: list(20) });
  const before = app.question();
  app.elements.dice.fire("click");
  const [roll] = deliverDie(app);
  assert.equal(app.question(), before);
  assert.equal(roll.category, "c");
  assert.equal(app.elements.dice.attributes["aria-pressed"], "true");
});

test("one roll a day: due on opening, then not until tomorrow", () => {
  const store = DICE_ON();
  const app = open({ questions: list(20), store });
  assert.ok(app.bodyClasses.has("table"), "question is covered until the roll");
  const [roll] = deliverDie(app);
  roll.onDone();

  const later = open({ questions: list(20), store, now: START + 60 * 1000 });
  assert.equal(later.scripts.length, 0);
  assert.equal(later.question(), app.question());

  later.resumeAt(START + DAY);
  assert.equal(later.scripts.length, 1);
});

test("closing the app before rolling keeps both the roll and the question", () => {
  const store = DICE_ON();
  const first = open({ questions: list(20), store });
  const again = open({ questions: list(20), store });
  assert.equal(again.scripts.length, 1);
  assert.equal(again.question(), first.question());
});

test("if the die can't load, the question is uncovered", () => {
  const app = open({ questions: list(5), store: DICE_ON() });
  app.scripts[0].onerror();
  assert.equal(app.bodyClasses.has("table"), false);
});

test("the die works when storage is blocked", () => {
  const app = open({ questions: list(5), brokenStorage: true });
  app.elements.dice.fire("click");
  deliverDie(app)[0].onDone();
  app.resumeAt(START + 60 * 1000);
  assert.equal(app.bodyClasses.has("table"), false);
});

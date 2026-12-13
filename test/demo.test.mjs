import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const canonicalCore = readFileSync(new URL("../core/gap-ink.mjs", import.meta.url), "utf8");
const sampleSource = html.match(/<script id="sample" type="application\/json">([\s\S]*?)<\/script>/)[1];
const localCore = html.match(/<script id="local-core" type="text\/plain">([\s\S]*?)<\/script>/)[1];
const entryPoint = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

class Element {
  constructor(tag) {
    this.tag = tag;
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    this.validity = { valid: true };
    this.rect = { top: 390, bottom: 700 };
  }
  get valueAsNumber() { return this.value === "" ? NaN : Number(this.value); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  append(child) { this.children.push(child); }
  replaceChildren() { this.children = []; }
  addEventListener(event, listener) { this.listeners[event] = listener; }
  focus() { this.focused = true; }
  getBoundingClientRect() { return this.rect; }
  scrollIntoView(options) { this.scrolledWith = options; }
  insertRow() {
    const row = new Element("tr");
    this.append(row);
    return row;
  }
  insertCell() {
    const cell = new Element("td");
    this.append(cell);
    return cell;
  }
}

test("the file URL fallback embeds the canonical core unchanged", () => {
  assert.equal(localCore, canonicalCore);
});

test("the page uses an inline favicon and a relative stylesheet", () => {
  const icons = [...html.matchAll(/<link rel="icon" href="([^"]+)"/g)].map(match => match[1]);
  assert.equal(icons.length, 1);
  assert.match(icons[0], /^data:(?:,|image\/svg\+xml,)/);
  assert.match(html, /<link rel="stylesheet" href="styles\.css">/);
  assert.doesNotMatch(html, /<script[^>]*\bsrc=|<base\b/);
});

let pageLoads = 0;

async function loadPage(t, { phone = false } = {}) {
  const tags = [...html.matchAll(/<([a-z][\w-]*)\b([^>]*?\bid="([^"]+)"[^>]*?)>/g)];
  const elements = Object.fromEntries(tags.map(([, tag, attrs, id]) => {
    const element = new Element(tag);
    element.value = attrs.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    element.hidden = /\bhidden\b/.test(attrs);
    element.disabled = /\bdisabled\b/.test(attrs);
    return [id, element];
  }));
  const { chart } = elements;
  const straightChart = elements["straight-chart"];
  elements.sample.textContent = sampleSource;
  elements["local-core"].textContent = localCore;
  chart.clientWidth = straightChart.clientWidth = phone ? 302 : 737;
  chart.clientHeight = 182;
  straightChart.clientHeight = phone ? 132 : 166;

  const mock = (key, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    });
  };
  let redraw;
  const observed = [];
  mock("document", {
    getElementById: id => elements[id],
    createElementNS: (_namespace, tag) => new Element(tag),
  });
  mock("window", {
    matchMedia: query => {
      assert.equal(query, "(max-width: 779px)");
      return { matches: phone };
    },
    innerHeight: 640,
  });
  mock("ResizeObserver", class {
    constructor(callback) { redraw = callback; }
    observe(element) { observed.push(element); }
  });
  await import("data:text/javascript," + encodeURIComponent(entryPoint) + "#" + ++pageLoads);
  assert.deepEqual(observed, [straightChart, chart]);
  return { ...elements, redraw };
}

const sampleCount = JSON.parse(sampleSource).observations.length;
const byClass = (chart, name) => chart.children.filter(element => element.attributes.class === name);
const byTag = (chart, tag) => chart.children.filter(element => element.tag === tag);
const pressed = button => button.attributes["aria-pressed"];
const click = button => button.listeners.click();

function change(input, value) {
  input.value = value;
  input.listeners.input();
}

function save(form) {
  let prevented = false;
  form.listeners.submit({ preventDefault() { prevented = true; } });
  assert.ok(prevented, "submitting a reading may not navigate");
}

test("the initial view shows dots and noon evidence while concealing both curves", async t => {
  const page = await loadPage(t, { phone: true });
  const { chart, possibilities, observations } = page;
  const straightChart = page["straight-chart"];
  assert.equal(page.controls.disabled, false);
  assert.equal(possibilities.disabled, false);
  assert.equal(page["readings-view"].disabled, false);
  assert.equal(pressed(page["readings-view"]), "true");
  assert.equal(pressed(possibilities), "false");
  assert.equal(page["curve-key"].hidden, true);
  assert.equal(page["curve-items"].hidden, true);
  assert.equal(page["shared-key"].hidden, true);
  assert.equal(observations.children.length, sampleCount);
  assert.equal(byClass(chart, "reading-dot").length, sampleCount);
  assert.equal(byClass(straightChart, "reading-dot").length, sampleCount);
  assert.equal(byTag(chart, "polyline").length, 0);
  assert.equal(byTag(straightChart, "polyline").length, 1);
  assert.equal(byClass(chart, "gap").length, 1);
  assert.equal(byClass(chart, "axis-label query-label")[0].textContent, "12:00");
  assert.equal(chart.attributes.viewBox, "0 0 302 182");
  assert.equal(straightChart.attributes.viewBox, "0 0 302 132");
  chart.clientWidth = straightChart.clientWidth = 737;
  straightChart.clientHeight = 166;
  page.redraw();
  assert.equal(chart.attributes.viewBox, "0 0 737 182");
  assert.equal(straightChart.attributes.viewBox, "0 0 737 166");
  assert.equal(page["question-text"].textContent, "Did it go above 20 °C at 12:00?");
  assert.equal(page["badge-text"].textContent, "Not determined by the readings");
  assert.equal(page.range.textContent, "13–23 °C");
  assert.equal(page["assumed-rate"].textContent, "assuming up to 0.25 °C per minute");
  assert.equal(page["assumed-rate"].hidden, false);
  assert.equal(page.before.textContent, "11:40 · 18 °C");
  assert.equal(page.after.textContent, "12:20 · 18 °C");
  assert.match(page["straight-answer"].textContent, /The straight line says no · 18 °C/);
});

test("reveal shows two clipped branches and one shared path, then readings hides them", async t => {
  const page = await loadPage(t);
  const { chart, possibilities } = page;
  const readings = page["readings-view"];
  click(possibilities);
  assert.equal(pressed(readings), "false");
  assert.equal(pressed(possibilities), "true");
  assert.equal(page["curve-key"].hidden, false);
  assert.equal(page["curve-items"].hidden, false);
  assert.equal(page["shared-key"].hidden, false);
  assert.equal(page["above-value"].textContent, "23 °C at 12:00 · above");
  assert.equal(page["below-value"].textContent, "13 °C at 12:00 · at or below");
  assert.match(page.result.textContent, /Curves shown at 23 °C and 13 °C/);
  assert.equal(page["lower-plot"].scrolledWith, undefined);

  const branch = byTag(chart, "polyline");
  assert.deepEqual(branch.map(item => item.attributes["stroke-dasharray"]), ["8 4", "3 4"]);
  const edges = byClass(chart, "gap-edge").map(edge => Number(edge.attributes.x1));
  const [left, right] = edges;
  const threshold = byClass(chart, "threshold-line lower-threshold")[0].attributes;
  const marker = Number(byClass(chart, "time-marker")[0].attributes.x1);
  const [above, below] = branch.map(line => line.attributes.points.split(" ").map(pair => pair.split(",").map(Number)));
  for (const points of [above, below]) {
    assert.deepEqual(points.map(point => point[0]), [left, marker, right]);
    assert.equal(points[0][1], points[2][1], "the bounding readings are level");
    assert.ok(points[0][1] > Number(threshold.y1), "both gap edges are below the threshold");
  }
  assert.ok(above[1][1] < Number(threshold.y1));
  assert.ok(below[1][1] > Number(threshold.y1));

  const shared = byClass(chart, "shared");
  assert.equal(shared.length, 1);
  const [before, after] = shared[0].attributes.d.slice(1).split(" M")
    .map(segment => segment.split(" L").map(point => Number(point.split(",")[0])));
  assert.ok(before[0] < left);
  assert.equal(before.at(-1), left);
  assert.equal(after[0], right);
  assert.ok(after.at(-1) > right);

  click(possibilities);
  assert.equal(pressed(possibilities), "true", "choosing the active option keeps it selected");
  click(readings);
  assert.equal(pressed(readings), "true");
  assert.equal(pressed(possibilities), "false");
  assert.equal(byTag(chart, "polyline").length, 0);
  assert.equal(byClass(chart, "shared").length, 0);
  assert.equal(page["curve-key"].hidden, true);
});

test("the question and verdict sit between the charts before the primary reveal button", () => {
  const ids = ["straight-chart", "straight-answer", "evidence", "question-text", "badge",
    "range", "assumed-rate", "lower-plot", "possibilities", "readings-view", "chart", "curve-key", "log-details"];
  const positions = ids.map(id => html.indexOf('id="' + id + '"'));
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.match(css, /@media \(max-width: 779px\)[\s\S]*?\.evidence, \.demo-tools \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(html, /<button class="primary" id="possibilities" type="button" aria-pressed="false"[^>]*>Show two possibilities<\/button>/);
  assert.match(css, /\.view-toggle \.primary \{[^}]*background: var\(--accent\)/);
  assert.match(html, /<dl class="range">\s*<dt[^>]*>[^<]*<\/dt>\s*<dd><strong id="range">[^<]*<\/strong> <span id="assumed-rate">[^<]*<\/span><\/dd>/);
});

test("the phone reveal scrolls immediately when part of the lower chart is offscreen", async t => {
  const page = await loadPage(t, { phone: true });
  const lowerPlot = page["lower-plot"];
  click(page.possibilities);
  assert.deepEqual(lowerPlot.scrolledWith, { block: "start", behavior: "instant" });
  lowerPlot.scrolledWith = undefined;
  lowerPlot.rect = { top: 10, bottom: 350 };
  click(page.possibilities);
  assert.equal(lowerPlot.scrolledWith, undefined, "the visible plot stays in place");
});

test("editing the question or rate updates the result", async t => {
  const page = await loadPage(t);
  change(page.rate, "0.3");
  assert.equal(page.range.textContent, "12–24 °C");
  assert.equal(page["assumed-rate"].textContent, "assuming up to 0.3 °C per minute");
  assert.match(page.result.textContent, /12–24 °C assuming up to 0\.3 °C per minute/);
  change(page.threshold, "24");
  assert.equal(page["badge-text"].textContent, "No, determined");
  change(page.threshold, "17");
  change(page["query-time"], "12:20");
  assert.equal(page["badge-text"].textContent, "Measured");
  assert.match(page.result.textContent, /Yes\. The reading at 12:20 is 18 °C/);
  assert.equal(page["assumed-rate"].hidden, true);
  assert.equal(byClass(page.chart, "gap").length, 0);
  assert.equal(byClass(page.chart, "threshold-line lower-threshold").length, 1);
  change(page.rate, "0.001");
  assert.match(page.result.textContent, /change faster than this rate allows/);
  assert.equal(page["verdict-detail"].hidden, false);
  assert.equal(page["assumed-rate"].hidden, true);
});

test("the lower chart directly labels its full-width threshold and both gap edges", async t => {
  const page = await loadPage(t, { phone: true });
  const { chart } = page;
  function check(thresholdText, gapTimes) {
    const { x, width } = byClass(chart, "plot")[0].attributes;
    const { x1, x2 } = byClass(chart, "threshold-line lower-threshold")[0].attributes;
    assert.equal(x1, x);
    assert.equal(Number(x2), Number(x) + Number(width));
    assert.equal(byClass(chart, "threshold-label")[0].textContent, thresholdText);
    const edges = byClass(chart, "gap-edge");
    const labels = byClass(chart, "axis-label gap-label");
    assert.deepEqual(labels.map(item => item.textContent), gapTimes);
    const [before, after] = labels.map(item => item.attributes);
    assert.equal(before["text-anchor"], "end");
    assert.equal(after["text-anchor"], "start");
    const queryLabel = byClass(chart, "axis-label query-label")[0].attributes;
    assert.ok(Number(before.y) > Number(queryLabel.y));
    assert.equal(before.y, after.y);
    const [startEdge, endEdge] = edges.map(edge => Number(edge.attributes.x1));
    assert.ok(Math.abs(Number(before.x) - startEdge) < 24);
    assert.ok(Math.abs(Number(after.x) - endEdge) < 24);
    assert.ok(Number(after.x) - Number(before.x) >= 5);
    assert.equal(byTag(chart, "text").filter(item => item.textContent === gapTimes[1]).length, 1);
  }
  check("20 °C threshold", ["11:40", "12:20"]);
  change(page.threshold, "19.25");
  change(page["query-time"], "12:21");
  check("19.25 °C threshold", ["12:20", "16:00"]);
  change(page["query-time"], "12:20");
  assert.equal(byClass(chart, "axis-label gap-label").length, 0);
  assert.equal(byClass(chart, "threshold-label")[0].textContent, "19.25 °C threshold");
});

test("saving the 11:55 reading changes the noon verdict and removes the curves", async t => {
  const page = await loadPage(t);
  const form = page["reading-form"];
  const readingTime = page["reading-time"];
  const readingValue = page["reading-value"];
  const readingError = page["reading-error"];
  click(page.possibilities);
  click(page["open-reading"]);
  assert.equal(form.hidden, false);
  assert.equal(readingTime.focused, true);
  readingTime.value = "11:40";
  save(form);
  assert.match(readingError.textContent, /already a reading/);
  readingTime.value = "11:55";
  readingValue.value = "90";
  save(form);
  assert.match(readingError.textContent, /change faster than this rate allows/);
  assert.equal(page.observations.children.length, sampleCount);

  readingValue.value = "21.75";
  save(form);
  assert.equal(page["badge-text"].textContent, "Yes, determined");
  assert.equal(page.range.textContent, "20.5–23 °C");
  assert.equal(page["assumed-rate"].textContent, "assuming up to 0.25 °C per minute");
  assert.equal(page.observations.children.length, sampleCount + 1);
  assert.deepEqual(page.observations.children[2].children.map(cell => cell.textContent), ["11:55", 21.75]);
  assert.equal(byClass(page.chart, "reading-dot").length, sampleCount + 1);
  assert.equal(byTag(page.chart, "polyline").length, 0);
  assert.equal(page["curve-items"].hidden, true);
  assert.equal(page["curve-unavailable"].hidden, false);
  assert.equal(form.hidden, true);
  assert.equal(page["open-reading"].focused, true);
});

test("Reset restores the sample log, inputs and unrevealed view", async t => {
  const page = await loadPage(t);
  click(page.possibilities);
  click(page["open-reading"]);
  save(page["reading-form"]);
  change(page["query-time"], "11:00");
  change(page.threshold, "18");
  change(page.rate, "0.3");
  click(page["open-reading"]);
  page["reading-time"].value = "11:52";
  page["reading-value"].value = "30";
  page["log-details"].open = true;

  click(page.reset);
  assert.equal(page.observations.children.length, sampleCount);
  assert.equal(page["query-time"].value, "12:00");
  assert.equal(Number(page.threshold.value), 20);
  assert.equal(Number(page.rate.value), 0.25);
  assert.equal(page["reading-time"].value, "11:55");
  assert.equal(page["reading-value"].value, "21.75");
  assert.equal(page["reading-form"].hidden, true);
  assert.equal(page["log-details"].open, false);
  assert.equal(page["badge-text"].textContent, "Not determined by the readings");
  assert.equal(page.range.textContent, "13–23 °C");
  assert.equal(pressed(page["readings-view"]), "true");
  assert.equal(pressed(page.possibilities), "false");
  assert.equal(page["curve-key"].hidden, true);
  assert.equal(byTag(page.chart, "polyline").length, 0);
  assert.match(page.result.textContent, /^Example reset\./);
});

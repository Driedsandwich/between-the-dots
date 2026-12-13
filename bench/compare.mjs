import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { answerV1, createRecord, witnessPair } from "../core/gap-ink.mjs";

const seed = 0x6a9b17;
const logsPerScenario = 64;
const questionsPerLog = 64;
const scenarios = ["consecutive gaps", "edge gaps", "no gaps"];
const lastMinute = 48;

function randomGenerator(initialSeed) {
  let state = initialSeed;
  return (min, max) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return min + ((state >>> 0) % (max - min + 1));
  };
}

function generateLog(random, scenario) {
  // Quarter-degree steps keep the benchmark's reach comparisons exact.
  const maxStep = random(1, 8);
  const maxRate = maxStep / 4;
  let quarters = random(64, 96);
  const firstGap = [random(4, 7), random(14, 19)];
  const secondGap = [random(26, 30), random(36, 41)];
  const edgeStart = random(2, 8);
  const edgeEnd = lastMinute - random(2, 8);

  const observations = [];
  for (let time = 0; time <= lastMinute; time++) {
    quarters += random(-maxStep, maxStep);
    const insideGap = ([start, end]) => time >= start && time <= end;
    if (scenario === "consecutive gaps" && (insideGap(firstGap) || insideGap(secondGap))) continue;
    if (scenario === "edge gaps" && (time < edgeStart || time > edgeEnd)) continue;
    observations.push({ time, value: quarters / 4 });
  }
  return { observations, maxRate };
}

// Independent reference uses every observation and checks each answer's feasibility.
function reference({ observations, maxRate }, { time, threshold }) {
  let minimum = -Infinity;
  let maximum = Infinity;
  for (const point of observations) {
    const change = Math.abs(time - point.time) * maxRate;
    minimum = Math.max(minimum, point.value - change);
    maximum = Math.min(maximum, point.value + change);
  }
  return {
    classification: observations.some(point => point.time === time) ? "measured"
      : time < observations[0].time || time > observations.at(-1).time ? "outside the record"
      : "between observations",
    minimum,
    maximum,
    canSayYes: maximum > threshold,
    canSayNo: minimum <= threshold,
  };
}

function* trials() {
  const random = randomGenerator(seed);
  for (const scenario of scenarios) {
    for (let log = 0; log < logsPerScenario; log++) {
      const { observations, maxRate } = generateLog(random, scenario);
      const record = createRecord(observations, maxRate);

      for (let i = 0; i < questionsPerLog; i++) {
        const time = i <= lastMinute ? i : random(0, lastMinute * 2) / 2;
        const pivot = observations.reduce((near, point) =>
          Math.abs(point.time - time) < Math.abs(near.time - time) ? point : near);
        const question = { time, threshold: pivot.value + random(-16, 16) / 4 };
        yield { scenario, record, question, expected: reference(record, question) };
      }
    }
  }
}

function countBaseline(result, expected, counts) {
  if (result.status === "determined") {
    counts.confident++;
    if (expected.canSayYes && expected.canSayNo) counts.confidentDespiteAmbiguity++;
  }
  if (result.measured) {
    counts.measuredClaims++;
    if (expected.classification !== "measured") counts.falseMeasuredClaims++;
  }
}

function newCounts() {
  return { questions: 0, ambiguous: 0, confident: 0, confidentDespiteAmbiguity: 0,
    measuredClaims: 0, falseMeasuredClaims: 0 };
}

function percent(numerator, denominator) {
  return denominator === 0 ? "n/a" : `${(100 * numerator / denominator).toFixed(2)}%`;
}

function metric(numerator, denominator) {
  return `${numerator}/${denominator} (${percent(numerator, denominator)})`;
}

function printCounts(results) {
  console.log(`Seed: ${results.seed}`);
  console.log(`Logs: ${results.logs} (${logsPerScenario} per scenario)`);
  console.log(`Questions: ${results.v1.questions} (${questionsPerLog} per log)`);
  console.log(`Ambiguous questions (reference): ${results.v1.ambiguous}`);
  console.log(`v1 confident despite ambiguity: ${metric(results.v1.confidentDespiteAmbiguity, results.v1.questions)}`);
  console.log(`v1 false measured claims: ${metric(results.v1.falseMeasuredClaims, results.v1.measuredClaims)}`);
  console.log(`v1 outside the line: ${results.v1.questions - results.v1.confident}`);
  for (const [scenario, v1] of Object.entries(results.byScenario)) {
    console.log(`${scenario} | v1 confident despite ambiguity: ${metric(v1.confidentDespiteAmbiguity, v1.questions)} | v1 false measured claims: ${metric(v1.falseMeasuredClaims, v1.measuredClaims)}`);
  }
}

function validCurve(curve, record, question, shouldBeAbove) {
  assert.ok(Array.isArray(curve));
  assert.equal(curve.length, record.observations.length + 1);
  const atQuestion = curve.find(point => point.time === question.time);
  if (!atQuestion || (atQuestion.value > question.threshold) !== shouldBeAbove) return false;
  const atTime = new Map(curve.map(point => [point.time, point.value]));
  if (!record.observations.every(point => atTime.get(point.time) === point.value)) return false;
  return curve.every((point, index) => {
    if (!Number.isFinite(point.time) || !Number.isFinite(point.value)) return false;
    if (index === 0) return true;
    const previous = curve[index - 1];
    return point.time > previous.time
      && Math.abs(point.value - previous.value) / (point.time - previous.time) <= record.maxRate;
  });
}

function countImproved(result, record, question, expected, counts) {
  counts.questions++;
  assert.equal(result.classification.kind, expected.classification);
  assert.deepEqual(result.bounds, { min: expected.minimum, max: expected.maximum });
  const ambiguous = expected.canSayYes && expected.canSayNo;
  if (ambiguous) counts.ambiguous++;
  if (result.status === "determined") {
    counts.confident++;
    if (ambiguous) counts.confidentDespiteAmbiguity++;
    else assert.equal(result.answer, expected.canSayYes ? "yes" : "no");
  }
  if (result.classification.kind === "measured") {
    counts.measuredClaims++;
    if (expected.classification !== "measured") counts.falseMeasuredClaims++;
  }
  if (result.status === "undetermined") {
    assert.ok(ambiguous, "A witness pair was returned for a determined question.");
    counts.witnessPairs++;
    const above = validCurve(result.witnesses.above, record, question, true);
    const atOrBelow = validCurve(result.witnesses.atOrBelow, record, question, false);
    counts.validCurves += Number(above) + Number(atOrBelow);
    counts.validPairs += Number(above && atOrBelow);
  }
}

const baselineOnly = process.argv.slice(2).includes("--v1-only");
const v1 = newCounts();
const v2 = { ...newCounts(), witnessPairs: 0, validCurves: 0, validPairs: 0 };
const byScenario = Object.fromEntries(scenarios.map(scenario => [scenario, newCounts()]));
for (const { scenario, record, question, expected } of trials()) {
  const baseline = answerV1(record, question);
  for (const counts of [v1, byScenario[scenario]]) {
    counts.questions++;
    if (expected.canSayYes && expected.canSayNo) counts.ambiguous++;
    countBaseline(baseline, expected, counts);
  }
  if (!baselineOnly) countImproved(witnessPair(record, question), record, question, expected, v2);
}

const results = { seed, logs: scenarios.length * logsPerScenario, logsPerScenario, questionsPerLog, v1, byScenario };
printCounts(results);
if (!baselineOnly) {
  const curves = 2 * v2.witnessPairs;
  console.log(`v2 confident despite ambiguity: ${metric(v2.confidentDespiteAmbiguity, v2.questions)}`);
  console.log(`v2 false measured claims: ${metric(v2.falseMeasuredClaims, v2.measuredClaims)}`);
  console.log(`v2 witness pairs returned: ${metric(v2.witnessPairs, v2.ambiguous)}`);
  console.log(`v2 valid witness curves: ${metric(v2.validCurves, curves)}`);
  console.log(`v2 valid witness pairs: ${metric(v2.validPairs, v2.witnessPairs)}`);
  assert.equal(v2.witnessPairs, v2.ambiguous);
  assert.equal(v2.validCurves, curves);
  assert.equal(v2.validPairs, v2.witnessPairs);
  writeFileSync(new URL("./RESULTS_v1_v2.json", import.meta.url), JSON.stringify({ ...results, v2 }, null, 2) + "\n");
}

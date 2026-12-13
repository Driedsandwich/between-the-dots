import assert from "node:assert/strict";
import { test } from "node:test";
import { answerV1, bounds, classify, createRecord, witnessPair } from "../core/gap-ink.mjs";

const observations = [{ time: 0, value: 2 }, { time: 2, value: 4 }, { time: 8, value: 4 }];
const record = createRecord(observations, 1);

function expectWitness(curve, record, time, value) {
  assert.deepEqual(curve.find(point => point.time === time), { time, value });
  assert.deepEqual(curve.filter(point => point.time !== time), record.observations);
  for (const [index, point] of curve.entries()) {
    if (index === 0) continue;
    const previous = curve[index - 1];
    assert.ok(point.time > previous.time);
    assert.ok(Math.abs(point.value - previous.value) / (point.time - previous.time) <= record.maxRate);
  }
}

test("classification identifies exact readings, gap endpoints and both outside edges", () => {
  assert.deepEqual(classify(record.times, 2), { kind: "measured" });
  assert.deepEqual(classify(record.times, 2.5), { kind: "between observations", beforeTime: 2, afterTime: 8 });
  assert.deepEqual(classify(record.times, -1), { kind: "outside the record" });
  assert.deepEqual(classify(record.times, 9), { kind: "outside the record" });
  assert.deepEqual(classify([], 0), { kind: "outside the record" });
});

test("reach intervals intersect within a gap and collapse at a measurement or saturated segment", () => {
  assert.deepEqual(bounds(record, 5), { min: 1, max: 7 });
  assert.deepEqual(bounds(record, 7), { min: 3, max: 5 });
  assert.deepEqual(bounds(record, 2), { min: 4, max: 4 });
  assert.deepEqual(bounds(record, 1), { min: 3, max: 3 });
  assert.deepEqual(bounds(record, -3), { min: -1, max: 5 });
  assert.deepEqual(bounds(record, 10), { min: 2, max: 6 });
});

test("the threshold is strict, including at both envelope boundaries", () => {
  const atTop = witnessPair(record, { time: 5, threshold: 7 });
  assert.deepEqual(atTop, {
    classification: { kind: "between observations", beforeTime: 2, afterTime: 8 },
    bounds: { min: 1, max: 7 }, status: "determined", answer: "no",
  });
  const belowBottom = witnessPair(record, { time: 5, threshold: 0.75 });
  assert.equal(belowBottom.status, "determined");
  assert.equal(belowBottom.answer, "yes");
  const atBottom = witnessPair(record, { time: 5, threshold: 1 });
  assert.equal(atBottom.status, "undetermined");
  expectWitness(atBottom.witnesses.above, record, 5, 7);
  expectWitness(atBottom.witnesses.atOrBelow, record, 5, 1);
  assert.equal(witnessPair(record, { time: 8, threshold: 4 }).answer, "no");
});

test("witness curves cover every observation and extend through an outside query", () => {
  for (const [time, threshold, top, bottom] of [[5, 4, 7, 1], [-3, 2, 5, -1], [10, 5, 6, 2]]) {
    const { status, witnesses } = witnessPair(record, { time, threshold });
    assert.equal(status, "undetermined");
    expectWitness(witnesses.above, record, time, top);
    expectWitness(witnesses.atOrBelow, record, time, bottom);
    assert.ok(top > threshold && bottom <= threshold);
  }
});

test("single observations and zero rates have well-defined bounds and answers", () => {
  const single = createRecord([{ time: 3, value: -2 }], 0);
  assert.deepEqual(bounds(single, 0), { min: -2, max: -2 });
  assert.deepEqual(witnessPair(single, { time: 4, threshold: -3 }), {
    classification: { kind: "outside the record" }, bounds: { min: -2, max: -2 },
    status: "determined", answer: "yes",
  });
  const flat = createRecord([{ time: 1, value: 4 }, { time: 5, value: 4 }], 0);
  assert.equal(witnessPair(flat, { time: 3, threshold: 4 }).answer, "no");
});

test("v1 confidently answers from the line and falsely labels an interior gap point measured", () => {
  assert.deepEqual(answerV1(record, { time: 5, threshold: 4 }), {
    status: "determined", measured: true, answer: "no", value: 4,
  });
  assert.equal(answerV1(record, { time: 1, threshold: 2.5 }).value, 3);
  assert.deepEqual(answerV1(record, { time: 10, threshold: 4 }), {
    status: "outside the record", measured: false,
  });
});

test("decimal witnesses move inward if a rounded extremum would exceed the rate", () => {
  const decimal = createRecord([{ time: 0, value: 18 }, { time: 2, value: 18 }], 0.1);
  const result = witnessPair(decimal, { time: 1, threshold: 18 });
  assert.equal(result.status, "undetermined");
  const above = result.witnesses.above[1].value;
  const below = result.witnesses.atOrBelow[1].value;
  assert.ok(above > 18 && below < 18);
  expectWitness(result.witnesses.above, decimal, 1, above);
  expectWitness(result.witnesses.atOrBelow, decimal, 1, below);
});

test("record and question validation catches unsupported data without mutating input", () => {
  assert.throws(() => createRecord([], 1), /at least one observation/);
  assert.throws(() => createRecord(observations, -1), /non-negative/);
  assert.throws(() => createRecord(observations, Infinity), /finite number/);
  assert.throws(() => createRecord([observations[0], observations[0]], 1), /strictly increasing/);
  assert.throws(() => createRecord(observations.toReversed(), 1), /strictly increasing/);
  assert.throws(() => createRecord(observations, 0.5), /exceed the maximum rate/);
  assert.throws(() => createRecord([{ time: 0, value: NaN }], 1), /finite number/);
  assert.throws(() => bounds(record, Infinity), /finite number/);
  assert.throws(() => witnessPair(record, { time: 0, threshold: "2" }), /finite number/);
  const input = [{ time: 0, value: 2 }];
  const snapshot = createRecord(input, 1);
  input[0].value = 3;
  assert.equal(snapshot.observations[0].value, 2);
});

test("division also stays within the rate for fractionally timed witnesses", () => {
  const time = 2.33;
  const rate = 0.11688832116788321;
  const value = 0.6956521739130435;
  const decimal = createRecord([{ time: 0, value }, { time: 9.71, value }], rate);
  const { witnesses } = witnessPair(decimal, { time, threshold: value });
  for (const curve of Object.values(witnesses)) {
    const knot = curve.find(point => point.time === time);
    expectWitness(curve, decimal, time, knot.value);
  }
  assert.ok(witnesses.above[1].value > value);
  assert.ok(witnesses.atOrBelow[1].value <= value);
});

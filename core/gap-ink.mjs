function requireFinite(value, label) {
  if (!Number.isFinite(value)) throw new TypeError(`${label} must be a finite number.`);
}

function reach(duration, maxRate) {
  const distance = duration * maxRate;
  if (!Number.isFinite(distance)) {
    throw new RangeError("The time span or rate is too large to calculate reach.");
  }
  return distance;
}

function withinRate(change, duration, maxRate, maxChange) {
  return change <= maxChange && change / duration <= maxRate;
}

// Make a reusable snapshot and verify that the observations themselves are feasible.
export function createRecord(observations, maxRate) {
  requireFinite(maxRate, "Maximum rate");
  if (maxRate < 0) throw new RangeError("Maximum rate must be non-negative.");
  if (!Array.isArray(observations) || observations.length === 0) {
    throw new TypeError("Supply at least one observation.");
  }

  const points = [];
  for (const point of observations) {
    requireFinite(point?.time, "Observation time");
    requireFinite(point?.value, "Observation value");
    const { time, value } = point;
    const previous = points.at(-1);
    if (previous) {
      const duration = time - previous.time;
      if (duration <= 0) throw new RangeError("Observation times must be strictly increasing.");
      const change = Math.abs(value - previous.value);
      if (!withinRate(change, duration, maxRate, reach(duration, maxRate))) {
        throw new RangeError(`Observations at ${previous.time} and ${time} exceed the maximum rate.`);
      }
    }
    points.push(Object.freeze({ time, value }));
  }

  return Object.freeze({
    observations: Object.freeze(points),
    times: Object.freeze(points.map(point => point.time)),
    maxRate,
  });
}

// First observation at or after the query, or times.length.
function lowerIndex(times, time) {
  let start = 0;
  let end = times.length;
  while (start < end) {
    const middle = start + Math.floor((end - start) / 2);
    if (times[middle] < time) start = middle + 1;
    else end = middle;
  }
  return start;
}

function requireQuestion({ time, threshold }) {
  requireFinite(time, "Question time");
  requireFinite(threshold, "Threshold");
}

// Baseline v1 uses the joined line as the answer and measurement label.
export function answerV1({ observations, times }, question) {
  requireQuestion(question);
  const { time, threshold } = question;
  const index = lowerIndex(times, time);
  const next = observations[index];
  let value;
  if (next?.time === time) {
    value = next.value;
  } else {
    const previous = observations[index - 1];
    if (!previous || !next) return { status: "outside the record", measured: false };
    const fraction = (time - previous.time) / (next.time - previous.time);
    value = previous.value + (next.value - previous.value) * fraction;
  }
  return { status: "determined", measured: true, answer: value > threshold ? "yes" : "no", value };
}

function classifyAt(times, time, index) {
  if (times[index] === time) return { kind: "measured" };
  if (index === 0 || index === times.length) return { kind: "outside the record" };
  return { kind: "between observations", beforeTime: times[index - 1], afterTime: times[index] };
}

// Pass ascending observation times, or use createRecord(...).times.
export function classify(times, time) {
  requireFinite(time, "Time");
  return classifyAt(times, time, lowerIndex(times, time));
}

function rangeAt({ observations, maxRate }, time, index) {
  const next = observations[index];
  if (next?.time === time) {
    return { bounds: { min: next.value, max: next.value }, neighbours: [] };
  }

  const neighbours = [observations[index - 1], next].filter(Boolean).map(point => {
    const duration = Math.abs(time - point.time);
    return { value: point.value, duration, reach: reach(duration, maxRate) };
  });
  let min = -Infinity;
  let max = Infinity;
  // With feasible observations, each farther observation is weaker than its nearest neighbour.
  for (const point of neighbours) {
    min = Math.max(min, point.value - point.reach);
    max = Math.min(max, point.value + point.reach);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
    throw new RangeError("The feasible range cannot be represented with finite numbers.");
  }
  return { bounds: { min, max }, neighbours };
}

export function bounds(record, time) {
  requireFinite(time, "Time");
  return rangeAt(record, time, lowerIndex(record.times, time)).bounds;
}

function adjacentFloat(value, up) {
  if (value === 0) return up ? Number.MIN_VALUE : -Number.MIN_VALUE;
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, value);
  const offset = (value > 0) === up ? 1n : -1n;
  bits.setBigUint64(0, bits.getBigUint64(0) + offset);
  return bits.getFloat64(0);
}

function feasibleKnot(extreme, moveUp, threshold, neighbours, maxRate) {
  const fits = value => neighbours.every(point =>
    withinRate(Math.abs(value - point.value), point.duration, maxRate, point.reach));
  if (fits(extreme)) return extreme;
  // An outward-rounded bound can go over the rate. Try the adjacent value toward the interior.
  const interior = adjacentFloat(extreme, moveUp);
  if (fits(interior)) return interior;
  const midpoint = extreme / 2 + threshold / 2;
  if (fits(midpoint)) return midpoint;
  throw new RangeError("A witness knot is too close to a floating-point boundary.");
}

// v2 returns a certificate for both answers, or the only feasible answer.
export function witnessPair(record, question) {
  requireQuestion(question);
  const { time, threshold } = question;
  const index = lowerIndex(record.times, time);
  const { bounds, neighbours } = rangeAt(record, time, index);
  const result = { classification: classifyAt(record.times, time, index), bounds };
  if (bounds.min > threshold) return { ...result, status: "determined", answer: "yes" };
  if (bounds.max <= threshold) return { ...result, status: "determined", answer: "no" };

  const above = feasibleKnot(bounds.max, false, threshold, neighbours, record.maxRate);
  const atOrBelow = feasibleKnot(bounds.min, true, threshold, neighbours, record.maxRate);
  if (above <= threshold || atOrBelow > threshold) {
    throw new RangeError("Opposite witness knots are too close to a floating-point boundary.");
  }

  const curve = value => [
    ...record.observations.slice(0, index),
    { time, value },
    ...record.observations.slice(index),
  ];
  return { ...result, status: "undetermined", witnesses: { above: curve(above), atOrBelow: curve(atOrBelow) } };
}

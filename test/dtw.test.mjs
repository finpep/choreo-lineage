// Run with: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subsequenceDTW, matchPhrases, bestMatch } from '../src/dtw.js';
import { toFeatures, mirror, ANGLES } from '../src/features.js';

// A made-up "dance": 8 angle channels moving as smooth curves.
function dance(len, seed, speed = 1) {
  return Array.from({ length: len }, (_, t) =>
    ANGLES.map((_, k) => 0.5 + 0.4 * Math.sin((t * speed) / (4 + k) + seed * (k + 1))));
}

test('finds a phrase where it was inserted', () => {
  const series = dance(200, 1);
  const query = series.slice(120, 150);
  const m = subsequenceDTW(query, series);
  assert.ok(m.cost < 1e-9);
  assert.equal(m.start, 120);
  assert.equal(m.end, 149);
});

test('still finds the phrase when danced slower', () => {
  const original = dance(60, 2);
  const slow = Array.from({ length: 90 }, (_, t) => original[Math.floor(t / 1.5)]);
  const series = [...dance(50, 7), ...slow, ...dance(50, 9)];
  const m = subsequenceDTW(original.slice(10, 40), series);
  assert.ok(m.start >= 50 + 13 && m.start <= 50 + 17, `start ${m.start}`);
});

test('same choreography scores closer than different choreography', () => {
  const routine = dance(150, 3);
  const cover = routine.map((f) => f.map((v) => v + (Math.random() - 0.5) * 0.04));
  const other = dance(150, 11);
  const opts = { window: 45, step: 8 };
  const same = bestMatch(matchPhrases(routine, cover, opts)).cost;
  const diff = bestMatch(matchPhrases(routine, other, opts)).cost;
  assert.ok(same < diff, `same ${same} vs different ${diff}`);
});

test('mirroring swaps left and right twice back to the original', () => {
  const f = dance(5, 4);
  assert.deepEqual(mirror(mirror(f)), f);
  assert.equal(mirror(f)[0][0], f[0][1]); // elbowL <- elbowR
});

test('features: right angle at the elbow is 0.5, missing frames are filled', () => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i, x, y) => { lm[i] = { x, y, z: 0 }; };
  // Left arm: shoulder above elbow, wrist to the side: 90 degrees.
  set(11, 0, 1); set(13, 0, 0); set(15, 1, 0);
  set(12, 2, 1); set(14, 2, 0); set(16, 3, 0);
  set(23, 0, 3); set(24, 2, 3); set(25, 0, 4); set(26, 2, 4); set(27, 0, 5); set(28, 2, 5);
  const [first, second] = toFeatures([lm, null]);
  assert.ok(Math.abs(first[0] - 0.5) < 1e-9);
  assert.deepEqual(second, first);
});

test('does not squeeze a phrase onto a much shorter stretch', () => {
  const query = dance(30, 5);
  // The series holds the phrase only at 4x speed, which is outside the limit.
  const fast = query.filter((_, i) => i % 4 === 0);
  const series = [...dance(40, 8), ...fast, ...dance(40, 9)];
  const m = subsequenceDTW(query, series);
  assert.ok(m.end - m.start + 1 >= 15, `matched only ${m.end - m.start + 1} frames`);
});

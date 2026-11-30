// Dynamic time warping, the core of phrase matching. DTW lines up two
// sequences that may run at different speeds (a cover danced slightly faster
// or slower than the original) and returns how far apart they are.

function dist(a, b) {
  let s = 0;
  for (let k = 0; k < a.length; k++) {
    const d = a[k] - b[k];
    s += d * d;
  }
  return Math.sqrt(s);
}

// Subsequence DTW: find where `query` (a short phrase) best fits anywhere
// inside `series` (a whole clip). Start and end in `series` are free.
// Returns { cost, start, end } where cost is averaged over the query length
// so phrases of different lengths are comparable.
export function subsequenceDTW(query, series) {
  const m = query.length;
  const n = series.length;
  if (m === 0 || n === 0) return { cost: Infinity, start: -1, end: -1 };
  // D holds accumulated cost, S holds the series index where each path began.
  let prevD = new Float64Array(n);
  let prevS = new Int32Array(n);
  let curD = new Float64Array(n);
  let curS = new Int32Array(n);
  for (let j = 0; j < n; j++) {
    prevD[j] = dist(query[0], series[j]);
    prevS[j] = j;
  }
  for (let i = 1; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const c = dist(query[i], series[j]);
      let best = prevD[j];
      let s = prevS[j];
      if (j > 0) {
        if (prevD[j - 1] < best) { best = prevD[j - 1]; s = prevS[j - 1]; }
        if (curD[j - 1] < best) { best = curD[j - 1]; s = curS[j - 1]; }
      }
      curD[j] = c + best;
      curS[j] = s;
    }
    [prevD, curD] = [curD, prevD];
    [prevS, curS] = [curS, prevS];
  }
  let end = 0;
  for (let j = 1; j < n; j++) if (prevD[j] < prevD[end]) end = j;
  return { cost: prevD[end] / m, start: prevS[end], end };
}

// Slide a window across clip A and find each window's best match in clip B.
// Returns one entry per window, so the app can plot a similarity curve over
// time and pick out the strongest shared phrase.
export function matchPhrases(a, b, { window, step }) {
  const results = [];
  for (let s = 0; s + window <= a.length; s += step) {
    const m = subsequenceDTW(a.slice(s, s + window), b);
    results.push({ aStart: s, aEnd: s + window - 1, bStart: m.start, bEnd: m.end, cost: m.cost });
  }
  return results;
}

export function bestMatch(results) {
  return results.reduce((best, r) => (r.cost < best.cost ? r : best), { cost: Infinity });
}

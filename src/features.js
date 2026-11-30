// Turns raw MediaPipe world landmarks into a compact, camera-tolerant feature
// vector per frame: joint angles (radians / PI, so each value is 0..1).
// Angles ignore body size and where the dancer stands, and change little
// with camera distance, which is what we want when comparing two videos.

// MediaPipe Pose landmark indices.
export const L = {
  shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28,
};

// Each angle is measured at the middle joint of the triple.
export const ANGLES = [
  { name: 'elbowL', joints: [L.shoulderL, L.elbowL, L.wristL], mirror: 'elbowR' },
  { name: 'elbowR', joints: [L.shoulderR, L.elbowR, L.wristR], mirror: 'elbowL' },
  { name: 'shoulderL', joints: [L.elbowL, L.shoulderL, L.hipL], mirror: 'shoulderR' },
  { name: 'shoulderR', joints: [L.elbowR, L.shoulderR, L.hipR], mirror: 'shoulderL' },
  { name: 'hipL', joints: [L.shoulderL, L.hipL, L.kneeL], mirror: 'hipR' },
  { name: 'hipR', joints: [L.shoulderR, L.hipR, L.kneeR], mirror: 'hipL' },
  { name: 'kneeL', joints: [L.hipL, L.kneeL, L.ankleL], mirror: 'kneeR' },
  { name: 'kneeR', joints: [L.hipR, L.kneeR, L.ankleR], mirror: 'kneeL' },
];

const MIRROR_ORDER = ANGLES.map((a) => ANGLES.findIndex((b) => b.name === a.mirror));

function angleAt(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v2 = [c.x - b.x, c.y - b.y, c.z - b.z];
  const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
  const n1 = Math.hypot(...v1);
  const n2 = Math.hypot(...v2);
  if (n1 === 0 || n2 === 0) return NaN;
  return Math.acos(Math.min(1, Math.max(-1, dot / (n1 * n2)))) / Math.PI;
}

// frames: array of (landmarks[] | null), one per sampled frame.
// Returns array of number[] (one feature vector per frame). Frames where no
// pose was found are filled from the nearest earlier frame so sequences stay
// evenly spaced in time.
export function toFeatures(frames) {
  const out = [];
  let last = null;
  for (const lm of frames) {
    let f = null;
    if (lm) {
      f = ANGLES.map(({ joints: [a, b, c] }) => angleAt(lm[a], lm[b], lm[c]));
      if (f.some(Number.isNaN)) f = null;
    }
    if (!f) f = last ? last.slice() : ANGLES.map(() => 0.5);
    out.push(f);
    last = f;
  }
  return out;
}

// Swap left and right, for videos filmed mirrored (common with phone fronts
// and with dancers teaching facing the camera).
export function mirror(features) {
  return features.map((f) => MIRROR_ORDER.map((i) => f[i]));
}

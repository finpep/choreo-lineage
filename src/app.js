import { extractPoses } from './pose.js';
import { toFeatures, mirror } from './features.js';
import { matchPhrases, bestMatch } from './dtw.js';

const FPS = 15;
const $ = (id) => document.getElementById(id);

const clips = {
  a: { video: $('videoA'), canvas: $('canvasA'), poses: null, label: 'A' },
  b: { video: $('videoB'), canvas: $('canvasB'), poses: null, label: 'B' },
};
let lastMatch = null;

// Pairs of landmark indices to draw as the stick figure.
const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

function drawSkeleton(clip) {
  const { video, canvas, poses } = clip;
  const ctx = canvas.getContext('2d');
  canvas.width = video.clientWidth;
  canvas.height = video.clientHeight;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!poses || !$('showSkeleton').checked) return;
  const i = Math.min(poses.image.length - 1, Math.round(video.currentTime * poses.fps));
  const lm = poses.image[i];
  if (!lm) return;
  // Account for letterboxing inside the <video> element.
  const vr = video.videoWidth / video.videoHeight;
  const er = canvas.width / canvas.height;
  const w = vr > er ? canvas.width : canvas.height * vr;
  const h = vr > er ? canvas.width / vr : canvas.height;
  const ox = (canvas.width - w) / 2;
  const oy = (canvas.height - h) / 2;
  const inPhrase = lastMatch && isInMatch(clip, i);
  ctx.strokeStyle = inPhrase ? '#d33' : '#fff';
  ctx.lineWidth = 3;
  for (const [p, q] of BONES) {
    ctx.beginPath();
    ctx.moveTo(ox + lm[p].x * w, oy + lm[p].y * h);
    ctx.lineTo(ox + lm[q].x * w, oy + lm[q].y * h);
    ctx.stroke();
  }
}

function isInMatch(clip, frame) {
  const [s, e] = clip === clips.a ? [lastMatch.aStart, lastMatch.aEnd] : [lastMatch.bStart, lastMatch.bEnd];
  return frame >= s && frame <= e;
}

function loop() {
  drawSkeleton(clips.a);
  drawSkeleton(clips.b);
  for (const clip of Object.values(clips)) {
    if (clip.loopRange && clip.video.currentTime >= clip.loopRange[1]) {
      clip.video.currentTime = clip.loopRange[0];
    }
  }
  requestAnimationFrame(loop);
}

function loadFile(clip, file) {
  clip.video.src = URL.createObjectURL(file);
  clip.poses = null;
  clip.loopRange = null;
  lastMatch = null;
  updateButtons();
}

function updateButtons() {
  $('analyze').disabled = !(clips.a.video.src && clips.b.video.src);
  $('playMatch').disabled = !lastMatch;
}

const fmt = (frames) => `${(frames / FPS).toFixed(1)}s`;

async function analyze() {
  $('analyze').disabled = true;
  const status = $('status');
  for (const clip of [clips.a, clips.b]) {
    if (!clip.poses) {
      clip.poses = await extractPoses(clip.video, {
        fps: FPS,
        onProgress: (p) => { status.textContent = `Finding poses in clip ${clip.label}: ${Math.round(p * 100)}%`; },
      });
    }
  }
  const found = Object.values(clips).map((c) => c.poses.world.filter(Boolean).length / c.poses.world.length);
  if (Math.min(...found) < 0.5) {
    lastMatch = null;
    $('result').innerHTML = `<p>A dancer was only found in ${Math.round(found[0] * 100)}% of clip A and ${Math.round(found[1] * 100)}% of clip B, so a match would not mean much. Try clips with one dancer, full body in frame.</p>`;
    status.textContent = '';
    updateButtons();
    $('analyze').disabled = false;
    return;
  }
  status.textContent = 'Comparing phrases...';
  await new Promise((r) => setTimeout(r));

  const window = Math.round(Number($('windowSec').value) * FPS);
  const step = Math.max(1, Math.round(FPS / 2));
  const fa = toFeatures(clips.a.poses.world);
  const fb = toFeatures(clips.b.poses.world);
  const straight = matchPhrases(fa, fb, { window, step });
  const flipped = matchPhrases(fa, mirror(fb), { window, step });
  const useFlip = bestMatch(flipped).cost < bestMatch(straight).cost;
  const results = useFlip ? flipped : straight;
  if (!results.length) {
    lastMatch = null;
    $('result').innerHTML = '<p>Clip A is shorter than the phrase length. Pick a shorter phrase or a longer clip.</p>';
    status.textContent = '';
    updateButtons();
    $('analyze').disabled = false;
    return;
  }
  lastMatch = bestMatch(results);
  $('result').innerHTML = `
    <p class="score">Closest phrase: cost <strong>${lastMatch.cost.toFixed(3)}</strong> (lower is closer)</p>
    <p>Clip A ${fmt(lastMatch.aStart)} to ${fmt(lastMatch.aEnd + 1)} matches clip B ${fmt(lastMatch.bStart)} to ${fmt(lastMatch.bEnd + 1)}${useFlip ? ', with clip B mirrored' : ''}.</p>
    <p class="muted">Pose found in ${Math.round(found[0] * 100)}% of clip A frames and ${Math.round(found[1] * 100)}% of clip B frames. Costs only mean something next to a baseline: run a pair you know is the same choreography and a pair you know is different, and compare.</p>`;
  drawCurve(results, lastMatch);
  status.textContent = '';
  updateButtons();
  $('analyze').disabled = false;
}

function drawCurve(results, best) {
  const canvas = $('curve');
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.clientWidth;
  canvas.height = 120;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const costs = results.map((r) => r.cost);
  const max = Math.max(...costs);
  const min = Math.min(...costs);
  const x = (i) => (results.length === 1 ? canvas.width / 2 : (i / (results.length - 1)) * (canvas.width - 20) + 10);
  // Plot closeness (inverted cost) so peaks mean "similar".
  const y = (c) => 10 + ((c - min) / (max - min || 1)) * (canvas.height - 30);
  ctx.strokeStyle = '#888';
  ctx.beginPath();
  results.forEach((r, i) => (i ? ctx.lineTo(x(i), y(r.cost)) : ctx.moveTo(x(i), y(r.cost))));
  ctx.stroke();
  const bi = results.indexOf(best);
  ctx.fillStyle = '#d33';
  ctx.beginPath();
  ctx.arc(x(bi), y(best.cost), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#666';
  ctx.font = '12px system-ui';
  ctx.fillText('Higher = closer match, across clip A time', 10, canvas.height - 4);
}

function playMatch() {
  const m = lastMatch;
  clips.a.loopRange = [m.aStart / FPS, (m.aEnd + 1) / FPS];
  clips.b.loopRange = [m.bStart / FPS, (m.bEnd + 1) / FPS];
  for (const c of Object.values(clips)) {
    c.video.currentTime = c.loopRange[0];
    c.video.play();
  }
}

$('fileA').addEventListener('change', (e) => e.target.files[0] && loadFile(clips.a, e.target.files[0]));
$('fileB').addEventListener('change', (e) => e.target.files[0] && loadFile(clips.b, e.target.files[0]));
$('analyze').addEventListener('click', () => analyze().catch((err) => {
  $('status').textContent = `Something went wrong: ${err.message}`;
  $('analyze').disabled = false;
}));
$('playMatch').addEventListener('click', playMatch);
$('stopLoop').addEventListener('click', () => {
  for (const c of Object.values(clips)) { c.loopRange = null; c.video.pause(); }
});
requestAnimationFrame(loop);

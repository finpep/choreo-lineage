// Pose extraction with MediaPipe Pose Landmarker, entirely in the browser.
// Steps through a video at a fixed rate and records, for each sampled frame,
// the 3D world landmarks (for matching) and 2D image landmarks (for drawing).

import { FilesetResolver, PoseLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

let landmarkerPromise = null;

function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(WASM);
      return PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
    })();
  }
  return landmarkerPromise;
}

function seek(video, t) {
  return new Promise((resolve) => {
    video.addEventListener('seeked', resolve, { once: true });
    video.currentTime = t;
  });
}

// Each call to detectForVideo needs a larger timestamp than the last one,
// across all videos, so keep a running clock.
let clockMs = 0;

// Returns { fps, duration, world: (landmarks|null)[], image: (landmarks|null)[] }.
export async function extractPoses(video, { fps = 15, onProgress = () => {} } = {}) {
  const landmarker = await getLandmarker();
  if (video.readyState < 1) {
    await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
  }
  const duration = video.duration;
  const total = Math.floor(duration * fps);
  const world = [];
  const image = [];
  video.pause();
  for (let i = 0; i < total; i++) {
    await seek(video, i / fps);
    clockMs += 1000 / fps;
    const res = landmarker.detectForVideo(video, Math.round(clockMs));
    world.push(res.worldLandmarks?.[0] ?? null);
    image.push(res.landmarks?.[0] ?? null);
    onProgress((i + 1) / total);
  }
  return { fps, duration, world, image };
}

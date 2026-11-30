# Choreo Lineage

A research prototype for recognizing choreographic phrases in dance video and tracing credit for the people who made them. The long-term goal is an explorer: give it a video and it shows which phrases are a choreographer's signature, where they may draw inspiration from, and links out to related dances and people, always as evidence for people to judge, never as a verdict.

This repo starts with the smallest piece that has to work first: **phrase matching between two clips.**

## What it does now

1. Load two dance clips in the browser.
2. MediaPipe Pose finds the dancer's body in each frame (15 frames per second).
3. Each frame becomes 8 joint angles (elbows, shoulders, hips, knees), so body size and position on screen don't matter.
4. A 2 to 4 second window slides across clip A, and dynamic time warping (DTW) finds where each window fits best in clip B, even if it's danced faster or slower. Clip B is also tried mirrored.
5. The page shows the closest phrase, its match cost (lower is closer), a curve of match strength across clip A, and plays both matched phrases side by side with a stick-figure overlay (red while inside the matched phrase).

Nothing is uploaded; all processing happens in your browser.

## Run it

```
python3 -m http.server 8000
```

Then open http://localhost:8000. (The page uses ES modules, so it has to be served, not opened as a file.) Works best with one dancer, full body in frame.

Tests for the matching logic:

```
npm test
```

## First experiment

Match costs only mean something next to a baseline. Using the [AIST Dance Video Database](https://aistdancedb.ongaaccel.jp/) (free for research after an application form; no redistribution), where many dancers perform the same routines:

1. Compare two dancers performing the **same** choreography.
2. Compare two dancers performing **different** choreography.
3. If (1) scores clearly lower than (2) across a handful of pairs, the core idea works.

## Structure

- `index.html`: the page
- `src/pose.js`: pose extraction with MediaPipe Pose Landmarker
- `src/features.js`: joint angles and left/right mirroring
- `src/dtw.js`: subsequence DTW and phrase matching
- `src/app.js`: UI, skeleton drawing, playback
- `test/`: tests for features and matching

## Known limits

- One dancer per clip for now.
- Joint angles ignore which way limbs point in space, so some different moves can look alike. Adding limb directions is a likely next step.
- A low cost means similar motion, not influence or copying. Two people can arrive at the same phrase independently or learn it from the same source.

## Roadmap

1. Two-clip comparison (this)
2. Seed library of credited clips
3. Phrase search across the library
4. Signature scores per choreographer
5. Explorer UI: person pages, lineage view, claim or correct flow
6. YouTube input

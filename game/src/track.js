// Emberline GP — track.js
// The circuit as geometry: a smooth closed loop built from the control
// points in config.js, plus every query the race needs — where a car is on
// the loop, how far along it has travelled, whether it is on the asphalt,
// and where the start line and checkpoints sit.

import { TRACK_POINTS, TRACK_WIDTH, CHECKPOINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 24;

// One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Smooth the control points into a dense closed loop of samples.
function buildCenterline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const line = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      line.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return line;
}

// Cumulative distance along the loop, so a sample index becomes metres.
function buildDistances(line) {
  const dist = [0];
  for (let i = 1; i <= line.length; i++) {
    const a = line[i - 1];
    const b = line[i % line.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return dist;
}

// Heading of the loop at each sample, for placing cars and drawing.
function buildHeadings(line) {
  const n = line.length;
  const heads = [];
  for (let i = 0; i < n; i++) {
    const a = line[(i - 1 + n) % n];
    const b = line[(i + 1) % n];
    heads.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  return heads;
}

// Curvature ahead of a sample, as the angle change over the next stretch:
// the AI and the racing line use it to know when to brake.
function buildCurvature(line, heads) {
  const n = line.length;
  const curve = [];
  for (let i = 0; i < n; i++) {
    const ahead = heads[(i + 14) % n];
    const now = heads[i];
    let d = ahead - now;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve.push(d);
  }
  return curve;
}

export class Track {
  constructor() {
    if (!TRACK_POINTS || TRACK_POINTS.length < 4) {
      throw new Error('Track needs at least 4 control points to close a loop');
    }
    this.centerline = buildCenterline();
    this.distances = buildDistances(this.centerline);
    this.length = this.distances[this.distances.length - 1];
    this.headings = buildHeadings(this.centerline);
    this.curvature = buildCurvature(this.centerline, this.headings);
    this.halfWidth = TRACK_WIDTH / 2;
    // Bounds of the whole loop, for the minimap and the camera clamp.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of this.centerline) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    this.bounds = { minX, minY, maxX, maxY };
  }

  get count() {
    return this.centerline.length;
  }

  /** Point on the loop at a distance (wraps around the lap). */
  pointAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    const dist = this.distances;
    let lo = 0, hi = dist.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (dist[mid] <= d) lo = mid; else hi = mid;
    }
    const segLen = dist[lo + 1] - dist[lo] || 1;
    const t = (d - dist[lo]) / segLen;
    const a = this.centerline[lo % this.centerline.length];
    const b = this.centerline[(lo + 1) % this.centerline.length];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /** Heading of the loop at a distance. */
  headingAt(distance) {
    const idx = this.indexAt(distance);
    return this.headings[idx];
  }

  /** Curvature (signed turn) ahead of a distance. */
  curvatureAt(distance) {
    return this.curvature[this.indexAt(distance)];
  }

  /** Sample index nearest a distance along the loop. */
  indexAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    const dist = this.distances;
    let lo = 0, hi = dist.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (dist[mid] <= d) lo = mid; else hi = mid;
    }
    return lo % this.centerline.length;
  }

  /**
   * Where a world point sits relative to the loop: the nearest sample,
   * how far along the lap that is, and how far sideways from the centre.
   * The search starts from a hint index and walks a window, which keeps
   * it fast and stops it jumping across the loop on a hairpin.
   */
  locate(x, y, hintIndex) {
    const n = this.centerline.length;
    const window = 60;
    let best = hintIndex % n;
    let bestDist = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = (((hintIndex + k) % n) + n) % n;
      const p = this.centerline[i];
      const dx = p[0] - x, dy = p[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) { bestDist = d2; best = i; }
    }
    // One refinement pass around the winner, in case the window clipped it.
    for (let k = -8; k <= 8; k++) {
      const i = (((best + k) % n) + n) % n;
      const p = this.centerline[i];
      const dx = p[0] - x, dy = p[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) { bestDist = d2; best = i; }
    }
    const p = this.centerline[best];
    const heading = this.headings[best];
    const nx = -Math.sin(heading), ny = Math.cos(heading);
    const lateral = (x - p[0]) * nx + (y - p[1]) * ny;
    return {
      index: best,
      distance: this.distances[best],
      lateral,
      offTrack: Math.abs(lateral) > this.halfWidth,
      offBy: Math.max(0, Math.abs(lateral) - this.halfWidth),
    };
  }

  /** Start-line pose: the loop's first sample, facing along the track. */
  startPose() {
    const p = this.centerline[0];
    return { x: p[0], y: p[1], angle: this.headings[0] };
  }

  /** The distances of the lap checkpoints, as fractions of the lap. */
  checkpointDistances() {
    return CHECKPOINTS.map((f) => f * this.length);
  }
}

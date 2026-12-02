// Ember Circuit track: the centreline, its sampling and the off-track test.
// The circuit is one closed loop built from control points through a
// Catmull-Rom spline, so the track has a shape you remember: a fast
// downhill sweeper, a tight hairpin, an S-bend and a long final straight.

export const TRACK_WIDTH = 116;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// Control points of the loop, in world coordinates (world is 2200 x 1500).
const CONTROL_POINTS = [
  { x: 420, y: 330 },
  { x: 900, y: 190 },
  { x: 1480, y: 230 },
  { x: 1860, y: 460 },
  { x: 1900, y: 820 },
  { x: 1640, y: 1060 },
  { x: 1740, y: 1310 },
  { x: 1280, y: 1360 },
  { x: 990, y: 1140 },
  { x: 690, y: 1360 },
  { x: 340, y: 1210 },
  { x: 250, y: 800 },
  { x: 300, y: 520 },
];

const SAMPLES_PER_SEGMENT = 26;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Sample the closed spline into a dense centreline polyline. */
export function buildCentreline() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      pts.push(catmullRomPoint(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return pts;
}

/** Cumulative arc length at each centreline sample, plus the total length. */
export function buildArcLengths(centreline) {
  const cum = [0];
  for (let i = 1; i <= centreline.length; i++) {
    const a = centreline[i - 1];
    const b = centreline[i % centreline.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { cumulative: cum, total: cum[centreline.length] };
}

export class Track {
  constructor() {
    this.centreline = buildCentreline();
    this.count = this.centreline.length;
    const arc = buildArcLengths(this.centreline);
    this.cumulative = arc.cumulative;
    this.totalLength = arc.total;
    // Checkpoint sample indices: quarter, half and three-quarter marks.
    this.checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(f * this.count));
    // Start line sits at sample 0, facing along the track.
    this.startPoint = this.centreline[0];
    const next = this.centreline[4];
    this.startAngle = Math.atan2(next.y - this.startPoint.y, next.x - this.startPoint.x);
  }

  /** Index of the centreline sample nearest to (x, y), and its distance. */
  nearestSample(x, y) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.centreline[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return { index: best, distance: Math.sqrt(bestDist) };
  }

  /** True when (x, y) is on the asphalt (inside the track ribbon). */
  isOnTrack(x, y) {
    return this.nearestSample(x, y).distance <= HALF_WIDTH - 6;
  }

  /** Distance along the track (0..totalLength) of a centreline sample index. */
  distanceAt(index) {
    return this.cumulative[((index % this.count) + this.count) % this.count];
  }

  /** Point on the centreline a given distance along the track, with heading. */
  pointAt(distance) {
    const d = ((distance % this.totalLength) + this.totalLength) % this.totalLength;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const a = this.centreline[i];
    const b = this.centreline[(i + 1) % this.count];
    const segLen = this.cumulative[i + 1] - this.cumulative[i] || 1;
    const t = (d - this.cumulative[i]) / segLen;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }

  /** Signed curvature ahead of a sample index (radians per sample, averaged). */
  curvatureAhead(index, span = 14) {
    const a = this.centreline[((index % this.count) + this.count) % this.count];
    const b = this.centreline[((index + span) % this.count + this.count) % this.count];
    const c = this.centreline[((index + span * 2) % this.count + this.count) % this.count];
    const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
    const ang2 = Math.atan2(c.y - b.y, c.x - b.x);
    let diff = ang2 - ang1;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return diff / span;
  }
}

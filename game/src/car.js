// Car physics for Ember Circuit: one arcade model shared by the player car
// and the AI cars. Speed is a scalar along the car's heading; steering bites
// harder at low speed and washes out at high speed, and leaving the asphalt
// drags the car down hard. A lateral slip value drives the skid visuals.

import { HALF_WIDTH as HALF_WIDTH_TRACK } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

const ACCEL = 300;
const BRAKE = 520;
const REVERSE_MAX = 130;
const TOP_SPEED = 440;
const OFFTRACK_TOP_SPEED = 165;
const DRAG = 0.35;
const OFFTRACK_DRAG = 1.6;

export class Car {
  constructor(name, color, accent) {
    this.name = name;
    this.color = color;
    this.accent = accent;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.slip = 0;
    this.offTrack = false;
    this.steerVisual = 0;
    this.finished = false;
    this.finishTime = null;
    this.lap = 1;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.totalProgress = 0;
    this.sampleIndex = 0;
    this.checkpointsHit = 0;
    this.skidMarks = [];
  }

  placeAt(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.slip = 0;
    this.finished = false;
    this.finishTime = null;
    this.lap = 1;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.totalProgress = 0;
    this.checkpointsHit = 0;
    this.skidMarks = [];
  }

  /** Advance one physics step. Input: { throttle: -1..1, steer: -1..1 }. */
  update(input, dt, track) {
    const topSpeed = this.offTrack ? OFFTRACK_TOP_SPEED : TOP_SPEED;
    if (input.throttle > 0) {
      this.speed += ACCEL * input.throttle * dt;
    } else if (input.throttle < 0) {
      if (this.speed > 5) this.speed -= BRAKE * dt;
      else this.speed = Math.max(this.speed + ACCEL * 0.45 * input.throttle * dt, -REVERSE_MAX);
    }
    const drag = this.offTrack ? OFFTRACK_DRAG : DRAG;
    this.speed -= this.speed * drag * dt;
    if (Math.abs(this.speed) < 2 && input.throttle === 0) this.speed = 0;
    this.speed = Math.max(-REVERSE_MAX, Math.min(this.speed, topSpeed));

    const speedFactor = Math.min(1, Math.abs(this.speed) / 130);
    const turnRate = 2.9 * speedFactor * (1 - 0.45 * Math.min(1, Math.abs(this.speed) / TOP_SPEED));
    const direction = this.speed >= 0 ? 1 : -1;
    this.angle += input.steer * turnRate * direction * dt;
    this.steerVisual += (input.steer - this.steerVisual) * Math.min(1, dt * 10);

    const nx = this.x + Math.cos(this.angle) * this.speed * dt;
    const ny = this.y + Math.sin(this.angle) * this.speed * dt;
    this.x = nx;
    this.y = ny;

    // Slip: steering hard at speed slides the tail out.
    const targetSlip = Math.abs(input.steer) * Math.min(1, Math.abs(this.speed) / 260);
    this.slip += (targetSlip - this.slip) * Math.min(1, dt * 6);
    if (this.slip > 0.55 && Math.abs(this.speed) > 120) {
      this.skidMarks.push({ x: this.x, y: this.y, angle: this.angle, life: 1 });
      if (this.skidMarks.length > 90) this.skidMarks.shift();
    }
    for (const mark of this.skidMarks) mark.life -= dt * 0.45;
    this.skidMarks = this.skidMarks.filter((m) => m.life > 0);

    // Track position, lap progress and checkpoints.
    const near = track.nearestSample(this.x, this.y);
    this.offTrack = near.distance > HALF_WIDTH_TRACK - 6;
    let delta = near.index - this.sampleIndex;
    const half = track.count / 2;
    if (delta > half) delta -= track.count;
    if (delta < -half) delta += track.count;
    // A car cannot jump more than a couple of samples in one frame: a jump
    // that big means it cut across the infield, so it earns no progress.
    if (Math.abs(delta) <= 2) {
      this.sampleIndex = near.index;
      this.totalProgress += delta * (track.totalLength / track.count);
    }
    const quarter = track.count / 4;
    const hit = Math.floor(this.sampleIndex / quarter);
    if (hit > this.checkpointsHit) this.checkpointsHit = hit;
  }

  /** Speed in km/h for the HUD (1 world unit reads as ~0.9 km/h at top speed). */
  speedKmh() {
    return Math.round(Math.abs(this.speed) * 0.62);
  }
}

// AI drivers for Ember Circuit: each opponent chases a point ahead on the
// centreline, brakes early for corners it can see coming, and rubber-bands
// gently toward the player so the field stays close for a whole race.

export class AiDriver {
  constructor(skill) {
    // skill 0..1: top speed scales with it; lookahead grows with speed.
    this.skill = skill;
    this.topSpeed = 350 + skill * 60;
  }

  /** Steering + throttle for one car this frame. */
  drive(car, track, playerProgress) {
    // Lookahead grows with speed: near on slow corners, far on straights.
    const lookahead = Math.floor(12 + Math.abs(car.speed) * 0.055);
    let targetIndex = (car.sampleIndex + lookahead) % track.count;
    let targetSpeed = this.topSpeed;
    // Off the asphalt: aim at the centreline just ahead and rejoin slowly
    // instead of chasing a far point and spinning around.
    if (car.offTrack) {
      targetIndex = (car.sampleIndex + 6) % track.count;
      targetSpeed = 190;
    }
    const target = track.centreline[targetIndex];
    const dx = target.x - car.x;
    const dy = target.y - car.y;
    const wantAngle = Math.atan2(dy, dx);
    let diff = wantAngle - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Brake early for a corner: the sharper the turn to the lookahead
    // point, the slower the car should already be going.
    const bend = Math.abs(diff);
    if (bend > 0.9) targetSpeed = Math.min(targetSpeed, this.topSpeed * 0.42);
    else if (bend > 0.55) targetSpeed = Math.min(targetSpeed, this.topSpeed * 0.62);
    else if (bend > 0.3) targetSpeed = Math.min(targetSpeed, this.topSpeed * 0.82);
    // And for a bend further ahead that the lookahead point cannot see yet.
    const curve = Math.abs(track.curvatureAhead(car.sampleIndex, 10));
    if (curve > 0.10) targetSpeed = Math.min(targetSpeed, this.topSpeed * 0.45);
    else if (curve > 0.06) targetSpeed = Math.min(targetSpeed, this.topSpeed * 0.65);

    // Rubber-band: a car far behind the player gains a little pace, a car
    // far ahead gives a little back, so the pack never strings out.
    const gap = playerProgress - car.totalProgress;
    if (gap > 260) targetSpeed *= 1.09;
    else if (gap < -320) targetSpeed *= 0.93;

    const throttle = car.speed < targetSpeed ? 1 : (car.speed > targetSpeed + 40 ? -0.6 : 0.15);
    return { throttle, steer };
  }
}

/** Push overlapping cars apart so the pack cannot stack into one spot. */
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 30;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg;
        b.speed = avg;
      }
    }
  }
}

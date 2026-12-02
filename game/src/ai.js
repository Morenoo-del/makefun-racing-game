// Emberline GP — ai.js
// The rival drivers. Each one reads the road ahead, brakes for the corner
// it can see coming, picks its own line through it, and — when the field
// spreads out — eases back toward the pack so the race stays close.
// The same controller also drives the player in the self-test.

import { makeRng } from './random.js';

// How far ahead each driver looks, in metres of track, scaled by skill.
const LOOKAHEAD_BASE = 240;

export class AiDriver {
  constructor(car, track, seed) {
    this.car = car;
    this.track = track;
    this.rng = makeRng(seed);
    // Each driver has a favourite line: a fixed lateral offset that drifts
    // slowly, so rivals do not all queue on the same ribbon.
    this.lineOffset = (this.rng() - 0.5) * 44;
    this.lineDrift = (this.rng() - 0.5) * 0.002;
    this.noise = 0;
    this.brakeMemory = 0;
  }

  /** Decide throttle, brake, steer and nitro for this frame. */
  drive(dt, raceTime, leaderProgress, packProgress) {
    const car = this.car;
    const track = this.track;
    const skill = car.def.skill;

    // The road ahead: sample the curvature over the next stretch and take
    // the sharpest turn the driver can see.
    const ahead = LOOKAHEAD_BASE * (0.8 + skill * 0.4);
    let sharpest = 0;
    for (let d = 30; d <= ahead; d += 30) {
      const c = Math.abs(track.curvatureAt(car.progress + d));
      if (c > sharpest) sharpest = c;
    }

    // Target speed: full tilt on a straight, slower the sharper the corner.
    // A sharper corner further away still counts, so braking starts early.
    const cornerSpeed = 620 - sharpest * 900;
    let targetSpeed = Math.min(car.def.topSpeed, Math.max(190, cornerSpeed));

    // Rubber-banding: a driver far ahead of the pack lifts a little, a
    // driver left behind pushes a little, so the field stays close.
    const gap = leaderProgress - car.totalProgress;
    if (gap > 700) targetSpeed *= 1.06;
    if (gap < -700) targetSpeed *= 0.94;
    if (car.totalProgress < packProgress - 500) targetSpeed *= 1.04;

    // Steering: aim at a point ahead on the driver's own line.
    this.lineOffset += this.lineDrift * car.speed * dt;
    if (Math.abs(this.lineOffset) > 34) this.lineDrift *= -1;
    const lookDistance = 90 + Math.abs(car.speed) * 0.28;
    const target = track.pointAt(car.progress + lookDistance);
    const heading = track.headingAt(car.progress + lookDistance);
    const nx = -Math.sin(heading), ny = Math.cos(heading);
    const aimX = target[0] + nx * this.lineOffset;
    const aimY = target[1] + ny * this.lineOffset;
    const dx = aimX - car.x, dy = aimY - car.y;
    const wantAngle = Math.atan2(dy, dx);
    let angleDiff = wantAngle - car.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    // A touch of wobble, scaled by (1 - skill): the best drivers are smooth.
    this.noise += (this.rng() - 0.5) * 0.06 * (1 - skill + 0.15);
    this.noise *= 0.92;
    const steer = Math.max(-1, Math.min(1, angleDiff * 2.4 + this.noise));

    // Throttle and brake: brake when the corner ahead is too fast for us.
    const speedNow = Math.abs(car.speed);
    let throttle = 1, brake = 0;
    if (speedNow > targetSpeed) {
      brake = 1;
      throttle = 0;
      this.brakeMemory = 0.35;
    } else if (this.brakeMemory > 0) {
      this.brakeMemory -= dt;
      throttle = 0.4;
    }
    // A driver who spun wide or went off rejoins gently, not at full tilt.
    if (car.offTrack) throttle = Math.min(throttle, 0.55);
    // A driver well off its line lifts too: it is already fighting the
    // car, and full throttle only pushes it further wide.
    if (Math.abs(car.lateral) > 32) targetSpeed *= 0.92;

    // Nitro on the long straight, only when the road ahead is straight.
    const nitro = sharpest < 0.06 && speedNow > 300 && car.nitro > 40;

    return { throttle, brake, steer, nitro };
  }
}

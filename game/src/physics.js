// Emberline GP — physics.js
// The cars themselves: one step of driving per frame — throttle, braking,
// steering with grip, drift when the wheel is hard over at speed, nitro,
// off-track drag, car-to-car bumps, and the lap bookkeeping that turns
// driving around the loop into a race.

import {
  TOTAL_LAPS, PLAYER_BRAKE, PLAYER_REVERSE,
  OFFTRACK_DRAG, DRIFT_GRIP_LOSS, NITRO_MAX, NITRO_DRAIN,
  NITRO_GAIN_DRIFT, NITRO_BOOST,
} from './config.js';

export const CAR_HALF_LENGTH = 17;
export const CAR_HALF_WIDTH = 9;

export class Car {
  constructor(def, track) {
    this.def = def;
    this.track = track;
    this.x = 0; this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.steer = 0;          // -1..1, smoothed wheel angle
    this.drifting = false;
    this.skid = 0;           // 0..1, how hard the tyres are sliding
    this.nitro = NITRO_MAX;
    this.boosting = false;
    // Race state
    this.lap = 1;
    this.progress = 0;       // distance along the current lap
    this.totalProgress = 0;  // laps completed * length + progress
    this.trackIndex = 0;
    this.lateral = 0;
    this.offTrack = false;
    this.nextCheckpoint = 0; // index into the checkpoint list
    this.finished = false;
    this.finishTime = 0;
    this.lapStartTime = 0;
    this.lastLapTime = 0;
    this.bestLapTime = 0;
    this.position = 1;
    this.wrongWay = false;
  }

  /** Put the car on the grid behind the start line. */
  placeOnGrid(distanceBack, lateralOffset) {
    const p = this.track.pointAt(-distanceBack);
    const heading = this.track.headingAt(-distanceBack);
    const nx = -Math.sin(heading), ny = Math.cos(heading);
    this.x = p[0] + nx * lateralOffset;
    this.y = p[1] + ny * lateralOffset;
    this.angle = heading;
    this.speed = 0;
    this.trackIndex = this.track.indexAt(-distanceBack);
    this.progress = 0;
    this.totalProgress = -distanceBack;
  }

  /** One physics step. `drive` carries throttle/brake/steer/nitro inputs. */
  step(dt, drive, raceTime) {
    const top = this.def.topSpeed + (this.boosting ? NITRO_BOOST : 0);
    const accel = this.def.accel;
    const grip = this.def.grip;

    // Nitro: spend while held, earn while drifting.
    this.boosting = drive.nitro && this.nitro > 0 && this.speed > 60;
    if (this.boosting) this.nitro = Math.max(0, this.nitro - NITRO_DRAIN * dt);
    else this.nitro = Math.min(NITRO_MAX, this.nitro + 3 * dt);

    // Longitudinal: throttle, brake, reverse, drag.
    if (drive.throttle > 0) {
      this.speed += accel * drive.throttle * dt * (this.speed < top ? 1 : 0.12);
    }
    if (drive.brake > 0) {
      this.speed -= PLAYER_BRAKE * drive.brake * dt;
      if (this.speed < 0 && drive.throttle <= 0) {
        this.speed = Math.max(this.speed, -PLAYER_REVERSE);
      }
    }
    if (drive.throttle <= 0 && drive.brake <= 0) {
      this.speed -= this.speed * 0.35 * dt;
    }
    this.speed -= this.speed * 0.06 * dt;
    if (this.offTrack) this.speed *= Math.pow(OFFTRACK_DRAG, dt * 3);
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);
    if (Math.abs(this.speed) < 2 && drive.throttle <= 0 && drive.brake <= 0) this.speed = 0;

    // Steering: the wheel turns, grip turns the car, speed limits the rate.
    const steerTarget = drive.steer;
    const steerRate = 6.5;
    this.steer += Math.max(-steerRate * dt, Math.min(steerRate * dt, steerTarget - this.steer));
    const speedFactor = Math.min(1, Math.abs(this.speed) / 180);
    const turnRate = this.steer * 2.6 * speedFactor * (this.speed >= 0 ? 1 : -1);
    this.drifting = Math.abs(this.steer) > 0.72 && Math.abs(this.speed) > 300;
    const effectiveGrip = this.drifting ? grip * DRIFT_GRIP_LOSS : grip;
    const headingChange = turnRate * dt * (this.drifting ? 1.35 : 1);
    this.angle += headingChange;
    if (this.drifting) {
      this.skid = Math.min(1, this.skid + dt * 4);
      this.nitro = Math.min(NITRO_MAX, this.nitro + NITRO_GAIN_DRIFT * dt);
    } else {
      this.skid = Math.max(0, this.skid - dt * 5);
    }

    // Move: forward along the heading, with a sideways slide while drifting.
    const forward = this.speed * dt;
    const slide = this.drifting ? this.steer * this.speed * 0.22 * dt : 0;
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const sx = -Math.sin(this.angle), sy = Math.cos(this.angle);
    this.x += fx * forward + sx * slide;
    this.y += fy * forward + sy * slide;

    // Where on the track are we now?
    const loc = this.track.locate(this.x, this.y, this.trackIndex);
    this.trackIndex = loc.index;
    this.lateral = loc.lateral;
    this.offTrack = loc.offTrack;

    // Lap bookkeeping: forward progress, checkpoints, the start line.
    const prevProgress = this.progress;
    let d = loc.distance - prevProgress;
    if (d > this.track.length / 2) d -= this.track.length;
    if (d < -this.track.length / 2) d += this.track.length;
    if (Math.abs(d) < this.track.length / 4) {
      this.progress += d;
      this.totalProgress += d;
    }
    this.wrongWay = d < -2;
    const checkpoints = this.track.checkpointDistances();
    if (this.nextCheckpoint < checkpoints.length && this.progress >= checkpoints[this.nextCheckpoint]) {
      this.nextCheckpoint++;
    }
    if (this.progress >= this.track.length * 0.985 && this.nextCheckpoint >= checkpoints.length) {
      this.progress -= this.track.length;
      this.nextCheckpoint = 0;
      const lapTime = raceTime - this.lapStartTime;
      this.lastLapTime = lapTime;
      if (this.bestLapTime === 0 || lapTime < this.bestLapTime) this.bestLapTime = lapTime;
      this.lapStartTime = raceTime;
      if (this.lap > TOTAL_LAPS) {
        // Already finished; keep counting progress so positions stay sane.
      } else if (this.lap === TOTAL_LAPS) {
        this.lap = TOTAL_LAPS + 1;
        this.finished = true;
        this.finishTime = raceTime;
      } else {
        this.lap++;
      }
    }
  }

  /** Speed in km/h, for the HUD. */
  kmh() {
    return Math.abs(Math.round(this.speed * 0.32));
  }
}

/**
 * Push two overlapping cars apart and trade a little speed, so the field
 * cannot drive through each other on the first corner.
 */
export function resolveCollision(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = CAR_HALF_LENGTH * 1.6;
  if (dist >= minDist || dist < 0.001) return;
  const nx = dx / dist, ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const alongA = a.speed * (Math.cos(a.angle) * nx + Math.sin(a.angle) * ny);
  const alongB = b.speed * (Math.cos(b.angle) * nx + Math.sin(b.angle) * ny);
  const exchange = (alongA - alongB) * 0.25;
  a.speed -= exchange * 0.5;
  b.speed += exchange * 0.5;
  a.speed *= 0.985;
  b.speed *= 0.985;
}

/** Rank the cars by how far around the race they have travelled. */
export function rankCars(cars) {
  const ordered = [...cars].sort((a, b) => b.totalProgress - a.totalProgress);
  ordered.forEach((car, i) => { car.position = i + 1; });
  return ordered;
}

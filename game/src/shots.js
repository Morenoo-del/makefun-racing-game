// Emberline GP — shots.js
// The deterministic screenshot states: `?shot=title`, `?shot=countdown`,
// `?shot=cover` and `?shot=finish` each set up the same race from a fixed
// seed, then draw one frame. The screenshots are real renders of the game's
// own update/draw path, with times that match what the game really runs:
// a lap takes about 28 seconds, a full 3-lap race about 86.

import { makeRng } from './random.js';
import { rankCars } from './physics.js';
import { GRID_SLOTS, GRID_SPACING_X, GRID_SPACING_Y } from './config.js';

// How far into the lap each shot places the field, as a fraction.
const SHOT_STATES = {
  // The title screen, cars on the grid behind the lights.
  title: { phase: 'title', frames: 0, progress: 0 },
  // The countdown lights, the field waiting on the grid.
  countdown: { phase: 'countdown', frames: 0, progress: 0 },
  // Mid-race action: lap 2, the player drifting through the hairpin in
  // the middle of the pack, skid marks and smoke on the asphalt.
  cover: { phase: 'racing', frames: 0, progress: 0.44, lap: 2, drift: true },
  // The flag: the player crosses the line first, standings on screen.
  finish: { phase: 'finished', frames: 0, progress: 0.995, lap: 3 },
};

// The race clock each shot shows, in seconds (lap ~28s, race ~86s).
const SHOT_TIMES = {
  cover: { raceTime: 41.3, bestLap: 27.9 },
  finish: { raceTime: 88.5, bestLap: 26.8 },
};

/** Read the shot name from the page URL, or null for normal play. */
export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

/** Read the seed from the page URL (default 1). */
export function seedFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed'));
  return Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 1;
}

/** Line the cars up on the grid, two columns behind the start line. */
function placeGrid(state, track) {
  state.cars.forEach((car, i) => {
    // The player starts at the back of the grid (P6).
    const slot = GRID_SLOTS[(GRID_SLOTS.length - 1 - i) % GRID_SLOTS.length];
    const back = 26 + slot.row * GRID_SPACING_Y;
    const lateral = (slot.col === 0 ? -1 : 1) * GRID_SPACING_X;
    car.placeOnGrid(back, lateral);
    car.lap = 1;
    car.progress = 0;
    car.totalProgress = -back;
    car.nextCheckpoint = 0;
    car.finished = false;
  });
}

/**
 * Set a race up for a screenshot: place the cars at the shot's progress
 * with a fixed seed, rank them, and leave the frame ready to draw.
 */
export function setupShot(state, shotName, seed) {
  const spec = SHOT_STATES[shotName];
  if (!spec) return false;
  const rng = makeRng(seed * 7919 + shotName.length * 131);
  const track = state.track;
  const baseProgress = spec.progress * track.length;

  state.phase = spec.phase;
  state.countdownElapsed = spec.phase === 'countdown' ? 2100 : 0;
  const times = SHOT_TIMES[shotName] ?? { raceTime: 0, bestLap: 0 };
  state.raceTime = times.raceTime;

  if (spec.phase === 'title' || spec.phase === 'countdown') {
    // On the grid, two columns, the player at the back (P6) like a real start.
    placeGrid(state, track);
    rankCars(state.cars);
    return true;
  }

  // The running shots: the field in a tight bunch around the shot's
  // progress point, each car on its own line through the corner. The
  // player sits third in the bunch — mid-pack, fighting forward.
  // Bunch order by distance (front first): two rivals, the player, three rivals.
  const bunchOrder = [1, 2, 0, 3, 4, 5];
  state.cars.forEach((car, i) => {
    const orderPos = bunchOrder.indexOf(i);
    const back = 48 + orderPos * 48 + rng() * 14;
    const lateral = (rng() - 0.5) * 56;
    const distance = baseProgress - back;
    const p = track.pointAt(distance);
    const heading = track.headingAt(distance);
    const nx = -Math.sin(heading), ny = Math.cos(heading);
    car.x = p[0] + nx * lateral;
    car.y = p[1] + ny * lateral;
    car.angle = heading + (rng() - 0.5) * 0.12;
    car.speed = spec.phase === 'racing' ? 380 + rng() * 90 : 0;
    car.trackIndex = track.indexAt(distance);
    car.progress = distance;
    car.totalProgress = distance + (spec.lap ? (spec.lap - 1) * track.length : 0);
    car.lap = spec.lap ?? 1;
    car.nextCheckpoint = spec.lap && spec.lap > 1 ? 3 : 0;
    car.finished = false;
    car.lapStartTime = 0;
    car.bestLapTime = times.bestLap + rng() * 1.6;
    car.lastLapTime = car.bestLapTime;
  });
  rankCars(state.cars);

  // The cover shot wants a visible drift: the player mid-slide with
  // skid marks already laid down behind it.
  if (spec.drift) {
    const player = state.player;
    player.steer = 0.9;
    player.drifting = true;
    player.skid = 1;
    for (let i = 0; i < 26; i++) {
      const behind = player.x - Math.cos(player.angle) * (i * 9);
      const behindY = player.y - Math.sin(player.angle) * (i * 9);
      state.skidMarks.add(behind, behindY, player.angle + 0.3, 14);
    }
    state.particles.puff(player.x - 20, player.y + 14, '#e8e4d8', 10, 0.9);
    state.particles.puff(player.x - 30, player.y - 10, '#e8e4d8', 8, 0.8);
  }

  // The finish shot wants the standings: the player first, the rest
  // spread behind, all laps done, times the game really runs.
  if (spec.phase === 'finished') {
    state.cars.forEach((car, i) => {
      car.finished = true;
      car.lap = 4;
      car.finishTime = 84.2 + i * 2.1 + rng() * 1.5;
      car.bestLapTime = 26.8 + i * 0.7 + rng() * 1.2;
      car.lastLapTime = car.bestLapTime;
    });
    state.standings = [...state.cars].sort((a, b) => a.finishTime - b.finishTime);
    state.standings.forEach((car, i) => { car.position = i + 1; });
  }

  return true;
}

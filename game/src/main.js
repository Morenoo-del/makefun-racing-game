// Emberline GP — main.js
// The race itself: the state machine (title → countdown → racing →
// finished), the frame loop, the grid, the rivals, the collisions, the
// sounds, and the self-test that drives the whole race headlessly so the
// build can prove the game works before anyone submits it.

import { CARS, TOTAL_LAPS, COUNTDOWN_MS, GRID_SLOTS, GRID_SPACING_X, GRID_SPACING_Y, TITLE_CAMERA, VIEW_W, VIEW_H } from './config.js';
import { Track } from './track.js';
import { Car, resolveCollision, rankCars } from './physics.js';
import { AiDriver } from './ai.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { Renderer, SkidMarks, Particles, drawHud, drawCountdown, drawTitle, drawFinish } from './render.js';
import { shotFromUrl, seedFromUrl, setupShot } from './shots.js';
import { makeRng, hashString } from './random.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');

export class Race {
  constructor() {
    this.track = new Track();
    this.input = new Input(canvas);
    this.sound = new SoundEngine();
    this.renderer = new Renderer(canvas, this.track);
    this.skidMarks = new SkidMarks();
    this.particles = new Particles();
    this.cars = [];
    this.drivers = new Map();
    this.player = null;
    this.phase = 'title';
    this.raceTime = 0;
    this.countdownElapsed = 0;
    this.standings = [];
    this.titleButton = null;
    this.finishButton = null;
    this.paused = false;
    this.wasBoosting = false;
    this.lastTimestamp = 0;
    this.framesRun = 0;
    this.selftest = new URLSearchParams(window.location.search).get('selftest') === '1';
    this.shotName = shotFromUrl();
    this.seed = seedFromUrl();
    this.buildField();
  }

  /** Build the six cars and their drivers from the roster. */
  buildField() {
    this.cars = CARS.map((def) => new Car(def, this.track));
    this.player = this.cars.find((c) => c.def.isPlayer);
    this.drivers.clear();
    for (const car of this.cars) {
      if (!car.def.isPlayer) {
        this.drivers.set(car, new AiDriver(car, this.track, hashString(car.def.id) + 17));
      }
    }
  }

  /** Line the field up on the grid behind the start line. */
  placeOnGrid() {
    this.cars.forEach((car, i) => {
      // The player starts at the back of the grid (P6): the first slot
      // belongs to the car at the front, and the field is ordered so the
      // player's car takes the last one.
      const slot = GRID_SLOTS[(GRID_SLOTS.length - 1 - i) % GRID_SLOTS.length];
      const back = 26 + slot.row * GRID_SPACING_Y;
      const lateral = (slot.col === 0 ? -1 : 1) * GRID_SPACING_X;
      car.placeOnGrid(back, lateral);
      car.lap = 1;
      car.progress = 0;
      car.totalProgress = -back;
      car.nextCheckpoint = 0;
      car.finished = false;
      car.finishTime = 0;
      car.lapStartTime = 0;
      car.lastLapTime = 0;
      car.bestLapTime = 0;
      car.nitro = 100;
      car.speed = 0;
      car.steer = 0;
    });
    rankCars(this.cars);
    this.renderer.snapCamera(this.player);
    this.standings = [];
  }

  startCountdown() {
    this.placeOnGrid();
    this.phase = 'countdown';
    this.raceTime = 0;
    this.countdownElapsed = 0;
    this.sound.resume();
    this.sound.countdown();
  }

  startRace() {
    this.phase = 'racing';
    this.raceTime = 0;
    for (const car of this.cars) car.lapStartTime = 0;
  }

  finishRace() {
    this.phase = 'finished';
    this.standings = rankCars(this.cars);
    this.sound.fanfare();
    this.announce(`Race over. You finished P${this.player.position}. Best lap ${this.player.bestLapTime.toFixed(1)} seconds. Press R to race again.`);
  }

  announce(text) {
    if (statusLine) statusLine.textContent = text;
  }

  /** One fixed simulation step, shared by play, shots and the self-test. */
  step(dt) {
    if (this.phase === 'countdown') {
      this.countdownElapsed += dt * 1000;
      if (this.countdownElapsed >= COUNTDOWN_MS) this.startRace();
      return;
    }
    if (this.phase !== 'racing') return;
    this.raceTime += dt;

    const ordered = rankCars(this.cars);
    const leader = ordered[0];
    const pack = ordered[ordered.length - 1];
    const playerDrive = this.input.driveState();
    // In the self-test the player is driven by the same AI as the rivals,
    // so the test proves the race can be completed, not just rendered.
    const playerInput = this.selftest
      ? this.autopilotDrive(this.player)
      : playerDrive;
    for (const car of this.cars) {
      const drive = car.def.isPlayer ? playerInput : this.drivers.get(car).drive(dt, this.raceTime, leader.totalProgress, pack.totalProgress);
      car.step(dt, drive, this.raceTime);
      if (car.drifting && Math.abs(car.speed) > 200) {
        const rearX = car.x - Math.cos(car.angle) * 14;
        const rearY = car.y - Math.sin(car.angle) * 14;
        this.skidMarks.add(rearX, rearY, car.angle, 12);
        if (Math.random() < 0.5) this.particles.puff(rearX, rearY, '#d8d4c8', 6, 0.7);
      }
      if (car.offTrack && Math.abs(car.speed) > 120 && Math.random() < 0.3) {
        this.particles.puff(car.x, car.y, '#c9a86a', 5, 0.6);
      }
    }
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const before = this.cars[i].speed + this.cars[j].speed;
        resolveCollision(this.cars[i], this.cars[j]);
        const after = this.cars[i].speed + this.cars[j].speed;
        if (Math.abs(before - after) > 40) this.sound.thud(0.4);
      }
    }
    rankCars(this.cars);
    this.skidMarks.update(dt);
    this.particles.update(dt);
    this.sound.setEngine(this.player.speed, this.player.def.topSpeed, playerInput.throttle, true);
    this.sound.setSkid(this.player.skid);
    // A rising whoosh the moment the player opens the nitro.
    if (this.player.boosting && !this.wasBoosting) this.sound.nitroWhoosh();
    this.wasBoosting = this.player.boosting;
    if (this.player.finished && this.cars.every((c) => c.finished)) {
      this.finishRace();
    } else if (this.player.finished && this.phase === 'racing') {
      // The player is done; the race ends when the field finishes or
      // 25 seconds pass, so the standings screen is never far away.
      if (this.raceTime - this.player.finishTime > 25) this.finishRace();
    }
  }

  /** An AI driver for the player, used only by the self-test. */
  autopilotDrive(car) {
    if (!this.autopilot) {
      this.autopilot = new AiDriver(car, this.track, hashString('autopilot') + 5);
    }
    const leader = rankCars(this.cars)[0];
    return this.autopilot.drive(1 / 60, this.raceTime, leader.totalProgress, car.totalProgress);
  }

  /** Draw the current frame: world first, then the interface. */
  draw() {
    this.renderer.drawWorld(this, this.skidMarks, this.particles);
    const ctx = this.renderer.ctx;
    if (this.phase === 'title') {
      this.titleButton = drawTitle(ctx, this, this.input);
    } else if (this.phase === 'countdown') {
      drawHud(ctx, this, this.track, this.input);
      drawCountdown(ctx, this);
    } else if (this.phase === 'racing') {
      drawHud(ctx, this, this.track, this.input);
    } else if (this.phase === 'finished') {
      drawHud(ctx, this, this.track, this.input);
      this.finishButton = drawFinish(ctx, this, this.input);
    }
    if (this.paused) {
      ctx.save();
      ctx.fillStyle = 'rgba(8,10,14,0.6)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
      ctx.font = '20px sans-serif';
      ctx.fillText('Press P to resume', canvas.width / 2, canvas.height / 2 + 40);
      ctx.restore();
    }
  }

  /** Menu keys and buttons, checked once per frame. */
  handleMenus() {
    if (this.input.wasPressed('m')) {
      const muted = this.sound.toggleMute();
      this.announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (this.phase === 'title') {
      if (this.input.wasPressed('enter') || (this.titleButton && this.input.clickedInside(this.titleButton.x, this.titleButton.y, this.titleButton.w, this.titleButton.h))) {
        this.startCountdown();
      }
    } else if (this.phase === 'finished') {
      if (this.input.wasPressed('r') || (this.finishButton && this.input.clickedInside(this.finishButton.x, this.finishButton.y, this.finishButton.w, this.finishButton.h))) {
        this.phase = 'title';
        this.buildField();
        this.placeOnGrid();
      }
    } else {
      if (this.input.wasPressed('p')) this.paused = !this.paused;
      if (this.input.wasPressed('r')) this.startCountdown();
    }
  }

  /** The animation frame: advance the sim, draw, clear one-frame input. */
  frame(timestamp) {
    const dt = Math.min(0.05, Math.max(0.0001, (timestamp - this.lastTimestamp) / 1000 || 0.016));
    this.lastTimestamp = timestamp;
    if (!this.paused) {
      this.step(dt);
      this.renderer.updateCamera(this.player, dt);
    }
    this.handleMenus();
    this.draw();
    this.input.endFrame();
    this.framesRun++;
    if (!this.selftest) requestAnimationFrame((t) => this.frame(t));
  }

  /**
   * The self-test: run the race headlessly with the autopilot, then write
   * the verdict into the document title and a #selftest node so a headless
   * browser can read it. No real time passes; the sim steps synchronously.
   */
  runSelftest() {
    const errors = [];
    window.addEventListener('error', (e) => errors.push(String(e.message || e.error)));
    try {
      this.startCountdown();
      const dt = 1 / 60;
      let frames = 0;
      const maxFrames = 60 * 260;
      while (frames < maxFrames && this.phase !== 'finished') {
        this.step(dt);
        frames++;
        // The camera is irrelevant headlessly, but the draw path must run
        // without throwing, so draw every 30th frame.
        if (frames % 30 === 0) this.draw();
      }
      this.draw();
      const result = {
        ok: this.phase === 'finished' && this.player.lap > TOTAL_LAPS && errors.length === 0,
        phase: this.phase,
        frames,
        playerLap: this.player.lap,
        playerPosition: this.player.position,
        playerFinished: this.player.finished,
        playerBestLap: this.player.bestLapTime,
        raceTime: this.raceTime,
        carsFinished: this.cars.filter((c) => c.finished).length,
        errors,
      };
      document.title = `SELFTEST ${result.ok ? 'PASS' : 'FAIL'} ${JSON.stringify(result)}`;
      const node = document.createElement('pre');
      node.id = 'selftest';
      node.textContent = JSON.stringify(result, null, 2);
      document.body.appendChild(node);
      window.__selftest = result;
    } catch (err) {
      document.title = `SELFTEST FAIL ${err.message}`;
      window.__selftest = { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }
}

const race = new Race();

if (race.selftest) {
  // Headless run: no animation frames, just the test.
  race.runSelftest();
} else if (race.shotName) {
  // Screenshot mode: set the shot up, draw one frame, and stop.
  const ok = setupShot(race, race.shotName, race.seed);
  if (ok) {
    if (race.shotName === 'title') {
      // Frame the start straight and the grid for the title screen.
      race.renderer.camera.x = TITLE_CAMERA.x - VIEW_W / 2;
      race.renderer.camera.y = TITLE_CAMERA.y - VIEW_H / 2;
    } else {
      race.renderer.snapCamera(race.player);
    }
    race.draw();
    document.title = `SHOT ${race.shotName}`;
  } else {
    race.placeOnGrid();
    race.draw();
  }
} else {
  race.placeOnGrid();
  requestAnimationFrame((t) => {
    race.lastTimestamp = t;
    race.frame(t);
  });
}

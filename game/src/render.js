// Emberline GP — render.js
// Everything the player sees: the world (grass, ribbon, kerbs, start line,
// scenery), the cars with their own silhouettes, skid marks and smoke,
// and the interface that stays off the road — HUD, minimap, countdown
// lights, title and finish screens. All drawing is plain canvas 2D.

import { VIEW_W, VIEW_H, TRACK_WIDTH, KERB_WIDTH, WORLD, TOTAL_LAPS } from './config.js';
import { CAR_HALF_LENGTH, CAR_HALF_WIDTH } from './physics.js';

// One skid mark: a short dark segment the tyres leave behind.
export class SkidMarks {
  constructor() {
    this.marks = [];
  }

  add(x, y, angle, length) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    this.marks.push({ x1: x - dx * length / 2, y1: y - dy * length / 2, x2: x + dx * length / 2, y2: y + dy * length / 2, life: 1 });
    if (this.marks.length > 900) this.marks.splice(0, this.marks.length - 900);
  }

  update(dt) {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      this.marks[i].life -= dt * 0.08;
      if (this.marks[i].life <= 0) this.marks.splice(i, 1);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const m of this.marks) {
      ctx.globalAlpha = 0.35 * m.life;
      ctx.strokeStyle = '#14161a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Smoke puffs from drifting tyres and dust from the grass.
export class Particles {
  constructor() {
    this.items = [];
  }

  puff(x, y, color, size, life) {
    this.items.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, color, size, life, maxLife: life });
    if (this.items.length > 400) this.items.splice(0, this.items.length - 400);
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += dt * 22;
      p.life -= dt;
      if (p.life <= 0) this.items.splice(i, 1);
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      ctx.globalAlpha = Math.max(0, (p.life / p.maxLife) * 0.45);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.camera = { x: 0, y: 0 };
    this.background = this.buildBackground();
    this.mapScale = 0;
    this.mapOffset = { x: 0, y: 0 };
  }

  // The static world — grass stripes, trees, tyre stacks, grandstand —
  // painted once onto an offscreen canvas the size of the circuit.
  buildBackground() {
    const b = this.track.bounds;
    const pad = 260;
    const w = Math.ceil(b.maxX - b.minX + pad * 2);
    const h = Math.ceil(b.maxY - b.minY + pad * 2);
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const g = off.getContext('2d');
    const ox = b.minX - pad, oy = b.minY - pad;
    // Mowed grass: alternating diagonal bands.
    g.fillStyle = WORLD.grassA;
    g.fillRect(0, 0, w, h);
    g.fillStyle = WORLD.grassB;
    const band = 170;
    for (let x = -h; x < w + h; x += band * 2) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + band, 0);
      g.lineTo(x + band - h, h);
      g.lineTo(x - h, h);
      g.closePath();
      g.fill();
    }
    // Sandy runoff patches outside the hairpin and the last corner.
    g.fillStyle = WORLD.sand;
    this.sandPatch(g, ox, oy, 3300, 1300, 210);
    this.sandPatch(g, ox, oy, 1000, 1050, 170);
    // Scattered trees: a dark canopy circle with a lighter rim.
    const treeSpots = [
      [700, 1300], [900, 1900], [1500, 1500], [2100, 1600], [2600, 900],
      [3100, 1600], [3400, 1100], [1200, 900], [1800, 1900], [600, 1050],
      [2400, 1950], [2900, 950], [1600, 1250], [360, 1500], [2050, 850],
    ];
    for (const [tx, ty] of treeSpots) this.tree(g, tx - ox, ty - oy);
    // Tyre stacks guarding the hairpin and the chicane.
    for (const [tx, ty] of [[3260, 1180], [3300, 1500], [2450, 1300], [1050, 1250]]) {
      this.tyreStack(g, tx - ox, ty - oy);
    }
    // Grandstand blocks beside the start straight.
    g.fillStyle = '#5b6470';
    g.fillRect(1200 - ox, 2260 - oy, 420, 46);
    g.fillStyle = '#7c8794';
    g.fillRect(1200 - ox, 2260 - oy, 420, 12);
    g.fillStyle = '#e8e4d8';
    g.font = 'bold 26px sans-serif';
    g.fillText('EMBERLINE', 1300 - ox, 2292 - oy);
    this.origin = { x: ox, y: oy };
    return off;
  }

  sandPatch(g, ox, oy, cx, cy, r) {
    g.beginPath();
    g.ellipse(cx - ox, cy - oy, r, r * 0.62, 0.4, 0, Math.PI * 2);
    g.fill();
  }

  tree(g, x, y) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath();
    g.ellipse(x + 6, y + 8, 26, 18, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2c5a24';
    g.beginPath();
    g.arc(x, y, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3f7d31';
    g.beginPath();
    g.arc(x - 5, y - 6, 15, 0, Math.PI * 2);
    g.fill();
  }

  tyreStack(g, x, y) {
    for (const [dx, dy] of [[0, 0], [26, 4], [12, 22]]) {
      g.fillStyle = '#1c1e22';
      g.beginPath();
      g.arc(x + dx, y + dy, 13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#3a3d44';
      g.beginPath();
      g.arc(x + dx, y + dy, 6, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** Centre the camera on the player, smoothly, clamped to the world. */
  updateCamera(player, dt) {
    const targetX = player.x - VIEW_W / 2;
    const targetY = player.y - VIEW_H / 2;
    const k = 1 - Math.pow(0.001, dt);
    this.camera.x += (targetX - this.camera.x) * k;
    this.camera.y += (targetY - this.camera.y) * k;
  }

  snapCamera(player) {
    this.camera.x = player.x - VIEW_W / 2;
    this.camera.y = player.y - VIEW_H / 2;
  }

  /** Draw the ribbon, kerbs and start line for the current view. */
  drawTrack(ctx) {
    const line = this.track.centerline;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Asphalt ribbon.
    ctx.beginPath();
    ctx.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) ctx.lineTo(line[i][0], line[i][1]);
    ctx.closePath();
    ctx.strokeStyle = WORLD.asphalt;
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();
    // Centre dashes, so speed reads even on the straights.
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines.
    ctx.strokeStyle = WORLD.asphaltEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Kerbs: red and white blocks along both edges.
    this.drawKerbs(ctx);
    // Start line: a checkered band across the ribbon.
    this.drawStartLine(ctx);
    ctx.restore();
  }

  drawKerbs(ctx) {
    const line = this.track.centerline;
    const heads = this.track.headings;
    const step = 4;
    const blockLen = TRACK_WIDTH * 0.32;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < line.length; i += step) {
        const p = line[i];
        const h = heads[i];
        const nx = -Math.sin(h) * side, ny = Math.cos(h) * side;
        const along = Math.floor(this.track.distances[i] / blockLen) % 2 === 0;
        ctx.strokeStyle = along ? WORLD.kerbRed : WORLD.kerbWhite;
        ctx.lineWidth = KERB_WIDTH;
        ctx.beginPath();
        const a = line[i];
        const b = line[(i + step) % line.length];
        ctx.moveTo(a[0] + nx * (TRACK_WIDTH / 2 - KERB_WIDTH / 2), a[1] + ny * (TRACK_WIDTH / 2 - KERB_WIDTH / 2));
        ctx.lineTo(b[0] + nx * (TRACK_WIDTH / 2 - KERB_WIDTH / 2), b[1] + ny * (TRACK_WIDTH / 2 - KERB_WIDTH / 2));
        ctx.stroke();
      }
    }
  }

  drawStartLine(ctx) {
    const p = this.track.centerline[0];
    const h = this.track.headings[0];
    const nx = -Math.sin(h), ny = Math.cos(h);
    const fx = Math.cos(h), fy = Math.sin(h);
    const rows = 2, cols = 8;
    const cellW = TRACK_WIDTH / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const white = (r + c) % 2 === 0;
        ctx.fillStyle = white ? WORLD.startWhite : WORLD.startBlack;
        const cx = p[0] + nx * (-TRACK_WIDTH / 2 + c * cellW) + fx * (r * 7 - 7);
        const cy = p[1] + ny * (-TRACK_WIDTH / 2 + c * cellW) + fy * (r * 7 - 7);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(h);
        ctx.fillRect(0, 0, 7, cellW + 0.5);
        ctx.restore();
      }
    }
  }

  /** One car, drawn in its own silhouette with number and wing. */
  drawCar(ctx, car) {
    const def = car.def;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow on the asphalt.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR_HALF_LENGTH + 2, CAR_HALF_WIDTH + 3, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels: four dark blocks, the fronts turned with the steering.
    ctx.fillStyle = '#101216';
    const wheelY = CAR_HALF_WIDTH + 1;
    for (const [wx, wy, steer] of [
      [11, -wheelY, car.steer * 0.35], [11, wheelY, car.steer * 0.35],
      [-11, -wheelY, 0], [-11, wheelY, 0],
    ]) {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(steer);
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.restore();
    }
    // Body, by silhouette.
    ctx.fillStyle = def.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (def.body === 'wedge') {
      ctx.moveTo(CAR_HALF_LENGTH + 3, 0);
      ctx.lineTo(6, -CAR_HALF_WIDTH);
      ctx.lineTo(-CAR_HALF_LENGTH + 2, -CAR_HALF_WIDTH + 1);
      ctx.lineTo(-CAR_HALF_LENGTH - 2, -CAR_HALF_WIDTH + 3);
      ctx.lineTo(-CAR_HALF_LENGTH - 2, CAR_HALF_WIDTH - 3);
      ctx.lineTo(-CAR_HALF_LENGTH + 2, CAR_HALF_WIDTH - 1);
      ctx.lineTo(6, CAR_HALF_WIDTH);
    } else if (def.body === 'longnose') {
      ctx.moveTo(CAR_HALF_LENGTH + 5, -2);
      ctx.lineTo(CAR_HALF_LENGTH + 5, 2);
      ctx.lineTo(2, CAR_HALF_WIDTH);
      ctx.lineTo(-CAR_HALF_LENGTH, CAR_HALF_WIDTH - 1);
      ctx.lineTo(-CAR_HALF_LENGTH, -CAR_HALF_WIDTH + 1);
      ctx.lineTo(2, -CAR_HALF_WIDTH);
    } else if (def.body === 'compact') {
      ctx.moveTo(CAR_HALF_LENGTH, -3);
      ctx.lineTo(CAR_HALF_LENGTH - 4, -CAR_HALF_WIDTH);
      ctx.lineTo(-CAR_HALF_LENGTH + 4, -CAR_HALF_WIDTH);
      ctx.lineTo(-CAR_HALF_LENGTH, -4);
      ctx.lineTo(-CAR_HALF_LENGTH, 4);
      ctx.lineTo(-CAR_HALF_LENGTH + 4, CAR_HALF_WIDTH);
      ctx.lineTo(CAR_HALF_LENGTH - 4, CAR_HALF_WIDTH);
      ctx.lineTo(CAR_HALF_LENGTH, 3);
    } else { // wide: side pods and a flat nose
      ctx.moveTo(CAR_HALF_LENGTH + 1, -CAR_HALF_WIDTH - 2);
      ctx.lineTo(CAR_HALF_LENGTH + 1, CAR_HALF_WIDTH + 2);
      ctx.lineTo(-CAR_HALF_LENGTH + 3, CAR_HALF_WIDTH + 2);
      ctx.lineTo(-CAR_HALF_LENGTH - 1, CAR_HALF_WIDTH - 2);
      ctx.lineTo(-CAR_HALF_LENGTH - 1, -CAR_HALF_WIDTH + 2);
      ctx.lineTo(-CAR_HALF_LENGTH + 3, -CAR_HALF_WIDTH - 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Accent nose stripe and cockpit.
    ctx.fillStyle = def.accent;
    ctx.fillRect(CAR_HALF_LENGTH - 4, -3, 6, 6);
    ctx.fillStyle = '#10151d';
    ctx.beginPath();
    ctx.ellipse(-1, 0, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = def.color;
    ctx.fillRect(-CAR_HALF_LENGTH - 4, -CAR_HALF_WIDTH - 1, 4, CAR_HALF_WIDTH * 2 + 2);
    ctx.fillStyle = def.accent;
    ctx.fillRect(-CAR_HALF_LENGTH - 4, -CAR_HALF_WIDTH - 1, 1.5, CAR_HALF_WIDTH * 2 + 2);
    // Nitro flame while boosting.
    if (car.boosting) {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.moveTo(-CAR_HALF_LENGTH - 4, -4);
      ctx.lineTo(-CAR_HALF_LENGTH - 16 - Math.random() * 8, 0);
      ctx.lineTo(-CAR_HALF_LENGTH - 4, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Position tag above the car, readable at a glance.
    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = `P${car.position}`;
    const w = ctx.measureText(label).width + 10;
    ctx.fillRect(car.x - w / 2, car.y - 34, w, 17);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, car.x, car.y - 21);
    ctx.restore();
  }

  /** The whole world frame: background, track, marks, cars, particles. */
  drawWorld(state, skidMarks, particles) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));
    // Grass under everything the camera can see: the painted background
    // canvas only covers the circuit itself, so beyond its edge the view
    // would otherwise fall through to the page background.
    ctx.fillStyle = WORLD.grassA;
    ctx.fillRect(this.camera.x - 8, this.camera.y - 8, VIEW_W + 16, VIEW_H + 16);
    ctx.drawImage(this.background, this.origin.x, this.origin.y);
    this.drawTrack(ctx);
    skidMarks.draw(ctx);
    for (const car of state.cars) this.drawCar(ctx, car);
    particles.draw(ctx);
    ctx.restore();
    // Speed streaks at the frame edges when the player is flat out.
    const speedRatio = Math.abs(state.player.speed) / state.player.def.topSpeed;
    if (speedRatio > 0.75 && state.phase === 'racing') {
      ctx.save();
      ctx.globalAlpha = (speedRatio - 0.75) * 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const y = (i * 73 + (performance.now() / 3) % 73) % VIEW_H;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(46, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW_W, (y + 200) % VIEW_H);
        ctx.lineTo(VIEW_W - 46, (y + 200) % VIEW_H);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ---- Interface: HUD, countdown, title and finish screens (screen space) ----

import { GAME_NAME, TRACK_NAME, NITRO_MAX } from './config.js';

/** Format seconds as M:SS.mmm for lap times; zero is the start, not a blank. */
export function formatTime(seconds) {
  if (seconds === 0) return '0:00.000';
  if (!seconds || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** A dark rounded panel with a soft edge, for HUD blocks. */
export function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The minimap: the whole loop shrunk into a corner, cars as dots. */
export function drawMinimap(ctx, track, cars, x, y, size) {
  const b = track.bounds;
  const scale = Math.min(size / (b.maxX - b.minX), size / (b.maxY - b.minY));
  const ox = x + (size - (b.maxX - b.minX) * scale) / 2;
  const oy = y + (size - (b.maxY - b.minY) * scale) / 2;
  panel(ctx, x - 8, y - 8, size + 16, size + 16);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox + (track.centerline[0][0] - b.minX) * scale, oy + (track.centerline[0][1] - b.minY) * scale);
  for (const p of track.centerline) ctx.lineTo(ox + (p[0] - b.minX) * scale, oy + (p[1] - b.minY) * scale);
  ctx.closePath();
  ctx.strokeStyle = '#f2ede2';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.def.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ox + (car.x - b.minX) * scale, oy + (car.y - b.minY) * scale, car.def.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** The racing HUD: lap, position, speed, nitro, times, minimap. */
export function drawHud(ctx, state, track, input) {
  const player = state.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Top-left: lap, position, race time.
  panel(ctx, 16, 14, 250, 92);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  const lapText = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  ctx.fillText(lapText, 30, 50);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`P${player.position} / ${state.cars.length}`, 30, 80);
  ctx.fillStyle = '#c9d1d9';
  ctx.font = '16px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(state.raceTime), 252, 50);
  ctx.textAlign = 'left';

  // Top-right: speed and nitro.
  panel(ctx, VIEW_W - 226, 14, 210, 92);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(player.kmh()), VIEW_W - 96, 62);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#c9d1d9';
  ctx.fillText('km/h', VIEW_W - 34, 62);
  // Nitro bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW_W - 210, 76, 178, 10);
  ctx.fillStyle = player.boosting ? '#ff9d2e' : '#37c8f5';
  ctx.fillRect(VIEW_W - 210, 76, 178 * (player.nitro / NITRO_MAX), 10);
  ctx.fillStyle = '#c9d1d9';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NITRO  [SHIFT]', VIEW_W - 210, 100);
  ctx.textAlign = 'left';

  // Bottom-left: last and best lap (dashes until the first lap is done).
  panel(ctx, 16, VIEW_H - 66, 250, 52);
  ctx.fillStyle = '#c9d1d9';
  ctx.font = '15px sans-serif';
  const lastText = player.lastLapTime ? formatTime(player.lastLapTime) : '--:--.---';
  const bestText = player.bestLapTime ? formatTime(player.bestLapTime) : '--:--.---';
  ctx.fillText(`LAST  ${lastText}`, 30, VIEW_H - 44);
  ctx.fillText(`BEST  ${bestText}`, 30, VIEW_H - 22);

  // Bottom-right: minimap.
  drawMinimap(ctx, track, state.cars, VIEW_W - 176, VIEW_H - 176, 150);

  // Warnings, centre-top below the lights.
  if (player.wrongWay && state.phase === 'racing') {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRONG WAY!', VIEW_W / 2, 150);
  } else if (player.lap === TOTAL_LAPS && !player.finished && state.phase === 'racing') {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINAL LAP', VIEW_W / 2, 150);
  }
  ctx.restore();
}

/** The countdown lights above the grid, then a green GO. */
export function drawCountdown(ctx, state) {
  const elapsed = state.countdownElapsed;
  const lightsOn = Math.min(3, Math.floor(elapsed / 1000) + 1);
  const go = elapsed >= 3000;
  ctx.save();
  ctx.textAlign = 'center';
  // Light gantry.
  panel(ctx, VIEW_W / 2 - 150, 176, 300, 74);
  for (let i = 0; i < 3; i++) {
    const x = VIEW_W / 2 - 90 + i * 90;
    ctx.beginPath();
    ctx.arc(x, 213, 26, 0, Math.PI * 2);
    ctx.fillStyle = go ? '#2fbf4a' : (i < lightsOn ? '#ff2e1f' : '#3a1512');
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (i < lightsOn || go) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(x - 7, 204, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (go) {
    ctx.fillStyle = '#2fbf4a';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('GO!', VIEW_W / 2, 320);
  }
  ctx.restore();
}

/** Title screen: the game's name, the track, the field, the controls. */
export function drawTitle(ctx, state, input) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 78px sans-serif';
  ctx.fillText(GAME_NAME, VIEW_W / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${TRACK_NAME}  ·  ${TOTAL_LAPS} LAPS  ·  6 CARS`, VIEW_W / 2, 196);
  ctx.fillStyle = '#c9d1d9';
  ctx.font = '19px sans-serif';
  ctx.fillText('Out-brake the field through the hairpin. Drift to earn nitro. First across the line wins.', VIEW_W / 2, 232);
  // The field, as coloured chips.
  const chips = state.cars;
  const chipW = 150;
  const totalW = chips.length * chipW;
  chips.forEach((car, i) => {
    const x = VIEW_W / 2 - totalW / 2 + i * chipW;
    const y = 268;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(x + 8, y, chipW - 16, 64, 10);
    ctx.fill();
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.roundRect(x + 22, y + 14, 34, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(car.def.name, x + 64, y + 30);
    ctx.fillStyle = '#c9d1d9';
    ctx.font = '13px sans-serif';
    ctx.fillText(car.def.driver, x + 64, y + 50);
  });
  ctx.textAlign = 'center';
  // Controls.
  ctx.fillStyle = '#c9d1d9';
  ctx.font = '18px sans-serif';
  ctx.fillText('DRIVE  ·  Arrows / WASD   —   NITRO  ·  Shift / Space   —   BRAKE  ·  Down / S', VIEW_W / 2, 380);
  ctx.fillText('PAUSE  ·  P      MUTE  ·  M      RESTART  ·  R', VIEW_W / 2, 408);
  // Start button.
  const bx = VIEW_W / 2 - 150, by = 452, bw = 300, bh = 64;
  const hover = input.hoveringInside(bx, by, bw, bh);
  ctx.fillStyle = hover ? '#ffcf3d' : '#ffd23e';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, by + 41);
  ctx.fillStyle = '#8b949e';
  ctx.font = '15px sans-serif';
  ctx.fillText('or press Enter — click the button or press Enter to race', VIEW_W / 2, 556);
  ctx.fillText('A complete race: 3 laps against 5 rivals, best lap timed, standings at the flag.', VIEW_W / 2, 582);
  ctx.restore();
  return { x: bx, y: by, w: bw, h: bh };
}

/** Finish screen: the standings, the player's best lap, restart. */
export function drawFinish(ctx, state, input) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const ordered = state.standings;
  const player = state.player;
  ctx.textAlign = 'center';
  ctx.fillStyle = player.position === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 54px sans-serif';
  const headline = player.position === 1 ? 'YOU WIN!' : `P${player.position} — RACE OVER`;
  ctx.fillText(headline, VIEW_W / 2, 108);
  ctx.fillStyle = '#c9d1d9';
  ctx.font = '20px sans-serif';
  ctx.fillText(`${TRACK_NAME}  ·  your best lap ${formatTime(player.bestLapTime)}`, VIEW_W / 2, 144);
  // Standings table.
  const tableX = VIEW_W / 2 - 260, tableY = 176, rowH = 44;
  panel(ctx, tableX, tableY, 520, rowH * ordered.length + 16);
  ordered.forEach((car, i) => {
    const y = tableY + 16 + i * rowH;
    const isPlayer = car.def.isPlayer;
    ctx.textAlign = 'left';
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`P${i + 1}`, tableX + 22, y + 28);
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.roundRect(tableX + 72, y + 8, 30, 18, 4);
    ctx.fill();
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#e6edf3';
    ctx.fillText(car.def.name, tableX + 116, y + 28);
    ctx.fillStyle = '#c9d1d9';
    ctx.font = '16px sans-serif';
    ctx.fillText(car.def.driver, tableX + 210, y + 28);
    ctx.textAlign = 'right';
    const timeText = car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}`;
    ctx.fillText(timeText, tableX + 498, y + 28);
    ctx.textAlign = 'left';
  });
  // Restart button.
  const bx = VIEW_W / 2 - 150, by = tableY + rowH * ordered.length + 40, bw = 300, bh = 60;
  const hover = input.hoveringInside(bx, by, bw, bh);
  ctx.fillStyle = hover ? '#ffcf3d' : '#ffd23e';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#14161a';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN', VIEW_W / 2, by + 39);
  ctx.fillStyle = '#8b949e';
  ctx.font = '15px sans-serif';
  ctx.fillText('or press R', VIEW_W / 2, by + 88);
  ctx.restore();
  return { x: bx, y: by, w: bw, h: bh };
}

// Emberline GP — config.js
// Every tunable number of the game lives here: the canvas, the race rules,
// the original circuit ("Sunset Coil"), and the six cars of the field.
// Nothing in this file is copied from any other game.

export const GAME_NAME = 'Emberline GP';
export const TRACK_NAME = 'Sunset Coil Circuit';
export const TOTAL_LAPS = 3;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// World: the circuit is drawn in world coordinates and the camera follows
// the player. The track ribbon is TRACK_WIDTH wide, kerbs on both edges.
export const TRACK_WIDTH = 96;
export const KERB_WIDTH = 10;

// Physics tuning (world units are roughly pixels, speeds in px per second).
export const PLAYER_TOP_SPEED = 560;
export const PLAYER_ACCEL = 420;
export const PLAYER_BRAKE = 760;
export const PLAYER_REVERSE = 220;
export const PLAYER_GRIP = 3.4;
export const OFFTRACK_DRAG = 0.62;
export const DRIFT_GRIP_LOSS = 0.55;

// Nitro: earned by drifting, spent with Shift / Space.
export const NITRO_MAX = 100;
export const NITRO_DRAIN = 55;
export const NITRO_GAIN_DRIFT = 26;
export const NITRO_BOOST = 190;

// Race clock: the countdown lights, then green.
export const COUNTDOWN_MS = 3000;

// The circuit, as control points the track builder smooths into a loop.
// A long start straight, a tight hairpin, a flowing S, then a technical
// infield that rewards braking early. Coordinates are world pixels.
export const TRACK_POINTS = [
  [520, 2080],
  [1300, 2080],
  [2150, 2080],
  [2950, 2040],
  [3330, 1820],
  [3360, 1420],
  [3120, 1140],
  [2720, 1180],
  [2480, 1460],
  [2220, 1240],
  [1880, 1020],
  [1460, 980],
  [1080, 1120],
  [880, 1480],
  [700, 1760],
  [460, 1920],
];

// The field: six cars, each with its own silhouette, colour and temper.
// The player drives COMET; the five rivals are driven by the AI.
export const CARS = [
  {
    id: 'comet', name: 'COMET', driver: 'You', color: '#e8352c', accent: '#ffd23e',
    topSpeed: 560, accel: 420, grip: 3.4, skill: 1.0, body: 'wedge', isPlayer: true,
  },
  {
    id: 'vex', name: 'VEX', driver: 'Vex Marlowe', color: '#8b5cf6', accent: '#e9d5ff',
    topSpeed: 585, accel: 400, grip: 3.0, skill: 0.92, body: 'longnose', isPlayer: false,
  },
  {
    id: 'mira', name: 'MIRA', driver: 'Mira Solen', color: '#14b8a6', accent: '#ccfbf1',
    topSpeed: 545, accel: 430, grip: 3.7, skill: 0.97, body: 'compact', isPlayer: false,
  },
  {
    id: 'juno', name: 'JUNO', driver: 'Juno Park', color: '#f59e0b', accent: '#fef3c7',
    topSpeed: 570, accel: 445, grip: 3.2, skill: 0.9, body: 'wide', isPlayer: false,
  },
  {
    id: 'pike', name: 'PIKE', driver: 'Pike Anders', color: '#84cc16', accent: '#ecfccb',
    topSpeed: 540, accel: 470, grip: 3.5, skill: 0.95, body: 'wedge', isPlayer: false,
  },
  {
    id: 'sable', name: 'SABLE', driver: 'Sable Quinn', color: '#64748b', accent: '#e2e8f0',
    topSpeed: 552, accel: 415, grip: 3.6, skill: 0.93, body: 'longnose', isPlayer: false,
  },
];

// Start grid: two columns, player at the back of the grid (P6) so the
// opening lap is a fight through the field.
export const GRID_SLOTS = [
  { row: 0, col: 0 }, { row: 0, col: 1 },
  { row: 1, col: 0 }, { row: 1, col: 1 },
  { row: 2, col: 0 }, { row: 2, col: 1 },
];
export const GRID_SPACING_X = 40;
export const GRID_SPACING_Y = 56;

// The title screen frames the start straight and the grid: the camera
// point the title screenshot centres on (world coordinates).
export const TITLE_CAMERA = { x: 1000, y: 1950 };

// Lap timing: checkpoints at these fractions of the lap keep a car from
// cutting the circuit and counting a lap it never drove.
export const CHECKPOINTS = [0.25, 0.5, 0.75];

// Colours of the world itself.
export const WORLD = {
  grassA: '#3d7a34',
  grassB: '#356e2d',
  grassC: '#2f6128',
  sand: '#c9a86a',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2ede2',
  startWhite: '#f8f6ef',
  startBlack: '#17181c',
  line: '#ffd23e',
};

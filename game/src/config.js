// VOIDLIGHT — Survey the Shattered Belt.
// config.js: every tuning number, place name and colour in one place, so the
// balance of a run can be read (and changed) without touching the rules.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 5200, height: 3800 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  thrust: 340, // acceleration, px/s^2
  boostThrust: 560,
  drag: 0.55, // velocity retained per second of coasting
  turn: 5.2, // radians per second when steering with A/D
  maxSpeed: 420,
  fuelDrain: 1.15, // fuel per second of thrust
  boostDrain: 3.4, // extra fuel per second while boosting
  idleDrain: 0.05,
  fireCooldown: 0.22,
  bulletSpeed: 640,
  bulletDamage: 1,
  scanRange: 150, // must be this close to a site to scan it
  dockRange: 120, // must be this close to Hearthgate to dock
};

export const RUN = {
  fuelMax: 100,
  hullMax: 100,
  timeLimit: 600, // seconds; the belt's ion storm arrives and ends the run
  sitesToWin: 6,
  scoreSurvey: 500,
  scoreShard: 100,
  scoreDrone: 150,
  scoreRock: 25,
  scoreWinBonus: 1000,
  winTimeBonusPerSecond: 5, // unspent seconds pay out on a win
};

// The six places worth reaching. Each hides one discovery that changes the
// next move: a cache, a shortcut, a warning, or a stash of shards.
export const SITES = [
  { id: 'thalassa', name: 'Thalassa', kind: 'ocean world', colour: '#3fa7d6', radius: 46, discovery: 'Tidal charts: a fuel cache is marked on the far side of the belt.' },
  { id: 'cinder', name: 'Cinder', kind: 'volcanic world', colour: '#e2603a', radius: 40, discovery: 'Magma vents: hull plating can be patched here — +25 hull.' },
  { id: 'pale', name: 'Pale Choir', kind: 'ice moon', colour: '#bcd8e8', radius: 34, discovery: 'Frozen hymn: the choir’s signal points at a shard drift nearby.' },
  { id: 'verdant', name: 'Verdant', kind: 'garden world', colour: '#58b368', radius: 48, discovery: 'Spore bloom: survey drones refuel here — +30 fuel.' },
  { id: 'hollow', name: 'Hollow Star', kind: 'derelict station', colour: '#d8b25a', radius: 38, discovery: 'Derelict log: pirates nest near the belt’s heart. Approach armed.' },
  { id: 'umbra', name: 'Umbra', kind: 'shadow world', colour: '#8a6fd6', radius: 44, discovery: 'Umbral vault: the last relic shard sleeps in its shadow.' },
];

export const STATION = { name: 'Hearthgate', colour: '#ffd166', radius: 52 };

export const DRONE = {
  radius: 13,
  speed: 165,
  chaseRange: 620,
  fireRange: 420,
  fireCooldown: 1.6,
  bulletSpeed: 380,
  hull: 2,
  count: 7,
};

export const ROCK = {
  count: 46,
  minRadius: 12,
  maxRadius: 34,
  maxSpeed: 26,
  damage: 12,
};

export const SHARD = { count: 14, radius: 9, magnetRange: 130 };
export const CACHE = { count: 4, radius: 16, fuel: 45 };

export const SCAN_SECONDS = 2.5; // hold inside scan range this long to survey a site
export const DRONE_SPAWN_SECONDS = 75; // a fresh pirate drifts in this often
export const MAX_DRONES = 9;

export const COLOURS = {
  space0: '#05070f',
  space1: '#0a1024',
  nebulaA: 'rgba(90, 60, 160, 0.20)',
  nebulaB: 'rgba(30, 120, 140, 0.16)',
  nebulaC: 'rgba(180, 70, 90, 0.12)',
  hudPanel: 'rgba(6, 12, 26, 0.78)',
  hudBorder: 'rgba(140, 190, 255, 0.35)',
  text: '#dfe9ff',
  dim: '#8fa3c8',
  gold: '#ffd166',
  danger: '#ff5d5d',
  good: '#7be495',
  fuel: '#ffb347',
  hull: '#6ee7ff',
};

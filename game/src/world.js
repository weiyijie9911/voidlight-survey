// world.js: the rules of a run. Pure logic — no canvas, no DOM — so Node can
// play whole games headlessly and the browser only draws what this builds.
//
// A run: survey all six sites of the Shattered Belt, then dock at Hearthgate.
// Fuel is the clock you can spend; hull is the clock you cannot. Pirates hunt
// the belt's heart, rocks drift everywhere, and every survey changes the map.

import { CACHE, DRONE, ROCK, RUN, SCAN_SECONDS, SHARD, SHIP, SITES, STATION, WORLD, DRONE_SPAWN_SECONDS, MAX_DRONES } from './config.js';
import { int, mulberry32, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SHOOT = 1 << 0;
export const EVENT_HIT = 1 << 1;
export const EVENT_SURVEY = 1 << 2;
export const EVENT_PICKUP = 1 << 3;
export const EVENT_DRONE_DOWN = 1 << 4;
export const EVENT_WIN = 1 << 5;
export const EVENT_LOSE = 1 << 6;
export const EVENT_REFUEL = 1 << 7;

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clampToWorld(entity, radius) {
  if (entity.x < radius) { entity.x = radius; entity.vx = Math.abs(entity.vx) * 0.5; }
  if (entity.x > WORLD.width - radius) { entity.x = WORLD.width - radius; entity.vx = -Math.abs(entity.vx) * 0.5; }
  if (entity.y < radius) { entity.y = radius; entity.vy = Math.abs(entity.vy) * 0.5; }
  if (entity.y > WORLD.height - radius) { entity.y = WORLD.height - radius; entity.vy = -Math.abs(entity.vy) * 0.5; }
}

/** Place the six sites far apart, the station in the south-west, and scatter the belt. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const station = { x: 420, y: 3300, radius: STATION.radius, name: STATION.name };
  const sites = [];
  const placed = [{ x: station.x, y: station.y, radius: 420 }];
  for (const def of SITES) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 200; tries += 1) {
      x = range(rng, 500, WORLD.width - 500);
      y = range(rng, 400, WORLD.height - 500);
      if (placed.every((p) => distance(x, y, p.x, p.y) > p.radius + 320)) break;
    }
    placed.push({ x, y, radius: 300 });
    sites.push({ ...def, x, y, surveyed: false, scan: 0, revealed: false });
  }
  const rocks = [];
  for (let i = 0; i < ROCK.count; i += 1) {
    // The belt runs diagonally across the sector; a few rocks wander anywhere.
    const x = range(rng, 300, WORLD.width - 300);
    const y = i < ROCK.count * 0.7
      ? (x / WORLD.width) * WORLD.height * 0.8 + range(rng, -260, 260)
      : range(rng, 300, WORLD.height - 300);
    rocks.push({
      x, y,
      vx: range(rng, -ROCK.maxSpeed, ROCK.maxSpeed),
      vy: range(rng, -ROCK.maxSpeed, ROCK.maxSpeed),
      radius: range(rng, ROCK.minRadius, ROCK.maxRadius),
      spin: range(rng, -0.6, 0.6),
      angle: range(rng, 0, Math.PI * 2),
      craters: int(rng, 2, 5),
      seed: rng(),
    });
  }
  const drones = [];
  for (let i = 0; i < DRONE.count; i += 1) {
    drones.push(spawnDrone(rng, WORLD.width / 2 + range(rng, -700, 700), WORLD.height / 2 + range(rng, -500, 500)));
  }
  const shards = [];
  for (let i = 0; i < SHARD.count; i += 1) {
    shards.push({ x: range(rng, 350, WORLD.width - 350), y: range(rng, 350, WORLD.height - 350), taken: false, pulse: range(rng, 0, Math.PI * 2) });
  }
  const caches = [];
  for (let i = 0; i < CACHE.count; i += 1) {
    caches.push({ x: range(rng, 400, WORLD.width - 400), y: range(rng, 400, WORLD.height - 400), taken: false });
  }
  const stars = [];
  for (let i = 0; i < 520; i += 1) {
    stars.push({ x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height), size: range(rng, 0.6, 2.4), twinkle: range(rng, 0, Math.PI * 2) });
  }
  const nebulas = [];
  for (let i = 0; i < 14; i += 1) {
    nebulas.push({ x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height), radius: range(rng, 380, 820), hue: i % 3 });
  }
  return {
    seed,
    rng,
    time: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: '',
    score: 0,
    winBonus: 0,
    timeBonus: 0,
    discoveryBonus: 0,
    fuel: RUN.fuelMax,
    hull: RUN.hullMax,
    shardsCollected: 0,
    surveyedCount: 0,
    dronesDown: 0,
    rocksCleared: 0,
    spawnTimer: DRONE_SPAWN_SECONDS,
    revealDrones: false,
    ship: { x: station.x + 140, y: station.y - 60, vx: 0, vy: 0, angle: -Math.PI / 2, cooldown: 0, invulnerable: 0, thrusting: false, boosting: false },
    station,
    sites,
    rocks,
    drones,
    shards,
    caches,
    stars,
    nebulas,
    bullets: [],
    enemyBullets: [],
    particles: [],
    log: [{ t: 0, text: 'Hearthgate Control: survey all 6 sites, then dock home. Good hunting, Surveyor.' }],
  };
}

function spawnDrone(rng, x, y) {
  return {
    x, y,
    vx: range(rng, -40, 40), vy: range(rng, -40, 40),
    angle: range(rng, 0, Math.PI * 2),
    hull: DRONE.hull, cooldown: range(rng, 0.5, 1.5), wander: range(rng, 0, Math.PI * 2),
  };
}

export function addLog(world, text) {
  world.log.push({ t: world.time, text });
  if (world.log.length > 40) world.log.shift();
}

function burst(world, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = range(world.rng, speed * 0.3, speed);
    world.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: range(world.rng, 0.4, 0.9), max: 0.9, colour, size: range(world.rng, 1.5, 3.5) });
  }
}

function damageShip(world, amount, what) {
  const ship = world.ship;
  if (ship.invulnerable > 0 || world.status !== 'playing') return EVENT_NONE;
  world.hull -= amount;
  ship.invulnerable = 0.9;
  burst(world, ship.x, ship.y, '#ff8a5d', 14, 180);
  addLog(world, `${what} — hull -${amount}.`);
  if (world.hull <= 0) {
    world.hull = 0;
    return endRun(world, 'lost', 'destroyed');
  }
  return EVENT_HIT;
}

function endRun(world, status, reason) {
  world.status = status;
  world.loseReason = reason;
  if (status === 'won') {
    const timeBonus = Math.max(0, Math.round((RUN.timeLimit - world.time) * RUN.winTimeBonusPerSecond));
    world.winBonus = RUN.scoreWinBonus;
    world.timeBonus = timeBonus;
    world.score += RUN.scoreWinBonus + timeBonus;
    addLog(world, `All sites charted. Docked at Hearthgate. Time bonus +${timeBonus}.`);
    burst(world, world.ship.x, world.ship.y, '#ffd166', 40, 260);
    return EVENT_WIN;
  }
  addLog(world, reason === 'stranded'
    ? 'Fuel exhausted — adrift in the dark. The belt keeps its secrets.'
    : reason === 'storm'
      ? 'The ion storm arrived. The survey ends here.'
      : 'Hull breached. The Voidlight is lost.');
  burst(world, world.ship.x, world.ship.y, '#ff5d5d', 46, 300);
  return EVENT_LOSE;
}

/** Apply a site's discovery the moment its survey completes. */
function applyDiscovery(world, site) {
  if (site.id === 'cinder') {
    world.hull = Math.min(RUN.hullMax, world.hull + 25);
    addLog(world, 'Cinder: magma-vent patch applied. Hull +25.');
  } else if (site.id === 'verdant') {
    world.fuel = Math.min(RUN.fuelMax, world.fuel + 30);
    addLog(world, 'Verdant: survey drones refuelled from the bloom. Fuel +30.');
  } else if (site.id === 'pale') {
    for (let i = 0; i < 3; i += 1) {
      world.shards.push({ x: site.x + range(world.rng, -160, 160), y: site.y + range(world.rng, -160, 160), taken: false, pulse: world.rng() * Math.PI * 2 });
    }
    addLog(world, 'Pale Choir: the hymn points at a shard drift — 3 shards nearby.');
  } else if (site.id === 'thalassa') {
    world.caches.push({ x: Math.min(WORLD.width - 300, site.x + 420), y: Math.max(300, site.y - 380), taken: false });
    addLog(world, 'Thalassa: tidal charts mark a new fuel cache.');
  } else if (site.id === 'hollow') {
    world.revealDrones = true;
    addLog(world, 'Hollow Star: derelict log warns of pirates — drones now show on the chart.');
  } else if (site.id === 'umbra') {
    world.shards.push({ x: site.x + 90, y: site.y + 70, taken: false, pulse: 0 });
    world.discoveryBonus += 150;
    world.score += 150;
    addLog(world, 'Umbra: the vault yields a relic shard (+150).');
  }
}

function surveySite(world, site) {
  site.surveyed = true;
  site.scan = 0;
  world.surveyedCount += 1;
  world.score += RUN.scoreSurvey;
  addLog(world, `Surveyed ${site.name} (${site.kind}) — ${site.discovery}`);
  applyDiscovery(world, site);
  burst(world, site.x, site.y, site.colour, 24, 200);
}

/**
 * Advance the world one fixed step. `input` is { thrust, left, right, boost,
 * fire, aimAngle }. Returns an event bitmask for sounds and flashes.
 */
export function step(world, input, dt) {
  if (world.status !== 'playing') return EVENT_NONE;
  let events = EVENT_NONE;
  const ship = world.ship;
  world.time += dt;

  // --- steering and thrust: visible drift, fuel as the price of speed ---
  if (input.left) ship.angle -= 5.2 * dt;
  if (input.right) ship.angle += 5.2 * dt;
  ship.thrusting = !!input.thrust;
  ship.boosting = !!input.thrust && !!input.boost && world.fuel > 0;
  if (input.thrust && world.fuel > 0) {
    const accel = ship.boosting ? SHIP.boostThrust : SHIP.thrust;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    world.fuel -= (ship.boosting ? SHIP.fuelDrain + SHIP.boostDrain : SHIP.fuelDrain) * dt;
  } else {
    world.fuel -= SHIP.idleDrain * dt;
  }
  const drag = Math.pow(SHIP.drag, dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  clampToWorld(ship, SHIP.radius);
  if (ship.cooldown > 0) ship.cooldown -= dt;
  if (ship.invulnerable > 0) ship.invulnerable -= dt;

  // --- firing toward the mouse ---
  if (input.fire && ship.cooldown <= 0 && world.fuel > 0.2) {
    ship.cooldown = SHIP.fireCooldown;
    const a = typeof input.aimAngle === 'number' ? input.aimAngle : ship.angle;
    world.bullets.push({
      x: ship.x + Math.cos(a) * 22, y: ship.y + Math.sin(a) * 22,
      vx: Math.cos(a) * SHIP.bulletSpeed + ship.vx * 0.4,
      vy: Math.sin(a) * SHIP.bulletSpeed + ship.vy * 0.4,
      life: 0.9, damage: SHIP.bulletDamage,
    });
    events |= EVENT_SHOOT;
  }

  // --- scanning: hold close to an unsurveyed site and the ring fills ---
  for (const site of world.sites) {
    if (site.surveyed) continue;
    const d = distance(ship.x, ship.y, site.x, site.y);
    if (d < SHIP.scanRange + site.radius) {
      site.scan += dt;
      if (site.scan >= SCAN_SECONDS) surveySite(world, site);
      break;
    }
    site.scan = Math.max(0, site.scan - dt * 2);
  }

  // --- Hearthgate: refuel and patch up nearby; dock to win once charted ---
  const dockD = distance(ship.x, ship.y, world.station.x, world.station.y);
  if (dockD < SHIP.dockRange + world.station.radius) {
    if (world.fuel < RUN.fuelMax || world.hull < RUN.hullMax) {
      world.fuel = Math.min(RUN.fuelMax, world.fuel + 22 * dt);
      world.hull = Math.min(RUN.hullMax, world.hull + 6 * dt);
      events |= EVENT_REFUEL;
    }
    if (world.surveyedCount >= RUN.sitesToWin) return endRun(world, 'won', '') | events;
  }

  // --- fuel caches and relic shards ---
  for (const cache of world.caches) {
    if (!cache.taken && distance(ship.x, ship.y, cache.x, cache.y) < 44) {
      cache.taken = true;
      world.fuel = Math.min(RUN.fuelMax, world.fuel + CACHE.fuel);
      addLog(world, `Fuel cache secured. Fuel +${CACHE.fuel}.`);
      burst(world, cache.x, cache.y, '#ffb347', 16, 160);
      events |= EVENT_PICKUP;
    }
  }
  for (const shard of world.shards) {
    if (shard.taken) continue;
    const d = distance(ship.x, ship.y, shard.x, shard.y);
    if (d < SHARD.magnetRange) {
      const pull = 260 * dt;
      shard.x += ((ship.x - shard.x) / d) * pull;
      shard.y += ((ship.y - shard.y) / d) * pull;
    }
    if (d < 26) {
      shard.taken = true;
      world.shardsCollected += 1;
      world.score += RUN.scoreShard;
      addLog(world, `Relic shard recovered (+${RUN.scoreShard}).`);
      burst(world, shard.x, shard.y, '#7be495', 12, 140);
      events |= EVENT_PICKUP;
    }
  }

  // --- rocks drift, spin and hurt ---
  for (const rock of world.rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < rock.radius || rock.x > WORLD.width - rock.radius) rock.vx *= -1;
    if (rock.y < rock.radius || rock.y > WORLD.height - rock.radius) rock.vy *= -1;
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius - 2) {
      const push = 260;
      const nx = (ship.x - rock.x) / (d || 1);
      const ny = (ship.y - rock.y) / (d || 1);
      ship.vx += nx * push;
      ship.vy += ny * push;
      rock.vx -= nx * 30;
      rock.vy -= ny * 30;
      events |= damageShip(world, ROCK.damage, 'Rock strike');
      if (world.status !== 'playing') return events;
    }
  }

  // --- pirate drones chase, shoot, and can be shot down ---
  for (const drone of world.drones) {
    const d = distance(ship.x, ship.y, drone.x, drone.y);
    if (d < DRONE.chaseRange) {
      const nx = (ship.x - drone.x) / (d || 1);
      const ny = (ship.y - drone.y) / (d || 1);
      drone.vx += nx * 300 * dt;
      drone.vy += ny * 300 * dt;
      drone.angle = Math.atan2(ny, nx);
      if (d < DRONE.fireRange && drone.cooldown <= 0) {
        drone.cooldown = DRONE.fireCooldown;
        world.enemyBullets.push({
          x: drone.x + nx * 20, y: drone.y + ny * 20,
          vx: nx * DRONE.bulletSpeed, vy: ny * DRONE.bulletSpeed, life: 1.4,
        });
      }
    } else {
      drone.wander += dt * 0.5;
      drone.vx += Math.cos(drone.wander) * 60 * dt;
      drone.vy += Math.sin(drone.wander) * 60 * dt;
    }
    const ds = Math.hypot(drone.vx, drone.vy);
    if (ds > DRONE.speed) {
      drone.vx = (drone.vx / ds) * DRONE.speed;
      drone.vy = (drone.vy / ds) * DRONE.speed;
    }
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    clampToWorld(drone, DRONE.radius);
    if (drone.cooldown > 0) drone.cooldown -= dt;
    if (d < drone.radius + SHIP.radius) {
      events |= damageShip(world, 10, 'Pirate ram');
      drone.vx = -drone.vx;
      drone.vy = -drone.vy;
      if (world.status !== 'playing') return events;
    }
  }

  // --- fresh pirates drift in over time ---
  world.spawnTimer -= dt;
  if (world.spawnTimer <= 0 && world.drones.length < MAX_DRONES) {
    world.spawnTimer = DRONE_SPAWN_SECONDS;
    const a = world.rng() * Math.PI * 2;
    const r = 700;
    world.drones.push(spawnDrone(world.rng,
      Math.min(Math.max(ship.x + Math.cos(a) * r, 200), WORLD.width - 200),
      Math.min(Math.max(ship.y + Math.sin(a) * r, 200), WORLD.height - 200)));
    addLog(world, 'Pirate signal on the scope — a fresh raider drifts in.');
  }

  // --- player bullets: rocks, drones, then gone ---
  for (const bullet of world.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    for (const rock of world.rocks) {
      if (distance(bullet.x, bullet.y, rock.x, rock.y) < rock.radius) {
        bullet.life = 0;
        rock.radius -= 7;
        if (rock.radius <= 8) {
          world.rocks.splice(world.rocks.indexOf(rock), 1);
          world.rocksCleared += 1;
          world.score += RUN.scoreRock;
          burst(world, rock.x, rock.y, '#c8a887', 18, 200);
          if (world.rng() < 0.3) world.shards.push({ x: rock.x, y: rock.y, taken: false, pulse: 0 });
          events |= EVENT_DRONE_DOWN;
        }
        break;
      }
    }
    if (bullet.life <= 0) continue;
    for (const drone of world.drones) {
      if (distance(bullet.x, bullet.y, drone.x, drone.y) < DRONE.radius + 4) {
        bullet.life = 0;
        drone.hull -= bullet.damage;
        burst(world, bullet.x, bullet.y, '#ffb347', 6, 120);
        if (drone.hull <= 0) {
          world.drones.splice(world.drones.indexOf(drone), 1);
          world.dronesDown += 1;
          world.score += RUN.scoreDrone;
          burst(world, drone.x, drone.y, '#ff8a5d', 26, 240);
          addLog(world, `Pirate raider destroyed (+${RUN.scoreDrone}).`);
          if (world.rng() < 0.5) world.shards.push({ x: drone.x, y: drone.y, taken: false, pulse: 0 });
          events |= EVENT_DRONE_DOWN;
        }
        break;
      }
    }
  }
  world.bullets = world.bullets.filter((b) => b.life > 0 && b.x > 0 && b.x < WORLD.width && b.y > 0 && b.y < WORLD.height);

  // --- enemy bullets ---
  for (const bullet of world.enemyBullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;
    if (distance(bullet.x, bullet.y, ship.x, ship.y) < SHIP.radius + 3) {
      bullet.life = 0;
      events |= damageShip(world, 8, 'Pirate fire');
      if (world.status !== 'playing') return events;
    }
  }
  world.enemyBullets = world.enemyBullets.filter((b) => b.life > 0 && b.x > 0 && b.x < WORLD.width && b.y > 0 && b.y < WORLD.height);

  // --- particles fade ---
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  // --- fuel and the storm are the two clocks ---
  if (world.fuel <= 0) {
    world.fuel = 0;
    return endRun(world, 'lost', 'stranded') | events;
  }
  if (world.time >= RUN.timeLimit) return endRun(world, 'lost', 'storm') | events;
  return events;
}

/** Score shown on the end screen: surveys, shards, kills and the win bonus. */
export function scoreBreakdown(world) {
  return {
    surveys: world.surveyedCount * RUN.scoreSurvey,
    shards: world.shardsCollected * RUN.scoreShard,
    drones: world.dronesDown * RUN.scoreDrone,
    rocks: world.rocksCleared * RUN.scoreRock,
    discoveries: world.discoveryBonus,
    winBonus: world.winBonus,
    timeBonus: world.timeBonus,
    total: world.score,
  };
}

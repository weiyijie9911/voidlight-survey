// shots.js: the screenshot scenes behind ?shot=start|play|survey|end.
// Each one plays the real rules forward from a fresh world, steered by an
// autopilot that flies like a careful player — it picks the nearest unfinished
// job, steers around rocks, shoots pirates, and refuels before it runs dry —
// so every frame is what a real game looks like, and the same seed always
// gives the same frame.

import { CACHE, DRONE, RUN, SHIP, STEP } from './config.js';
import { distance, step } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const SURVEY_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 590;
const SAMPLE = STEP;

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function nearestUntaken(world, list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    if (item.taken) continue;
    const d = distance(x, y, item.x, item.y);
    if (d < bestD) { bestD = d; best = item; }
  }
  return best;
}

/**
 * The autopilot's input for one step: where to fly, what to shoot, when to
 * spend fuel. It reads the same world a player sees — no cheating, only the
 * chart, the fuel gauge and the scope.
 */
export function autopilot(world) {
  const ship = world.ship;

  // A rock dead ahead, close: veer away from it until it is behind us.
  for (const rock of world.rocks) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + 95) {
      const away = angleTo(rock, ship);
      return steer(world, away, null);
    }
  }

  let target;
  if (world.surveyedCount >= RUN.sitesToWin) {
    target = world.station;
  } else if (world.fuel < 32) {
    const cache = nearestUntaken(world, world.caches, ship.x, ship.y);
    const stationD = distance(ship.x, ship.y, world.station.x, world.station.y);
    const cacheD = cache ? distance(ship.x, ship.y, cache.x, cache.y) : Infinity;
    target = cacheD < stationD ? cache : world.station;
  } else {
    let bestD = Infinity;
    for (const site of world.sites) {
      if (site.surveyed) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < bestD) { bestD = d; target = site; }
    }
  }

  // Inside a site's scan ring: sit still and let the scan answer.
  if (target && target.scan !== undefined && !target.surveyed
    && distance(ship.x, ship.y, target.x, target.y) < SHIP.scanRange + target.radius - 10) {
    return { thrust: false, left: false, right: false, boost: false, fire: false, aimAngle: ship.angle };
  }
  const desired = angleTo(ship, target);
  const near = distance(ship.x, ship.y, target.x, target.y) < 260;
  const thrust = !near || Math.abs(angleDiff(desired, ship.angle)) < 0.4;
  const boost = !near && world.fuel > 55 && Math.abs(angleDiff(desired, ship.angle)) < 0.2;

  // Shoot the nearest pirate in range; otherwise aim where we are going.
  // The turret fires on its own bearing, so it shoots even while the ship turns.
  let aim = desired;
  let fire = false;
  let nearestDrone = null;
  let nearestD = 520;
  for (const drone of world.drones) {
    const d = distance(ship.x, ship.y, drone.x, drone.y);
    if (d < nearestD) { nearestD = d; nearestDrone = drone; }
  }
  if (nearestDrone) {
    const lead = nearestD / 640;
    aim = Math.atan2(
      (nearestDrone.y + nearestDrone.vy * lead) - ship.y,
      (nearestDrone.x + nearestDrone.vx * lead) - ship.x,
    );
    fire = true;
  }
  return { ...steer(world, desired, aim), thrust, boost, fire };
}

function steer(world, desired, aim) {
  const ship = world.ship;
  const diff = angleDiff(desired, ship.angle);
  return {
    thrust: true,
    left: diff < -0.08,
    right: diff > 0.08,
    boost: false,
    fire: false,
    aimAngle: aim === null || aim === undefined ? ship.angle : aim,
  };
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 * The world is left exactly where the autopilot left it.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) step(world, { thrust: false, left: false, right: false, boost: false, fire: false, aimAngle: world.ship.angle }, SAMPLE);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / SAMPLE; i += 1) {
      if (world.status !== 'playing') break;
      step(world, autopilot(world), SAMPLE);
    }
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'survey') {
    for (let i = 0; i < SURVEY_LIMIT_SECONDS / SAMPLE; i += 1) {
      if (world.status !== 'playing') break;
      step(world, autopilot(world), SAMPLE);
      if (world.surveyedCount >= 1) break;
    }
    return { screen: SCREEN_PLAY, best: world.score };
  }
  // end: fly the whole survey. A won run shows the win screen; a lost run
  // shows the loss screen — either way it is a real run, played by the pilot.
  for (let i = 0; i < END_LIMIT_SECONDS / SAMPLE; i += 1) {
    if (world.status !== 'playing') break;
    step(world, autopilot(world), SAMPLE);
  }
  return { screen: world.status === 'playing' ? SCREEN_PLAY : SCREEN_OVER, best: world.score };
}

export const DRONE_RANGE = DRONE.chaseRange;
export const CACHE_FUEL = CACHE.fuel;

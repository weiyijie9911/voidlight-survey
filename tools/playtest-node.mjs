// tools/playtest-node.mjs — headless tests of the pure world rules (Node only).
// No browser, no canvas: it imports game/src/world.js and plays whole games.
import { createWorld, step } from '../game/src/world.js';
import { autopilot } from '../game/src/shots.js';
import { RUN, STEP } from '../game/src/config.js';

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}
const idle = { thrust: false, left: false, right: false, boost: false, fire: false, aimAngle: 0 };

// 1. Determinism: same seed + same inputs = same world.
{
  const a = createWorld(7);
  const b = createWorld(7);
  for (let i = 0; i < 600; i += 1) {
    step(a, { ...idle, thrust: i % 3 === 0 }, STEP);
    step(b, { ...idle, thrust: i % 3 === 0 }, STEP);
  }
  check('deterministic seed 7', a.score === b.score && a.ship.x === b.ship.x && a.time === b.time,
    `score ${a.score} vs ${b.score}, x ${a.ship.x.toFixed(1)} vs ${b.ship.x.toFixed(1)}`);
}

// 2. Autopilot plays a full run — the balance test.
{
  const w = createWorld(7);
  let steps = 0;
  while (w.status === 'playing' && steps < 600 / STEP) {
    step(w, autopilot(w), STEP);
    steps += 1;
  }
  console.log(`  autopilot: status=${w.status} reason=${w.loseReason} time=${w.time.toFixed(1)}s score=${w.score} sites=${w.surveyedCount}/6 shards=${w.shardsCollected} fuel=${w.fuel.toFixed(1)} hull=${w.hull.toFixed(1)} dronesDown=${w.dronesDown}`);
  check('autopilot finishes a run', w.status !== 'playing', w.status);
  check('autopilot wins seed 7', w.status === 'won', `reason=${w.loseReason}`);
}

// 3. Doing nothing loses: the belt does not wait (a rock, a pirate, or the storm).
{
  const w = createWorld(7);
  let steps = 0;
  while (w.status === 'playing' && steps < 700 / STEP) { step(w, idle, STEP); steps += 1; }
  check('idle run loses', w.status === 'lost', `${w.status}/${w.loseReason} at ${w.time.toFixed(1)}s`);
}

// 3b. The storm itself ends a run at the time limit.
{
  const w = createWorld(7);
  w.time = RUN.timeLimit - 0.5;
  for (let i = 0; i < 120; i += 1) step(w, idle, STEP);
  check('storm ends the run at the limit', w.status === 'lost' && w.loseReason === 'storm', `${w.status}/${w.loseReason}`);
}

// 4. Sitting on a rock destroys the ship.
{
  const w = createWorld(7);
  const rock = w.rocks[0];
  w.ship.x = rock.x; w.ship.y = rock.y; w.ship.vx = 0; w.ship.vy = 0;
  let steps = 0;
  while (w.status === 'playing' && steps < 120 / STEP) {
    w.ship.x = rock.x; w.ship.y = rock.y; w.ship.vx = 0; w.ship.vy = 0;
    step(w, idle, STEP);
    steps += 1;
  }
  check('rock grind destroys the ship', w.status === 'lost' && w.loseReason === 'destroyed', `${w.status}/${w.loseReason} hull=${w.hull}`);
}

// 5. Scripted win: park at each site for its scan, then dock.
{
  const w = createWorld(11);
  for (const site of w.sites) {
    w.ship.x = site.x; w.ship.y = site.y; w.ship.vx = 0; w.ship.vy = 0;
    for (let i = 0; i < 4 / STEP; i += 1) { step(w, idle, STEP); if (site.surveyed) break; }
    check(`site ${site.name} surveys`, site.surveyed);
  }
  check('all 6 surveyed', w.surveyedCount === 6, `${w.surveyedCount}/6`);
  w.ship.x = w.station.x; w.ship.y = w.station.y; w.ship.vx = 0; w.ship.vy = 0;
  step(w, idle, STEP);
  check('docking after 6 surveys wins', w.status === 'won', w.status);
  check('win score includes bonus', w.score >= 6 * 500 + 1000, `score=${w.score}`);
  const parts = w.surveyedCount * 500 + w.shardsCollected * 100 + w.dronesDown * 150 + w.rocksCleared * 25 + w.discoveryBonus + w.winBonus + w.timeBonus;
  check('end-screen breakdown adds up to the total', parts === w.score, `parts=${parts} total=${w.score}`);
}

// 6. Docking early does not win.
{
  const w = createWorld(11);
  w.ship.x = w.station.x; w.ship.y = w.station.y;
  step(w, idle, STEP);
  check('early dock does not win', w.status === 'playing', w.status);
}

// 7. Score adds up: survey one site = +500.
{
  const w = createWorld(3);
  const site = w.sites[0];
  w.ship.x = site.x; w.ship.y = site.y;
  for (let i = 0; i < 4 / STEP; i += 1) { step(w, idle, STEP); if (site.surveyed) break; }
  check('survey pays 500', w.score === 500, `score=${w.score}`);
}

console.log(failures === 0 ? '\nALL NODE TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

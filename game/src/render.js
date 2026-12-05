// render.js: everything drawn — the belt, the ship, the HUD, the log, the
// minimap and the title / pause / end screens. Canvas 2D only, no images.

import { COLOURS, DRONE, RUN, SHIP, VIEW, WORLD } from './config.js';
import { distance } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function bar(ctx, x, y, w, h, frac, colour, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
}

function drawRock(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const r = rock.radius * (0.78 + 0.22 * Math.abs(Math.sin(rock.seed * 7 + i * 2.3)));
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#6b5a4a';
  ctx.fill();
  ctx.strokeStyle = '#a08b74';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < rock.craters; i += 1) {
    const a = rock.seed * 13 + i * 2.1;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rock.radius * 0.4, Math.sin(a * 1.3) * rock.radius * 0.4, rock.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlanet(ctx, site, time) {
  ctx.save();
  ctx.translate(site.x, site.y);
  const grad = ctx.createRadialGradient(-site.radius * 0.3, -site.radius * 0.3, site.radius * 0.1, 0, 0, site.radius);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, site.colour);
  grad.addColorStop(1, '#0a0f1e');
  ctx.beginPath();
  ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = site.surveyed ? COLOURS.good : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = site.surveyed ? 3 : 1.5;
  ctx.stroke();
  // Surface bands, slowly turning.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, site.radius - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 5;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.arc(0, i * site.radius * 0.45 + Math.sin(time * 0.3 + i) * 4, site.radius * 1.1, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
  if (site.id === 'pale' || site.id === 'thalassa') {
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.42, -0.35, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(220,235,255,0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Survey ring: the scan answering.
  if (!site.surveyed && site.scan > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, site.radius + 16, -Math.PI / 2, -Math.PI / 2 + (site.scan / 2.5) * Math.PI * 2);
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  if (site.surveyed) {
    ctx.fillStyle = COLOURS.good;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ CHARTED', 0, -site.radius - 26);
  }
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(site.name, 0, site.radius + 22);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(site.surveyed ? site.kind : `${site.kind} — unsurveyed`, 0, site.radius + 38);
  ctx.restore();
}

function drawStation(ctx, station, time) {
  ctx.save();
  ctx.translate(station.x, station.y);
  ctx.rotate(Math.sin(time * 0.4) * 0.05);
  ctx.fillStyle = '#2a3550';
  ctx.strokeStyle = COLOURS.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, station.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, station.radius * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = '#101a30';
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + time * 0.15;
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(Math.cos(a) * station.radius * 0.78 - 4, Math.sin(a) * station.radius * 0.78 - 4, 8, 8);
  }
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HEARTHGATE', 0, -station.radius - 12);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('home station — refuel & repair', 0, station.radius + 22);
  ctx.restore();
}

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 18 + Math.sin(time * 40) * 7 + (ship.boosting ? 14 : 0);
    const grad = ctx.createLinearGradient(-14, 0, -14 - flick - 16, 0);
    grad.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    grad.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick - 14, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  // A hull you know at a glance: dart nose, swept wings, lit cockpit.
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-14, -13);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-6, 4);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fillStyle = '#cfe3ff';
  ctx.fill();
  ctx.strokeStyle = '#5a7bb8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#7be495';
  ctx.fill();
  if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(110, 231, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  // Turret aim: a faint line toward the mouse so firing reads.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(ship.x + Math.cos(ship.aimAngle ?? ship.angle) * 46, ship.y + Math.sin(ship.aimAngle ?? ship.angle) * 46);
  ctx.stroke();
  ctx.restore();
}

function drawMinimap(ctx, world) {
  const w = 190;
  const h = 132;
  const x = 16;
  const y = VIEW.height - h - 16;
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  ctx.save();
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR CHART', x + 8, y + 14);
  const dot = (wx, wy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x + wx * sx, y + wy * sy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(world.station.x, world.station.y, COLOURS.gold, 4);
  for (const site of world.sites) dot(site.x, site.y, site.surveyed ? COLOURS.good : site.colour, 3.5);
  for (const cache of world.caches) if (!cache.taken) dot(cache.x, cache.y, COLOURS.fuel, 2.5);
  if (world.revealDrones) for (const d of world.drones) dot(d.x, d.y, COLOURS.danger, 2.5);
  dot(world.ship.x, world.ship.y, '#ffffff', 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(x + world.ship.x * sx, y + world.ship.y * sy, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawLog(ctx, world) {
  const w = 340;
  const x = VIEW.width - w - 16;
  const y = 96;
  const entries = world.log.slice(-6);
  ctx.save();
  ctx.fillStyle = COLOURS.hudPanel;
  const h = 30 + entries.length * 20;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SHIP’S LOG — WHAT WAS FOUND', x + 10, y + 19);
  ctx.font = '12px system-ui, sans-serif';
  entries.forEach((entry, i) => {
    ctx.fillStyle = i === entries.length - 1 ? COLOURS.text : COLOURS.dim;
    const line = entry.text.length > 52 ? entry.text.slice(0, 51) + '…' : entry.text;
    ctx.fillText(line, x + 10, y + 42 + i * 20);
  });
  ctx.restore();
}

function drawObjectiveArrow(ctx, world) {
  const ship = world.ship;
  let target = null;
  let label = '';
  for (const site of world.sites) {
    if (site.surveyed) continue;
    const d = distance(ship.x, ship.y, site.x, site.y);
    if (!target || d < target.d) target = { x: site.x, y: site.y, d, label: `SURVEY ${site.name}` };
  }
  if (!target) {
    target = { x: world.station.x, y: world.station.y, d: distance(ship.x, ship.y, world.station.x, world.station.y), label: 'DOCK AT HEARTHGATE' };
  }
  if (target.d < 420) return; // on screen already; the planet's own label does the job
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  const a = Math.atan2(target.y - ship.y, target.x - ship.x);
  const ex = cx + Math.cos(a) * 300;
  const ey = cy + Math.sin(a) * 190;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(a);
  ctx.fillStyle = COLOURS.gold;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${target.label} — ${Math.round(target.d)}m`, ex, ey + 26);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(4, 8, 20, 0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawTitle(ctx, world, best) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 290, 96, 700, 528);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('VOIDLIGHT', 640, 168);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Survey the Shattered Belt', 640, 200);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Six worlds wait in the dark. Chart them all, then bring the Voidlight home.', 640, 232);
  ctx.fillText('Fuel is the clock you can spend. Pirates and rocks spend your hull.', 640, 254);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('HOW TO FLY', 350, 296);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.dim;
  const lines = [
    'W / ↑  thrust      A D / ← →  steer      SHIFT  boost (burns fuel)',
    'MOUSE  aim turret      CLICK / SPACE  fire blaster',
    'Hold close to a world to SCAN it (2.5s) — its discovery changes your route',
    'Fuel caches refuel you · Hearthgate refuels and repairs · Dock there once all 6 are charted',
    'P  pause      M  mute      R  restart      ENTER  launch',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 350, 322 + i * 24));
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('—  CLICK OR PRESS ENTER TO LAUNCH  —', 640, 486);
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Best survey score: ${best}   ·   Storm arrives in ${fmtTime(RUN.timeLimit)}   ·   No network, no account, just the belt`, 640, 516);
  ctx.fillText('An original game: its worlds, ship, names and sounds were made for this bounty.', 640, 540);
  void world;
}

function drawEnd(ctx, world, best) {
  ctx.fillStyle = world.status === 'won' ? 'rgba(4, 16, 10, 0.66)' : 'rgba(20, 4, 6, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 130, 600, 460);
  ctx.textAlign = 'center';
  if (world.status === 'won') {
    ctx.fillStyle = COLOURS.good;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('BELT CHARTED', 640, 200);
    ctx.fillStyle = COLOURS.text;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('All six worlds surveyed. The Voidlight docks at Hearthgate,', 640, 232);
    ctx.fillText('its log full and its tanks dry — a survey for the archives.', 640, 256);
  } else {
    ctx.fillStyle = COLOURS.danger;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('SURVEY LOST', 640, 200);
    ctx.fillStyle = COLOURS.text;
    ctx.font = '17px system-ui, sans-serif';
    const reason = world.loseReason === 'stranded'
      ? 'Fuel ran out. The Voidlight drifts, silent, among the rocks.'
      : world.loseReason === 'storm'
        ? 'The ion storm swept the belt before the chart was finished.'
        : 'Hull breached. The Voidlight breaks apart over the belt.';
    ctx.fillText(reason, 640, 232);
    ctx.fillText(`${world.surveyedCount} of 6 worlds charted before the end.`, 640, 256);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SCORE', 420, 306);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.dim;
  const rows = [
    ['Surveys', `${world.surveyedCount} × 500`, world.surveyedCount * 500],
    ['Relic shards', `${world.shardsCollected} × 100`, world.shardsCollected * 100],
    ['Pirates down', `${world.dronesDown} × 150`, world.dronesDown * 150],
    ['Rocks cleared', `${world.rocksCleared} × 25`, world.rocksCleared * 25],
  ];
  if (world.status === 'won') {
    if (world.discoveryBonus > 0) rows.push(['Discoveries', 'vaults & finds', world.discoveryBonus]);
    rows.push(['Win bonus', 'docked home', world.winBonus]);
    rows.push(['Time bonus', `${Math.max(0, Math.round(RUN.timeLimit - world.time))}s unspent × 5`, world.timeBonus]);
  }
  rows.forEach((row, i) => {
    ctx.fillText(row[0], 420, 330 + i * 24);
    ctx.fillText(row[1], 620, 330 + i * 24);
    ctx.textAlign = 'right';
    ctx.fillText(String(row[2]), 860, 330 + i * 24);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('TOTAL', 420, 496);
  ctx.textAlign = 'right';
  ctx.fillText(String(world.score), 860, 496);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.dim;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`Best: ${best}    ·    R to fly again    ·    ENTER to fly again`, 640, 528);
}

/** Draw one frame. `screen` is title/play/pause/over; `camera` is the view offset. */
export function render(ctx, world, screen, camera, best, time) {
  const ship = world.ship;
  ship.aimAngle = camera.aimAngle ?? ship.angle;
  // Deep space.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  bg.addColorStop(0, COLOURS.space1);
  bg.addColorStop(1, COLOURS.space0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  for (const neb of world.nebulas) {
    const grad = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.radius);
    const colour = neb.hue === 0 ? COLOURS.nebulaA : neb.hue === 1 ? COLOURS.nebulaB : COLOURS.nebulaC;
    grad.addColorStop(0, colour);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(neb.x, neb.y, neb.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const star of world.stars) {
    const a = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + star.twinkle));
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  // World edge: the charted sector ends here.
  ctx.strokeStyle = 'rgba(140, 190, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(20, 20, WORLD.width - 40, WORLD.height - 40);
  ctx.setLineDash([]);

  drawStation(ctx, world.station, time);
  for (const site of world.sites) drawPlanet(ctx, site, time);
  for (const cache of world.caches) {
    if (cache.taken) continue;
    ctx.save();
    ctx.translate(cache.x, cache.y);
    ctx.fillStyle = '#3a2c10';
    ctx.strokeStyle = COLOURS.fuel;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, CACHE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLOURS.fuel;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', 0, 4);
    ctx.restore();
  }
  for (const shard of world.shards) {
    if (shard.taken) continue;
    const pulse = 1 + Math.sin(time * 3 + shard.pulse) * 0.25;
    ctx.save();
    ctx.translate(shard.x, shard.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#7be495';
    ctx.fillRect(-6 * pulse, -6 * pulse, 12 * pulse, 12 * pulse);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.strokeRect(-6 * pulse, -6 * pulse, 12 * pulse, 12 * pulse);
    ctx.restore();
  }
  for (const rock of world.rocks) drawRock(ctx, rock);
  for (const drone of world.drones) {
    ctx.save();
    ctx.translate(drone.x, drone.y);
    ctx.rotate(drone.angle);
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fillStyle = '#c0392b';
    ctx.fill();
    ctx.strokeStyle = '#ff8a7a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffe9a8';
  for (const b of world.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff7a6e';
  for (const b of world.enemyBullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  drawShip(ctx, ship, time);
  ctx.restore();

  // --- HUD (screen space) ---
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fillRect(16, 16, 300, 122);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(16.5, 16.5, 300, 122);
  bar(ctx, 28, 26, 276, 20, world.fuel / RUN.fuelMax, COLOURS.fuel, 'FUEL', `${Math.ceil(world.fuel)}`);
  bar(ctx, 28, 52, 276, 20, world.hull / RUN.hullMax, COLOURS.hull, 'HULL', `${Math.ceil(world.hull)}`);
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SITES  ${world.surveyedCount} / 6        SHARDS  ◆ ${world.shardsCollected}`, 28, 90);
  ctx.fillText(`SCORE  ${world.score}`, 28, 112);
  ctx.textAlign = 'right';
  ctx.fillStyle = world.time > RUN.timeLimit - 60 ? COLOURS.danger : COLOURS.dim;
  ctx.fillText(`STORM ${fmtTime(RUN.timeLimit - world.time)}`, 304, 112);
  ctx.textAlign = 'left';

  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fillRect(VIEW.width - 356, 16, 340, 64);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(VIEW.width - 355.5, 16.5, 340, 64);
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', VIEW.width - 344, 36);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(world.surveyedCount >= 6 ? 'All sites charted — dock at Hearthgate!' : `Survey the belt: ${world.surveyedCount} of 6 worlds charted`, VIEW.width - 344, 58);

  drawLog(ctx, world);
  drawMinimap(ctx, world);
  if (screen === SCREEN_PLAY) drawObjectiveArrow(ctx, world);

  if (screen === SCREEN_TITLE) drawTitle(ctx, world, best);
  if (screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(3, 5, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, 440, 280, 400, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOURS.text;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 340);
    ctx.fillStyle = COLOURS.dim;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart · M to mute', 640, 380);
  }
  if (screen === SCREEN_OVER) drawEnd(ctx, world, best);
}

const CACHE_RADIUS = 16;

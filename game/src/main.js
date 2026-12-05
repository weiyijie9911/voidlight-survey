// main.js: the run — screens, the fixed-step loop, input, camera, sounds.
// The world in world.js never touches the DOM; this file is the only place
// that does.

import { STEP, VIEW, WORLD } from './config.js';
import { createWorld, step, EVENT_DRONE_DOWN, EVENT_HIT, EVENT_LOSE, EVENT_PICKUP, EVENT_SHOOT, EVENT_SURVEY, EVENT_WIN } from './world.js';
import { render, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { attachInput, createInput, endFrame, readControls, wasPressed } from './input.js';
import { createAudio, playEvent, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam !== 0 ? Math.floor(Math.abs(seedParam)) : 7;
const shotName = params.get('shot');

const input = createInput();
attachInput(input, canvas);
const audio = createAudio();

let world = createWorld(seed);
let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(window.localStorage.getItem('voidlight.best') || 0) || 0;
} catch {
  best = 0;
}
let camera = { x: 0, y: 0, aimAngle: world.ship.angle };
let time = 0;
let accumulator = 0;
let last = performance.now();
let shotMode = false;

function saveBest() {
  if (world.score > best) {
    best = world.score;
    try {
      window.localStorage.setItem('voidlight.best', String(best));
    } catch {
      // A browser that refuses storage still keeps the run's own score.
    }
  }
}

function restart() {
  world = createWorld((seed + Math.floor(Math.random() * 100000)) % 2147483647);
  screen = SCREEN_PLAY;
  camera.aimAngle = world.ship.angle;
}

function launch() {
  unlockAudio(audio);
  playEvent(audio, 'click');
  if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
    if (screen === SCREEN_OVER) restart();
    else screen = SCREEN_PLAY;
  }
}

function updateCamera() {
  const ship = world.ship;
  camera.x = Math.min(Math.max(ship.x - VIEW.width / 2, 0), WORLD.width - VIEW.width);
  camera.y = Math.min(Math.max(ship.y - VIEW.height / 2, 0), WORLD.height - VIEW.height);
  const mouseWorldX = input.mouseX + camera.x;
  const mouseWorldY = input.mouseY + camera.y;
  camera.aimAngle = Math.atan2(mouseWorldY - ship.y, mouseWorldX - ship.x);
}

function playEvents(events) {
  if (events & EVENT_SHOOT) playEvent(audio, 'shoot');
  if (events & EVENT_HIT) playEvent(audio, 'hit');
  if (events & EVENT_SURVEY) playEvent(audio, 'survey');
  if (events & EVENT_PICKUP) playEvent(audio, 'pickup');
  if (events & EVENT_DRONE_DOWN) playEvent(audio, 'droneDown');
  if (events & EVENT_WIN) { saveBest(); playEvent(audio, 'win'); }
  if (events & EVENT_LOSE) { saveBest(); playEvent(audio, 'lose'); }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  if (!shotMode) {
    if (wasPressed(input, 'Enter')) launch();
    if (wasPressed(input, 'KeyM')) {
      audio.muted = !audio.muted;
    }
    if (screen === SCREEN_PLAY && wasPressed(input, 'KeyP', 'Escape')) {
      screen = SCREEN_PAUSE;
      playEvent(audio, 'click');
    } else if (screen === SCREEN_PAUSE && wasPressed(input, 'KeyP', 'Escape', 'Enter')) {
      screen = SCREEN_PLAY;
      playEvent(audio, 'click');
    }
    if (wasPressed(input, 'KeyR') && screen !== SCREEN_TITLE) {
      restart();
      playEvent(audio, 'click');
    }
    if (screen === SCREEN_TITLE && input.mouseDown) launch();
    if (screen === SCREEN_OVER && wasPressed(input, 'Enter')) launch();

    if (screen === SCREEN_PLAY) {
      updateCamera();
      const controls = readControls(input);
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = step(world, { ...controls, aimAngle: camera.aimAngle }, STEP);
        playEvents(events);
        if (world.status !== 'playing') {
          screen = SCREEN_OVER;
          break;
        }
      }
    } else if (screen === SCREEN_TITLE) {
      updateCamera();
    }
  }

  render(ctx, world, screen, camera, best, time);
  endFrame(input);
  requestAnimationFrame(frame);
}

// A staged screenshot (?shot=start|play|survey|end): play the real rules
// forward once, freeze the world, and hold the frame for the camera.
if (shotName) {
  shotMode = true;
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  best = Math.max(best, staged.best);
  updateCamera();
  render(ctx, world, screen, camera, best, 4.2);
  document.title = `VOIDLIGHT — shot ${shotName}`;
  // Keep twinkling so the frame is alive, but never advance the run.
  const still = (now) => {
    time = 4.2 + (now - last) / 1000;
    render(ctx, world, screen, camera, best, time);
    requestAnimationFrame(still);
  };
  requestAnimationFrame(still);
} else {
  requestAnimationFrame(frame);
}

// A handle for automated playtests: the world, the screen and the score.
window.__voidlight = {
  get world() { return world; },
  get screen() { return screen; },
  get best() { return best; },
  restart,
  launch,
};

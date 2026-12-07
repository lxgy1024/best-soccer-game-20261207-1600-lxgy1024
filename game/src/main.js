// Boot and the one loop for Pocket Pitch: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused and
// full time.
//
// ?seed=N fixes the kick-off randomness. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_FULL_TIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_HALF_TIME, EVENT_KICK, EVENT_PASS, EVENT_WHISTLE, PHASE_FULL } from './world.js';
import { stepAI } from './ai.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

/** A small seeded random (mulberry32) so ?seed=N replays the same match. */
function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Red Rovers versus Blue Bolts. First to three goals wins.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const margin = Math.abs(world.state.scoreHome - world.state.scoreAway);
    if (world.state.scoreHome > world.state.scoreAway && margin > best) {
      best = margin;
      saveBest(best);
    }
    announce(`Full time. Red Rovers ${world.state.scoreHome}, Blue Bolts ${world.state.scoreAway}.`);
  }

  function buildControl() {
    const dir = input.direction();
    const actions = input.takeActions();
    const mouse = input.mouse();
    const click = input.takeClick();
    let shoot = false;
    let pass = false;
    let aimX = mouse.x;
    let aimY = mouse.y;
    let switchTo = null;
    let passTarget = null;
    if (actions & ACTION_SHOOT) shoot = true;
    if (actions & ACTION_PASS) pass = true;
    if (actions & ACTION_SWITCH) {
      // Cycle control to the next home outfielder.
      const home = world.state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
      const current = home.findIndex((p) => p.controlled);
      switchTo = home[(current + 1) % home.length].index;
    }
    if (click) {
      audio.unlock();
      const mate = input.clickTarget(world.state);
      const controlled = world.state.players.find((p) => p.controlled);
      if (mate && controlled && controlled.hasBall) {
        pass = true;
        passTarget = mate.index;
      } else {
        shoot = true;
        aimX = click.x;
        aimY = click.y;
      }
    }
    return { dx: dir.dx, dy: dir.dy, sprint: input.sprinting(), shoot, pass, passTarget, aimX, aimY, switchTo };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen plays an attract match behind the overlay.
      world.step(STEP, { dx: 0, dy: 0, sprint: false, shoot: false, pass: false, aimX: null, aimY: null, switchTo: null }, stepAI, true);
      return;
    }
    const control = buildControl();
    const events = world.step(STEP, control, stepAI, false);
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      audio.goal();
      const scorer = events & EVENT_GOAL_HOME ? 'Red Rovers' : 'Blue Bolts';
      announce(`Goal! ${scorer} score. ${world.state.scoreHome} — ${world.state.scoreAway}.`);
    }
    if (events & EVENT_WHISTLE) audio.whistle(1);
    if (events & EVENT_HALF_TIME) {
      audio.whistle(2);
      announce(`Half time. ${world.state.scoreHome} — ${world.state.scoreAway}.`);
    }
    if (events & EVENT_FULL_TIME) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the match run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Pitch. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

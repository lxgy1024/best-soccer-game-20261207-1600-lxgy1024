// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chase the ball, dribble up the pitch, shoot in range, pass when crowded), so the frame
// is what a short game really looks like and the same seed always gives the same frame.
import { HALF_SECONDS, PITCH, STEP, TEAMS } from './config.js';
import { EVENT_FULL_TIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, PHASE_FULL } from './world.js';
import { stepAI } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 300;

/** The autopilot's control for one step: chase the ball, or shoot when close to goal. */
function autopilot(state) {
  const controlled = state.players.find((p) => p.controlled);
  const ball = state.ball;
  if (!controlled) return { dx: 0, dy: 0, sprint: false, shoot: false, pass: false, aimX: null, aimY: null, switchTo: null };
  const dir = TEAMS[controlled.team].attackDir;
  const goalX = dir === 1 ? PITCH.x + PITCH.width : PITCH.x;
  const goalY = PITCH.y + PITCH.height / 2;
  let tx;
  let ty;
  let shoot = false;
  let pass = false;
  if (ball.owner === controlled) {
    tx = goalX;
    ty = goalY + (controlled.y < PITCH.y + PITCH.height / 2 ? -30 : 30);
    const dist = Math.hypot(goalX - controlled.x, goalY - controlled.y);
    if (dist < 300) shoot = true;
    else if (Math.hypot(ball.x - controlled.x, ball.y - controlled.y) < 1 && controlled.kickCooldown <= 0) pass = false;
  } else if (ball.owner !== null && ball.owner.team === controlled.team) {
    // A teammate has it: get open ahead of them.
    tx = ball.x + dir * 170;
    ty = ball.y + (controlled.index % 2 === 0 ? -110 : 110);
  } else {
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - controlled.x;
  const dy = ty - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  const sprint = len > 160;
  return {
    dx: len > 8 ? dx / len : 0,
    dy: len > 8 ? dy / len : 0,
    sprint,
    shoot,
    pass,
    aimX: goalX,
    aimY: goalY,
    switchTo: null,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best margin to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'end') {
    // Title screen over a live attract match: a few seconds of play, clock frozen.
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { dx: 0, dy: 0, sprint: false, shoot: false, pass: false, aimX: null, aimY: null, switchTo: null }, stepAI, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Play until the home team scores once (or the clock runs out), then frame the
    // celebration or the play just after it.
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      const events = world.step(STEP, autopilot(state), stepAI, false);
      if (events & EVENT_GOAL_HOME) break;
    }
    // If nobody scored yet, keep playing up to a full half for a goal.
    let extra = 0;
    while (state.scoreHome === 0 && state.scoreAway === 0 && extra < HALF_SECONDS / STEP) {
      world.step(STEP, autopilot(state), stepAI, false);
      extra += 1;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // End: play the whole match out — two halves, or first to three goals.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    const events = world.step(STEP, autopilot(state), stepAI, false);
    if (events & EVENT_FULL_TIME) break;
    if (state.phase === PHASE_FULL) break;
  }
  const margin = Math.abs(state.scoreHome - state.scoreAway);
  return { screen: SCREEN_OVER, best: margin };
}

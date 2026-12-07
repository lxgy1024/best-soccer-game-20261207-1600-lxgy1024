// The game's rules and state, with no drawing and no browser in it: two 5-a-side teams
// (4 outfield + goalkeeper each), the ball, kick-offs, goals, the match clock and the
// two halves. step() advances one fixed step and returns what happened as bit flags, so
// the caller can react (sound, banner, screen change) without the world knowing about
// screens. Nothing here allocates after createWorld returns.
//
// Formation (per team, in its own attacking half, x measured from its own goal):
//   GK at the goal line, 2 defenders, 2 midfielders, 1 striker up front.

import { BALL, CELEBRATION_SECONDS, FIELD, GOAL, HALF_SECONDS, PITCH, PLAYER, TEAMS, WIN_GOALS } from './config.js';
import { moveBall, movePlayer, playerTouchesBall } from './physics.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_WHISTLE = 16;
export const EVENT_FULL_TIME = 32;
export const EVENT_HALF_TIME = 64;

export const PHASE_KICKOFF = 0;
export const PHASE_PLAY = 1;
export const PHASE_CELEBRATE = 2;
export const PHASE_HALF = 3;
export const PHASE_FULL = 4;

const FORMATION = [
  // role, x (from own goal line), y (fraction of pitch height)
  { role: 'GK', x: 34, y: 0.5 },
  { role: 'DF', x: 210, y: 0.25 },
  { role: 'DF', x: 210, y: 0.75 },
  { role: 'MF', x: 380, y: 0.32 },
  { role: 'MF', x: 380, y: 0.68 },
  { role: 'FW', x: 520, y: 0.5 },
];

const NAMES_HOME = ['Rory', 'Milo', 'Finn', 'Jude', 'Ash', 'Kit'];
const NAMES_AWAY = ['Leo', 'Max', 'Sam', 'Noah', 'Eli', 'Zed'];

function makePlayer(team, index, random) {
  const spot = FORMATION[index];
  return {
    team,
    index,
    role: spot.role,
    name: (team === 'home' ? NAMES_HOME : NAMES_AWAY)[index],
    number: index + 1,
    x: 0, y: 0,
    vx: 0, vy: 0,
    homeX: 0, homeY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    kickCooldown: 0,
    controlled: false,
    hasBall: false,
    // AI steering, recomputed on think ticks.
    targetX: 0, targetY: 0,
    thinkTimer: random() * 0.25,
  };
}

export function createWorld(random) {
  const players = [];
  for (let i = 0; i < FORMATION.length; i += 1) {
    players.push(makePlayer('home', i, random));
    players.push(makePlayer('away', i, random));
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, trail: [], noPickup: 0 };
  const state = {
    players,
    ball,
    scoreHome: 0,
    scoreAway: 0,
    half: 1,
    clock: 0,
    phase: PHASE_KICKOFF,
    phaseTimer: 0,
    lastScorer: null,
    goalFlash: 0,
    shake: 0,
    kickoffTeam: 'home',
    controlledIndex: 4, // a midfielder starts under the player's thumb
    elapsed: 0,
  };

  function placeTeam(team, kickoff) {
    const dir = TEAMS[team].attackDir;
    const ownGoalX = dir === 1 ? PITCH.x : PITCH.x + PITCH.width;
    for (const p of players) {
      if (p.team !== team) continue;
      const spot = FORMATION[p.index];
      const fx = ownGoalX + dir * spot.x;
      const fy = PITCH.y + PITCH.height * spot.y;
      // The kick-off taker stands beside the ball at the centre spot.
      if (kickoff && p.index === 5) {
        p.x = PITCH.x + PITCH.width / 2 - dir * 30;
        p.y = PITCH.y + PITCH.height / 2 + 24;
      } else {
        p.x = fx;
        p.y = fy;
      }
      p.homeX = fx;
      p.homeY = fy;
      p.vx = 0; p.vy = 0;
      p.targetX = p.x; p.targetY = p.y;
      p.stamina = PLAYER.staminaMax;
      p.kickCooldown = 0;
      p.hasBall = false;
    }
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    placeTeam('home', team === 'home');
    placeTeam('away', team === 'away');
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
    ball.owner = null;
    ball.trail.length = 0;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 0.9;
    state.controlledIndex = 4;
    for (const p of players) p.controlled = p.team === 'home' && p.index === state.controlledIndex;
  }

  function reset() {
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.half = 1;
    state.clock = 0;
    state.elapsed = 0;
    state.lastScorer = null;
    state.goalFlash = 0;
    state.shake = 0;
    kickoff('home');
  }

  function scoreGoal(team) {
    if (team === 'home') state.scoreHome += 1;
    else state.scoreAway += 1;
    state.lastScorer = team;
    state.goalFlash = 1;
    state.shake = 1;
    state.phase = PHASE_CELEBRATE;
    state.phaseTimer = CELEBRATION_SECONDS;
    ball.vx = 0; ball.vy = 0; ball.owner = null;
    const events = team === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
    const finished = state.scoreHome >= WIN_GOALS || state.scoreAway >= WIN_GOALS;
    return { events, finished };
  }

  function endHalfOrMatch() {
    if (state.half === 1) {
      state.half = 2;
      state.clock = 0;
      state.phase = PHASE_HALF;
      state.phaseTimer = 2.2;
      return EVENT_HALF_TIME;
    }
    state.phase = PHASE_FULL;
    state.phaseTimer = 0;
    return EVENT_FULL_TIME;
  }

  /**
   * One fixed step. `control` is the player's input for this step (direction, sprint,
   * shoot, pass, pointer). `ai` is a function(state, dt) that steers the AI players.
   * With `attract` set (the title screen's backdrop) the ball is kicked about and nobody
   * scores: the match clock and the score stay frozen.
   */
  function step(dt, control, ai, attract) {
    let events = 0;
    state.elapsed += dt;

    if (state.phase === PHASE_CELEBRATE) {
      state.phaseTimer -= dt;
      state.goalFlash = Math.max(0, state.goalFlash - dt / CELEBRATION_SECONDS);
      state.shake = Math.max(0, state.shake - dt * 1.6);
      moveBall(ball, dt, true);
      if (state.phaseTimer <= 0) {
        const loser = state.lastScorer === 'home' ? 'away' : 'home';
        kickoff(loser);
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === PHASE_HALF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        kickoff(state.scoreHome > state.scoreAway ? 'away' : 'home');
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === PHASE_FULL) return events;
    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_WHISTLE;
      }
    }

    if (state.phase === PHASE_PLAY && !attract) {
      state.clock += dt;
      if (state.clock >= HALF_SECONDS) events |= endHalfOrMatch();
    }

    // --- the player-controlled outfielder -------------------------------------
    const controlled = players.find((p) => p.controlled);
    if (controlled && state.phase === PHASE_PLAY) {
      const kicked = movePlayer(controlled, control.dx, control.dy, control.sprint, dt);
      if (kicked) events |= 0; // movement itself makes no sound
      if (control.shoot) {
        const power = shoot(controlled, control.aimX, control.aimY);
        if (power > 0) events |= EVENT_KICK;
      } else if (control.pass) {
        const passed = pass(controlled, control.passTarget);
        if (passed) events |= EVENT_PASS;
      }
      if (control.switchTo !== null && control.switchTo !== undefined) {
        switchControl(control.switchTo);
      }
    }

    // --- AI steers everyone else ----------------------------------------------
    if (ai) ai(state, dt, attract);

    // --- the ball --------------------------------------------------------------
    if (ball.noPickup > 0) ball.noPickup -= dt;
    if (state.phase === PHASE_PLAY || attract) {
      // In the title screen's attract match the ball cannot score: free = attract.
      const goal = moveBall(ball, dt, attract);
      if (goal === 'home') {
        const scored = scoreGoal('home');
        events |= scored.events;
        if (scored.finished) { state.phase = PHASE_FULL; events |= EVENT_FULL_TIME; }
      } else if (goal === 'away') {
        const scored = scoreGoal('away');
        events |= scored.events;
        if (scored.finished) { state.phase = PHASE_FULL; events |= EVENT_FULL_TIME; }
      }
    }

    // --- ball pickup: the nearest player of either team claims a loose ball ----
    // A just-kicked ball cannot be reclaimed for a moment, so the shooter cannot
    // instantly take their own shot back.
    if (ball.owner === null && ball.noPickup <= 0 && state.phase === PHASE_PLAY) {
      for (const p of players) {
        if (playerTouchesBall(p, ball)) {
          ball.owner = p;
          p.hasBall = true;
          break;
        }
      }
    }
    // A dribbling ball rides at its owner's feet.
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + Math.sign(o.vx || TEAMS[o.team].attackDir) * 18;
      ball.y = o.y + 16;
      ball.vx = 0; ball.vy = 0;
      ball.z = 0; ball.vz = 0;
    }

    // --- auto-switch: control passes to the home player nearest the ball -------
    if (state.phase === PHASE_PLAY && ball.owner && ball.owner.team === 'home' && !ball.owner.controlled) {
      switchControl(ball.owner.index);
    } else if (state.phase === PHASE_PLAY && ball.owner === null) {
      let nearest = null;
      let nearestD = Infinity;
      for (const p of players) {
        if (p.team !== 'home' || p.role === 'GK') continue;
        const d = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
        if (d < nearestD) { nearestD = d; nearest = p; }
      }
      if (nearest && !nearest.controlled) switchControl(nearest.index);
    }
    return events;
  }

  function switchControl(index) {
    for (const p of players) p.controlled = false;
    const next = players.find((p) => p.team === 'home' && p.index === index);
    if (next) {
      next.controlled = true;
      state.controlledIndex = index;
    }
  }

  /** Shoot toward (aimX, aimY); returns the shot power, or 0 when there was no ball to hit. */
  function shoot(player, aimX, aimY) {
    if (!player.hasBall || player.kickCooldown > 0) return 0;
    const dir = TEAMS[player.team].attackDir;
    const goalX = dir === 1 ? PITCH.x + PITCH.width : PITCH.x;
    const goalY = PITCH.y + PITCH.height / 2;
    const tx = aimX !== null && aimX !== undefined ? aimX : goalX;
    const ty = aimY !== null && aimY !== undefined ? aimY : goalY + (random() - 0.5) * 60;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const power = PLAYER.kickPower * (0.9 + random() * 0.2);
    ball.owner = null;
    player.hasBall = false;
    ball.noPickup = 0.3;
    ball.vx = (dx / len) * power;
    ball.vy = (dy / len) * power;
    // Shots rise off the turf, but stay low enough for a goalkeeper to reach:
    // a ball above z 26 cannot be claimed (see playerTouchesBall), and the old
    // rise of 160-280 peaked near z 43, so every shot sailed over the keeper
    // and every match ended 3-0 within seconds. This rise peaks near z 16.
    ball.vz = 90 + random() * 70;
    player.kickCooldown = 0.45;
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaKickCost);
    return power;
  }

  /** Pass to the best home teammate in the aim direction (or the nearest one). Returns true if passed. */
  function pass(player, target) {
    if (!player.hasBall || player.kickCooldown > 0) return false;
    let mate = null;
    if (target !== null && target !== undefined) {
      mate = players.find((p) => p.team === player.team && p.index === target);
    }
    if (!mate) {
      let bestScore = -Infinity;
      for (const p of players) {
        if (p.team !== player.team || p === player) continue;
        const d = Math.hypot(p.x - player.x, p.y - player.y);
        const forward = (p.x - player.x) * TEAMS[player.team].attackDir;
        const score = forward * 0.6 - d * 0.4 + (p.role === 'FW' ? 30 : 0);
        if (score > bestScore) { bestScore = score; mate = p; }
      }
    }
    if (!mate) return false;
    const dx = mate.x - ball.x;
    const dy = mate.y - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.owner = null;
    player.hasBall = false;
    ball.noPickup = 0.3;
    ball.vx = (dx / len) * PLAYER.passPower;
    ball.vy = (dy / len) * PLAYER.passPower;
    ball.vz = 40;
    player.kickCooldown = 0.35;
    return true;
  }

  // The AI steers through the world's own kick actions.
  state.world = { shoot, pass };

  reset();
  return { state, reset, step, kickoff, switchControl, shoot, pass };
}

export { FIELD, GOAL, PITCH };

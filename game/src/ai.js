// The simple brains for everyone the player does not control: teammates who support
// the ball carrier, opponents who press and mark, and goalkeepers who guard the line
// and dive at shots. Each AI player rethinks its target a few times a second and then
// just runs toward it; shooting and passing reuse the world's own kick actions.

import { AI, GOAL, PITCH, PLAYER, TEAMS } from './config.js';
import { movePlayer, separatePlayers } from './physics.js';

function goalCentre(team) {
  const dir = TEAMS[team].attackDir;
  return {
    x: dir === 1 ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH.y + PITCH.height / 2,
  };
}

function ownGoalCentre(team) {
  const dir = TEAMS[team].attackDir;
  return {
    x: dir === 1 ? PITCH.x : PITCH.x + PITCH.width,
    y: PITCH.y + PITCH.height / 2,
  };
}

/** Where an outfield player should stand when its team does not have the ball. */
function defensiveSpot(player, ball) {
  const own = ownGoalCentre(player.team);
  const dir = TEAMS[player.team].attackDir;
  // Halfway between home spot and the ball, biased toward the own goal.
  const t = player.role === 'DF' ? 0.55 : 0.4;
  return {
    x: player.homeX + (ball.x - player.homeX) * t,
    y: player.homeY + (ball.y - player.homeY) * t,
    clamp: true,
    stayGoalSide: own,
    dir,
  };
}

/** Pick a target for one AI player. Runs on its think tick only. */
function think(player, state) {
  const ball = state.ball;
  const dir = TEAMS[player.team].attackDir;
  const attackGoal = goalCentre(player.team);
  const ownGoal = ownGoalCentre(player.team);
  const hasBall = ball.owner === player;
  const teamHasBall = ball.owner !== null && ball.owner.team === player.team;

  if (player.role === 'GK') {
    // A goalkeeper who has just claimed the ball must play it out: the
    // outfield branches below never run for a keeper, so without this the
    // keeper stood on the goal line holding the ball and the match stalled.
    if (hasBall) {
      player.wantPass = true;
      return;
    }
    // Shuffle along the goal line tracking the ball, stepping out for close balls.
    const ballDist = Math.hypot(ball.x - ownGoal.x, ball.y - ownGoal.y);
    const stepOut = ballDist < 320 ? Math.min(90, 320 - ballDist) * 0.45 : 14;
    player.targetX = ownGoal.x + dir * stepOut;
    player.targetY = ownGoal.y + (ball.y - ownGoal.y) * 0.42;
    player.targetX = Math.max(PITCH.x + 20, Math.min(PITCH.x + PITCH.width - 20, player.targetX));
    player.targetY = Math.max(PITCH.y + 40, Math.min(PITCH.y + PITCH.height - 40, player.targetY));
    return;
  }

  if (hasBall) {
    // Dribble up the pitch; shoot when in range, pass when crowded.
    const distToGoal = Math.hypot(attackGoal.x - player.x, attackGoal.y - player.y);
    const crowded = state.players.some(
      (p) => p.team !== player.team && Math.hypot(p.x - player.x, p.y - player.y) < 70,
    );
    if (distToGoal < AI.shotRange) {
      player.wantShoot = true;
    } else if (crowded) {
      player.wantPass = true;
    }
    player.targetX = attackGoal.x;
    player.targetY = attackGoal.y + (player.y < PITCH.y + PITCH.height / 2 ? -40 : 40);
    return;
  }

  if (teamHasBall) {
    // Support: spread out ahead of the carrier, one runner toward the goal.
    const carrier = ball.owner;
    if (player.role === 'FW') {
      player.targetX = attackGoal.x - dir * 130;
      player.targetY = PITCH.y + PITCH.height * (carrier.y < PITCH.y + PITCH.height / 2 ? 0.72 : 0.28);
    } else {
      player.targetX = carrier.x + dir * AI.supportDistance;
      player.targetY = carrier.y + (player.index % 2 === 0 ? -120 : 120);
    }
    player.targetX = Math.max(PITCH.x + 30, Math.min(PITCH.x + PITCH.width - 30, player.targetX));
    player.targetY = Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.height - 30, player.targetY));
    return;
  }

  // Defending: the nearest outfielder presses the ball, the rest hold shape.
  // The presser chases a loose ball as well as a carrier: before, nobody
  // chased a free ball, so the away team stood off every rebound and every
  // loose ball fell to the player by default.
  const isPresser = state.players
    .filter((p) => p.team === player.team && p.role !== 'GK')
    .reduce((best, p) => {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      return d < best.d ? { p, d } : best;
    }, { p: null, d: Infinity }).p === player;
  if (isPresser) {
    player.targetX = ball.x;
    player.targetY = ball.y;
  } else {
    const spot = defensiveSpot(player, ball);
    player.targetX = spot.x;
    player.targetY = spot.y;
  }
}

/**
 * Steer every uncontrolled player for one step. `attract` is the title screen: the
 * players chase the ball and the world never scores, so the backdrop stays lively.
 */
export function stepAI(state, dt, attract) {
  const ball = state.ball;
  for (const player of state.players) {
    if (player.controlled) continue;
    player.thinkTimer -= dt;
    if (player.thinkTimer <= 0) {
      player.thinkTimer = AI.thinkInterval;
      think(player, state);
    }
    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const dist = Math.hypot(dx, dy);
    const sprint = player.role !== 'GK' && dist > 200 && player.stamina > 40;
    if (dist > 6) {
      movePlayer(player, dx / (dist || 1), dy / (dist || 1), sprint, dt);
    } else {
      movePlayer(player, 0, 0, false, dt);
    }

    // An AI carrier shoots or passes when its think step said so.
    if (ball.owner === player) {
      if (player.wantShoot) {
        player.wantShoot = false;
        state.world.shoot(player, null, null);
      } else if (player.wantPass) {
        player.wantPass = false;
        state.world.pass(player, null);
      }
    }
    // A goalkeeper dives at a fast ball heading for its goal.
    if (player.role === 'GK' && ball.owner === null && Math.hypot(ball.vx, ball.vy) > 420) {
      const own = ownGoalCentre(player.team);
      const toGoal = Math.hypot(ball.x - own.x, ball.y - own.y);
      if (toGoal < 260) {
        player.targetX = ball.x;
        player.targetY = ball.y;
      }
    }
  }

  // Players cannot overlap: push each pair apart once per step.
  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      separatePlayers(state.players[i], state.players[j]);
    }
  }
  // Goalkeepers may not leave their own penalty area.
  for (const player of state.players) {
    if (player.role !== 'GK') continue;
    const dir = TEAMS[player.team].attackDir;
    const boxX = dir === 1 ? PITCH.x : PITCH.x + PITCH.width - 150;
    player.x = Math.max(boxX, Math.min(boxX + 150, player.x));
    player.y = Math.max(PITCH.y + (PITCH.height - 320) / 2, Math.min(PITCH.y + (PITCH.height + 320) / 2, player.y));
  }
}

export { GOAL, PLAYER };

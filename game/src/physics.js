// Ball and player movement: friction, bouncing off the posts, goal-mouth detection,
// dribbling and the simple circle collisions between players. Pure numbers, no drawing
// and no browser in here.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advance the ball one step. Returns 'home' or 'away' when it crossed that team's goal
 * line inside the mouth, otherwise null. The goals sit on the pitch's left/right edges;
 * the posts are small circles the ball bounces off. `free` skips goal detection (used
 * while a goal is being celebrated).
 */
export function moveBall(ball, dt, free) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;

  // A shot in the air rises then falls back to the turf.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }

  // Trail for the renderer: a short history of where the fast ball has been.
  if (Math.hypot(ball.vx, ball.vy) > 320) {
    ball.trail.unshift({ x: ball.x, y: ball.y });
    if (ball.trail.length > 8) ball.trail.pop();
  } else if (ball.trail.length > 0) {
    ball.trail.pop();
  }

  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const goalTop = PITCH.y + PITCH.height / 2 - GOAL.height / 2;
  const goalBottom = PITCH.y + PITCH.height / 2 + GOAL.height / 2;
  const inMouth = ball.y > goalTop && ball.y < goalBottom;

  // Goal detection first: inside the mouth, crossing the line is a goal.
  if (!free && ball.z < 40) {
    if (ball.x - BALL.radius <= left && inMouth) return 'away';
    if (ball.x + BALL.radius >= right && inMouth) return 'home';
  }

  // The goal frame: posts bounce, the net behind the mouth catches the ball.
  const postR = 6;
  const posts = [
    { x: left, y: goalTop }, { x: left, y: goalBottom },
    { x: right, y: goalTop }, { x: right, y: goalBottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const min = BALL.radius + postR;
    if (d > 0 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx * BALL.bounce;
        ball.vy -= 2 * dot * ny * BALL.bounce;
      }
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
    }
  }

  // Walls: the touchlines and the goal line outside the mouth bounce the ball back.
  if (ball.y - BALL.radius < top) { ball.y = top + BALL.radius; ball.vy = Math.abs(ball.vy) * BALL.bounce; }
  if (ball.y + BALL.radius > bottom) { ball.y = bottom - BALL.radius; ball.vy = -Math.abs(ball.vy) * BALL.bounce; }
  if (!inMouth || free) {
    if (ball.x - BALL.radius < left) { ball.x = left + BALL.radius; ball.vx = Math.abs(ball.vx) * BALL.bounce; }
    if (ball.x + BALL.radius > right) { ball.x = right + BALL.radius; ball.vx = -Math.abs(ball.vx) * BALL.bounce; }
  } else {
    // Inside the net: stop at the back of the goal.
    if (ball.x < left - GOAL.depth) { ball.x = left - GOAL.depth; ball.vx = 0; }
    if (ball.x > right + GOAL.depth) { ball.x = right + GOAL.depth; ball.vx = 0; }
  }
  return null;
}

/**
 * Move one player toward a direction (-1..1 each axis), with acceleration, sprinting
 * and stamina. Returns true when the player is sprinting.
 */
export function movePlayer(player, dx, dy, sprint, dt) {
  const len = Math.hypot(dx, dy);
  const wantSprint = sprint && len > 0.1 && player.stamina > 1;
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (len > 0.01) {
    const nx = dx / len;
    const ny = dy / len;
    player.vx += nx * PLAYER.accel * dt;
    player.vy += ny * PLAYER.accel * dt;
    const v = Math.hypot(player.vx, player.vy);
    if (v > speed) {
      player.vx = (player.vx / v) * speed;
      player.vy = (player.vy / v) * speed;
    }
  } else {
    const drag = Math.max(0, 1 - 8 * dt);
    player.vx *= drag;
    player.vy *= drag;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
  player.y = clamp(player.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);

  if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);
  player.sprinting = wantSprint;
  if (player.kickCooldown > 0) player.kickCooldown -= dt;
  return wantSprint;
}

/** True when a player is close enough to claim a loose ball. */
export function playerTouchesBall(player, ball) {
  const dx = player.x - ball.x;
  const dy = player.y - ball.y;
  return dx * dx + dy * dy < (PLAYER.radius + BALL.radius + 6) ** 2 && ball.z < 26;
}

/** Push two overlapping players apart so they cannot stand inside each other. */
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = PLAYER.radius * 2;
  if (d > 0 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
  }
}

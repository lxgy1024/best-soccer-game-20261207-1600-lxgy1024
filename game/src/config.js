// Every tuning number and colour for Pocket Pitch in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle the ball and players live in (inside the canvas margins). */
export const PITCH = { x: 60, y: 70, width: 1160, height: 580 };
export const GOAL = { width: 26, height: 190, depth: 30 };
export const PENALTY = { width: 150, height: 320 };
export const CENTRE_R = 90;

/** A match is two halves of this many seconds; first to WIN_GOALS also ends it early. */
export const HALF_SECONDS = 60;
export const WIN_GOALS = 3;

export const PLAYER = {
  radius: 15,
  walkSpeed: 300,
  sprintSpeed: 430,
  accel: 2600,
  kickPower: 640,
  passPower: 470,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRecover: 20,
  staminaKickCost: 8,
};

export const BALL = {
  radius: 9,
  friction: 0.55,
  bounce: 0.62,
  maxSpeed: 980,
  /** How strongly a dribbled ball sticks to its owner's feet. */
  dribblePull: 14,
};

export const AI = {
  /** Seconds between AI decisions for outfield players. */
  thinkInterval: 0.25,
  pressRadius: 240,
  supportDistance: 170,
  keeperReaction: 0.35,
  shotRange: 320,
};

/** Seconds a goal celebration lasts before the kick-off reset. */
export const CELEBRATION_SECONDS = 2.6;

export const TEAMS = {
  home: { name: 'Red Rovers', short: 'ROV', shirt: '#e0393e', shorts: '#ffffff', trim: '#ffffff', attackDir: 1 },
  away: { name: 'Blue Bolts', short: 'BLT', shirt: '#2f6fe0', shorts: '#101820', trim: '#ffffff', attackDir: -1 },
};

export const PALETTE = {
  backdrop: '#0c1f14',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  ball: '#f5f5f0',
  ballShadow: 'rgba(0,0,0,0.35)',
  panel: 'rgba(10, 26, 16, 0.82)',
  text: '#f2f7f2',
  muted: '#a8c4ae',
  gold: '#f2c94c',
  banner: '#ffd23e',
  home: '#e0393e',
  away: '#2f6fe0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest win margin) is kept between visits (this browser only). */
export const BEST_KEY = 'pocket-pitch.best';

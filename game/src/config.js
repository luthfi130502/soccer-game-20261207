// Ember Strikers — shared constants for the pitch, the teams and the match.
// Every number the game runs on lives here so tuning never touches the logic.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside a crowd ring; the crowd fills the border around it.
export const PITCH = {
  left: 96,
  top: 84,
  right: 1184,
  bottom: 636,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get centreX() { return (this.left + this.right) / 2; },
  get centreY() { return (this.top + this.bottom) / 2; },
};

export const GOAL = {
  mouth: 150, // height of the opening in the goal line
  depth: 26, // how far the net pocket reaches past the line
  post: 5,
};

// A full match, in real seconds. The clock on the scoreboard counts up to it.
export const MATCH_SECONDS = 120;

// Fixed simulation step; the loop runs the world in these slices.
export const STEP = 1 / 60;

// How far a kickoff pause lasts after a goal, in seconds.
export const KICKOFF_PAUSE = 1.6;

export const BALL = {
  radius: 9,
  friction: 0.4, // velocity lost per second while rolling
  stopSpeed: 6, // below this the ball is treated as still
  maxSpeed: 780,
  // A shot lifts the ball; lift is a visual height in pixels, not a third axis.
  maxLift: 26,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 305,
  tiredSpeed: 165, // sprinting on empty stamina
  turnRate: 14, // how fast a player can change heading, radians per second
  kickRange: 26, // how close the ball must be to kick it
  trapRange: 30, // how close the ball must be to trap a loose ball
  staminaMax: 100,
  sprintDrain: 26, // stamina per second while sprinting
  staminaRegen: 13, // stamina per second while not sprinting
  // A player with the ball dribbles a touch slower than a free runner.
  dribbleFactor: 0.88,
};

export const TEAM = {
  ember: {
    name: 'Ember',
    short: 'EMB',
    shirt: '#e8491d',
    shorts: '#23232e',
    socks: '#e8491d',
    trim: '#ffd23f',
  },
  azure: {
    name: 'Azure',
    short: 'AZU',
    shirt: '#1d6fe8',
    shorts: '#f2f2f2',
    socks: '#1d6fe8',
    trim: '#9fd8ff',
  },
};

// The two teams' home ends: Ember defends the left goal and attacks right.
export const HOME_END = { ember: -1, azure: 1 };

export const SHOT = {
  // How hard a shot leaves the foot, and how far out a shooter still tries one.
  power: 740,
  range: 320,
  // A pass is softer and aimed at a teammate's feet.
  passPower: 430,
  passLead: 0.25, // seconds of the receiver's run the pass leads by
};

export const AI = {
  chaseRange: 340, // an outfield player only chases a loose ball this close
  pressDistance: 60, // how close a presser gets before it jockeys
  shootChance: 2.0, // per second, an AI in range and on target takes the shot
  passChance: 0.55, // per second, a pressured AI carrier looks for a pass
  keeperReach: 16, // how far a keeper lunges to smother a ball
  keeperSpeed: 175,
};

export const CROWD_ROWS = 3;
export const CONFETTI_COUNT = 160;

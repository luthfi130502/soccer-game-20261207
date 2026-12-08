// The ball: position, velocity, a little lift on shots, and the goal check.
// It knows the pitch and the goals, nothing about the players.

import { BALL, GOAL, PITCH } from './config.js';

export const GOAL_NONE = 0;
export const GOAL_EMBER = 1; // scored into Azure's goal: Ember's goal
export const GOAL_AZURE = 2; // scored into Ember's goal: Azure's goal

export function createBall() {
  return {
    x: PITCH.centreX,
    y: PITCH.centreY,
    vx: 0,
    vy: 0,
    lift: 0, // visual height in pixels while a shot is in the air
    liftSpeed: 0,
    lastTouch: null, // 'ember' | 'azure' | null
    moving: false,
  };
}

export function resetBall(ball) {
  ball.x = PITCH.centreX;
  ball.y = PITCH.centreY;
  ball.vx = 0;
  ball.vy = 0;
  ball.lift = 0;
  ball.liftSpeed = 0;
  ball.lastTouch = null;
  ball.moving = false;
}

export function kickBall(ball, dx, dy, power, lift, team) {
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(power, BALL.maxSpeed);
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.lift = 0;
  ball.liftSpeed = lift;
  ball.lastTouch = team;
  ball.moving = true;
}

export function trapBall(ball) {
  ball.vx *= 0.25;
  ball.vy *= 0.25;
  ball.liftSpeed = 0;
}

// Advance the ball one step. Returns GOAL_EMBER / GOAL_AZURE when it crosses
// a goal line inside the mouth, else GOAL_NONE.
export function stepBall(ball, dt) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 0) {
    const next = speed * Math.exp(-BALL.friction * dt);
    const keep = next / speed;
    ball.vx *= keep;
    ball.vy *= keep;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Lift rises, then falls back to the ground.
  if (ball.lift > 0 || ball.liftSpeed !== 0) {
    ball.lift += ball.liftSpeed * dt;
    ball.liftSpeed -= 90 * dt;
    if (ball.lift <= 0) {
      ball.lift = 0;
      ball.liftSpeed = 0;
    }
    if (ball.lift > BALL.maxLift) ball.lift = BALL.maxLift;
  }

  const leftMouthTop = PITCH.centreY - GOAL.mouth / 2;
  const leftMouthBottom = PITCH.centreY + GOAL.mouth / 2;
  const inMouth = ball.y > leftMouthTop && ball.y < leftMouthBottom;

  // A goal is the whole ball over the line inside the mouth: the net's back
  // wall stops the ball just past it, so the line itself is the test.
  if (ball.x + BALL.radius < PITCH.left && inMouth) return GOAL_AZURE;
  if (ball.x - BALL.radius > PITCH.right && inMouth) return GOAL_EMBER;

  // Walls: the ball bounces off every edge except inside a goal mouth,
  // where it may travel into the net and stop against the pocket back.
  const top = PITCH.top + BALL.radius;
  const bottom = PITCH.bottom - BALL.radius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * 0.55;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  if (!inMouth) {
    if (ball.x < PITCH.left + BALL.radius) {
      ball.x = PITCH.left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x > PITCH.right - BALL.radius) {
      ball.x = PITCH.right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  } else {
    // Inside the mouth the net's back wall stops the ball.
    if (ball.x < PITCH.left - GOAL.depth + BALL.radius) {
      ball.x = PITCH.left - GOAL.depth + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.2;
    } else if (ball.x > PITCH.right + GOAL.depth - BALL.radius) {
      ball.x = PITCH.right + GOAL.depth - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.2;
    }
  }

  ball.moving = Math.hypot(ball.vx, ball.vy) > BALL.stopSpeed;
  return GOAL_NONE;
}

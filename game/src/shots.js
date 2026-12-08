// Screenshot scenes behind ?shot=start|play|end. Each one plays the real
// match forward from a fresh kickoff for a fixed number of steps, steered by
// a simple autopilot that drives the human team's controlled player, so the
// frame is what a real game looks like and the same seed gives the same frame.

import { PITCH, SHOT, STEP } from './config.js';
import { controlledPlayer, PHASE_GOAL, PHASE_OVER, PHASE_PLAY, startMatch, stepMatch } from './match.js';
import { doPass, doShoot, stepPlayers } from './players.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_IDLE_SECONDS = 2;
const PLAY_SECONDS = 45;

// A fake keyboard that steers the controlled player toward a target.
function autopilotInput(match) {
  return {
    direction() {
      const controlled = controlledPlayer(match);
      if (!controlled) return [0, 0];
      let tx;
      let ty;
      if (match.carrier === controlled) {
        // Dribble at the goal we attack, arcing away from the nearest
        // opponent instead of running straight into the press.
        const goalX = controlled.team === 'ember' ? PITCH.right : PITCH.left;
        const nearest = match.teams.azure.reduce((a, b) =>
          (Math.hypot(a.x - controlled.x, a.y - controlled.y) < Math.hypot(b.x - controlled.x, b.y - controlled.y) ? a : b));
        const awayX = controlled.x - nearest.x;
        const awayY = controlled.y - nearest.y;
        const awayLen = Math.hypot(awayX, awayY) || 1;
        tx = goalX + (awayX / awayLen) * 70;
        ty = PITCH.centreY + (awayY / awayLen) * 70;
      } else {
        tx = match.ball.x;
        ty = match.ball.y;
      }
      const dx = tx - controlled.x;
      const dy = ty - controlled.y;
      const len = Math.hypot(dx, dy);
      if (len < 6) return [0, 0];
      return [dx / len, dy / len];
    },
    sprinting() {
      const controlled = controlledPlayer(match);
      if (!controlled) return false;
      return Math.hypot(match.ball.x - controlled.x, match.ball.y - controlled.y) > 200;
    },
    takeActions() {
      return 0;
    },
  };
}

// After each step, let the autopilot kick when the moment is right.
// Rates are per second: the autopilot is checked once a step.
function autopilotKick(match, skill) {
  const controlled = controlledPlayer(match);
  if (!controlled || match.carrier !== controlled) return;
  const goalX = controlled.team === 'ember' ? PITCH.right : PITCH.left;
  const distToGoal = Math.hypot(goalX - controlled.x, PITCH.centreY - controlled.y);
  if (distToGoal < SHOT.range && match.rng.next() < skill.shoot * STEP) {
    doShoot(controlled, match.ball, match.rng);
    return;
  }
  const pressed = match.teams.azure.some((o) => Math.hypot(o.x - controlled.x, o.y - controlled.y) < 55);
  if (pressed && match.rng.next() < skill.pass * STEP) {
    doPass(controlled, match.ball, match.teams.ember, match.teams.azure, match.rng);
  }
}

function simulate(match, seconds, skill) {
  const input = autopilotInput(match);
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (match.phase === PHASE_OVER) break;
    stepMatch(match, stepPlayers, controlledPlayer(match), input, STEP);
    if (match.phase === PHASE_PLAY) autopilotKick(match, skill);
  }
}

/**
 * Set `match` to the named scene and return the screen to draw over it.
 * start: the title screen over a settled kickoff. play: mid-match.
 * end: the full-time screen after a whole match.
 */
export function stageShot(name, match) {
  startMatch(match);
  if (name !== 'play' && name !== 'end') {
    match.phase = 'title';
    const input = autopilotInput(match);
    const steps = Math.floor(START_IDLE_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      stepPlayers(match.teams, match.ball, match.carrier, null, input, STEP, match.rng, true);
    }
    return { screen: SCREEN_TITLE };
  }
  const skill = name === 'end'
    ? { shoot: 1.2, pass: 0.8 }
    : { shoot: 2.0, pass: 1.2 };
  match.phase = PHASE_PLAY;
  simulate(match, name === 'end' ? 130 : PLAY_SECONDS, skill);
  if (match.phase === PHASE_GOAL) {
    // Let the celebration finish so the frame is live play, not a banner.
    simulate(match, 2.5, skill);
  }
  if (match.phase === PHASE_OVER || name === 'end') return { screen: SCREEN_OVER };
  return { screen: SCREEN_PLAY };
}

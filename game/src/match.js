// The match itself: the clock, the score, kickoffs, goals and the final
// whistle. It owns the ball's carrier and the crowd's mood.

import { CONFETTI_COUNT, KICKOFF_PAUSE, MATCH_SECONDS, PITCH, PLAYER, STEP } from './config.js';
import { createBall, GOAL_AZURE, GOAL_EMBER, GOAL_NONE, resetBall, stepBall } from './ball.js';
import { createRandom } from './random.js';
import { createTeam, nearestToBall, resetTeamPositions } from './players.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

export function createMatch(seed) {
  const rng = createRandom(seed);
  const match = {
    rng,
    seed,
    ball: createBall(),
    teams: {
      ember: createTeam('ember', rng),
      azure: createTeam('azure', rng),
    },
    phase: PHASE_TITLE,
    clock: 0,
    score: { ember: 0, azure: 0 },
    carrier: null,
    kickoffTeam: 'ember',
    goalTimer: 0,
    lastGoalTeam: null,
    // Crowd excitement 0..1: spikes on a goal, decays slowly after.
    excitement: 0.25,
    confetti: [],
    events: [],
    overReason: '',
  };
  resetPositionsForKickoff(match);
  return match;
}

function resetPositionsForKickoff(match) {
  resetTeamPositions(match.teams.ember, match.kickoffTeam);
  resetTeamPositions(match.teams.azure, match.kickoffTeam);
  resetBall(match.ball);
  match.carrier = null;
}

export function startMatch(match) {
  match.clock = 0;
  match.score = { ember: 0, azure: 0 };
  match.kickoffTeam = 'ember';
  match.phase = PHASE_PLAY;
  match.goalTimer = 0;
  match.lastGoalTeam = null;
  match.excitement = 0.3;
  match.confetti = [];
  match.events = [];
  match.overReason = '';
  resetPositionsForKickoff(match);
}

function spawnConfetti(match, team) {
  const fromLeft = team === 'ember';
  match.confetti = [];
  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    match.confetti.push({
      x: fromLeft ? PITCH.left + 40 : PITCH.right - 40,
      y: PITCH.centreY + match.rng.range(-90, 90),
      vx: match.rng.range(40, 190) * (fromLeft ? 1 : -1),
      vy: match.rng.range(-160, -40),
      size: match.rng.range(3, 7),
      color: match.rng.pick(['#ffd23f', '#ffffff', '#e8491d', '#1d6fe8', '#7CFC9A']),
      spin: match.rng.range(-6, 6),
      angle: match.rng.range(0, Math.PI * 2),
      life: match.rng.range(1.2, 2.2),
    });
  }
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.lastGoalTeam = scoringTeam;
  match.kickoffTeam = scoringTeam === 'ember' ? 'azure' : 'ember';
  match.phase = PHASE_GOAL;
  match.goalTimer = KICKOFF_PAUSE;
  match.excitement = 1;
  match.events.push({ type: 'goal', team: scoringTeam, at: match.clock });
  spawnConfetti(match, scoringTeam);
}

// Who, if anyone, has the ball under control right now?
function resolveCarrier(match) {
  const ball = match.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 300) {
    match.carrier = null;
    return;
  }
  let best = null;
  let bestDist = Infinity;
  for (const teamKey of ['ember', 'azure']) {
    for (const p of match.teams[teamKey]) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  // A carrier keeps the ball while they stay close to it: a challenger only
  // takes over by getting clearly nearer, so a dribble is not stolen by a
  // player brushing past.
  if (match.carrier) {
    const carrierDist = Math.hypot(match.carrier.x - ball.x, match.carrier.y - ball.y);
    if (carrierDist < PLAYER.trapRange && bestDist > carrierDist - 10) return;
  }
  if (best && bestDist < PLAYER.trapRange) {
    if (match.carrier !== best) {
      ball.vx *= 0.3;
      ball.vy *= 0.3;
    }
    match.carrier = best;
  } else if (bestDist > PLAYER.kickRange + 14) {
    match.carrier = null;
  }
}

// Glue a carried ball to its carrier's feet.
function dribbleBall(match) {
  const carrier = match.carrier;
  if (!carrier) return;
  const ball = match.ball;
  const ahead = 20;
  ball.x = carrier.x + Math.cos(carrier.heading) * ahead;
  ball.y = carrier.y + Math.sin(carrier.heading) * ahead;
  ball.vx = carrier.vx;
  ball.vy = carrier.vy;
  ball.lastTouch = carrier.team;
}

// Step the confetti and the crowd's mood.
function stepEffects(match, dt) {
  match.excitement = Math.max(0.25, match.excitement - dt * 0.12);
  for (const c of match.confetti) {
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 320 * dt;
    c.angle += c.spin * dt;
  }
  match.confetti = match.confetti.filter((c) => c.life > 0 && c.y < PITCH.bottom + 30);
}

// Advance the match one fixed step. `stepPlayers` is injected by main.js so
// this file never imports the input layer.
export function stepMatch(match, stepPlayersFn, human, input, dt) {
  if (match.phase === PHASE_GOAL) {
    match.goalTimer -= dt;
    stepEffects(match, dt);
    if (match.goalTimer <= 0) {
      resetPositionsForKickoff(match);
      match.phase = PHASE_PLAY;
    }
    return;
  }
  if (match.phase !== PHASE_PLAY) return;

  match.clock += dt;
  stepPlayersFn(match.teams, match.ball, match.carrier, human, input, dt, match.rng);
  resolveCarrier(match);
  dribbleBall(match);
  const goal = stepBall(match.ball, dt);
  if (goal === GOAL_EMBER) onGoal(match, 'ember');
  else if (goal === GOAL_AZURE) onGoal(match, 'azure');
  stepEffects(match, dt);

  if (match.clock >= MATCH_SECONDS) {
    match.clock = MATCH_SECONDS;
    match.phase = PHASE_OVER;
    const e = match.score.ember;
    const a = match.score.azure;
    match.overReason = e > a ? 'Ember win the derby!' : a > e ? 'Azure take the derby.' : 'Honours even — a draw.';
    match.events.push({ type: 'fulltime', at: match.clock });
  }
}

// The human team's controlled player: the carrier when Ember have it, else
// the nearest Ember outfielder to the ball.
export function controlledPlayer(match) {
  if (match.carrier && match.carrier.team === 'ember') return match.carrier;
  const outfield = match.teams.ember.filter((p) => p.role !== 'gk');
  return nearestToBall(outfield, match.ball).player;
}

export function formatClock(seconds) {
  const total = Math.floor(seconds);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function matchResult(match) {
  const e = match.score.ember;
  const a = match.score.azure;
  if (e > a) return 'win';
  if (a > e) return 'lose';
  return 'draw';
}

export { STEP };

// The players: formation, movement, stamina, and the simple brains that
// chase, pass, shoot and keep goal. One file, one job: how bodies behave.

import { AI, GOAL, HOME_END, PITCH, PLAYER, SHOT } from './config.js';
import { kickBall, trapBall } from './ball.js';

// Formation anchors as fractions of the pitch, for the team attacking right.
// The other team mirrors them.
const FORMATION = [
  { role: 'gk', x: 0.045, y: 0.5 },
  { role: 'df', x: 0.26, y: 0.26 },
  { role: 'df', x: 0.26, y: 0.74 },
  { role: 'mf', x: 0.42, y: 0.5 },
  { role: 'fw', x: 0.64, y: 0.5 },
];

export function anchorFor(team, index) {
  const spot = FORMATION[index];
  const fx = team === 'ember' ? spot.x : 1 - spot.x;
  return {
    x: PITCH.left + fx * PITCH.width,
    y: PITCH.top + spot.y * PITCH.height,
    role: spot.role,
  };
}

export function createTeam(team, rng) {
  return FORMATION.map((spot, index) => {
    const anchor = anchorFor(team, index);
    return {
      id: `${team}-${index}`,
      team,
      role: spot.role,
      number: index === 0 ? 1 : index + 1,
      x: anchor.x,
      y: anchor.y,
      homeX: anchor.x,
      homeY: anchor.y,
      vx: 0,
      vy: 0,
      heading: team === 'ember' ? 0 : Math.PI,
      stamina: PLAYER.staminaMax,
      sprinting: false,
      // A burst of pace after a kickoff or a save, decays quickly.
      burst: 0,
      name: `${team === 'ember' ? 'Ember' : 'Azure'} ${index + 1}`,
    };
  });
}

export function resetTeamPositions(team, kickoffTeam) {
  for (let i = 0; i < team.length; i += 1) {
    const p = team[i];
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.heading = p.team === 'ember' ? 0 : Math.PI;
    p.stamina = PLAYER.staminaMax;
    p.burst = 0;
  }
  // The kickoff striker stands beside the ball.
  const striker = team.find((p) => p.role === 'fw');
  if (striker && kickoffTeam === striker.team) {
    striker.x = PITCH.centreX + (striker.team === 'ember' ? -26 : 26);
    striker.y = PITCH.centreY + 14;
  }
}

export function nearestToBall(players, ball) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, distance: bestDist };
}

function clampToPitch(p) {
  p.x = Math.min(PITCH.right - PLAYER.radius, Math.max(PITCH.left + PLAYER.radius, p.x));
  p.y = Math.min(PITCH.bottom - PLAYER.radius, Math.max(PITCH.top + PLAYER.radius, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const want = Math.min(speed, dist * 6);
  const txv = (dx / dist) * want;
  const tyv = (dy / dist) * want;
  p.vx += (txv - p.vx) * Math.min(1, 10 * dt);
  p.vy += (tyv - p.vy) * Math.min(1, 10 * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.heading = Math.atan2(p.vy, p.vx);
  clampToPitch(p);
}

// Speed now, with stamina: sprinting is fast until the tank runs dry.
function speedFor(p, wantSprint) {
  let speed = PLAYER.walkSpeed;
  p.sprinting = false;
  if (wantSprint && p.stamina > 1) {
    speed = PLAYER.sprintSpeed;
    p.sprinting = true;
  } else if (wantSprint) {
    speed = PLAYER.tiredSpeed;
  }
  if (p.burst > 0) speed += p.burst;
  return speed;
}

function spendStamina(p, dt) {
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  if (p.burst > 0) p.burst = Math.max(0, p.burst - 120 * dt);
}

function goalCentre(team) {
  // The goal this team attacks.
  const x = team === 'ember' ? PITCH.right : PITCH.left;
  return { x, y: PITCH.centreY };
}

function ownGoalCentre(team) {
  const x = team === 'ember' ? PITCH.left : PITCH.right;
  return { x, y: PITCH.centreY };
}

// Pick the teammate best placed to receive a pass: ahead of the carrier,
// open, and not too far.
export function bestPassTarget(carrier, teammates, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier || mate.role === 'gk') continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 40 || dist > 520) continue;
    const ahead = dx * Math.cos(carrier.heading) + dy * Math.sin(carrier.heading);
    let score = 90 - dist * 0.12 + Math.max(0, ahead) * 0.25;
    for (const opp of opponents) {
      if (Math.hypot(opp.x - mate.x, opp.y - mate.y) < 70) score -= 45;
    }
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function doPass(carrier, ball, teammates, opponents, rng) {
  const target = bestPassTarget(carrier, teammates, opponents);
  if (!target) return false;
  const leadX = target.x + target.vx * SHOT.passLead;
  const leadY = target.y + target.vy * SHOT.passLead;
  const wobble = rng.wobble() * 14;
  kickBall(ball, leadX - carrier.x, leadY - carrier.y + wobble, SHOT.passPower, 0, carrier.team);
  return true;
}

export function doShoot(shooter, ball, rng) {
  const goal = goalCentre(shooter.team);
  const dist = Math.hypot(goal.x - shooter.x, goal.y - shooter.y);
  // Aim inside the mouth, off the posts — but the further out the shot,
  // the wider the error, so long shots can miss the target altogether.
  const aimY = goal.y + rng.wobble() * (24 + dist * 0.22);
  const lift = 30 + rng.next() * 55;
  kickBall(ball, goal.x - shooter.x, aimY - shooter.y, SHOT.power, lift, shooter.team);
}

// A keeper smothers a ball close to goal and clears it upfield. A fast
// shot is saved the same way when the keeper gets a glove on it.
function keeperStep(keeper, ball, dt, rng) {
  const goal = ownGoalCentre(keeper.team);
  const attackDir = HOME_END[keeper.team];
  const ballDist = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballDist < AI.keeperReach + 8) {
    // Smother it, then clear upfield — away from our own goal, toward the
    // end we attack (attackDir points at our own goal, so it is negated).
    trapBall(ball);
    const upX = -attackDir * 300 + rng.wobble() * 60;
    const upY = (PITCH.centreY - ball.y) * 0.4 + rng.wobble() * 80;
    kickBall(ball, upX, upY, 520, 0, keeper.team);
    keeper.burst = 60;
    return;
  }
  // A shot flying at the goal: cut across to where it will cross the line.
  // The keeper reads it late and guesses a little, so a well-placed shot
  // beats them.
  const comingAtGoal = keeper.team === 'ember' ? ball.vx < -200 : ball.vx > 200;
  const distToLine = Math.abs(ball.x - goal.x);
  if (comingAtGoal && distToLine < 130) {
    const timeToLine = distToLine / Math.max(1, Math.abs(ball.vx));
    const predictedY = ball.y + ball.vy * timeToLine + rng.wobble() * 22;
    const guardY = Math.min(
      PITCH.centreY + GOAL.mouth / 2 - 12,
      Math.max(PITCH.centreY - GOAL.mouth / 2 + 12, predictedY),
    );
    moveToward(keeper, goal.x - attackDir * 34, guardY, AI.keeperSpeed, dt);
    spendStamina(keeper, dt);
    return;
  }
  // Hold a line a little off the goal, infield, shading toward the ball.
  const guardX = goal.x - attackDir * 34;
  const guardY = PITCH.centreY + (ball.y - PITCH.centreY) * 0.42;
  const danger = Math.abs(ball.x - goal.x) < 420 && ballSpeed > 200;
  const speed = danger ? AI.keeperSpeed : AI.keeperSpeed * 0.55;
  moveToward(keeper, guardX, guardY, speed, dt);
  spendStamina(keeper, dt);
}

function outfieldAiStep(p, ball, teammates, opponents, carrier, dt, rng) {
  const myGoal = goalCentre(p.team);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const distToBall = Math.hypot(p.x - ball.x, p.y - ball.y);
  const weHaveIt = carrier && carrier.team === p.team;
  const iAmCarrier = carrier === p;

  if (iAmCarrier) {
    // With the ball: drive at goal, shoot in range, pass when pressed.
    const distToGoal = Math.hypot(myGoal.x - p.x, myGoal.y - p.y);
    const pressed = opponents.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 55);
    if (distToGoal < SHOT.range && rng.next() < AI.shootChance * dt) {
      doShoot(p, ball, rng);
      return;
    }
    if (pressed && rng.next() < AI.passChance * dt) {
      if (doPass(p, ball, teammates, opponents, rng)) return;
    }
    // Dribble toward goal, arcing away from the nearest opponent.
    const nearest = opponents.reduce((a, b) =>
      (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? a : b));
    const awayX = p.x - nearest.x;
    const awayY = p.y - nearest.y;
    const awayLen = Math.hypot(awayX, awayY) || 1;
    const tx = myGoal.x + (awayX / awayLen) * 60;
    const ty = myGoal.y + (awayY / awayLen) * 60;
    moveToward(p, tx, ty, speedFor(p, distToGoal > 160) * PLAYER.dribbleFactor, dt);
    spendStamina(p, dt);
    return;
  }

  if (weHaveIt) {
    // Support the carrier: hold a lane ahead of the ball, spread out.
    const laneX = p.homeX + (ball.x - PITCH.centreX) * 0.35;
    const laneY = p.homeY + (ball.y - PITCH.centreY) * 0.3;
    moveToward(p, laneX, laneY, speedFor(p, false) * 0.7, dt);
    spendStamina(p, dt);
    return;
  }

  // Defending: the nearest outfielder presses, the rest hold shape. A
  // presser only sprints after a loose, fast ball; against a carrier it
  // closes at little more than walking pace, then jockeys on the goal side
  // instead of diving in, so a carrier gets room to shoot or pass.
  const nearestMate = nearestToBall(teammates.filter((m) => m.role !== 'gk'), ball).player;
  if (nearestMate === p && distToBall < AI.chaseRange) {
    const loose = !carrier;
    if (!loose && distToBall < AI.pressDistance) {
      const goal = ownGoalCentre(p.team);
      const gx = goal.x - ball.x;
      const gy = goal.y - ball.y;
      const glen = Math.hypot(gx, gy) || 1;
      moveToward(p, ball.x + (gx / glen) * 42, ball.y + (gy / glen) * 42, PLAYER.walkSpeed * 0.8, dt);
    } else {
      const speed = loose && ballSpeed > 240 ? speedFor(p, true) : PLAYER.walkSpeed * 1.05;
      // Step to the ball, but on its goal side to cut the lane.
      const tx = ball.x + ball.vx * 0.12;
      const ty = ball.y + ball.vy * 0.12;
      moveToward(p, tx, ty, speed, dt);
    }
  } else {
    const shapeX = p.homeX + (ball.x - PITCH.centreX) * 0.45;
    const shapeY = p.homeY + (ball.y - PITCH.centreY) * 0.45;
    moveToward(p, shapeX, shapeY, speedFor(p, false) * 0.75, dt);
  }
  spendStamina(p, dt);
}

// Move every player one step. `human` is the Ember player the person drives
// (null while the title screen idles); `input` is the keyboard state. When
// `idle` is true the players just hold their formation and nobody chases.
export function stepPlayers(teams, ball, carrier, human, input, dt, rng, idle = false) {
  if (idle) {
    for (const teamKey of ['ember', 'azure']) {
      for (const p of teams[teamKey]) {
        moveToward(p, p.homeX, p.homeY, PLAYER.walkSpeed * 0.4, dt);
        spendStamina(p, dt);
      }
    }
    return;
  }
  for (const teamKey of ['ember', 'azure']) {
    const team = teams[teamKey];
    const foes = teams[teamKey === 'ember' ? 'azure' : 'ember'];
    for (const p of team) {
      if (p === human) continue;
      if (p.role === 'gk') keeperStep(p, ball, dt, rng);
      else outfieldAiStep(p, ball, team, foes, carrier, dt, rng);
    }
  }
  if (human) {
    const dir = input.direction();
    const wantSprint = input.sprinting();
    const speed = speedFor(human, wantSprint);
    const hasBall = carrier === human;
    const finalSpeed = speed * (hasBall ? PLAYER.dribbleFactor : 1);
    if (dir[0] !== 0 || dir[1] !== 0) {
      const txv = dir[0] * finalSpeed;
      const tyv = dir[1] * finalSpeed;
      human.vx += (txv - human.vx) * Math.min(1, 12 * dt);
      human.vy += (tyv - human.vy) * Math.min(1, 12 * dt);
      human.x += human.vx * dt;
      human.y += human.vy * dt;
      human.heading = Math.atan2(human.vy, human.vx);
      clampToPitch(human);
    } else {
      human.vx *= 0.85;
      human.vy *= 0.85;
    }
    spendStamina(human, dt);
  }
}

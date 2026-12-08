// Everything the eye sees: the pitch, the crowd, the players, the ball,
// the scoreboard and the screens. Canvas 2D only, no images.

import { GOAL, PITCH, PLAYER, TEAM, VIEW, BALL } from './config.js';
import { formatClock, matchResult, PHASE_GOAL, PHASE_OVER, PHASE_PLAY, PHASE_TITLE } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_GOAL = 'goal';
export const SCREEN_OVER = 'over';

const CROWD_COLORS = ['#f2d8a7', '#d8a7a7', '#a7c8d8', '#d8d8a7', '#c8a7d8', '#a7d8b8', '#e8b07c', '#8fb8d8'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = [];
  const rngState = { seed: 1234567 };
  function crowdRand() {
    rngState.seed = (rngState.seed * 1664525 + 1013904223) >>> 0;
    return rngState.seed / 4294967296;
  }
  // The crowd ring: dots in the border between the canvas edge and the pitch.
  for (let y = 8; y < VIEW.height; y += 18) {
    for (let x = 8; x < VIEW.width; x += 18) {
      const inPitch = x > PITCH.left - 26 && x < PITCH.right + 26 && y > PITCH.top - 26 && y < PITCH.bottom + 26;
      if (inPitch) continue;
      crowd.push({
        x,
        y,
        color: CROWD_COLORS[Math.floor(crowdRand() * CROWD_COLORS.length)],
        phase: crowdRand() * Math.PI * 2,
        size: 3 + crowdRand() * 2.4,
      });
    }
  }

  let ballTrail = [];

  function drawPitch(time) {
    // Mowing stripes.
    const stripes = 10;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3d';
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
    }
    // Crowd ring background.
    ctx.fillStyle = '#1c2733';
    ctx.fillRect(0, 0, VIEW.width, PITCH.top - 22);
    ctx.fillRect(0, PITCH.bottom + 22, VIEW.width, VIEW.height - PITCH.bottom - 22);
    ctx.fillRect(0, PITCH.top - 22, PITCH.left - 22, PITCH.height + 44);
    ctx.fillRect(PITCH.right + 22, PITCH.top - 22, VIEW.width - PITCH.right - 22, PITCH.height + 44);
    // The crowd itself.
    for (const fan of crowd) {
      const bounce = Math.sin(time * 2.2 + fan.phase) * 1.6;
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y + bounce * 0.4, fan.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Touchlines and markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.centreX, PITCH.top);
    ctx.lineTo(PITCH.centreX, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.centreX, PITCH.centreY, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(PITCH.centreX, PITCH.centreY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const edge = side === -1 ? PITCH.left : PITCH.right;
      const boxW = 150;
      const boxH = 320;
      const sixW = 62;
      const sixH = 180;
      ctx.strokeRect(
        side === -1 ? edge : edge - boxW,
        PITCH.centreY - boxH / 2,
        boxW,
        boxH,
      );
      ctx.strokeRect(
        side === -1 ? edge : edge - sixW,
        PITCH.centreY - sixH / 2,
        sixW,
        sixH,
      );
      const spotX = side === -1 ? edge + 108 : edge - 108;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.centreY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(spotX, PITCH.centreY, 66, side === -1 ? -0.9 : Math.PI - 0.9, side === -1 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    // Corner arcs.
    ctx.lineWidth = 2;
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [-1, 1]) {
      const lineX = side === -1 ? PITCH.left : PITCH.right;
      const netX0 = side === -1 ? lineX - GOAL.depth : lineX;
      const top = PITCH.centreY - GOAL.mouth / 2;
      const bottom = PITCH.centreY + GOAL.mouth / 2;
      // Net: faint grid behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(netX0, top, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let gx = netX0; gx <= netX0 + GOAL.depth; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, top);
        ctx.lineTo(gx, bottom);
        ctx.stroke();
      }
      for (let gy = top; gy <= bottom; gy += 8) {
        ctx.beginPath();
        ctx.moveTo(netX0, gy);
        ctx.lineTo(netX0 + GOAL.depth, gy);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = GOAL.post;
      ctx.beginPath();
      ctx.moveTo(lineX, top);
      ctx.lineTo(lineX, bottom);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lineX - 3, top - 3, 6, 6);
      ctx.fillRect(lineX - 3, bottom - 3, 6, 6);
    }
  }

  function drawPlayer(p, isControlled, time) {
    const kit = TEAM[p.team];
    const shirt = p.role === 'gk' ? '#ffd23f' : kit.shirt;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.75, PLAYER.radius, PLAYER.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.heading) * (PLAYER.radius + 4), p.y + Math.sin(p.heading) * (PLAYER.radius + 4));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);

    if (isControlled) {
      // White ring and a marker above the player you drive.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      const bob = Math.sin(time * 5) * 3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 14 + bob);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 22 + bob);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 22 + bob);
      ctx.closePath();
      ctx.fill();
      // Stamina bar.
      const barW = 34;
      const barX = p.x - barW / 2;
      const barY = p.y + PLAYER.radius + 7;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, 6);
      ctx.fillStyle = p.stamina > 30 ? '#7CFC9A' : '#ff5a5a';
      ctx.fillRect(barX, barY, barW * (p.stamina / 100), 4);
    }
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260) {
      ballTrail.push({ x: ball.x, y: ball.y, life: 0.22 });
      if (ballTrail.length > 14) ballTrail.shift();
    }
    for (const t of ballTrail) {
      t.life -= 1 / 60;
      if (t.life <= 0) continue;
      ctx.fillStyle = `rgba(255,255,255,${(t.life / 0.22) * 0.25})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, BALL.radius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ballTrail = ballTrail.filter((t) => t.life > 0);
    // Ground shadow sits under the ball; the ball itself rises with lift.
    const groundY = ball.y;
    const drawY = groundY - ball.lift;
    const scale = 1 + ball.lift / 60;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x, groundY + 6, BALL.radius * 0.9, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.arc(ball.x, drawY, BALL.radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x, drawY, 2.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * BALL.radius * 0.55 * scale, drawY + Math.sin(a) * BALL.radius * 0.55 * scale, 1.6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(match) {
    for (const c of match.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(match) {
    const w = 340;
    const h = 64;
    const x = (VIEW.width - w) / 2;
    const y = 10;
    ctx.fillStyle = 'rgba(10,14,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = TEAM.ember.shirt;
    ctx.fillText('EMB', x + 52, y + h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${match.score.ember}  –  ${match.score.azure}`, x + w / 2, y + h / 2);
    ctx.fillStyle = TEAM.azure.shirt;
    ctx.fillText('AZU', x + w - 52, y + h / 2);
    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(formatClock(match.clock), x + w / 2, y + h - 13);
    // Small label under the clock.
    ctx.font = '11px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(match.phase === PHASE_OVER ? 'FULL TIME' : 'DERBY', x + w / 2, y + h + 12);
  }

  function drawGoalBanner(match) {
    const team = match.lastGoalTeam;
    if (!team) return;
    const kit = TEAM[team];
    const pulse = 1 + Math.sin(performance.now() / 130) * 0.04;
    ctx.save();
    ctx.translate(VIEW.width / 2, 190);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 84px sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = kit.shirt;
    ctx.fillText('GOAL!', 0, 0);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 6;
    ctx.strokeText(`${kit.name} ${match.score.ember} – ${match.score.azure} ${TEAM.azure.name}`, 0, 62);
    ctx.fillText(`${kit.name} ${match.score.ember} – ${match.score.azure} ${TEAM.azure.name}`, 0, 62);
    ctx.restore();
  }

  function panel(width, height) {
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    ctx.fillStyle = 'rgba(8,12,18,0.86)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    return { x, y };
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(6,10,16,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const { x, y } = panel(640, 420);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 58px sans-serif';
    ctx.fillText('EMBER STRIKERS', VIEW.width / 2, y + 66);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('A five-a-side derby under the lights', VIEW.width / 2, y + 112);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const lines = [
      'Move  —  WASD or arrow keys',
      'Sprint  —  hold Shift (watch the green stamina bar)',
      'Pass  —  X        Shoot  —  Space',
      'Switch player  —  Tab        Pause  —  P',
      'Two minutes on the clock. Most goals wins the derby.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 160 + i * 30));
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px sans-serif';
    const blink = Math.sin(performance.now() / 280) > -0.2;
    if (blink) ctx.fillText('Press Enter or click to kick off', VIEW.width / 2, y + 348);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('Ember in red attack the right goal · Azure in blue attack the left', VIEW.width / 2, y + 372);
    if (match.record && (match.record.wins + match.record.draws + match.record.losses) > 0) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(
        `Derby record — ${match.record.wins} won · ${match.record.draws} drawn · ${match.record.losses} lost`,
        VIEW.width / 2,
        y + 396,
      );
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,10,16,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const { y } = panel(420, 170);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, y + 70);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('Press P or Enter to carry on', VIEW.width / 2, y + 122);
  }

  function drawFullTime(match) {
    ctx.fillStyle = 'rgba(6,10,16,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const { y } = panel(620, 330);
    const result = matchResult(match);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headline = result === 'win' ? 'EMBER WIN THE DERBY!' : result === 'lose' ? 'AZURE TAKE THE DERBY' : 'HONOURS EVEN';
    ctx.fillStyle = result === 'win' ? '#ffd23f' : result === 'lose' ? '#7fb8ff' : '#ffffff';
    ctx.font = '900 44px sans-serif';
    ctx.fillText(headline, VIEW.width / 2, y + 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`Ember ${match.score.ember}  –  ${match.score.azure} Azure`, VIEW.width / 2, y + 132);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(match.overReason, VIEW.width / 2, y + 182);
    const goals = match.events.filter((e) => e.type === 'goal');
    if (goals.length > 0) {
      ctx.font = '15px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      const scorerLine = goals.map((g) => `${formatClock(g.at)} ${g.team === 'ember' ? 'EMB' : 'AZU'}`).join('   ');
      ctx.fillText(scorerLine, VIEW.width / 2, y + 222);
    }
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 21px sans-serif';
    const blink = Math.sin(performance.now() / 280) > -0.2;
    if (blink) ctx.fillText('Press Enter or click for a rematch', VIEW.width / 2, y + 282);
  }

  return {
    draw(match, screen, controlled, time) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#12351d';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawPitch(time);
      drawGoals();
      // Players: Azure first so Ember draw on top.
      for (const p of match.teams.azure) drawPlayer(p, false, time);
      for (const p of match.teams.ember) drawPlayer(p, p === controlled, time);
      drawBall(match.ball);
      drawConfetti(match);
      drawScoreboard(match);
      if (screen === SCREEN_GOAL || match.phase === PHASE_GOAL) drawGoalBanner(match);
      if (screen === SCREEN_TITLE) drawTitle(match);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawFullTime(match);
    },
  };
}

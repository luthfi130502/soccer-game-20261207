// Ember Strikers — boot and the one loop. Input is read every frame, the
// match advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between four screens: title, play, paused and
// full time, with a goal celebration that plays over the pitch.
//
// ?seed=N fixes the match's dice rolls. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_START, ACTION_SWITCH } from './input.js';
import { controlledPlayer, createMatch, matchResult, PHASE_GOAL, PHASE_OVER, PHASE_PLAY, PHASE_TITLE, startMatch, stepMatch } from './match.js';
import { doPass, doShoot, stepPlayers } from './players.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const RECORD_KEY = 'ember-strikers-record-v1';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readRecord() {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return { wins: 0, draws: 0, losses: 0 };
    const parsed = JSON.parse(raw);
    return {
      wins: parsed.wins | 0,
      draws: parsed.draws | 0,
      losses: parsed.losses | 0,
    };
  } catch {
    return { wins: 0, draws: 0, losses: 0 };
  }
}

function saveRecord(record) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    // Storage can be off (private windows): the record then lasts one visit.
  }
}

match.record = readRecord();

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, scene.screen === SCREEN_PLAY ? controlledPlayer(match) : null, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let manual = null;
  let manualTimer = 0;
  let lastCarrierTeam = null;
  let wasGoalPhase = false;

  function announce(message) {
    status.textContent = message;
  }

  function currentControlled() {
    if (manual && manualTimer > 0) return manual;
    return controlledPlayer(match);
  }

  function kickOff() {
    startMatch(match);
    manual = null;
    manualTimer = 0;
    lastCarrierTeam = null;
    wasGoalPhase = false;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce('Kick off. Ember in red, Azure in blue. Two minutes on the clock.');
  }

  function finishMatch() {
    screen = SCREEN_OVER;
    const result = matchResult(match);
    const record = match.record;
    if (result === 'win') record.wins += 1;
    else if (result === 'draw') record.draws += 1;
    else record.losses += 1;
    saveRecord(record);
    audio.whistle(3);
    audio.setCrowd(0.02);
    announce(`Full time. Ember ${match.score.ember}, Azure ${match.score.azure}. ${match.overReason}`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const controlled = currentControlled();
    if (actions & ACTION_START && screen === SCREEN_TITLE) {
      kickOff();
      return;
    }
    if (actions & ACTION_START && screen === SCREEN_OVER) {
      kickOff();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_START) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_SWITCH) {
      const outfield = match.teams.ember.filter((p) => p.role !== 'gk');
      outfield.sort((a, b) =>
        Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y));
      const current = outfield.indexOf(controlled);
      manual = outfield[(current + 1) % outfield.length];
      manualTimer = 5;
      return;
    }
    if (match.carrier !== controlled) return;
    if (actions & ACTION_PASS) {
      if (doPass(controlled, match.ball, match.teams.ember, match.teams.azure, match.rng)) {
        audio.kick(false);
      }
    } else if (actions & ACTION_SHOOT) {
      doShoot(controlled, match.ball, match.rng);
      audio.kick(true);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepPlayers(match.teams, match.ball, match.carrier, null, input, STEP, match.rng, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (manualTimer > 0) manualTimer -= STEP;
    const carrierTeam = match.carrier ? match.carrier.team : null;
    if (carrierTeam !== lastCarrierTeam) {
      manual = null;
      manualTimer = 0;
      lastCarrierTeam = carrierTeam;
    }
    stepMatch(match, stepPlayers, currentControlled(), input, STEP);
    if (match.phase === PHASE_GOAL && !wasGoalPhase) {
      audio.cheer();
      audio.setCrowd(0.16);
      announce(`Goal! ${match.lastGoalTeam === 'ember' ? 'Ember' : 'Azure'} score. ${match.score.ember} - ${match.score.azure}.`);
    }
    wasGoalPhase = match.phase === PHASE_GOAL;
    if (match.phase === PHASE_OVER) finishMatch();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.setCrowd(0.02 + match.excitement * 0.05);
    renderer.draw(match, screen, screen === SCREEN_PLAY ? currentControlled() : null, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

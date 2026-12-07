// main.js — bootstrap. One job: wire the canvas, the input and the loop together,
// and stage a frozen screenshot scene when the page is opened with ?shot=.
import { newGame, stepGame, drawGame, stageShot } from './game.js';
import { newInput, attachInput, consumePress } from './input.js';
import { newAudio, toggleMute } from './audio.js';
import { VIEW } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

const input = newInput();
attachInput(input, canvas);
const audio = newAudio();
const game = newGame(seed, input, audio);

if (shot) {
  // Screenshot mode: stage the scene from the real rules and draw one frame.
  stageShot(game, shot);
  drawGame(ctx, game);
  document.title = `LUMEN DRIFT — shot: ${shot}`;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.screen === 'title') {
      game.now += dt;
      if (consumePress(input, 'Enter') || input.click) {
        game.screen = 'play';
        input.click = null;
      }
    } else if (game.screen === 'play') {
      if (consumePress(input, 'm')) toggleMute(game.audio);
      stepGame(game, dt);
    } else if (game.screen === 'end') {
      game.now += dt;
      if (consumePress(input, 'r')) {
        const fresh = newGame(seed, input, audio);
        fresh.best = game.best;
        Object.assign(game, fresh);
        game.screen = 'play';
      }
    }
    drawGame(ctx, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

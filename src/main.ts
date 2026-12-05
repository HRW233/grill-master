import './styles.css';
import { Game } from './game';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const ui = document.querySelector<HTMLElement>('#ui');
const boot = document.querySelector<HTMLElement>('#boot');

if (!canvas || !ui) {
  throw new Error('GRILL MASTER: required DOM nodes missing');
}

const game = new Game(canvas, ui);
game.boot();

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__gm = game;
}

// The scene builds procedurally at boot; keep the splash up just long enough
// to cover the first compiled frame, never longer.
requestAnimationFrame(() => {
  window.setTimeout(() => {
    boot?.classList.add('gone');
    window.setTimeout(() => boot?.remove(), 800);
  }, 220);
});

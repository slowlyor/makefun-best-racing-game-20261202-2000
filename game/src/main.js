// Ember Circuit bootstrap: find the canvas, start the game, expose the
// testing probes so a headless browser can play-test it.
import { EmberCircuitGame, exposeForTesting } from './game.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('Ember Circuit: no #game canvas in the page');

const game = new EmberCircuitGame(canvas);
exposeForTesting(game);

import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Game } from './game/game.js';
import { Editor } from './editor/editor.js';

const canvas = document.getElementById('game-canvas');

const renderer = new Renderer(canvas);
renderer.init();
const input = new Input(canvas);
const game = new Game(renderer, input, canvas);

let editor = null;
let currentView = 'game';

// UI
const tabs = document.querySelectorAll('.tab');
const editorPanel = document.getElementById('editor-panel');
const timeline = document.getElementById('timeline');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentView = tab.dataset.view;
    if (currentView === 'game') {
      editorPanel.classList.add('hidden');
      timeline.style.display = 'none';
    } else {
      editorPanel.classList.remove('hidden');
      timeline.style.display = 'block';
      if (!editor) {
        editor = new Editor(renderer, canvas, game);
        editor.init();
      }
    }
  });
});

// Resize
function onResize() {
  renderer.resize();
  game.camera.aspect = canvas.clientWidth / canvas.clientHeight;
  if (editor) editor.canvas = canvas;
}
window.addEventListener('resize', onResize);
onResize();

// Main loop
let lastTime = performance.now();
function loop() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (currentView === 'game') {
    game.update(dt);
    game.render();
  } else if (editor) {
    editor.update(dt);
    editor.render();
  }

  input.endFrame();
  requestAnimationFrame(loop);
}

document.getElementById('loading-overlay').style.display = 'none';
requestAnimationFrame(loop);

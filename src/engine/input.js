export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, buttons: 0 };
    this._justPressed = new Set();
    this._justReleased = new Set();
    this._wheelDelta = 0;

    canvas.addEventListener('keydown', e => {
      this.keys.add(e.code);
      this._justPressed.add(e.code);
      e.preventDefault();
    });
    canvas.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      this._justReleased.add(e.code);
      e.preventDefault();
    });
    canvas.addEventListener('mousedown', e => {
      this.mouse.buttons |= 1 << e.button;
      this._justPressed.add('MOUSE_' + e.button);
      e.preventDefault();
    });
    canvas.addEventListener('mouseup', e => {
      this.mouse.buttons &= ~(1 << e.button);
      this._justReleased.add('MOUSE_' + e.button);
    });
    canvas.addEventListener('mousemove', e => {
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    canvas.addEventListener('wheel', e => {
      this._wheelDelta += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  isDown(key) { return this.keys.has(key); }
  justPressed(key) { return this._justPressed.has(key); }
  justReleased(key) { return this._justReleased.has(key); }

  getWheelDelta() { const d = this._wheelDelta; this._wheelDelta = 0; return d; }
  getMouseDX() { const d = this.mouse.dx; this.mouse.dx = 0; return d; }
  getMouseDY() { const d = this.mouse.dy; this.mouse.dy = 0; return d; }
  isMouseButtonDown(b) { return (this.mouse.buttons & (1 << b)) !== 0; }
  justPressedMouse(b) { return this._justPressed.has('MOUSE_' + b); }
  justReleasedMouse(b) { return this._justReleased.has('MOUSE_' + b); }

  endFrame() {
    this._justPressed.clear();
    this._justReleased.clear();
  }
}

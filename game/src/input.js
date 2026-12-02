// Emberline GP — input.js
// Keyboard and mouse, the two ways a desktop player drives. Keys are
// tracked as a held set so the game can read them every frame; mouse clicks
// are reported as button rectangles the game checks against.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, down: false };
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
  }

  held(key) {
    return this.keys.has(key);
  }

  /** True once, on the frame the key went down. */
  wasPressed(key) {
    return this.pressed.has(key);
  }

  /** True when any driving key is held, for "press any key" prompts. */
  anyDriveKey() {
    return ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].some((k) => this.keys.has(k));
  }

  /** Driving state for this frame: throttle, brake, steer, nitro. */
  driveState() {
    const up = this.held('arrowup') || this.held('w');
    const down = this.held('arrowdown') || this.held('s');
    const left = this.held('arrowleft') || this.held('a');
    const right = this.held('arrowright') || this.held('d');
    const nitro = this.held('shift') || this.held(' ');
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      nitro,
    };
  }

  /** True once, on the frame the mouse was clicked inside the rectangle. */
  clickedInside(x, y, w, h) {
    if (!this.mouse.clicked) return false;
    return (
      this.mouse.x >= x && this.mouse.x <= x + w &&
      this.mouse.y >= y && this.mouse.y <= y + h
    );
  }

  /** Is the pointer hovering inside the rectangle? */
  hoveringInside(x, y, w, h) {
    return (
      this.mouse.x >= x && this.mouse.x <= x + w &&
      this.mouse.y >= y && this.mouse.y <= y + h
    );
  }

  /** Clear the one-frame flags at the end of each frame. */
  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}

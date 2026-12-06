/**
 * input.js
 * Unified Mouse & Keyboard controller for Tennis Angle.
 * Tracks smooth horizontal movement, racket tilt angle, swing actions,
 * and global shortcuts (P/Esc pause, R restart, M mute).
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});

  class InputManager {
    constructor(canvas, config) {
      this.canvas = canvas;
      this.config = config;

      this.keys = Object.create(null);
      this.justPressed = {
        swing: false,
        pause: false,
        restart: false,
        mute: false,
        confirm: false
      };

      this.mouse = {
        x: config.PLAYER_START_X,
        y: 410,
        movedThisFrame: false,
        pointerActive: false,
        wheelDelta: 0
      };

      this._bindEvents();
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return { x: this.mouse.x, y: this.mouse.y };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * this.config.WIDTH,
        y: ((clientY - rect.top) / rect.height) * this.config.HEIGHT
      };
    }

    _bindEvents() {
      global.addEventListener('keydown', (e) => {
        const code = e.code;
        const isFirstPress = !this.keys[code];
        this.keys[code] = true;

        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          e.preventDefault();
        }

        // Disable pointer auto-follow when keyboard movement keys are pressed
        if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          this.mouse.pointerActive = false;
        }

        if (!isFirstPress) return;

        if (code === 'Space') {
          this.justPressed.swing = true;
          this.justPressed.confirm = true;
        } else if (code === 'Enter') {
          this.justPressed.confirm = true;
        } else if (code === 'KeyP' || code === 'Escape') {
          this.justPressed.pause = true;
        } else if (code === 'KeyR') {
          this.justPressed.restart = true;
        } else if (code === 'KeyM') {
          this.justPressed.mute = true;
        }
      });

      global.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      global.addEventListener('blur', () => {
        this.keys = Object.create(null);
      });

      this.canvas.addEventListener('mousemove', (e) => {
        const pt = this._toCanvasCoords(e.clientX, e.clientY);
        this.mouse.x = pt.x;
        this.mouse.y = pt.y;
        this.mouse.movedThisFrame = true;
        this.mouse.pointerActive = true;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const pt = this._toCanvasCoords(e.clientX, e.clientY);
        this.mouse.x = pt.x;
        this.mouse.y = pt.y;
        this.mouse.pointerActive = true;
        this.justPressed.swing = true;
      });

      this.canvas.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.mouse.wheelDelta += Math.sign(e.deltaY);
        },
        { passive: false }
      );

      // Basic touch support for convenience
      this.canvas.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length > 0) {
            const pt = this._toCanvasCoords(e.touches[0].clientX, e.touches[0].clientY);
            this.mouse.x = pt.x;
            this.mouse.y = pt.y;
            this.mouse.movedThisFrame = true;
            this.mouse.pointerActive = true;
            this.justPressed.swing = true;
          }
        },
        { passive: true }
      );

      this.canvas.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches.length > 0) {
            const pt = this._toCanvasCoords(e.touches[0].clientX, e.touches[0].clientY);
            this.mouse.x = pt.x;
            this.mouse.y = pt.y;
            this.mouse.movedThisFrame = true;
            this.mouse.pointerActive = true;
          }
        },
        { passive: true }
      );
    }

    getMoveAxis() {
      let axis = 0;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) axis -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) axis += 1;
      return axis;
    }

    getAimAxis() {
      let axis = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) axis += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) axis -= 1;
      return axis;
    }

    consumeActions() {
      const actions = { ...this.justPressed };
      this.justPressed.swing = false;
      this.justPressed.pause = false;
      this.justPressed.restart = false;
      this.justPressed.mute = false;
      this.justPressed.confirm = false;
      return actions;
    }

    endFrame() {
      this.mouse.movedThisFrame = false;
      this.mouse.wheelDelta = 0;
    }
  }

  TA.InputManager = InputManager;
})(window);

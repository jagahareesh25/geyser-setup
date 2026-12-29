(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});

  /**
   * Unified keyboard, mouse, and touch input manager.
   * Converts screen coordinates into the fixed virtual canvas world space.
   */
  class InputManager {
    constructor(canvas, renderer, audio) {
      this.canvas = canvas;
      this.renderer = renderer;
      this.audio = audio;

      this.keys = new Set();
      this.pendingActions = new Set();
      this.pointerClicks = [];
      this.wheelDelta = 0;

      this.pointer = {
        active: false,
        down: false,
        x: App.CONFIG.WIDTH * 0.5,
        y: App.CONFIG.HEIGHT * 0.45,
        moved: false,
      };

      // "keyboard" or "pointer" — prevents pointer rest position from fighting WASD
      this.controlMode = "keyboard";

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onBlur = this._onBlur.bind(this);
      this._onPointerDown = this._onPointerDown.bind(this);
      this._onPointerMove = this._onPointerMove.bind(this);
      this._onPointerUp = this._onPointerUp.bind(this);
      this._onPointerLeave = this._onPointerLeave.bind(this);
      this._onContextMenu = this._onContextMenu.bind(this);
      this._onWheel = this._onWheel.bind(this);

      this.attach();
    }

    attach() {
      global.addEventListener("keydown", this._onKeyDown, { passive: false });
      global.addEventListener("keyup", this._onKeyUp);
      global.addEventListener("blur", this._onBlur);

      this.canvas.addEventListener("pointerdown", this._onPointerDown);
      this.canvas.addEventListener("pointermove", this._onPointerMove);
      global.addEventListener("pointerup", this._onPointerUp);
      this.canvas.addEventListener("pointerleave", this._onPointerLeave);
      this.canvas.addEventListener("contextmenu", this._onContextMenu);
      this.canvas.addEventListener("wheel", this._onWheel, { passive: false });
    }

    detach() {
      global.removeEventListener("keydown", this._onKeyDown);
      global.removeEventListener("keyup", this._onKeyUp);
      global.removeEventListener("blur", this._onBlur);

      this.canvas.removeEventListener("pointerdown", this._onPointerDown);
      this.canvas.removeEventListener("pointermove", this._onPointerMove);
      global.removeEventListener("pointerup", this._onPointerUp);
      this.canvas.removeEventListener("pointerleave", this._onPointerLeave);
      this.canvas.removeEventListener("contextmenu", this._onContextMenu);
      this.canvas.removeEventListener("wheel", this._onWheel);
    }

    _onWheel(event) {
      event.preventDefault();
      this.wheelDelta += event.deltaY;
    }

    _onKeyDown(event) {
      this.audio.unlock();
      const code = event.code;

      if (
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "Space"
      ) {
        event.preventDefault();
      }

      const isRepeat = this.keys.has(code);
      this.keys.add(code);

      if (
        code === "KeyW" ||
        code === "KeyA" ||
        code === "KeyS" ||
        code === "KeyD" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight"
      ) {
        this.controlMode = "keyboard";
      }

      if (isRepeat) return;

      if (code === "Space" || code === "KeyZ" || code === "KeyX" || code === "ShiftLeft" || code === "ShiftRight") {
        this.pendingActions.add("flip");
      }
      if (code === "KeyW" || code === "ArrowUp") {
        this.pendingActions.add("jump");
      }
      if (code === "KeyF") {
        this.pendingActions.add("vent");
      }
      if (code === "Enter" || code === "Space") {
        this.pendingActions.add("confirm");
      }
      if (code === "KeyP" || code === "Escape") {
        this.pendingActions.add("pause");
      }
      if (code === "KeyR") {
        this.pendingActions.add("restart");
      }
      if (code === "KeyM") {
        this.pendingActions.add("mute");
      }
      if (code === "KeyI") {
        this.pendingActions.add("help");
      }
    }

    _onKeyUp(event) {
      this.keys.delete(event.code);
    }

    _onBlur() {
      this.keys.clear();
      this.pointer.down = false;
    }

    _updatePointerCoords(event) {
      const world = this.renderer.screenToWorld(event.clientX, event.clientY);
      this.pointer.x = world.x;
      this.pointer.y = world.y;
      this.pointer.active = true;
      return world;
    }

    _onPointerDown(event) {
      this.audio.unlock();
      const world = this._updatePointerCoords(event);
      this.controlMode = this._isGameplayPointer(world) ? "pointer" : "keyboard";
      this.pointer.down = true;
      this.pointer.moved = false;
      this.pointerClicks.push({ x: world.x, y: world.y, button: event.button });
    }

    _onPointerMove(event) {
      const world = this._updatePointerCoords(event);
      this.pointer.moved = true;
      this.controlMode = this._isGameplayPointer(world) ? "pointer" : "keyboard";
    }

    _isGameplayPointer(world) {
      return world.y >= 260 && world.y <= App.CONFIG.HEIGHT - 40;
    }

    _onPointerUp() {
      this.pointer.down = false;
    }

    _onPointerLeave() {
      if (!this.pointer.down) {
        this.pointer.active = false;
      }
    }

    _onContextMenu(event) {
      event.preventDefault();
    }

    getMoveX(playerX, playerVx = 0) {
      const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft");
      const right = this.keys.has("KeyD") || this.keys.has("ArrowRight");
      if (left || right) return (right ? 1 : 0) - (left ? 1 : 0);
      if (this.controlMode !== "pointer" || !this.pointer.active || !Number.isFinite(playerX)) {
        return 0;
      }

      const distance = this.pointer.x - playerX;
      const stoppingDistance = 24 + Math.min(80, (playerVx * playerVx) / 2000);
      if (Math.abs(distance) <= stoppingDistance && Math.abs(playerVx) > 22) {
        return -Math.sign(playerVx);
      }
      if (Math.abs(distance) <= 24) return 0;
      return Math.sign(distance);
    }

    isDropHeld() {
      return this.keys.has("KeyS") || this.keys.has("ArrowDown");
    }

    getFilter1Rotate() {
      let dir = 0;
      if (this.keys.has("KeyQ")) dir -= 1;
      if (this.keys.has("KeyE")) dir += 1;
      return dir;
    }

    getFilter2Rotate() {
      let dir = 0;
      if (this.keys.has("KeyJ")) dir -= 1;
      if (this.keys.has("KeyL")) dir += 1;
      return dir;
    }

    consumeWheel() {
      const d = this.wheelDelta;
      this.wheelDelta = 0;
      return d;
    }

    getMoveAxis(playerX, playerVx = 0) {
      let x = this.getMoveX(playerX, playerVx);
      let y = 0;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y += 1;

      const mag = Math.hypot(x, y);
      if (mag > 1) {
        x /= mag;
        y /= mag;
      }
      return { x, y };
    }

    consumeAction(action) {
      if (this.pendingActions.has(action)) {
        this.pendingActions.delete(action);
        return true;
      }
      return false;
    }

    consumeClicks() {
      if (this.pointerClicks.length === 0) return [];
      const clicks = this.pointerClicks;
      this.pointerClicks = [];
      return clicks;
    }

    clearTransient() {
      this.pendingActions.clear();
      this.pointerClicks.length = 0;
    }
  }

  App.InputManager = InputManager;
})(window);

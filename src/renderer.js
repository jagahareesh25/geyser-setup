(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const { WIDTH, HEIGHT, GROUND_Y, COLORS, POLARITIES } = App.CONFIG;

  /**
   * 2D Canvas Rendering System.
   * Handles responsive aspect-fit scaling, HiDPI (devicePixelRatio) sharpness,
   * offscreen cached background art, camera shake, and reusable draw primitives.
   */
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });

      this.displayWidth = WIDTH;
      this.displayHeight = HEIGHT;
      this.scale = 1;
      this.dpr = 1;

      // Screen shake state
      this.shakeTime = 0;
      this.shakeMagnitude = 0;
      this.shakeX = 0;
      this.shakeY = 0;

      // Flash tint for harmonic burst / damage
      this.flashColor = null;
      this.flashAlpha = 0;

      // Geothermal landscape environment (cached vista + animated sky/mist/water)
      this.environment = new App.GeothermalEnvironment();

      this._onResize = this.resize.bind(this);
      global.addEventListener("resize", this._onResize);
      this.resize();
    }

    destroy() {
      global.removeEventListener("resize", this._onResize);
    }

    resize() {
      const vw = global.innerWidth;
      const vh = global.innerHeight;
      const aspect = WIDTH / HEIGHT;

      // Leave a tiny frame margin so the brass-lit bezel shadow is visible
      const maxW = Math.max(320, vw - 16);
      const maxH = Math.max(180, vh - 16);

      if (maxW / maxH > aspect) {
        this.displayHeight = maxH;
        this.displayWidth = Math.floor(maxH * aspect);
      } else {
        this.displayWidth = maxW;
        this.displayHeight = Math.floor(maxW / aspect);
      }

      this.dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.canvas.style.width = `${this.displayWidth}px`;
      this.canvas.style.height = `${this.displayHeight}px`;
      this.canvas.width = Math.round(this.displayWidth * this.dpr);
      this.canvas.height = Math.round(this.displayHeight * this.dpr);
      this.scale = this.canvas.width / WIDTH;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / Math.max(1, rect.width)) * WIDTH;
      const y = ((clientY - rect.top) / Math.max(1, rect.height)) * HEIGHT;
      return {
        x: Math.max(0, Math.min(WIDTH, x)),
        y: Math.max(0, Math.min(HEIGHT, y)),
      };
    }

    addShake(magnitude, duration = 0.22) {
      this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    addFlash(color, alpha = 0.28) {
      this.flashColor = color;
      this.flashAlpha = Math.max(this.flashAlpha, alpha);
    }

    updateEffects(dt) {
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const strength = this.shakeMagnitude * (this.shakeTime > 0 ? Math.min(1, this.shakeTime * 6) : 0);
        this.shakeX = (Math.random() * 2 - 1) * strength;
        this.shakeY = (Math.random() * 2 - 1) * strength;
        if (this.shakeTime === 0) {
          this.shakeMagnitude = 0;
          this.shakeX = 0;
          this.shakeY = 0;
        }
      }

      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      }
    }

    beginFrame() {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      // Clear margin behind shake offset so edges never show stale pixels
      ctx.fillStyle = COLORS.bgTop;
      ctx.fillRect(-40, -40, WIDTH + 80, HEIGHT + 80);
      ctx.translate(this.shakeX, this.shakeY);

      // Blit cached geothermal mountain & sinter basin backdrop
      this.environment.drawBackdrop(ctx);
    }

    drawAmbientCaustics(time) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(time * 0.36 + i * 1.7) * 50;
        const x = 190 + i * 310 + sway;
        const w = 110 + (i % 2) * 52;
        const grad = ctx.createLinearGradient(x, 0, x + 90, GROUND_Y);
        grad.addColorStop(0, "rgba(255, 226, 182, 0.055)");
        grad.addColorStop(0.55, "rgba(130, 210, 225, 0.028)");
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.3, 0);
        ctx.lineTo(x + w * 0.45, 0);
        ctx.lineTo(x + w * 1.05, GROUND_Y);
        ctx.lineTo(x - w * 0.45, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawBezelOverlay() {
      const ctx = this.ctx;

      // Soft optical vignette around single-screen edges
      const vig = ctx.createRadialGradient(
        WIDTH * 0.5,
        HEIGHT * 0.5,
        HEIGHT * 0.42,
        WIDTH * 0.5,
        HEIGHT * 0.5,
        WIDTH * 0.62
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(2, 8, 14, 0.44)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Subtle brass corner brackets (polariscope eyepiece feel)
      const pad = 16;
      const len = 26;
      ctx.save();
      ctx.strokeStyle = COLORS.brassSoft;
      ctx.lineWidth = 2;

      const corners = [
        [pad, pad, 1, 1],
        [WIDTH - pad, pad, -1, 1],
        [pad, HEIGHT - pad, 1, -1],
        [WIDTH - pad, HEIGHT - pad, -1, -1],
      ];
      for (const [x, y, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(x, y + dy * len);
        ctx.lineTo(x, y);
        ctx.lineTo(x + dx * len, y);
        ctx.stroke();
      }
      ctx.restore();

      if (this.flashAlpha > 0 && this.flashColor) {
        ctx.save();
        ctx.globalAlpha = this.flashAlpha;
        ctx.fillStyle = this.flashColor;
        ctx.fillRect(-30, -30, WIDTH + 60, HEIGHT + 60);
        ctx.restore();
      }
    }

    endFrame() {
      this.ctx.restore();
    }

    drawRoundRect(x, y, w, h, r, fill, stroke, lineWidth = 1.5) {
      const ctx = this.ctx;
      const radius = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();

      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    }

    drawGlowCircle(x, y, radius, innerColor, outerColor = "rgba(0,0,0,0)") {
      const ctx = this.ctx;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(1, outerColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    drawButton(rect, label, accent = POLARITIES[0].color, isHovered = false) {
      const ctx = this.ctx;
      const fill = isHovered ? "rgba(24, 52, 74, 0.96)" : "rgba(12, 28, 42, 0.9)";
      const stroke = isHovered ? accent : "rgba(155, 222, 245, 0.38)";
      if (isHovered) {
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 18;
        this.drawRoundRect(rect.x, rect.y, rect.w, rect.h, 12, fill, stroke, 2);
        ctx.restore();
      } else {
        this.drawRoundRect(rect.x, rect.y, rect.w, rect.h, 12, fill, stroke, 1.8);
      }

      ctx.save();
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 1);
      ctx.restore();
    }
  }

  App.Renderer = Renderer;
})(window);

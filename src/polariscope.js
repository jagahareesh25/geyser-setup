(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const { WIDTH, GROUND_WALK_Y, COLORS, POLARITIES } = App.CONFIG;

  /**
   * Vent Steam Polariscope Machine with two independently rotatable cross filters:
   * - Filter 1: Polarizer (rotates via Q / E)
   * - Filter 2: Analyzer  (rotates via J / L or Mouse Wheel)
   *
   * Computes Malus's Law transmission cos²(Δθ) and crossed-polarizer birefringence
   * sin²(2·Δθ) so vent steam passing between the plates glows with interference colors
   * when the two filters are crossed (~90° apart).
   */
  class PolariscopeMachine {
    constructor() {
      this.x = WIDTH * 0.5;
      this.y = GROUND_WALK_Y - 12;
      this.filter1Deg = 0;   // Polarizer angle (0°..360°)
      this.filter2Deg = 90;  // Analyzer angle (starts crossed at 90°)
      this.rotateSpeed = 120; // deg/sec
      this.steamIntensity = 0;
    }

    reset() {
      this.filter1Deg = 0;
      this.filter2Deg = 90;
      this.steamIntensity = 0;
    }

    _normDeg(deg) {
      return ((deg % 360) + 360) % 360;
    }

    /**
     * Returns angular separation in [0, 180].
     */
    getDeltaDeg() {
      const diff = Math.abs(this._normDeg(this.filter1Deg) - this._normDeg(this.filter2Deg));
      return diff > 180 ? 360 - diff : diff;
    }

    /**
     * Crossed-filter factor: 1.0 when crossed at 90°, 0.0 when parallel (0° / 180°).
     */
    getCrossFactor() {
      const rad = (this.getDeltaDeg() * Math.PI) / 180;
      return Math.pow(Math.sin(rad), 2);
    }

    /**
     * Malus's law transmission: 1.0 when parallel, 0.0 when crossed at 90°.
     */
    getTransmission() {
      const rad = (this.getDeltaDeg() * Math.PI) / 180;
      return Math.pow(Math.cos(rad), 2);
    }

    update(dt, input, vents) {
      const f1Dir = input.getFilter1Rotate();
      const f2Dir = input.getFilter2Rotate();
      const wheelDelta = input.consumeWheel();

      if (f1Dir !== 0) {
        this.filter1Deg = this._normDeg(this.filter1Deg + f1Dir * this.rotateSpeed * dt);
      }
      if (f2Dir !== 0) {
        this.filter2Deg = this._normDeg(this.filter2Deg + f2Dir * this.rotateSpeed * dt);
      }
      if (wheelDelta !== 0) {
        this.filter2Deg = this._normDeg(this.filter2Deg + Math.sign(wheelDelta) * 12);
      }

      // Measure nearby vent steam passing through the polariscope stage
      let activeSteam = 0;
      for (const v of vents) {
        if (v.state === "erupting" || v.state === "telegraph") {
          const dist = Math.abs(v.x - this.x);
          if (dist < 220) {
            activeSteam = Math.max(activeSteam, v.state === "erupting" ? 1 : 0.45);
          }
        }
      }
      this.steamIntensity += (activeSteam - this.steamIntensity) * Math.min(1, dt * 6);
    }

    draw(renderer, time) {
      const ctx = renderer.ctx;
      const cross = this.getCrossFactor();
      const trans = this.getTransmission();
      const cx = this.x;
      const cy = this.y - 54;

      ctx.save();

      // Brass pedestal base anchored on the sinter terrace
      ctx.fillStyle = "#2b3942";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2;
      renderer.drawRoundRect(cx - 42, this.y - 12, 84, 14, 4, "#2b3942", COLORS.brass, 1.8);
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(cx - 6, cy + 28, 12, this.y - (cy + 28) - 10);

      // Outer brass optical ring housing
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 38, 0, Math.PI * 2);
      ctx.stroke();

      // Optical chamber interior: dark-field when crossed (90°), bright when parallel (0°)
      const bgAlpha = 0.25 + trans * 0.45;
      ctx.fillStyle = `rgba(180, 238, 255, ${bgAlpha})`;
      ctx.beginPath();
      ctx.arc(cx, cy, 35, 0, Math.PI * 2);
      ctx.fill();

      // Birefringent vent steam interference glow inside the crossed polariscope
      if (cross > 0.15) {
        const interferenceAlpha = cross * (0.28 + this.steamIntensity * 0.55);
        const ig = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
        ig.addColorStop(0, `rgba(56, 232, 255, ${interferenceAlpha})`);
        ig.addColorStop(0.55, `rgba(255, 179, 64, ${interferenceAlpha * 0.85})`);
        ig.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Filter 1 (Polarizer - Cyan grating)
      this._drawFilterDisc(ctx, cx, cy, 33, (this.filter1Deg * Math.PI) / 180, POLARITIES[0].color, 0.72);

      // Filter 2 (Analyzer - Amber grating)
      this._drawFilterDisc(ctx, cx, cy, 33, (this.filter2Deg * Math.PI) / 180, POLARITIES[1].color, 0.72);

      // Center optical axis pin
      ctx.fillStyle = COLORS.prismCore;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Compact readout above the machine
      ctx.textAlign = "center";
      ctx.fillStyle = cross > 0.7 ? COLORS.prismEdge : COLORS.textMuted;
      ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
      const stateLabel = cross > 0.85 ? "CROSSED 90°" : trans > 0.85 ? "PARALLEL 0°" : `Δ${Math.round(this.getDeltaDeg())}°`;
      ctx.fillText(`POLARISCOPE • ${stateLabel}`, cx, cy - 48);

      ctx.restore();
    }

    _drawFilterDisc(ctx, cx, cy, r, angleRad, color, alpha) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angleRad);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      for (let y = -r + 6; y <= r - 6; y += 7) {
        ctx.beginPath();
        ctx.moveTo(-r, y);
        ctx.lineTo(r, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  App.PolariscopeMachine = PolariscopeMachine;
})(window);

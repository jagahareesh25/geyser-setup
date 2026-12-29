(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const {
    WIDTH,
    GROUND_Y,
    PLAY_MARGIN_X,
    PLAY_MIN_Y,
    PLAY_MAX_Y,
    POLARITIES,
    COLORS,
    PLAYER,
    VENTS,
    PRISMS,
  } = App.CONFIG;

  /**
   * Player-controlled Polariscope Lens.
   * Switches between orthogonal polarization bands (0° Cyan / 90° Amber).
   */
  class PlayerLens {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = WIDTH * 0.5;
      this.y = 330;
      this.vx = 0;
      this.vy = 0;
      this.radius = PLAYER.radius;

      this.polarity = 0;
      this.displayAngle = POLARITIES[0].angleRad;
      this.flipCooldown = 0;

      this.shields = PLAYER.maxShields;
      this.invulnTimer = 0;
      this.refractGlow = 0;
      this.pulsePhase = 0;
      this.tilt = 0;
    }

    flip() {
      if (this.flipCooldown > 0) return false;
      this.polarity = 1 - this.polarity;
      this.flipCooldown = PLAYER.flipCooldown;
      return true;
    }

    update(dt, input) {
      this.pulsePhase += dt * 4.2;
      if (this.flipCooldown > 0) this.flipCooldown = Math.max(0, this.flipCooldown - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.refractGlow = Math.max(0, this.refractGlow - dt * 3.8);

      // Smooth reticle rotation toward active polarization angle
      const targetAngle = POLARITIES[this.polarity].angleRad;
      const angleDiff = targetAngle - this.displayAngle;
      this.displayAngle += angleDiff * Math.min(1, dt * 18);

      if (input.controlMode === "pointer" && input.pointer.active) {
        const tx = Math.max(PLAY_MARGIN_X, Math.min(WIDTH - PLAY_MARGIN_X, input.pointer.x));
        const ty = Math.max(PLAY_MIN_Y, Math.min(PLAY_MAX_Y, input.pointer.y));
        const prevX = this.x;
        const prevY = this.y;
        const follow = Math.min(1, dt * PLAYER.pointerFollowRate);
        this.x += (tx - this.x) * follow;
        this.y += (ty - this.y) * follow;
        this.vx = (this.x - prevX) / Math.max(0.001, dt);
        this.vy = (this.y - prevY) / Math.max(0.001, dt);
      } else {
        const axis = input.getMoveAxis();
        if (axis.x !== 0 || axis.y !== 0) {
          this.vx += axis.x * PLAYER.accel * dt;
          this.vy += axis.y * PLAYER.accel * dt;
        } else {
          const damp = Math.exp(-PLAYER.friction * dt);
          this.vx *= damp;
          this.vy *= damp;
        }

        const speed = Math.hypot(this.vx, this.vy);
        if (speed > PLAYER.maxSpeed) {
          const scale = PLAYER.maxSpeed / speed;
          this.vx *= scale;
          this.vy *= scale;
        }

        this.x += this.vx * dt;
        this.y += this.vy * dt;
      }

      // Clamp within single-screen playfield
      if (this.x < PLAY_MARGIN_X) {
        this.x = PLAY_MARGIN_X;
        this.vx = Math.max(0, this.vx);
      } else if (this.x > WIDTH - PLAY_MARGIN_X) {
        this.x = WIDTH - PLAY_MARGIN_X;
        this.vx = Math.min(0, this.vx);
      }
      if (this.y < PLAY_MIN_Y) {
        this.y = PLAY_MIN_Y;
        this.vy = Math.max(0, this.vy);
      } else if (this.y > PLAY_MAX_Y) {
        this.y = PLAY_MAX_Y;
        this.vy = Math.min(0, this.vy);
      }

      const targetTilt = Math.max(-0.22, Math.min(0.22, this.vx * 0.00038));
      this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 12);
    }

    draw(renderer, resonanceRatio, time) {
      const ctx = renderer.ctx;
      const band = POLARITIES[this.polarity];

      // Subtle invulnerability blink
      if (this.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        this._drawLens(renderer, ctx, band, resonanceRatio);
        ctx.restore();
        return;
      }
      this._drawLens(renderer, ctx, band, resonanceRatio);
    }

    _drawLens(renderer, ctx, band, resonanceRatio) {
      const glowRadius = this.radius * (2.25 + this.refractGlow * 0.9 + Math.sin(this.pulsePhase) * 0.08);
      renderer.drawGlowCircle(this.x, this.y, glowRadius, band.glow);

      ctx.save();
      ctx.translate(this.x, this.y);

      // Resonance charge arc around the outer bezel
      const ringR = this.radius + 11;
      ctx.strokeStyle = "rgba(180, 224, 240, 0.16)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      if (resonanceRatio > 0.005) {
        ctx.strokeStyle = resonanceRatio >= 0.85 ? COLORS.prismEdge : band.color;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * resonanceRatio);
        ctx.stroke();
      }

      // Outer brass housing
      ctx.rotate(this.tilt);
      ctx.fillStyle = "rgba(8, 22, 34, 0.86)";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner tinted optical glass
      const glassGrad = ctx.createRadialGradient(-6, -6, 2, 0, 0, this.radius - 4);
      glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.25)");
      glassGrad.addColorStop(0.55, band.soft);
      glassGrad.addColorStop(1, "rgba(6, 18, 28, 0.9)");
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 4, 0, Math.PI * 2);
      ctx.fill();

      // Rotating polarizer grating bars (horizontal = 0° Cyan, vertical = 90° Amber)
      ctx.save();
      ctx.rotate(this.displayAngle);
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 5, 0, Math.PI * 2);
      ctx.clip();

      ctx.strokeStyle = band.color;
      ctx.lineWidth = 2.5;
      for (let y = -14; y <= 14; y += 7) {
        ctx.globalAlpha = y === 0 ? 1 : 0.68;
        ctx.beginPath();
        ctx.moveTo(-this.radius, y);
        ctx.lineTo(this.radius, y);
        ctx.stroke();
      }
      ctx.restore();

      // Center optical jewel dot
      ctx.fillStyle = band.core;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Crisp cardinal ticks on bezel
      ctx.strokeStyle = band.color;
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = this.displayAngle + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (this.radius - 2), Math.sin(a) * (this.radius - 2));
        ctx.lineTo(Math.cos(a) * (this.radius + 5), Math.sin(a) * (this.radius + 5));
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Hydrothermal Geyser Vent positioned on the basalt shelf.
   * Lifecycle: idle -> telegraph -> erupting -> cooldown -> idle
   */
  class GeyserVent {
    constructor(index, x) {
      this.index = index;
      this.x = x;
      this.y = GROUND_Y;
      this.width = VENTS.width;
      this.plumeWidth = VENTS.plumeWidth;
      this.reset();
    }

    reset() {
      this.state = "idle";
      this.timer = 0;
      this.duration = 0;
      this.polarity = 0;
      this.currentHeight = 0;
      this.maxHeight = GROUND_Y - 12;
      this.seed = Math.random() * 100;
      this.soundPlayed = false;
    }

    trigger(polarity, telegraphDuration, eruptDuration) {
      this.state = "telegraph";
      this.polarity = polarity;
      this.timer = 0;
      this.duration = telegraphDuration;
      this.eruptDuration = eruptDuration;
      this.currentHeight = 0;
      this.soundPlayed = false;
    }

    cancelToCooldown() {
      if (this.state === "telegraph" || this.state === "erupting") {
        this.state = "cooldown";
        this.timer = 0;
        this.duration = 0.55;
      }
    }

    update(dt, audio, particles, isAmbient = false) {
      this.timer += dt;

      if (this.state === "idle") {
        if (Math.random() < dt * 3.8) {
          particles.spawnSteam(
            this.x + (Math.random() - 0.5) * 40,
            this.y - 12,
            "rgba(220, 238, 242, 0.3)",
            1.45
          );
        }
        return;
      }

      const band = POLARITIES[this.polarity];

      if (this.state === "telegraph") {
        if (Math.random() < dt * 16) {
          particles.spawnSpark(
            this.x + (Math.random() - 0.5) * 56,
            this.y - 6,
            (Math.random() - 0.5) * 40,
            -90 - Math.random() * 120,
            band.color,
            0.38
          );
        }
        if (this.timer >= this.duration) {
          this.state = "erupting";
          this.timer = 0;
          this.duration = this.eruptDuration;
          this.soundPlayed = true;
          if (!isAmbient) {
            audio.playErupt(this.polarity);
          }
          // Burst puff at mouth of vent
          for (let i = 0; i < 12; i++) {
            particles.spawnSpark(
              this.x + (Math.random() - 0.5) * this.plumeWidth * 0.7,
              this.y - 8,
              (Math.random() - 0.5) * 160,
              -180 - Math.random() * 260,
              i % 3 === 0 ? band.core : band.color,
              0.45 + Math.random() * 0.25
            );
          }
        }
        return;
      }

      if (this.state === "erupting") {
        const progress = Math.min(1, this.timer / Math.max(0.01, this.duration));
        const riseT = Math.min(1, this.timer / 0.14);
        const fallT = progress > 0.85 ? (1 - progress) / 0.15 : 1;
        this.currentHeight = this.maxHeight * riseT * fallT;

        if (Math.random() < dt * 28) {
          particles.spawnSteam(
            this.x + (Math.random() - 0.5) * this.plumeWidth * 0.65,
            this.y - Math.random() * this.currentHeight * 0.65,
            band.soft,
            2.1
          );
        }

        if (this.timer >= this.duration) {
          this.state = "cooldown";
          this.timer = 0;
          this.duration = VENTS.cooldownDuration;
        }
        return;
      }

      if (this.state === "cooldown") {
        this.currentHeight *= Math.exp(-8 * dt);
        if (this.timer >= this.duration) {
          this.state = "idle";
          this.timer = 0;
          this.currentHeight = 0;
        }
      }
    }

    isActivePlume() {
      return this.state === "erupting" && this.currentHeight > 60;
    }

    intersectsPlayer(player) {
      if (!this.isActivePlume()) return false;
      const halfW = this.plumeWidth * 0.44 + player.radius * 0.62;
      const topY = this.y - this.currentHeight;
      return (
        Math.abs(player.x - this.x) <= halfW &&
        player.y + player.radius * 0.55 >= topY &&
        player.y - player.radius * 0.55 <= this.y
      );
    }

    drawPlume(renderer, time) {
      const ctx = renderer.ctx;
      const band = POLARITIES[this.polarity];

      if (this.state === "telegraph") {
        const progress = Math.min(1, this.timer / Math.max(0.01, this.duration));
        const pulse = 0.5 + 0.5 * Math.sin(time * (14 + progress * 16));
        const alpha = 0.08 + progress * 0.22 + pulse * 0.05;

        // Vertical telegraph column with polarity grating bars
        const halfW = this.plumeWidth * 0.5;
        const grad = ctx.createLinearGradient(0, this.y, 0, 120);
        grad.addColorStop(0, band.glow);
        grad.addColorStop(0.6, band.soft);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.fillRect(this.x - halfW, 0, this.plumeWidth, this.y);

        // Edge guide rails
        ctx.globalAlpha = 0.25 + progress * 0.55;
        ctx.strokeStyle = band.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(this.x - halfW, this.y);
        ctx.lineTo(this.x - halfW, 20);
        ctx.moveTo(this.x + halfW, this.y);
        ctx.lineTo(this.x + halfW, 20);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rising polarization icon inside warning lane (colorblind-friendly cue)
        const cueY = this.y - 54 - progress * 56;
        ctx.globalAlpha = 0.45 + progress * 0.5;
        ctx.fillStyle = "rgba(8, 22, 34, 0.85)";
        ctx.strokeStyle = band.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, cueY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = band.core;
        ctx.lineWidth = 2.4;
        if (this.polarity === 0) {
          // Horizontal bars (0°)
          for (const dy of [-5, 0, 5]) {
            ctx.beginPath();
            ctx.moveTo(this.x - 9, cueY + dy);
            ctx.lineTo(this.x + 9, cueY + dy);
            ctx.stroke();
          }
        } else {
          // Vertical bars (90°)
          for (const dx of [-5, 0, 5]) {
            ctx.beginPath();
            ctx.moveTo(this.x + dx, cueY - 9);
            ctx.lineTo(this.x + dx, cueY + 9);
            ctx.stroke();
          }
        }
        ctx.restore();
        return;
      }

      if (this.currentHeight < 8) return;

      const topY = this.y - this.currentHeight;
      const halfW = this.plumeWidth * 0.5;
      const wobble = Math.sin(time * 22 + this.seed) * 4;

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // Outer luminous steam veil
      const outerGrad = ctx.createLinearGradient(0, this.y, 0, topY);
      outerGrad.addColorStop(0, band.color);
      outerGrad.addColorStop(0.55, band.glow);
      outerGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.moveTo(this.x - halfW * 0.82, this.y);
      ctx.quadraticCurveTo(
        this.x - halfW * 1.12 + wobble,
        this.y - this.currentHeight * 0.5,
        this.x - halfW * 0.92 - wobble,
        topY
      );
      ctx.lineTo(this.x + halfW * 0.92 - wobble, topY);
      ctx.quadraticCurveTo(
        this.x + halfW * 1.12 + wobble,
        this.y - this.currentHeight * 0.5,
        this.x + halfW * 0.82,
        this.y
      );
      ctx.closePath();
      ctx.fill();

      // Inner pressurized core column
      const coreW = this.plumeWidth * 0.42;
      const coreGrad = ctx.createLinearGradient(0, this.y, 0, topY);
      coreGrad.addColorStop(0, band.core);
      coreGrad.addColorStop(0.4, band.color);
      coreGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = coreGrad;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(this.x - coreW * 0.5 + wobble * 0.35, topY, coreW, this.currentHeight);

      // Polarized interference wave ribbons
      ctx.globalAlpha = 0.52;
      ctx.strokeStyle = band.core;
      ctx.lineWidth = 2;
      if (this.polarity === 0) {
        // Horizontal travelling wave bands (0° Cyan)
        const spacing = 42;
        const offset = (time * 320) % spacing;
        for (let y = this.y - offset; y > topY + 20; y -= spacing) {
          ctx.beginPath();
          ctx.moveTo(this.x - halfW * 0.78, y);
          ctx.lineTo(this.x + halfW * 0.78, y);
          ctx.stroke();
        }
      } else {
        // Vertical standing wave striations (90° Amber)
        for (const dx of [-22, 0, 22]) {
          ctx.beginPath();
          ctx.moveTo(this.x + dx + wobble * 0.25, this.y);
          ctx.lineTo(this.x + dx - wobble * 0.25, topY + 24);
          ctx.stroke();
        }
      }

      // Billowing mineral steam collar right at the crater lip
      ctx.globalAlpha = 0.38;
      for (let i = -2; i <= 2; i++) {
        const puffX = this.x + i * 19 + Math.sin(time * 9 + this.seed + i) * 5;
        const puffY = this.y - 18 - Math.abs(Math.sin(time * 7 + i * 1.4)) * 18;
        const puffR = 24 + (2 - Math.abs(i)) * 7;
        const pg = ctx.createRadialGradient(puffX, puffY, 2, puffX, puffY, puffR);
        pg.addColorStop(0, "rgba(240, 248, 250, 0.85)");
        pg.addColorStop(0.55, band.soft);
        pg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(puffX, puffY, puffR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    drawNozzle(renderer) {
      const ctx = renderer.ctx;
      const hw = this.width * 0.5;
      const band = POLARITIES[this.polarity];
      const active = this.state === "telegraph" || this.state === "erupting";
      const asym = ((this.index % 3) - 1) * 4;

      // Ambient base glow from glowing throat during telegraph or eruption
      if (active) {
        const intensity =
          this.state === "erupting" ? 82 : 48 + (this.timer / Math.max(0.01, this.duration)) * 26;
        renderer.drawGlowCircle(this.x, this.y - 8, intensity, band.glow);
      }

      ctx.save();

      // Grounded shadow beneath cone mound sitting on the sinter shelf
      ctx.fillStyle = "rgba(7, 18, 24, 0.48)";
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 24, hw * 1.24, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sculpted volcanic geyserite / travertine mound
      const bodyGrad = ctx.createLinearGradient(this.x - hw, this.y - 16, this.x + hw, this.y + 24);
      bodyGrad.addColorStop(0.0, "#24343c");
      bodyGrad.addColorStop(0.32, "#46514f");
      bodyGrad.addColorStop(0.62, "#6c6858");
      bodyGrad.addColorStop(0.86, "#85765c");
      bodyGrad.addColorStop(1.0, "#2a3539");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(this.x - hw * 1.14, this.y + 24);
      ctx.lineTo(this.x - hw * 0.92, this.y + 6);
      ctx.lineTo(this.x - hw * 0.72 + asym * 0.5, this.y - 6);
      ctx.lineTo(this.x - hw * 0.48, this.y - 14);
      ctx.lineTo(this.x + hw * 0.48, this.y - 14);
      ctx.lineTo(this.x + hw * 0.76 + asym * 0.4, this.y - 4);
      ctx.lineTo(this.x + hw * 0.96, this.y + 8);
      ctx.lineTo(this.x + hw * 1.14, this.y + 24);
      ctx.closePath();
      ctx.fill();

      // Layered sulfur-ochre & pale silica mineral crust streaks draping down the cone
      ctx.save();
      ctx.clip();
      const streaks = [-32, -14, 4, 22, 36];
      for (let i = 0; i < streaks.length; i++) {
        const sx = this.x + streaks[i] + asym * 0.35;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(218, 198, 152, 0.24)" : "rgba(186, 134, 68, 0.2)";
        ctx.beginPath();
        ctx.moveTo(sx - 4, this.y - 16);
        ctx.lineTo(sx + 5, this.y - 16);
        ctx.lineTo(sx + 10 + (i - 2) * 3, this.y + 26);
        ctx.lineTo(sx - 6 + (i - 2) * 2, this.y + 26);
        ctx.closePath();
        ctx.fill();
      }

      // Cool dark shadow along left flank matching the dawn sunlight from the right
      const shadowGrad = ctx.createLinearGradient(this.x - hw, this.y, this.x + 12, this.y);
      shadowGrad.addColorStop(0, "rgba(8, 18, 28, 0.56)");
      shadowGrad.addColorStop(1, "rgba(8, 18, 28, 0)");
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(this.x - hw * 1.2, this.y - 20, hw * 1.6, 50);

      // Subtle warm dawn rim on right rock slope
      ctx.strokeStyle = "rgba(244, 220, 180, 0.32)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.x + hw * 0.45, this.y - 14);
      ctx.lineTo(this.x + hw * 0.76 + asym * 0.4, this.y - 4);
      ctx.lineTo(this.x + hw * 0.96, this.y + 8);
      ctx.stroke();
      ctx.restore();

      // Crater mouth rim (dark wet obsidian/basalt interior)
      ctx.fillStyle = "#121f26";
      ctx.strokeStyle = "rgba(218, 200, 160, 0.36)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 13, hw * 0.54, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Geothermal glow inside the crater throat
      const throatColor = active ? band.color : "rgba(116, 198, 208, 0.28)";
      ctx.fillStyle = throatColor;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 12.5, hw * 0.4, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      if (this.state === "erupting") {
        ctx.fillStyle = band.core;
        ctx.beginPath();
        ctx.ellipse(this.x, this.y - 12.5, hw * 0.26, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Flanking small mineral boulders anchoring the vent into the basin
      ctx.fillStyle = "#313e42";
      ctx.beginPath();
      ctx.ellipse(this.x - hw * 1.02, this.y + 18, 14, 7, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4b524a";
      ctx.beginPath();
      ctx.ellipse(this.x + hw * 1.04, this.y + 19, 13, 6.5, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Compact brass polariscope sensor gauge inlaid on the front rock face
      const barW = hw * 1.08;
      const barX = this.x - barW * 0.5;
      const barY = this.y + 4;
      ctx.fillStyle = "rgba(10, 20, 26, 0.78)";
      ctx.strokeStyle = active ? band.color : "rgba(200, 163, 99, 0.45)";
      ctx.lineWidth = 1.4;
      renderer.drawRoundRect(barX, barY, barW, 8, 4, "rgba(10, 20, 26, 0.78)", ctx.strokeStyle, 1.4);

      if (this.state === "telegraph") {
        const progress = Math.min(1, this.timer / Math.max(0.01, this.duration));
        renderer.drawRoundRect(barX + 1, barY + 1, Math.max(4, (barW - 2) * progress), 6, 3, band.color, null);
      } else if (this.state === "erupting") {
        renderer.drawRoundRect(barX + 1, barY + 1, barW - 2, 6, 3, band.core, null);
      }

      ctx.restore();
    }
  }

  /**
   * Floating Optical Prism pickup — awards bonus score, combo refresh, and resonance.
   */
  class OpticalPrism {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.baseY = y;
      this.radius = PRISMS.radius;
      this.age = 0;
      this.lifetime = PRISMS.lifetime;
      this.phase = Math.random() * Math.PI * 2;
      this.collected = false;
    }

    isExpired() {
      return this.collected || this.age >= this.lifetime;
    }

    update(dt) {
      this.age += dt;
      this.phase += dt * 2.8;
      this.y = this.baseY + Math.sin(this.phase) * 9;
    }

    draw(renderer) {
      const ctx = renderer.ctx;
      const lifeLeft = this.lifetime - this.age;
      const fadeIn = Math.min(1, this.age * 4);
      const fadeOut = lifeLeft < 1.5 ? (Math.sin(this.age * 16) > -0.2 ? lifeLeft / 1.5 : 0.25) : 1;
      const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
      const scale = 0.85 + Math.sin(this.phase * 1.3) * 0.1;

      ctx.save();
      ctx.globalAlpha = alpha;
      renderer.drawGlowCircle(this.x, this.y, this.radius * 2.2, "rgba(255, 224, 120, 0.35)");

      ctx.translate(this.x, this.y);
      ctx.rotate(Math.sin(this.phase * 0.7) * 0.25);
      ctx.scale(scale, scale);

      // Outer golden diamond facet
      ctx.fillStyle = COLORS.prismEdge;
      ctx.beginPath();
      ctx.moveTo(0, -this.radius);
      ctx.lineTo(this.radius * 0.78, 0);
      ctx.lineTo(0, this.radius);
      ctx.lineTo(-this.radius * 0.78, 0);
      ctx.closePath();
      ctx.fill();

      // Inner bright core facet
      ctx.fillStyle = COLORS.prismCore;
      ctx.beginPath();
      ctx.moveTo(0, -this.radius * 0.56);
      ctx.lineTo(this.radius * 0.42, 0);
      ctx.lineTo(0, this.radius * 0.56);
      ctx.lineTo(-this.radius * 0.42, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Lightweight pooled-array particle and visual-effect manager.
   */
  class ParticleSystem {
    constructor() {
      this.sparks = [];
      this.steam = [];
      this.rings = [];
      this.texts = [];
    }

    reset() {
      this.sparks.length = 0;
      this.steam.length = 0;
      this.rings.length = 0;
      this.texts.length = 0;
    }

    spawnSpark(x, y, vx, vy, color, life = 0.45, size = 3.2) {
      if (this.sparks.length > 260) return;
      this.sparks.push({ x, y, vx, vy, color, life, maxLife: life, size });
    }

    spawnBurst(x, y, color, count = 14, speedMin = 80, speedMax = 240) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.35;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        this.spawnSpark(
          x,
          y,
          Math.cos(a) * speed,
          Math.sin(a) * speed,
          color,
          0.32 + Math.random() * 0.28,
          2.5 + Math.random() * 2.8
        );
      }
    }

    spawnSteam(x, y, color, scale = 1) {
      if (this.steam.length > 110) return;
      this.steam.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 28,
        vy: -45 - Math.random() * 75 * scale,
        radius: (8 + Math.random() * 14) * scale,
        color,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
      });
    }

    spawnRing(x, y, color, startR = 16, endR = 96, duration = 0.35, lineWidth = 3) {
      this.rings.push({ x, y, color, startR, endR, age: 0, duration, lineWidth });
    }

    spawnText(x, y, text, color = COLORS.textPrimary, size = 20) {
      this.texts.push({ x, y, vy: -58, text, color, size, age: 0, duration: 0.85 });
    }

    update(dt) {
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const p = this.sparks[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-3.2 * dt);
        p.vy *= Math.exp(-2.4 * dt);
      }

      for (let i = this.steam.length - 1; i >= 0; i--) {
        const s = this.steam[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.steam.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.radius += dt * 16;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.age += dt;
        if (r.age >= r.duration) {
          this.rings.splice(i, 1);
        }
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.age += dt;
        if (t.age >= t.duration) {
          this.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= Math.exp(-2.2 * dt);
      }
    }

    drawSteam(ctx) {
      ctx.save();
      for (const s of this.steam) {
        const alpha = Math.max(0, (s.life / s.maxLife) * 0.55);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawForeground(ctx) {
      ctx.save();
      // Shockwave rings
      for (const r of this.rings) {
        const t = r.age / r.duration;
        const radius = r.startR + (r.endR - r.startR) * (1 - Math.pow(1 - t, 3));
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * (1 - t * 0.65);
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sparks
      for (const p of this.sparks) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.45 + alpha * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating score & event callouts
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const t of this.texts) {
        const progress = t.age / t.duration;
        ctx.globalAlpha = Math.max(0, 1 - Math.pow(progress, 1.8));
        ctx.font = `700 ${t.size}px 'Segoe UI', system-ui, sans-serif`;
        ctx.fillStyle = "rgba(4, 12, 20, 0.72)";
        ctx.fillText(t.text, t.x + 1, t.y + 2);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
  }

  App.PlayerLens = PlayerLens;
  App.GeyserVent = GeyserVent;
  App.OpticalPrism = OpticalPrism;
  App.ParticleSystem = ParticleSystem;
})(window);

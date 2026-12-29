(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const {
    WIDTH,
    GROUND_Y,
    GROUND_WALK_Y,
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
   * Playable Geothermal Explorer character carrying a handheld Polariscope lens.
   * Supports smooth left/right keyboard movement (A/D, ArrowLeft/ArrowRight),
   * turnaround boost, idle breathing/blinking, walk cycle, flowing scarf physics,
   * and polarity-flip animation.
   */
  class PlayerLens {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = WIDTH * 0.5;
      this.feetY = GROUND_WALK_Y;
      this.y = this.feetY - 38;
      this.vx = 0;
      this.vy = 0;
      this.radius = PLAYER.radius;

      this.polarity = 0;
      this.displayAngle = POLARITIES[0].angleRad;
      this.flipCooldown = 0;

      this.shields = PLAYER.maxShields;
      this.invulnTimer = 0;
      this.refractGlow = 0;

      // Animation & platformer state
      this.grounded = true;
      this.coyoteTimer = 0;
      this.facing = 1; // 1 = right, -1 = left
      this.facingScale = 1;
      this.walkPhase = 0;
      this.moveBlend = 0; // 0 = idle, 1 = full run
      this.idleTime = 0;
      this.tilt = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.hopY = 0;
      this.hopVel = 0;
      this.stepAccum = 0;
      this.blinkTimer = 2.6;
      this.isBlinking = false;
      this.pulsePhase = 0;
      this.scarfWave = 0;
    }

    flip() {
      if (this.flipCooldown > 0) return false;
      this.polarity = 1 - this.polarity;
      this.flipCooldown = PLAYER.flipCooldown;
      // Cute tactile hop & subtle squash impulse when switching polarity
      if (this.hopY >= -2) {
        this.hopVel = -185;
        this.squashX = 0.88;
        this.squashY = 1.14;
      }
      return true;
    }

    /**
     * Gentle ambient animation used on the title screen so the explorer
     * breathes, blinks, and sways in the warm geothermal breeze.
     */
    updateIdle(dt) {
      this.idleTime += dt;
      this.pulsePhase += dt * 3.8;
      this.scarfWave += dt * 4.5;
      this.moveBlend *= Math.exp(-8 * dt);
      this.tilt *= Math.exp(-8 * dt);
      this._updateBlink(dt);
      this._updateSprings(dt);
      this.y = this.feetY - 38 + this.hopY;
    }

    _updateBlink(dt) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        if (this.isBlinking) {
          this.isBlinking = false;
          this.blinkTimer = 2.4 + Math.random() * 2.6;
        } else {
          this.isBlinking = true;
          this.blinkTimer = 0.12;
        }
      }
    }

    _updateSprings(dt) {
      // Recover squash-and-stretch smoothly back to (1, 1)
      const k = Math.min(1, dt * 15);
      this.squashX += (1 - this.squashX) * k;
      this.squashY += (1 - this.squashY) * k;

      // Mini flip hop physics
      if (this.hopY < 0 || this.hopVel < 0) {
        this.hopVel += 1120 * dt;
        this.hopY += this.hopVel * dt;
        if (this.hopY >= 0) {
          this.hopY = 0;
          this.hopVel = 0;
          this.squashX = 1.14;
          this.squashY = 0.88;
        }
      }

      // Smoothly ease facing scale for snappy yet soft turnarounds
      this.facingScale += (this.facing - this.facingScale) * Math.min(1, dt * 16);
    }

    update(dt, input, particles, map, stressTargetAlignments = {}) {
      const wasGrounded = this.grounded;
      this.idleTime += dt;
      this.pulsePhase += dt * 4.2;
      if (this.flipCooldown > 0) this.flipCooldown = Math.max(0, this.flipCooldown - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.refractGlow = Math.max(0, this.refractGlow - dt * 3.8);

      // Smooth polarizer reticle rotation
      const targetAngle = POLARITIES[this.polarity].angleRad;
      this.displayAngle += (targetAngle - this.displayAngle) * Math.min(1, dt * 18);

      // Jump between separate lanes & transparent bridges
      if (input.consumeAction("jump") && (this.grounded || this.coyoteTimer > 0)) {
        this.vy = PLAYER.jumpVel;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.squashX = 0.86;
        this.squashY = 1.16;
      }

      // Horizontal keyboard movement (ArrowLeft/A and ArrowRight/D)
      // Adapts acceleration, braking, and sliding to the room's frictionState ("high" vs "zero")
      const frictionState = map ? map.getFrictionState(this) : "high";
      const isZeroFriction = frictionState === "zero";
      const moveX = input.getMoveX(this.x, this.vx);

      if (moveX !== 0) {
        const reversing = this.vx !== 0 && Math.sign(moveX) !== Math.sign(this.vx);
        const baseAccel = isZeroFriction ? PLAYER.accel * 0.55 : PLAYER.accel * 1.15;
        const accel = baseAccel * (!isZeroFriction && reversing ? PLAYER.turnBoost : 1);
        this.vx += moveX * accel * dt;

        if (moveX !== this.facing) {
          this.facing = moveX;
          this.squashX = 0.86;
          this.squashY = 1.12;
        }
      } else if (!isZeroFriction) {
        // High friction: crisp exponential braking
        const damp = Math.exp(-PLAYER.friction * 1.45 * dt);
        this.vx *= damp;
        if (Math.abs(this.vx) < 4) this.vx = 0;
      }
      // Zero friction: velocity is preserved so the player slides continuously!

      if (Math.abs(this.vx) > PLAYER.maxSpeed) {
        this.vx = Math.sign(this.vx) * PLAYER.maxSpeed;
      }

      this.x += this.vx * dt;

      // Vertical gravity & platform/bridge collision
      const prevFeetY = this.feetY;
      this.vy += PLAYER.gravity * dt;
      this.feetY += this.vy * dt;

      if (map) {
        map.resolveCollisions(this, prevFeetY, input.isDropHeld(), stressTargetAlignments);
      }
      // Safety floor clamp
      if (this.feetY > GROUND_WALK_Y) {
        this.feetY = GROUND_WALK_Y;
        this.vy = 0;
        this.grounded = true;
        this.coyoteTimer = PLAYER.coyoteTime;
      }
      if (!wasGrounded && this.grounded && prevFeetY < this.feetY) {
        this.squashX = 1.14;
        this.squashY = 0.88;
      }

      // Clamp cleanly within the geothermal terrace bounds
      if (this.x < PLAY_MARGIN_X) {
        this.x = PLAY_MARGIN_X;
        this.vx = Math.max(0, this.vx);
      } else if (this.x > WIDTH - PLAY_MARGIN_X) {
        this.x = WIDTH - PLAY_MARGIN_X;
        this.vx = Math.min(0, this.vx);
      }

      // Animation blending based on ground speed
      const speedRatio = Math.min(1, Math.abs(this.vx) / PLAYER.maxSpeed);
      this.moveBlend += (speedRatio - this.moveBlend) * Math.min(1, dt * 12);

      // Walk cycle frequency scales naturally with movement speed
      if (speedRatio > 0.04) {
        this.walkPhase += dt * (6 + speedRatio * 10);
        this.stepAccum += dt * (1.8 + speedRatio * 3.8);
        if (particles && this.stepAccum >= 1 && this.hopY >= -2) {
          this.stepAccum = 0;
          particles.spawnSteam(
            this.x - this.facing * 8 + (Math.random() - 0.5) * 6,
            this.feetY - 2,
            "rgba(224, 212, 186, 0.36)",
            0.65
          );
        }
      } else {
        this.stepAccum = 0.6;
      }

      this.scarfWave += dt * (4.4 + speedRatio * 10.5);

      const targetTilt = (this.vx / PLAYER.maxSpeed) * 0.16;
      this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 12);

      this._updateBlink(dt);
      this._updateSprings(dt);

      // Keep collision center synced to character torso
      this.y = this.feetY - 38 + this.hopY;
    }

    draw(renderer, resonanceRatio, time) {
      const ctx = renderer.ctx;
      const band = POLARITIES[this.polarity];

      // Subtle grounded shadow anchored on the terrace even during flip hop
      const shadowScale = Math.max(0.65, 1 + this.hopY * 0.008);
      ctx.save();
      ctx.fillStyle = "rgba(7, 18, 26, 0.44)";
      ctx.beginPath();
      ctx.ellipse(this.x, this.feetY + 2, 24 * shadowScale, 6.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Blink softly when invulnerable after taking damage
      if (this.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        this._drawExplorer(renderer, ctx, band, resonanceRatio);
        ctx.restore();
        return;
      }
      this._drawExplorer(renderer, ctx, band, resonanceRatio);
    }

    _drawExplorer(renderer, ctx, band, resonanceRatio) {
      const speedNorm = this.moveBlend;
      const stride = Math.sin(this.walkPhase) * speedNorm;
      const walkBob = Math.abs(Math.sin(this.walkPhase)) * 5.5 * speedNorm;
      const breath = Math.sin(this.idleTime * 2.8) * 1.6 * (1 - speedNorm * 0.65);

      // Soft aura around the character matching active polarity
      const auraR = 54 + this.refractGlow * 28 + Math.sin(this.pulsePhase) * 3;
      renderer.drawGlowCircle(this.x, this.y - 4, auraR, band.soft);

      ctx.save();
      // Anchor transform at feet for natural lean, hop, and squash-stretch
      ctx.translate(this.x, this.feetY + this.hopY);
      ctx.rotate(this.tilt);
      ctx.scale(this.facingScale * this.squashX, this.squashY);

      // --- Flowing polarity-tinted scarf trailing behind collar ---
      this._drawScarf(ctx, band, speedNorm, walkBob, breath);

      // --- Back leg ---
      this._drawLeg(ctx, -6, -24 - walkBob * 0.3, -stride * 13, -Math.max(0, -stride) * 4, "#1e323f", "#332924");

      // --- Back arm ---
      this._drawArm(ctx, -10, -48 - walkBob + breath, stride * 0.62, "#c8beb0");

      // --- Expedition backpack ---
      ctx.fillStyle = "#4d4134";
      ctx.strokeStyle = "rgba(232, 206, 162, 0.32)";
      ctx.lineWidth = 1.4;
      renderer.drawRoundRect(-23, -53 - walkBob + breath, 12, 24, 5, "#4d4134", "rgba(232, 206, 162, 0.32)", 1.3);
      // Small brass canister on pack
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(-20, -48 - walkBob + breath, 5, 11);

      // --- Front leg ---
      this._drawLeg(ctx, 6, -24 - walkBob * 0.3, stride * 13, -Math.max(0, stride) * 4, "#274152", "#47372e");

      // --- Insulated expedition parka torso ---
      const torsoY = -55 - walkBob + breath;
      const coatGrad = ctx.createLinearGradient(-15, torsoY, 15, torsoY + 34);
      coatGrad.addColorStop(0, "#f0ebe1");
      coatGrad.addColorStop(0.55, "#dfd5c5");
      coatGrad.addColorStop(1, "#b8ac98");
      ctx.fillStyle = coatGrad;
      ctx.strokeStyle = "#3c3732";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-12, torsoY + 2);
      ctx.quadraticCurveTo(0, torsoY - 4, 12, torsoY + 2);
      ctx.lineTo(15, torsoY + 31);
      ctx.quadraticCurveTo(0, torsoY + 35, -15, torsoY + 31);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Parka brass utility belt & center placket
      ctx.fillStyle = "#4b3d30";
      ctx.fillRect(-14, torsoY + 22, 28, 5);
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(1, torsoY + 21.5, 6, 6);
      ctx.fillStyle = band.color;
      ctx.fillRect(0, torsoY + 4, 3, 17);

      // --- Explorer head & hood/helmet ---
      const headY = torsoY - 14;
      // Warm face
      ctx.fillStyle = "#f2ccb0";
      ctx.beginPath();
      ctx.arc(2, headY, 12.5, 0, Math.PI * 2);
      ctx.fill();

      // Protective explorer beanie / brass-rimmed helmet
      const hatGrad = ctx.createLinearGradient(-12, headY - 14, 14, headY + 2);
      hatGrad.addColorStop(0, "#2f5369");
      hatGrad.addColorStop(1, "#182f3e");
      ctx.fillStyle = hatGrad;
      ctx.strokeStyle = "rgba(218, 200, 160, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, headY - 2, 13.5, Math.PI * 0.96, Math.PI * 2.08);
      ctx.lineTo(14, headY - 2);
      ctx.quadraticCurveTo(2, headY - 7, -13, headY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing goggles perched on helmet brow (reflects active polarity!)
      renderer.drawRoundRect(-1, headY - 12, 13, 6.5, 3, "#142633", COLORS.brass, 1.3);
      ctx.fillStyle = band.color;
      ctx.beginPath();
      ctx.ellipse(5.5, headY - 8.7, 4.4, 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expressive eyes (blink naturally!)
      ctx.fillStyle = "#1d2933";
      if (this.isBlinking) {
        ctx.fillRect(4, headY + 0.5, 4, 1.4);
        ctx.fillRect(10, headY + 0.5, 3.2, 1.4);
      } else {
        ctx.beginPath();
        ctx.arc(6, headY + 1, 1.75, 0, Math.PI * 2);
        ctx.arc(11.3, headY + 1, 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(6.5, headY + 0.4, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle rosy cheek from cold geothermal mountain air
      ctx.fillStyle = "rgba(228, 128, 118, 0.36)";
      ctx.beginPath();
      ctx.ellipse(3.6, headY + 4.8, 2.8, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Collar ring of scarf
      renderer.drawRoundRect(-13, torsoY - 3, 27, 8, 4, band.color, "rgba(8, 22, 34, 0.4)", 1.2);

      // --- Front arm holding the Polariscope Lens ---
      ctx.save();
      const shoulderX = 8;
      const shoulderY = torsoY + 11;
      const reachAngle = -0.35 + Math.sin(this.idleTime * 2.5) * 0.05 - stride * 0.14;
      ctx.translate(shoulderX, shoulderY);
      ctx.rotate(reachAngle);
      ctx.fillStyle = "#ebe3d5";
      ctx.strokeStyle = "#3c3732";
      ctx.lineWidth = 1.4;
      renderer.drawRoundRect(-3, -3.5, 22, 7.5, 3.8, "#ebe3d5", "#3c3732", 1.3);
      // Glove
      ctx.fillStyle = "#4d3c30";
      ctx.beginPath();
      ctx.arc(19, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Handheld Polariscope Lens ring (displays crisp 0° Cyan or 90° Amber grating)
      const lensX = 31;
      const lensY = -1;
      const lensR = 13.5;
      renderer.drawGlowCircle(lensX, lensY, lensR * (1.85 + this.refractGlow * 0.8), band.glow);

      // Brass resonance ring around lens
      ctx.strokeStyle = "rgba(220, 240, 250, 0.25)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(lensX, lensY, lensR + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      if (resonanceRatio > 0.01) {
        ctx.strokeStyle = resonanceRatio >= 0.85 ? COLORS.prismEdge : band.color;
        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(lensX, lensY, lensR + 4.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * resonanceRatio);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(8, 22, 34, 0.88)";
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rotating polarizer bars inside the handheld lens
      ctx.save();
      ctx.translate(lensX, lensY);
      ctx.rotate(this.displayAngle);
      ctx.beginPath();
      ctx.arc(0, 0, lensR - 2.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = band.color;
      ctx.lineWidth = 2;
      for (let gy = -7; gy <= 7; gy += 4.5) {
        ctx.beginPath();
        ctx.moveTo(-lensR, gy);
        ctx.lineTo(lensR, gy);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = band.core;
      ctx.beginPath();
      ctx.arc(lensX, lensY, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    _drawLeg(ctx, hipX, hipY, swingX, liftY, pantsColor, bootColor) {
      ctx.save();
      const footX = hipX + swingX;
      const footY = -4 + liftY;
      ctx.strokeStyle = pantsColor;
      ctx.lineWidth = 7.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      // Sturdy hiking boot
      ctx.fillStyle = bootColor;
      ctx.beginPath();
      ctx.ellipse(footX + 3, footY + 2, 7.5, 4.3, swingX * 0.015, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawArm(ctx, shoulderX, shoulderY, swingAngle, color) {
      ctx.save();
      ctx.translate(shoulderX, shoulderY);
      ctx.rotate(swingAngle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 17);
      ctx.stroke();
      ctx.fillStyle = "#4d3c30";
      ctx.beginPath();
      ctx.arc(0, 18, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawScarf(ctx, band, speedNorm, walkBob, breath) {
      const startX = -10;
      const startY = -55 - walkBob + breath;
      const tailLen = 18 + speedNorm * 22;
      const wave1 = Math.sin(this.scarfWave) * (4 + speedNorm * 4);
      const wave2 = Math.cos(this.scarfWave - 1.1) * (6 + speedNorm * 5);

      ctx.save();
      ctx.strokeStyle = band.color;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(
        startX - tailLen * 0.4,
        startY + 4 + wave1,
        startX - tailLen * 0.78,
        startY + 11 + wave2,
        startX - tailLen,
        startY + 8 + wave1 * 0.9
      );
      ctx.stroke();

      // Thin bright inner stripe for visual crispness
      ctx.strokeStyle = band.core;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.stroke();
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
      this.warningSoundPlayed = false;
    }

    trigger(polarity, telegraphDuration, eruptDuration) {
      this.state = "telegraph";
      this.polarity = polarity;
      this.timer = 0;
      this.duration = telegraphDuration;
      this.eruptDuration = eruptDuration;
      this.currentHeight = 0;
      this.soundPlayed = false;
      this.warningSoundPlayed = false;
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
        if (!isAmbient && !this.warningSoundPlayed) {
          audio.playSteamWarning(this.polarity);
          this.warningSoundPlayed = true;
        }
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
      if (this.sparks.length >= 260) return;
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
      if (this.steam.length >= 110) return;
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

  /**
   * Environmental Hazard:
   * - "steam_burst": horizontal high-pressure steam jet that damages on contact
   * - "blocked_path": temporary crystal-steam barrier that blocks horizontal passage
   * Both telegraph with clear visual warnings before activating.
   */
  class EnvironmentalHazard {
    constructor(type, x, y, w, h) {
      this.type = type; // "steam_burst" | "blocked_path"
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.state = "warning"; // "warning" -> "active" -> "done"
      this.timer = 0;
      this.warningDuration = type === "steam_burst" ? 1.6 : 1.8;
      this.activeDuration = type === "steam_burst" ? 1.4 : 3.5;
    }

    isDone() {
      return this.state === "done";
    }

    update(dt, particles) {
      this.timer += dt;
      if (this.state === "warning") {
        if (this.timer >= this.warningDuration) {
          this.state = "active";
          this.timer = 0;
        }
        return;
      }
      if (this.state === "active") {
        if (particles && Math.random() < dt * 18) {
          particles.spawnSteam(
            this.x + Math.random() * this.w,
            this.y + Math.random() * this.h,
            this.type === "steam_burst" ? "rgba(255, 160, 120, 0.42)" : "rgba(255, 92, 119, 0.35)",
            1.2
          );
        }
        if (this.timer >= this.activeDuration) {
          this.state = "done";
        }
      }
    }

    intersectsPlayer(player) {
      if (this.state !== "active") return false;
      const px1 = player.x - player.radius * 0.7;
      const px2 = player.x + player.radius * 0.7;
      const py1 = player.y - player.radius;
      const py2 = player.feetY;
      return px2 > this.x && px1 < this.x + this.w && py2 > this.y && py1 < this.y + this.h;
    }

    blockPlayer(player) {
      if (this.type !== "blocked_path" || this.state !== "active") return;
      if (player.feetY <= this.y || player.y - player.radius >= this.y + this.h) return;
      const half = player.radius * 0.75;
      const center = this.x + this.w * 0.5;
      if (player.x + half > this.x && player.x - half < this.x + this.w) {
        if (player.x < center) {
          player.x = this.x - half;
          player.vx = Math.min(0, player.vx);
        } else {
          player.x = this.x + this.w + half;
          player.vx = Math.max(0, player.vx);
        }
      }
    }

    draw(renderer, time) {
      const ctx = renderer.ctx;
      ctx.save();
      if (this.state === "warning") {
        const pulse = 0.45 + 0.55 * Math.sin(time * 16);
        const progress = Math.min(1, this.timer / this.warningDuration);
        ctx.globalAlpha = 0.25 + pulse * 0.35;
        ctx.fillStyle = "rgba(255, 92, 119, 0.22)";
        ctx.fillRect(this.x, this.y, this.w, this.h);

        ctx.strokeStyle = COLORS.danger;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(this.x, this.y, this.w, this.h);
        ctx.setLineDash([]);

        ctx.globalAlpha = 0.9;
        ctx.fillStyle = COLORS.danger;
        ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        const label = this.type === "steam_burst" ? "⚠ STEAM BURST" : "⚠ PATH BLOCKING";
        ctx.fillText(`${label} (${(this.warningDuration - this.timer).toFixed(1)}s)`, this.x + this.w * 0.5, this.y - 10);

        // Progress bar
        ctx.fillStyle = COLORS.danger;
        ctx.fillRect(this.x, this.y + this.h - 4, this.w * progress, 4);
      } else if (this.state === "active") {
        if (this.type === "steam_burst") {
          const grad = ctx.createLinearGradient(this.x, this.y, this.x + this.w, this.y);
          grad.addColorStop(0, "rgba(255, 130, 80, 0.15)");
          grad.addColorStop(0.5, "rgba(255, 220, 190, 0.72)");
          grad.addColorStop(1, "rgba(255, 130, 80, 0.15)");
          ctx.fillStyle = grad;
          ctx.fillRect(this.x, this.y, this.w, this.h);
        } else {
          // Temporary crystal-steam barrier
          renderer.drawRoundRect(
            this.x,
            this.y,
            this.w,
            this.h,
            6,
            "rgba(255, 92, 119, 0.38)",
            COLORS.danger,
            2.2
          );
          ctx.fillStyle = COLORS.textPrimary;
          ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("BLOCKED", this.x + this.w * 0.5, this.y + this.h * 0.5 + 4);
        }
      }
      ctx.restore();
    }
  }

  App.PlayerLens = PlayerLens;
  App.GeyserVent = GeyserVent;
  App.OpticalPrism = OpticalPrism;
  App.ParticleSystem = ParticleSystem;
  App.EnvironmentalHazard = EnvironmentalHazard;
})(window);

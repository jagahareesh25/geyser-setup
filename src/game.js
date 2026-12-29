(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const {
    WIDTH,
    HEIGHT,
    GROUND_Y,
    PLAY_MARGIN_X,
    PLAY_MIN_Y,
    PLAY_MAX_Y,
    STATES,
    POLARITIES,
    COLORS,
    PLAYER,
    VENTS,
    PRISMS,
    SCORING,
    GAME_OVER_LOCK,
    STORAGE_KEY_BEST,
    TITLE,
  } = App.CONFIG;

  /**
   * Core Game Controller.
   * Owns the requestAnimationFrame loop, fixed-cap delta timing, state machine,
   * vent wave director, collision checks, scoring, and canvas-rendered UI overlays.
   */
  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new App.Renderer(canvas);
      this.audio = new App.AudioSystem();
      this.input = new App.InputManager(canvas, this.renderer, this.audio);

      this.map = new App.GameMap();
      this.polariscope = new App.PolariscopeMachine();
      this.player = new App.PlayerLens();
      this.particles = new App.ParticleSystem();
      this.vents = this._createVents();
      this.prisms = [];
      this.hazards = [];
      this.hazardSpawnTimer = 4.5;

      this.state = STATES.MENU;
      this.time = 0;
      this.elapsedRun = 0;
      this.lastFrameTime = 0;
      this.rafId = 0;
      this.hitstopTimer = 0;
      this.gameOverLock = 0;

      // Score & progression metrics
      this.score = 0;
      this.bestScore = this._loadBestScore();
      this.completedLevel = 0;
      this.combo = 1;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.resonance = 0;
      this.refractTimeAccum = 0;
      this.refractSoundAccum = 0;
      this.prismCount = 0;
      this.refractTicks = 0;
      this.burstCount = 0;

      // Spawner & timed pressure cycle state
      this.ventSpawnTimer = 0.8;
      this.prismSpawnTimer = 1.6;
      this.ambientTimer = 0.9;
      this.pressurePhase = "CALM"; // "CALM" | "WARNING" | "SURGE"
      this.pressureTimer = 8.0;
      this.starterStep = 0; // 0: align filters, 1: jump on safe bridge, 2: reach the exit

      // Interactive UI button hitboxes (virtual world coords)
      this.uiButtons = {
        play: { x: WIDTH * 0.5 - 120, y: 396, w: 240, h: 56 },
        instructions: { x: WIDTH * 0.5 - 120, y: 462, w: 240, h: 48 },
        back: { x: WIDTH * 0.5 - 120, y: 536, w: 240, h: 52 },
        resume: { x: WIDTH * 0.5 - 120, y: 332, w: 240, h: 54 },
        restartPause: { x: WIDTH * 0.5 - 120, y: 400, w: 240, h: 54 },
        retry: { x: WIDTH * 0.5 - 124, y: 500, w: 248, h: 58 },
        nextLevel: { x: WIDTH * 0.5 - 124, y: 492, w: 248, h: 58 },
        mute: { x: WIDTH - 104, y: 20, w: 38, h: 38 },
        pause: { x: WIDTH - 58, y: 20, w: 38, h: 38 },
      };

      this._loop = this._loop.bind(this);
    }

    _createVents() {
      const ventXs = this.map ? this.map.getRoom().ventXs : [160, 390, 640, 890, 1120];
      return ventXs.map((x, i) => new App.GeyserVent(i, x));
    }

    _enterRoom(roomId, spawnX) {
      this.map.setRoom(roomId);
      this.map.setPressurePhase(this.pressurePhase);
      this.pressureTimer = Math.min(
        this.pressureTimer,
        this._getPressurePhaseDuration(this.pressurePhase)
      );
      this.vents = this._createVents();
      this.prisms.length = 0;
      this.hazards.length = 0;
      this.hazardSpawnTimer = 4.5 * (this.map.getRoom().hazardSpawnMultiplier || 1);
      this.particles.reset();
      this.player.x = spawnX;
      this.player.vx = 0;
      this.renderer.addFlash(this.map.getRoom().accent, 0.22);
      this._spawnPrism();
    }

    _completeLevel(level) {
      this.completedLevel = level;
      this.score += level === 1 ? 500 : 1000;
      this._saveBestScore();
      this.audio.playHarmonicBurst();
      this.state = STATES.VICTORY;
      this.input.clearTransient();
    }

    _advanceFromLevelComplete() {
      if (this.completedLevel === 1) {
        this.state = STATES.PLAYING;
        this._enterRoom("basin", 140);
      } else {
        this.startNewRun();
      }
    }

    _loadBestScore() {
      try {
        const val = Number(global.localStorage.getItem(STORAGE_KEY_BEST));
        return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      } catch {
        return 0;
      }
    }

    _saveBestScore() {
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
        try {
          global.localStorage.setItem(STORAGE_KEY_BEST, String(this.bestScore));
        } catch {
          // Ignore storage quota/privacy restrictions
        }
      }
    }

    start() {
      this.lastFrameTime = performance.now();
      this.rafId = global.requestAnimationFrame(this._loop);
    }

    destroy() {
      if (this.rafId) global.cancelAnimationFrame(this.rafId);
      this.input.detach();
      this.audio.destroy();
      this.renderer.destroy();
    }

    startNewRun() {
      this.audio.unlock();
      this.audio.playStart();
      this.input.clearTransient();

      this.state = STATES.PLAYING;
      this.elapsedRun = 0;
      this.completedLevel = 0;
      this.hitstopTimer = 0;
      this.score = 0;
      this.combo = 1;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.resonance = 0;
      this.refractTimeAccum = 0;
      this.refractSoundAccum = 0;
      this.prismCount = 0;
      this.refractTicks = 0;
      this.burstCount = 0;

      this.map.reset();
      this.polariscope.reset();
      this.vents = this._createVents();
      this.player.reset();
      this.particles.reset();
      this.prisms.length = 0;
      this.hazards.length = 0;
      this.hazardSpawnTimer = 4.5;

      this.ventSpawnTimer = 0.7;
      this.prismSpawnTimer = 1.4;
      this.pressurePhase = "CALM";
      this.pressureTimer = 8.0;
      this.map.setPressurePhase(this.pressurePhase);
      this.starterStep = 0;
      this._spawnPrism();
    }

    _loop(now) {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(App.CONFIG.MAX_DT, Math.max(0, rawDt));

      this.update(dt);
      this.render();

      this.rafId = global.requestAnimationFrame(this._loop);
    }

    _pointInRect(x, y, r) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    _isHovered(rect) {
      return this.input.pointer.active && this._pointInRect(this.input.pointer.x, this.input.pointer.y, rect);
    }

    update(dt) {
      this.time += dt;
      this.renderer.updateEffects(dt);
      this.audio.update(dt);

      // Global mute toggle
      if (this.input.consumeAction("mute")) {
        this.audio.toggleMute();
      }

      const clicks = this.input.consumeClicks();
      for (const click of clicks) {
        if (this._pointInRect(click.x, click.y, this.uiButtons.mute)) {
          this.audio.toggleMute();
          continue;
        }
        if (this.state === STATES.MENU && this._pointInRect(click.x, click.y, this.uiButtons.play)) {
          this.startNewRun();
          return;
        }
        if (
          this.state === STATES.MENU &&
          this._pointInRect(click.x, click.y, this.uiButtons.instructions)
        ) {
          this.state = STATES.INSTRUCTIONS;
          return;
        }
        if (this.state === STATES.INSTRUCTIONS && this._pointInRect(click.x, click.y, this.uiButtons.back)) {
          this.state = STATES.MENU;
          return;
        }
        if (this.state === STATES.PLAYING && this._pointInRect(click.x, click.y, this.uiButtons.pause)) {
          this.state = STATES.PAUSED;
          this.input.clearTransient();
          return;
        }
        if (this.state === STATES.PAUSED) {
          if (this._pointInRect(click.x, click.y, this.uiButtons.resume)) {
            this.state = STATES.PLAYING;
            return;
          }
          if (this._pointInRect(click.x, click.y, this.uiButtons.restartPause)) {
            this.startNewRun();
            return;
          }
        }
        if (
          this.state === STATES.GAME_OVER &&
          this.gameOverLock <= 0 &&
          this._pointInRect(click.x, click.y, this.uiButtons.retry)
        ) {
          this.startNewRun();
          return;
        }
        if (
          this.state === STATES.VICTORY &&
          this._pointInRect(click.x, click.y, this.uiButtons.nextLevel)
        ) {
          this._advanceFromLevelComplete();
          return;
        }
        // Any other click during active play flips polarization
        if (this.state === STATES.PLAYING) {
          this._tryFlipPlayer();
        }
      }

      if (this.state === STATES.MENU) {
        if (this.input.consumeAction("help")) {
          this.state = STATES.INSTRUCTIONS;
          return;
        }
        if (this.input.consumeAction("confirm")) {
          this.startNewRun();
          return;
        }
        this._updateAmbientScene(dt);
        return;
      }

      if (this.state === STATES.INSTRUCTIONS) {
        if (
          this.input.consumeAction("pause") ||
          this.input.consumeAction("confirm") ||
          this.input.consumeAction("help")
        ) {
          this.state = STATES.MENU;
        }
        return;
      }

      if (this.state === STATES.PAUSED) {
        if (this.input.consumeAction("pause")) {
          this.state = STATES.PLAYING;
          return;
        }
        if (this.input.consumeAction("restart")) {
          this.startNewRun();
        }
        return;
      }

      if (this.state === STATES.GAME_OVER) {
        this.gameOverLock = Math.max(0, this.gameOverLock - dt);
        this.particles.update(dt);
        for (const vent of this.vents) vent.update(dt, this.audio, this.particles, true);
        if (this.gameOverLock <= 0 && (this.input.consumeAction("confirm") || this.input.consumeAction("restart"))) {
          this.startNewRun();
        }
        return;
      }

      if (this.state === STATES.VICTORY) {
        this.particles.update(dt);
        if (this.input.consumeAction("confirm")) {
          this._advanceFromLevelComplete();
        }
        return;
      }

      // PLAYING state
      if (this.input.consumeAction("pause")) {
        this.state = STATES.PAUSED;
        this.input.clearTransient();
        return;
      }
      if (this.input.consumeAction("restart")) {
        this.startNewRun();
        return;
      }
      if (this.input.consumeAction("flip")) {
        this._tryFlipPlayer();
      }
      if (this.input.consumeAction("vent")) {
        this._triggerNearestVent();
      }
      // Consume unused confirm presses
      this.input.consumeAction("confirm");
      this.input.consumeAction("help");

      // Brief impact hitstop for tactile game feel
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        return;
      }

      this.elapsedRun += dt;
      this.map.update(dt);
      this.polariscope.update(dt, this.input, this.vents);
      const stressTargetAlignments = this.map.getStressTargetAlignments(
        this.polariscope.filter1Deg,
        this.polariscope.filter2Deg
      );
      this.player.update(dt, this.input, this.particles, this.map, stressTargetAlignments);
      const currentStressTarget = this.map.getStressTargetAt(this.player);
      if (currentStressTarget && stressTargetAlignments[currentStressTarget] >= 0.8) {
        this.map.completeStressTarget(currentStressTarget);
      }
      for (const h of this.hazards) {
        h.blockPlayer(this.player);
      }
      this.particles.update(dt);

      if (this.map.checkDestination(this.player)) {
        this._completeLevel(this.map.getRoom().levelNumber);
        return;
      }

      // Room portal transition
      const portal = this.map.checkPortals(this.player);
      if (portal) {
        this._enterRoom(portal.targetRoom, portal.spawnX);
        return;
      }

      // Combo decay timer
      if (this.combo > 1) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 1;
          this.comboTimer = 0;
        }
      }

      // Guided first level: calm geysers, no random hazards, progressive tutorial
      if (this.map.currentRoomId === "starter") {
        this.pressurePhase = "CALM";
        this.map.setPressurePhase(this.pressurePhase);
        if (this.starterStep === 0 && this.polariscope.getStressVisibility() >= 0.78) {
          this.starterStep = 1;
        } else if (this.starterStep === 1 && this.player.grounded && this.player.feetY < 520) {
          this.starterStep = 2;
        }
      } else {
        // Update timed geyser pressure cycle, wave directors & hazards
        this._updatePressureCycle(dt);
        this._updateVentDirector(dt);
        this._updateHazards(dt);
      }
      this._updatePrisms(dt);

      // Update vents and evaluate plume interactions
      let isRefracting = false;
      for (const vent of this.vents) {
        vent.update(dt, this.audio, this.particles, false);

        if (vent.intersectsPlayer(this.player)) {
          if (vent.polarity === this.player.polarity) {
            isRefracting = true;
            this._applyRefraction(dt, vent);
          } else if (this.player.invulnTimer <= 0) {
            this._applyDamage(vent);
          }
        }
      }

      if (!isRefracting) {
        this.refractTimeAccum = 0;
      }

      this._saveBestScore();
    }

    _updateAmbientScene(dt) {
      this.player.updateIdle(dt);
      this.particles.update(dt);
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 1.45 + Math.random() * 0.9;
        const idle = this.vents.filter((v) => v.state === "idle");
        if (idle.length > 0) {
          const vent = idle[Math.floor(Math.random() * idle.length)];
          vent.trigger(Math.random() < 0.5 ? 0 : 1, 1.35, 1.4);
        }
      }
      for (const vent of this.vents) {
        vent.update(dt, this.audio, this.particles, true);
      }
    }

    _tryFlipPlayer() {
      if (!this.player.flip()) return;
      const band = POLARITIES[this.player.polarity];
      this.audio.playFlip(this.player.polarity);
      this.particles.spawnRing(this.player.x, this.player.y, band.color, 20, 62, 0.24, 2.5);
    }

    _triggerNearestVent() {
      let nearest = null;
      let bestDist = 78;
      for (const vent of this.vents) {
        const d = Math.abs(vent.x - this.player.x);
        if (d < bestDist && vent.state === "idle") {
          bestDist = d;
          nearest = vent;
        }
      }
      if (!nearest) return;

      // Manually open the geothermal valve matching the player's current polarity
      nearest.trigger(this.player.polarity, 0.35, 1.85);
      const band = POLARITIES[this.player.polarity];
      this.particles.spawnRing(nearest.x, nearest.y - 10, band.color, 14, 90, 0.32, 3);
      this.particles.spawnText(nearest.x, nearest.y - 42, "VALVE OPEN", band.core, 15);

      // Influence surrounding environment: loft nearby prisms on the steam draft
      for (const prism of this.prisms) {
        if (Math.abs(prism.x - nearest.x) < 160) {
          prism.baseY = Math.max(240, prism.baseY - 48);
        }
      }
    }

    _getDifficulty() {
      // Smoothly ramps from 0.0 to 1.0 over ~90 seconds
      return Math.min(1, this.elapsedRun / 90);
    }

    _getPressurePhaseDuration(phase) {
      const defaults = { CALM: 8.0, WARNING: 3.2, SURGE: 6.5 };
      const cycle = this.map.getRoom().pressureCycle;
      return cycle && cycle[phase.toLowerCase()]
        ? cycle[phase.toLowerCase()]
        : defaults[phase];
    }

    _updateHazards(dt) {
      this.hazardSpawnTimer -= dt;
      if (this.hazardSpawnTimer <= 0 && this.hazards.length < 2) {
        const type = Math.random() < 0.5 ? "steam_burst" : "blocked_path";
        const x = 220 + Math.random() * (WIDTH - 480);
        const y = type === "steam_burst" ? App.CONFIG.GROUND_WALK_Y - 56 : App.CONFIG.GROUND_WALK_Y - 82;
        const w = type === "steam_burst" ? 180 : 44;
        const h = type === "steam_burst" ? 48 : 82;
        this.hazards.push(new App.EnvironmentalHazard(type, x, y, w, h));
        const baseInterval = this.pressurePhase === "SURGE" ? 3.2 : 5.5;
        this.hazardSpawnTimer = baseInterval * (this.map.getRoom().hazardSpawnMultiplier || 1);
      }

      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const hz = this.hazards[i];
        hz.update(dt, this.particles);
        if (hz.type === "steam_burst" && hz.intersectsPlayer(this.player) && this.player.invulnTimer <= 0) {
          this._applyDamage({ x: hz.x + hz.w * 0.5 });
        }
        if (hz.isDone()) {
          this.hazards.splice(i, 1);
        }
      }
    }

    _updatePressureCycle(dt) {
      this.pressureTimer -= dt;
      if (this.pressureTimer > 0) return;

      if (this.pressurePhase === "CALM") {
        this.pressurePhase = "WARNING";
        this.pressureTimer = this._getPressurePhaseDuration("WARNING");
      } else if (this.pressurePhase === "WARNING") {
        this.pressurePhase = "SURGE";
        this.pressureTimer = this._getPressurePhaseDuration("SURGE");
        this.renderer.addShake(7, 0.28);
        this.renderer.addFlash(COLORS.danger, 0.22);
      } else {
        this.pressurePhase = "CALM";
        this.pressureTimer = this._getPressurePhaseDuration("CALM");
      }
      this.map.setPressurePhase(this.pressurePhase);
    }

    _updateVentDirector(dt) {
      const diff = this._getDifficulty();
      const surgeMult = this.pressurePhase === "SURGE" ? 0.58 : 1.0;
      const roomSpawnMultiplier = this.map.getRoom().ventSpawnMultiplier || 1;
      this.ventSpawnTimer -= dt;
      if (this.ventSpawnTimer > 0) return;

      const idleVents = this.vents.filter((v) => v.state === "idle");
      if (idleVents.length > 0) {
        const maxSimultaneous =
          this.pressurePhase === "SURGE"
            ? Math.min(this.vents.length, 4)
            : Math.min(this.vents.length, diff > 0.55 ? 3 : 2);
        const activeCount = this.vents.length - idleVents.length;
        const canLaunch = Math.max(0, maxSimultaneous - activeCount);

        if (canLaunch > 0) {
          const burstCount =
            this.pressurePhase === "SURGE" && canLaunch >= 2
              ? 2
              : diff > 0.22 && canLaunch >= 2 && Math.random() < 0.25 + diff * 0.3
              ? 2
              : 1;
          for (let i = 0; i < burstCount && idleVents.length > 0; i++) {
            const pickIdx = Math.floor(Math.random() * idleVents.length);
            const vent = idleVents.splice(pickIdx, 1)[0];
            const polarity = Math.random() < 0.5 ? 0 : 1;
            const telegraph =
              VENTS.baseTelegraph - diff * (VENTS.baseTelegraph - VENTS.minTelegraph);
            const erupt =
              VENTS.baseEruptDuration + diff * (VENTS.maxEruptDuration - VENTS.baseEruptDuration);
            vent.trigger(polarity, telegraph, erupt);
          }
        }
      }

      const interval =
        (VENTS.baseInterval - diff * (VENTS.baseInterval - VENTS.minInterval)) *
        surgeMult *
        roomSpawnMultiplier;
      this.ventSpawnTimer = interval * (0.85 + Math.random() * 0.3);
    }

    _spawnPrism() {
      const pt = this.map.getRandomLanePoint();
      this.prisms.push(new App.OpticalPrism(pt.x, pt.y));
    }

    _updatePrisms(dt) {
      const diff = this._getDifficulty();
      this.prismSpawnTimer -= dt;
      if (this.prismSpawnTimer <= 0 && this.prisms.length < 2) {
        this._spawnPrism();
        this.prismSpawnTimer =
          PRISMS.baseSpawnInterval - diff * (PRISMS.baseSpawnInterval - PRISMS.minSpawnInterval);
      }

      for (let i = this.prisms.length - 1; i >= 0; i--) {
        const prism = this.prisms[i];
        prism.update(dt);

        const dist = Math.hypot(this.player.x - prism.x, this.player.y - prism.y);
        if (dist <= this.player.radius + prism.radius + 4) {
          prism.collected = true;
          this._collectPrism(prism);
        }

        if (prism.isExpired()) {
          this.prisms.splice(i, 1);
        }
      }
    }

    _collectPrism(prism) {
      this.prismCount += 1;
      this.combo = Math.min(SCORING.maxCombo, this.combo + 1);
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTimer = SCORING.comboTimeout;

      const gained = PRISMS.scoreValue * this.combo;
      this.score += gained;
      this.addResonance(PRISMS.resonanceGain);

      this.audio.playPrism(this.combo);
      this.particles.spawnBurst(prism.x, prism.y, COLORS.prismEdge, 16, 70, 210);
      this.particles.spawnRing(prism.x, prism.y, COLORS.prismCore, 12, 74, 0.34, 2.5);
      this.particles.spawnText(prism.x, prism.y - 16, `+${gained}`, COLORS.prismCore, 22);
    }

    _applyRefraction(dt, vent) {
      const band = POLARITIES[vent.polarity];
      this.player.refractGlow = 1;
      this.comboTimer = SCORING.comboTimeout;

      // Interactive steam updraft: matching plume buoys the explorer upward toward upper lanes
      this.player.vy = Math.min(this.player.vy, -280);
      this.player.grounded = false;

      this.score += SCORING.refractTickScore * this.combo * dt;
      this.refractTimeAccum += dt;
      this.refractSoundAccum += dt;

      if (this.refractTimeAccum >= 0.45) {
        this.refractTimeAccum = 0;
        this.refractTicks += 1;
        this.combo = Math.min(SCORING.maxCombo, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.particles.spawnText(
          this.player.x,
          this.player.y - 36,
          `x${this.combo}`,
          band.core,
          17
        );
      }

      if (this.refractSoundAccum >= 0.14) {
        this.refractSoundAccum = 0;
        this.audio.playRefractTick(this.combo);
      }

      if (Math.random() < dt * 26) {
        this.particles.spawnSpark(
          this.player.x + (Math.random() - 0.5) * 32,
          this.player.y + (Math.random() - 0.5) * 32,
          (Math.random() - 0.5) * 140,
          -90 - Math.random() * 140,
          Math.random() < 0.45 ? band.core : band.color,
          0.35
        );
      }

      this.addResonance(SCORING.resonancePerSecond * dt);
    }

    addResonance(amount) {
      this.resonance = Math.min(100, this.resonance + amount);
      if (this.resonance >= 100) {
        this._triggerHarmonicBurst();
      }
    }

    _triggerHarmonicBurst() {
      this.resonance = 0;
      this.burstCount += 1;
      const bonus = SCORING.harmonicBurstBonus * Math.max(1, Math.min(this.combo, 4));
      this.score += bonus;

      this.audio.playHarmonicBurst();
      this.renderer.addShake(9, 0.34);
      this.renderer.addFlash(COLORS.prismCore, 0.32);

      this.particles.spawnRing(this.player.x, this.player.y, COLORS.prismCore, 24, 520, 0.55, 6);
      this.particles.spawnRing(
        this.player.x,
        this.player.y,
        POLARITIES[this.player.polarity].color,
        18,
        360,
        0.48,
        4
      );
      this.particles.spawnBurst(this.player.x, this.player.y, COLORS.prismEdge, 28, 120, 380);
      this.particles.spawnText(
        this.player.x,
        this.player.y - 44,
        `HARMONIC +${bonus}`,
        COLORS.prismCore,
        26
      );

      // Pacify active opposing vents and reward a fresh prism
      for (const vent of this.vents) {
        if (vent.state === "erupting" || vent.state === "telegraph") {
          vent.cancelToCooldown();
        }
      }
      if (this.prisms.length < 3) {
        this._spawnPrism();
      }
    }

    _applyDamage(vent) {
      this.player.shields -= 1;
      this.player.invulnTimer = PLAYER.invulnDuration;
      this.combo = 1;
      this.comboTimer = 0;
      this.hitstopTimer = 0.065;

      // Knock away from the center of the offending vent with a tactile recoil hop
      const pushDir = this.player.x < vent.x ? -1 : 1;
      this.player.vx = pushDir * 380;
      this.player.hopVel = -210;
      this.player.squashX = 1.16;
      this.player.squashY = 0.84;

      this.audio.playHit();
      this.renderer.addShake(11, 0.28);
      this.renderer.addFlash(COLORS.danger, 0.28);
      this.particles.spawnBurst(this.player.x, this.player.y, COLORS.danger, 20, 90, 290);
      this.particles.spawnRing(this.player.x, this.player.y, COLORS.danger, 18, 92, 0.32, 3.5);
      this.particles.spawnText(this.player.x, this.player.y - 34, "PHASE MISMATCH", COLORS.danger, 18);

      if (this.player.shields <= 0) {
        this._saveBestScore();
        this.state = STATES.GAME_OVER;
        this.gameOverLock = GAME_OVER_LOCK;
        this.audio.playGameOver();
        this.input.clearTransient();
      }
    }

    render() {
      const r = this.renderer;
      const ctx = r.ctx;
      const env = r.environment;

      r.beginFrame();
      // Animated sky clouds, distant fumaroles, rolling valley mist, and dawn sun rays
      env.drawAnimatedSkyAndMist(ctx, this.time);
      r.drawAmbientCaustics(this.time);
      env.drawAtmosphereMotes(ctx, this.time);

      // Shimmering hot-spring water ripples & dynamic geyser reflections
      env.drawPoolReflections(ctx, this.vents, this.time);

      // Layer 1: Geyser plumes & telegraph columns
      for (const vent of this.vents) {
        vent.drawPlume(r, this.time);
      }

      // Layer 1b: Angle-dependent photoelastic stress lines in vent steam
      this.polariscope.drawStressLines(r, this.vents, this.time);

      // Layer 2: Soft steam wisps
      this.particles.drawSteam(ctx);

      // Layer 3: Sculpted natural geyserite rock vents grounded on sinter terrace
      for (const vent of this.vents) {
        vent.drawNozzle(r);
      }

      // Layer 3b: Platform lanes, transparent optical-glass bridges (with stress lines), and room portals
      const stressTargetAlignments = this.map.getStressTargetAlignments(
        this.polariscope.filter1Deg,
        this.polariscope.filter2Deg
      );
      this.map.draw(
        r,
        this.time,
        this.polariscope.getStressVisibility(),
        stressTargetAlignments,
        this.state !== STATES.MENU && this.state !== STATES.INSTRUCTIONS
      );

      // Layer 3c: Vent Steam Polariscope Machine with two rotatable cross filters
      this.polariscope.draw(r, this.time);

      // Layer 4: Collectible prisms & environmental hazards
      for (const prism of this.prisms) {
        prism.draw(r);
      }
      for (const hz of this.hazards) {
        hz.draw(r, this.time);
      }

      // Layer 5: Animated Polariscope Explorer walking along the terrace
      this.player.draw(r, this.resonance / 100, this.time);

      // Layer 6: Foreground basalt boulders & hardy alpine sedge framing
      env.drawForegroundFraming(ctx);

      // Layer 7: Sparks, shockwaves, floating combat/score text
      this.particles.drawForeground(ctx);

      // Layer 8: Bezel vignette & edge flash
      r.drawBezelOverlay();

      // Layer 8: HUD & state overlays
      if (this.state === STATES.PLAYING || this.state === STATES.PAUSED || this.state === STATES.GAME_OVER) {
        this._drawHUD();
      }
      this._drawUtilityButtons();

      if (this.state === STATES.MENU) {
        this._drawMenuOverlay();
      } else if (this.state === STATES.INSTRUCTIONS) {
        this._drawInstructionsOverlay();
      } else if (this.state === STATES.PAUSED) {
        this._drawPauseOverlay();
      } else if (this.state === STATES.GAME_OVER) {
        this._drawGameOverOverlay();
      } else if (this.state === STATES.VICTORY) {
        this._drawVictoryOverlay();
      }

      r.endFrame();
    }

    _drawHUD() {
      const r = this.renderer;
      const ctx = r.ctx;
      const band = POLARITIES[this.player.polarity];

      // Top-left: Score & Combo badge
      r.drawRoundRect(20, 18, 224, 62, 12, "rgba(8, 20, 32, 0.72)", COLORS.panelBorder, 1.4);
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("SCORE", 36, 35);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "800 26px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(Math.floor(this.score).toLocaleString(), 36, 61);

      if (this.combo > 1) {
        ctx.textAlign = "right";
        ctx.fillStyle = COLORS.prismEdge;
        ctx.font = "800 22px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(`x${this.combo}`, 228, 49);

        // Combo decay bar
        const pct = Math.max(0, this.comboTimer / SCORING.comboTimeout);
        ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
        ctx.fillRect(156, 66, 72, 4);
        ctx.fillStyle = COLORS.prismEdge;
        ctx.fillRect(156, 66, 72 * pct, 4);
      }
      ctx.restore();

      // Top-center: Shields + Resonance meter + Active Polarity chip
      r.drawRoundRect(WIDTH * 0.5 - 205, 18, 410, 56, 12, "rgba(8, 20, 32, 0.72)", COLORS.panelBorder, 1.4);

      // Shields (left side of center bar)
      ctx.save();
      for (let i = 0; i < PLAYER.maxShields; i++) {
        const sx = WIDTH * 0.5 - 178 + i * 28;
        const sy = 46;
        const alive = i < this.player.shields;
        ctx.fillStyle = alive ? COLORS.prismEdge : "rgba(120, 155, 175, 0.2)";
        ctx.strokeStyle = alive ? COLORS.prismCore : "rgba(150, 190, 210, 0.35)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 9);
        ctx.lineTo(sx + 8, sy);
        ctx.lineTo(sx, sy + 9);
        ctx.lineTo(sx - 8, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Resonance bar (center)
      const barX = WIDTH * 0.5 - 78;
      const barY = 48;
      const barW = 148;
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("RESONANCE", barX, 37);
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      r.drawRoundRect(barX, barY, barW, 10, 5, "rgba(255, 255, 255, 0.12)", null);
      if (this.resonance > 0) {
        const fillW = Math.max(8, (barW * this.resonance) / 100);
        r.drawRoundRect(
          barX,
          barY,
          fillW,
          10,
          5,
          this.resonance >= 80 ? COLORS.prismEdge : band.color,
          null
        );
      }

      // Polarity readout chip (right side of center bar)
      const chipX = WIDTH * 0.5 + 88;
      r.drawRoundRect(chipX, 29, 100, 34, 8, band.soft, band.color, 1.5);
      ctx.fillStyle = band.core;
      ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${band.name} ${band.angleLabel}`, chipX + 50, 46);
      ctx.restore();

      // Compact control hint
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(210, 236, 245, 0.72)";
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        "MOVE A/D OR MOUSE  •  JUMP W  •  FILTERS Q/E + J/L OR WHEEL  •  FLIP SPACE/CLICK  •  VENT F",
        WIDTH * 0.5,
        HEIGHT - 20
      );

      const room = this.map.getRoom();
      const frictionState = this.map.getFrictionState(this.player);
      const frictionLabel = room.frictionState === "zero"
        ? "ZERO FRICTION (SLIDE)"
        : this.pressurePhase === "SURGE" && room.surgeFrictionState
          ? "SURGE-WIDE SLIDE"
          : frictionState === "zero"
            ? "SLICK GLASS"
            : "HIGH FRICTION";
      const hasStressTargets = Boolean(room.stressTargets && room.stressTargets.length);
      const panelX = 20;
      const panelY = 92;
      const panelW = 400;
      const panelH = hasStressTargets ? 170 : 128;
      r.drawRoundRect(
        panelX,
        panelY,
        panelW,
        panelH,
        12,
        "rgba(8, 20, 32, 0.84)",
        COLORS.panelBorder,
        1.2
      );

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = room.accent;
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`LEVEL ${room.levelNumber}  •  ${room.name}`, panelX + 16, panelY + 18);

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "700 9px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("ANGLE", panelX + 16, panelY + 43);
      ctx.fillStyle = POLARITIES[0].color;
      ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`F1 ${Math.round(this.polariscope.filter1Deg)}°`, panelX + 80, panelY + 43);
      ctx.fillStyle = POLARITIES[1].color;
      ctx.fillText(`F2 ${Math.round(this.polariscope.filter2Deg)}°`, panelX + 170, panelY + 43);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.fillText(`Δ ${Math.round(this.polariscope.getDeltaDeg())}°`, panelX + 260, panelY + 43);

      let pressureText;
      let pressureColor;
      if (room.id === "starter") {
        pressureText = "PRESSURE  •  CALM TRAINING";
        pressureColor = POLARITIES[0].color;
      } else if (this.pressurePhase === "WARNING") {
        pressureText = `PRESSURE  •  SURGE IN ${this.pressureTimer.toFixed(1)}s`;
        pressureColor = COLORS.danger;
      } else if (this.pressurePhase === "SURGE") {
        pressureText = `PRESSURE  •  SURGE ${this.pressureTimer.toFixed(1)}s`;
        pressureColor = POLARITIES[1].color;
      } else {
        pressureText = `PRESSURE  •  CALM ${this.pressureTimer.toFixed(1)}s`;
        pressureColor = POLARITIES[0].color;
      }

      ctx.fillStyle = pressureColor;
      ctx.font = "800 10px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(pressureText, panelX + 16, panelY + 67);
      ctx.textAlign = "right";
      ctx.fillStyle = frictionLabel === "HIGH FRICTION" ? COLORS.textMuted : COLORS.prismEdge;
      ctx.font = "700 9px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(frictionLabel, panelX + panelW - 16, panelY + 67);
      ctx.textAlign = "left";

      let objective;
      if (room.id === "starter") {
        objective = [
          "Align filters to reveal the safe bridge.",
          "Jump onto the glowing glass bridge.",
          "Reach the golden exit beacon.",
        ][this.starterStep];
      } else if (hasStressTargets) {
        objective = this.map.hasCompletedAllStressTargets()
          ? "Reach the Caldera Exit."
          : "Align and stand on both shear bridges.";
      } else if (room.destination) {
        objective = "Reach the golden destination beacon.";
      } else {
        objective = "Reach a glowing archway; collect prisms.";
      }

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "700 9px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("OBJECTIVE", panelX + 16, panelY + 91);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(objective, panelX + 16, panelY + 108);

      if (hasStressTargets) {
        const alignments = this.map.getStressTargetAlignments(
          this.polariscope.filter1Deg,
          this.polariscope.filter2Deg
        );
        ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
        for (let i = 0; i < room.stressTargets.length; i++) {
          const target = room.stressTargets[i];
          const progress = alignments[target.id] || 0;
          const completed = this.map.isStressTargetComplete(target.id);
          const state = completed
            ? "CLEARED"
            : progress >= 0.8
              ? "OPEN"
              : `ALIGN ${Math.round(progress * 100)}%`;
          ctx.fillStyle = completed || progress >= 0.8 ? POLARITIES[i].color : COLORS.textMuted;
          ctx.fillText(
            `${target.label}  •  F1 ${target.filter1Deg}° / F2 ${target.filter2Deg}°  •  ${state}`,
            panelX + 16,
            panelY + 132 + i * 18
          );
        }
      }
      ctx.restore();

      // Pressure warning line marks the route before the surge arrives.
      if (this.pressurePhase === "WARNING") {
        const pulse = 0.55 + 0.45 * Math.sin(this.time * 14);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = COLORS.danger;
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(60, App.CONFIG.GROUND_WALK_Y);
        ctx.lineTo(WIDTH - 60, App.CONFIG.GROUND_WALK_Y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (this.map.roomBannerTimer > 0) {
        const alpha = Math.min(1, this.map.roomBannerTimer * 1.4);
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.fillStyle = COLORS.textPrimary;
        ctx.font = "800 26px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(room.name, WIDTH * 0.5, 134);
        ctx.fillStyle = room.accent;
        ctx.font = "600 14px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(room.subtitle, WIDTH * 0.5, 160);
      }
      ctx.restore();
    }

    _drawUtilityButtons() {
      const r = this.renderer;
      const ctx = r.ctx;

      // Mute button
      const muteHovered = this._isHovered(this.uiButtons.mute);
      r.drawRoundRect(
        this.uiButtons.mute.x,
        this.uiButtons.mute.y,
        this.uiButtons.mute.w,
        this.uiButtons.mute.h,
        10,
        muteHovered ? "rgba(28, 56, 78, 0.9)" : "rgba(8, 20, 32, 0.72)",
        muteHovered ? POLARITIES[0].color : COLORS.panelBorder,
        1.4
      );
      ctx.save();
      ctx.translate(this.uiButtons.mute.x + 19, this.uiButtons.mute.y + 19);
      ctx.fillStyle = this.audio.muted ? COLORS.danger : COLORS.textPrimary;
      ctx.strokeStyle = this.audio.muted ? COLORS.danger : COLORS.textPrimary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -3);
      ctx.lineTo(-3, -3);
      ctx.lineTo(2, -7);
      ctx.lineTo(2, 7);
      ctx.lineTo(-3, 3);
      ctx.lineTo(-7, 3);
      ctx.closePath();
      ctx.fill();
      if (this.audio.muted) {
        ctx.beginPath();
        ctx.moveTo(5, -4);
        ctx.lineTo(10, 4);
        ctx.moveTo(10, -4);
        ctx.lineTo(5, 4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(3, 0, 5, -0.7, 0.7);
        ctx.stroke();
      }
      ctx.restore();

      // Pause button (visible in active/paused states)
      if (this.state === STATES.PLAYING || this.state === STATES.PAUSED) {
        const pauseHovered = this._isHovered(this.uiButtons.pause);
        r.drawRoundRect(
          this.uiButtons.pause.x,
          this.uiButtons.pause.y,
          this.uiButtons.pause.w,
          this.uiButtons.pause.h,
          10,
          pauseHovered ? "rgba(28, 56, 78, 0.9)" : "rgba(8, 20, 32, 0.72)",
          pauseHovered ? POLARITIES[0].color : COLORS.panelBorder,
          1.4
        );
        ctx.save();
        ctx.fillStyle = COLORS.textPrimary;
        if (this.state === STATES.PAUSED) {
          ctx.beginPath();
          ctx.moveTo(this.uiButtons.pause.x + 15, this.uiButtons.pause.y + 11);
          ctx.lineTo(this.uiButtons.pause.x + 28, this.uiButtons.pause.y + 19);
          ctx.lineTo(this.uiButtons.pause.x + 15, this.uiButtons.pause.y + 27);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(this.uiButtons.pause.x + 13, this.uiButtons.pause.y + 12, 4, 14);
          ctx.fillRect(this.uiButtons.pause.x + 21, this.uiButtons.pause.y + 12, 4, 14);
        }
        ctx.restore();
      }
    }

    _drawMenuOverlay() {
      const r = this.renderer;
      const ctx = r.ctx;

      // Subtle scrim lets the volcanic peaks & steaming basin shine behind the title
      ctx.save();
      ctx.fillStyle = "rgba(6, 15, 24, 0.34)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Decorative dual-polarity lens emblem above the title
      const cx = WIDTH * 0.5;
      const emblemY = 128;
      r.drawGlowCircle(cx - 26, emblemY, 58, POLARITIES[0].glow);
      r.drawGlowCircle(cx + 26, emblemY, 58, POLARITIES[1].glow);
      ctx.strokeStyle = POLARITIES[0].color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 18, emblemY, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = POLARITIES[1].color;
      ctx.beginPath();
      ctx.arc(cx + 18, emblemY, 24, 0, Math.PI * 2);
      ctx.stroke();

      // Title
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "800 56px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(TITLE, cx, 206);

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "500 19px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        "Walk the geothermal ridge, match lens polarity to refract plumes, and dodge opposite waves.",
        cx,
        256
      );

      // Compact polarity key card
      r.drawRoundRect(cx - 265, 292, 530, 74, 14, COLORS.panelBg, COLORS.panelBorder, 1.5);
      // Cyan indicator
      ctx.fillStyle = POLARITIES[0].color;
      ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("CYAN 0°   ═", cx - 154, 318);
      // Amber indicator
      ctx.fillStyle = POLARITIES[1].color;
      ctx.fillText("AMBER 90°   ║", cx, 318);
      // Prism indicator
      ctx.fillStyle = COLORS.prismEdge;
      ctx.fillText("PRISMS   ◆", cx + 154, 318);

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "500 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("A / D or mouse: Move   •   Space / Click: Flip   •   Wheel: Rotate analyzer", cx, 347);

      // Keep the high score clear of both buttons and the explorer.
      if (this.bestScore > 0) {
        ctx.fillStyle = COLORS.prismEdge;
        ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(`BEST SCORE: ${this.bestScore.toLocaleString()}`, cx, 378);
      }

      ctx.restore();

      r.drawButton(this.uiButtons.play, "PLAY  (ENTER)", POLARITIES[0].color, this._isHovered(this.uiButtons.play));
      r.drawButton(
        this.uiButtons.instructions,
        "HOW TO PLAY  (I)",
        POLARITIES[1].color,
        this._isHovered(this.uiButtons.instructions)
      );
    }

    _drawInstructionsOverlay() {
      const r = this.renderer;
      const ctx = r.ctx;
      const cx = WIDTH * 0.5;

      ctx.save();
      ctx.fillStyle = "rgba(4, 12, 20, 0.66)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      r.drawRoundRect(cx - 390, 142, 780, 446, 18, COLORS.panelBg, COLORS.panelBorder, 1.8);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.prismCore;
      ctx.font = "800 34px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("FIELD GUIDE", cx, 190);

      const leftX = cx - 360;
      const rightX = cx + 24;
      r.drawRoundRect(leftX, 220, 336, 258, 12, "rgba(10, 26, 39, 0.84)", COLORS.panelBorder, 1);
      r.drawRoundRect(rightX, 220, 336, 258, 12, "rgba(10, 26, 39, 0.84)", COLORS.panelBorder, 1);

      ctx.textAlign = "left";
      ctx.fillStyle = POLARITIES[0].color;
      ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("LEVEL 1  •  POLARISCOPE APPROACH", leftX + 18, 250);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "500 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Rotate both filters to reveal the safe bridge.", leftX + 18, 278);
      ctx.fillText("Jump onto it, then reach the golden beacon.", leftX + 18, 299);

      ctx.fillStyle = POLARITIES[1].color;
      ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("LEVEL 2  •  SINTER BASIN", leftX + 18, 350);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "500 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Read each shear's F1/F2 angles in the HUD.", leftX + 18, 378);
      ctx.fillText("Align and stand on both bridges to clear them.", leftX + 18, 399);
      ctx.fillText("Then reach the exit; surges make glass slick.", leftX + 18, 420);

      ctx.fillStyle = COLORS.prismCore;
      ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("CONTROLS", rightX + 18, 250);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "500 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("Move: A/D or steer with the mouse", rightX + 18, 278);
      ctx.fillText("Jump / drop: W or ↑  /  S or ↓", rightX + 18, 302);
      ctx.fillText("Rotate filters: Q/E  •  J/L or mouse wheel", rightX + 18, 326);
      ctx.fillText("Flip polarity: Space or click", rightX + 18, 350);
      ctx.fillText("Open a vent: F  •  Pause: P or Esc", rightX + 18, 374);
      ctx.fillText("Mute: M  •  Field guide: I", rightX + 18, 398);

      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("ENTER / ESC TO RETURN", cx, 510);
      ctx.restore();

      r.drawButton(
        this.uiButtons.back,
        "BACK TO TITLE",
        POLARITIES[0].color,
        this._isHovered(this.uiButtons.back)
      );
    }

    _drawPauseOverlay() {
      const r = this.renderer;
      const ctx = r.ctx;
      const cx = WIDTH * 0.5;

      ctx.save();
      ctx.fillStyle = "rgba(4, 12, 20, 0.58)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      r.drawRoundRect(cx - 190, 232, 380, 260, 18, COLORS.panelBg, COLORS.panelBorder, 1.8);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "800 38px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("PAUSED", cx, 286);
      ctx.restore();

      r.drawButton(
        this.uiButtons.resume,
        "RESUME",
        POLARITIES[0].color,
        this._isHovered(this.uiButtons.resume)
      );
      r.drawButton(
        this.uiButtons.restartPause,
        "RESTART",
        POLARITIES[1].color,
        this._isHovered(this.uiButtons.restartPause)
      );
    }

    _drawGameOverOverlay() {
      const r = this.renderer;
      const ctx = r.ctx;
      const cx = WIDTH * 0.5;

      ctx.save();
      ctx.fillStyle = "rgba(4, 12, 20, 0.66)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      r.drawRoundRect(cx - 250, 168, 500, 418, 18, COLORS.panelBg, COLORS.panelBorder, 1.8);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.danger;
      ctx.font = "800 40px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("OPTICS SHATTERED", cx, 224);

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("FINAL SCORE", cx, 276);

      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "800 52px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(Math.floor(this.score).toLocaleString(), cx, 322);

      // Summary stats grid
      const stats = [
        ["BEST", this.bestScore.toLocaleString()],
        ["MAX COMBO", `x${this.maxCombo}`],
        ["TIME", `${this.elapsedRun.toFixed(1)}s`],
        ["PRISMS", String(this.prismCount)],
      ];
      for (let i = 0; i < stats.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const sx = cx - 108 + col * 216;
        const sy = 392 + row * 56;
        ctx.fillStyle = COLORS.textMuted;
        ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(stats[i][0], sx, sy - 11);
        ctx.fillStyle = COLORS.textPrimary;
        ctx.font = "700 22px 'Segoe UI', system-ui, sans-serif";
        ctx.fillText(stats[i][1], sx, sy + 12);
      }

      ctx.restore();

      r.drawButton(
        this.uiButtons.retry,
        "PLAY AGAIN",
        POLARITIES[0].color,
        this._isHovered(this.uiButtons.retry)
      );
    }

    _drawVictoryOverlay() {
      const r = this.renderer;
      const ctx = r.ctx;
      const cx = WIDTH * 0.5;
      const firstLevelComplete = this.completedLevel === 1;

      ctx.save();
      ctx.fillStyle = "rgba(4, 14, 22, 0.62)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      r.drawRoundRect(cx - 250, 178, 500, 396, 18, COLORS.panelBg, COLORS.prismEdge, 2);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COLORS.prismEdge;
      ctx.font = "800 40px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(firstLevelComplete ? "LEVEL 1 COMPLETE!" : "BASIN MASTERED!", cx, 236);

      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "600 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(
        firstLevelComplete
          ? "The bridge is crossed. The Sinter Basin awaits."
          : "Both shear bridges are clear. The caldera is stable.",
        cx,
        290
      );

      ctx.fillStyle = COLORS.textMuted;
      ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("SCORE", cx, 344);
      ctx.fillStyle = COLORS.textPrimary;
      ctx.font = "800 48px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(Math.floor(this.score).toLocaleString(), cx, 392);
      ctx.restore();

      r.drawButton(
        this.uiButtons.nextLevel,
        firstLevelComplete ? "ENTER LEVEL 2  (ENTER)" : "PLAY AGAIN  (ENTER)",
        COLORS.prismEdge,
        this._isHovered(this.uiButtons.nextLevel)
      );
    }
  }

  App.Game = Game;
})(window);

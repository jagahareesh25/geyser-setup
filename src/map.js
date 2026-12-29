(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const { WIDTH, GROUND_WALK_Y, COLORS, POLARITIES } = App.CONFIG;

  /**
   * Multi-room platform map featuring:
   * - Separate horizontal lanes (Lower Terrace, Mid Catwalk, Upper Ridge)
   * - Transparent optical-glass bridges spanning gaps & geyser plumes
   * - Interconnected rooms with glowing archway portals
   */
  const ROOMS = {
    starter: {
      id: "starter",
      name: "TRAINING TERRACE",
      subtitle: "Guided Starter Level • Calm Geysers",
      frictionState: "high",
      accent: POLARITIES[0].color,
      ventXs: [220, 1060],
      platforms: [
        // Simple lower terrace
        { x: 60, y: GROUND_WALK_Y, w: 1160, h: 20, type: "rock", lane: "lower" },
        // Simple mid-lane bridges: left = safe, right = unstable
        { x: 240, y: 475, w: 300, h: 12, type: "glass_bridge", lane: "mid", safe: true },
        { x: 740, y: 475, w: 300, h: 12, type: "glass_bridge", lane: "mid", safe: false },
      ],
      portals: [
        { x: WIDTH - 110, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "basin", spawnX: 140, label: "SINTER BASIN →" },
      ],
      destination: { x: 472, y: 475 - 64, w: 54, h: 64, label: "DESTINATION" },
    },

    basin: {
      id: "basin",
      name: "SUNLIT SINTER BASIN",
      subtitle: "Slick Glass • Short Pressure Windows",
      frictionState: "high",
      surgeFrictionState: "zero",
      pressureCycle: { calm: 5.8, warning: 1.8, surge: 6.4 },
      ventSpawnMultiplier: 0.88,
      hazardSpawnMultiplier: 0.85,
      accent: POLARITIES[0].color,
      ventXs: [150, 360, 570, 780, 990, 1140],
      stressTargets: [
        { id: "west", label: "WEST SHEAR", filter1Deg: 35, filter2Deg: 125, toleranceDeg: 10 },
        { id: "east", label: "EAST SHEAR", filter1Deg: 145, filter2Deg: 55, toleranceDeg: 10 },
      ],
      platforms: [
        // Lower lane: broad sinter floor with stepping-stone routes above it
        { x: 60, y: GROUND_WALK_Y, w: 1160, h: 20, type: "rock", lane: "lower" },
        // Mid lane: broken ledges and bridges with a raised center spur
        { x: 90, y: 500, w: 190, h: 16, type: "rock", lane: "mid" },
        { x: 280, y: 500, w: 190, h: 12, type: "glass_bridge", lane: "mid", safe: true, frictionState: "zero" },
        { x: 510, y: 440, w: 170, h: 16, type: "rock", lane: "mid" },
        { x: 680, y: 440, w: 200, h: 12, type: "glass_bridge", lane: "mid", safe: true, frictionState: "zero", stressTarget: "west" },
        { x: 910, y: 500, w: 150, h: 16, type: "rock", lane: "mid" },
        { x: 1060, y: 500, w: 130, h: 12, type: "glass_bridge", lane: "mid", safe: true },
        // Upper lane: staggered observation spans above the geyser vents
        { x: 180, y: 350, w: 160, h: 16, type: "rock", lane: "upper" },
        { x: 340, y: 350, w: 200, h: 12, type: "glass_bridge", lane: "upper", safe: true, frictionState: "zero" },
        { x: 580, y: 350, w: 190, h: 12, type: "glass_bridge", lane: "upper", safe: true, frictionState: "zero", stressTarget: "east" },
        { x: 810, y: 350, w: 190, h: 16, type: "rock", lane: "upper" },
        { x: 1000, y: 350, w: 150, h: 12, type: "glass_bridge", lane: "upper", safe: true },
        // Switchback spur connects the center shelf to the upper target route
        { x: 425, y: 425, w: 90, h: 14, type: "rock", lane: "switchback" },
        { x: 515, y: 425, w: 145, h: 12, type: "glass_bridge", lane: "switchback", safe: true, frictionState: "zero" },
        { x: 660, y: 385, w: 120, h: 14, type: "rock", lane: "switchback" },
      ],
      portals: [
        { x: 64, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "obsidian", spawnX: 1150, label: "← OBSIDIAN GLASSWAY" },
        { x: WIDTH - 110, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "sanctuary", spawnX: 130, label: "PRISMATIC SANCTUARY →" },
      ],
    },

    obsidian: {
      id: "obsidian",
      name: "OBSIDIAN GLASSWAY",
      subtitle: "Western Chasm Bridges • Zero Friction",
      frictionState: "zero",
      accent: POLARITIES[1].color,
      ventXs: [280, 640, 1000],
      platforms: [
        // Lower lane: split basalt ledges with a transparent bridge over the center chasm
        { x: 60, y: GROUND_WALK_Y, w: 360, h: 20, type: "rock", lane: "lower" },
        { x: 420, y: GROUND_WALK_Y, w: 440, h: 12, type: "glass_bridge", lane: "lower", safe: true },
        { x: 860, y: GROUND_WALK_Y, w: 360, h: 20, type: "rock", lane: "lower" },
        // Mid lane: staggered transparent bridges
        { x: 180, y: 475, w: 310, h: 12, type: "glass_bridge", lane: "mid", safe: false },
        { x: 790, y: 475, w: 310, h: 12, type: "glass_bridge", lane: "mid", safe: true },
        // Upper lane: high basalt outcrop & glass span
        { x: 470, y: 340, w: 340, h: 12, type: "glass_bridge", lane: "upper", safe: true },
      ],
      portals: [
        { x: WIDTH - 110, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "basin", spawnX: 130, label: "SINTER BASIN →" },
      ],
    },

    sanctuary: {
      id: "sanctuary",
      name: "PRISMATIC SANCTUARY",
      subtitle: "Eastern Multi-Tier Observatory • High Friction",
      frictionState: "high",
      accent: COLORS.prismEdge,
      ventXs: [240, 510, 770, 1040],
      platforms: [
        // Lower lane
        { x: 60, y: GROUND_WALK_Y, w: 1160, h: 20, type: "rock", lane: "lower" },
        // Mid lane: full-width dual transparent bridges flanking a central rock pier
        { x: 140, y: 475, w: 330, h: 12, type: "glass_bridge", lane: "mid", safe: true },
        { x: 470, y: 475, w: 340, h: 16, type: "rock", lane: "mid" },
        { x: 810, y: 475, w: 330, h: 12, type: "glass_bridge", lane: "mid", safe: false },
        // Upper lane: twin high crystal walkways
        { x: 220, y: 338, w: 280, h: 12, type: "glass_bridge", lane: "upper", safe: true },
        { x: 780, y: 338, w: 280, h: 12, type: "glass_bridge", lane: "upper", safe: false },
      ],
      portals: [
        { x: 64, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "basin", spawnX: 1150, label: "← SINTER BASIN" },
      ],
    },
  };

  class GameMap {
    constructor() {
      this.currentRoomId = "starter";
      this.roomBannerTimer = 2.4;
      this.pressurePhase = "CALM";
    }

    getRoom() {
      return ROOMS[this.currentRoomId] || ROOMS.starter;
    }

    getFrictionState(player) {
      const room = this.getRoom();
      if (room.surgeFrictionState && this.pressurePhase === "SURGE") {
        return room.surgeFrictionState;
      }

      if (player) {
        const platform = room.platforms.find((p) => {
          const standingOn = player.feetY >= p.y - 2 && player.feetY <= p.y + 4;
          const overlaps = player.x + 14 >= p.x && player.x - 14 <= p.x + p.w;
          return p.frictionState && standingOn && overlaps;
        });
        if (platform) return platform.frictionState;
      }

      return room.frictionState || "high";
    }

    setPressurePhase(phase) {
      this.pressurePhase = phase;
    }

    getStressTargetAlignments(filter1Deg, filter2Deg) {
      const targets = this.getRoom().stressTargets || [];
      const axisError = (angle, target) => {
        const diff = ((angle - target + 90) % 180 + 180) % 180 - 90;
        return Math.abs(diff);
      };
      const alignments = {};

      for (const target of targets) {
        const error = Math.max(
          axisError(filter1Deg, target.filter1Deg),
          axisError(filter2Deg, target.filter2Deg)
        );
        alignments[target.id] = Math.max(0, 1 - error / target.toleranceDeg);
      }

      return alignments;
    }

    setRoom(roomId) {
      if (ROOMS[roomId]) {
        this.currentRoomId = roomId;
        this.roomBannerTimer = 2.4;
      }
    }

    reset() {
      this.setRoom("starter");
    }

    update(dt) {
      if (this.roomBannerTimer > 0) {
        this.roomBannerTimer = Math.max(0, this.roomBannerTimer - dt);
      }
    }

    /**
     * Resolves one-way platform & transparent bridge landing for the player.
     * Supports dropping through mid/upper lanes when dropHeld is true.
     */
    resolveCollisions(player, prevFeetY, dropHeld, stressTargetAlignments = {}) {
      const room = this.getRoom();
      player.grounded = false;

      if (player.vy < 0) return; // rising

      for (const p of room.platforms) {
        if (p.type === "glass_bridge" && p.safe === false) continue;
        if (p.stressTarget && (stressTargetAlignments[p.stressTarget] || 0) < 0.8) continue;
        const isLowest = p.lane === "lower";
        if (dropHeld && !isLowest) continue;

        const withinX = player.x + 14 >= p.x && player.x - 14 <= p.x + p.w;
        if (!withinX) continue;

        // Land if feet crossed the platform top surface this frame
        if (prevFeetY <= p.y + 8 && player.feetY >= p.y) {
          player.feetY = p.y;
          player.vy = 0;
          player.grounded = true;
          player.coyoteTimer = 0.1;
          return;
        }
      }
    }

    /**
     * Returns a target room & spawnX if the player walks into a room portal.
     */
    checkPortals(player) {
      const room = this.getRoom();
      for (const portal of room.portals) {
        const inX = player.x >= portal.x && player.x <= portal.x + portal.w;
        const inY = player.feetY >= portal.y && player.feetY <= portal.y + portal.h + 18;
        if (inX && inY) {
          return portal;
        }
      }
      return null;
    }

    checkDestination(player) {
      const d = this.getRoom().destination;
      if (!d) return false;
      return (
        player.x >= d.x &&
        player.x <= d.x + d.w &&
        player.feetY >= d.y &&
        player.feetY <= d.y + d.h + 14
      );
    }

    /**
     * Picks a random reachable (x, y) on one of the room's lanes for prism spawns.
     */
    getRandomLanePoint() {
      const room = this.getRoom();
      const p = room.platforms[Math.floor(Math.random() * room.platforms.length)];
      const pad = Math.min(48, p.w * 0.2);
      const x = p.x + pad + Math.random() * Math.max(20, p.w - pad * 2);
      const y = p.y - 36 - Math.random() * 18;
      return { x, y };
    }

    draw(renderer, time, stressVis = 1, stressTargetAlignments = {}) {
      const ctx = renderer.ctx;
      const room = this.getRoom();

      // Draw platforms & transparent bridges
      for (const p of room.platforms) {
        if (p.type === "glass_bridge") {
          const targetVis = p.stressTarget
            ? stressTargetAlignments[p.stressTarget]
            : undefined;
          this._drawTransparentBridge(ctx, p, time, stressVis, targetVis);
        } else {
          this._drawRockPlatform(ctx, p);
        }
      }

      for (const target of room.stressTargets || []) {
        const platform = room.platforms.find((p) => p.stressTarget === target.id);
        if (platform) {
          this._drawStressTarget(ctx, platform, target, stressTargetAlignments[target.id] || 0);
        }
      }

      // Draw room transition archways
      for (const portal of room.portals) {
        this._drawPortal(ctx, portal, room.accent, time);
      }

      // Draw Level 1 destination beacon if present
      if (room.destination) {
        this._drawDestination(ctx, room.destination, time);
      }
    }

    _drawDestination(ctx, d, time) {
      ctx.save();
      const cx = d.x + d.w * 0.5;
      const cy = d.y + d.h * 0.5;
      const pulse = 0.7 + 0.3 * Math.sin(time * 4.5);

      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 46);
      glow.addColorStop(0, `rgba(255, 224, 120, ${0.55 * pulse})`);
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();

      // Golden observatory beacon pillar
      ctx.strokeStyle = COLORS.prismEdge;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(d.x + 12, d.y + 12, d.w - 24, d.h - 12);

      ctx.fillStyle = COLORS.prismCore;
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(d.label, cx, d.y - 6);
      ctx.restore();
    }

    _drawRockPlatform(ctx, p) {
      ctx.save();
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      grad.addColorStop(0, "#5e5749");
      grad.addColorStop(0.45, "#384145");
      grad.addColorStop(1, "#1a262e");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(p.x, p.y, p.w, p.h, 5) : ctx.rect(p.x, p.y, p.w, p.h);
      ctx.fill();

      // Warm mineral rim highlight
      ctx.strokeStyle = "rgba(226, 206, 168, 0.32)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + 4, p.y + 1);
      ctx.lineTo(p.x + p.w - 4, p.y + 1);
      ctx.stroke();
      ctx.restore();
    }

    _drawTransparentBridge(ctx, p, time, stressVis = 0, targetVisibility) {
      ctx.save();
      // Reveal curve: bridges stay faint & indistinguishable until near-90° alignment
      const reveal = Math.max(0, Math.min(1, (stressVis - 0.55) / 0.35));
      const stressReveal =
        targetVisibility === undefined
          ? reveal
          : Math.max(0, Math.min(1, (targetVisibility - 0.35) / 0.65));
      const bridgeReveal = targetVisibility === undefined ? reveal : stressReveal;

      // Initially very faint, ghostly optical glass so bridges are hard to spot
      const baseAlpha = 0.05 + bridgeReveal * 0.28;
      const glassGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      glassGrad.addColorStop(0, `rgba(170, 238, 255, ${baseAlpha})`);
      glassGrad.addColorStop(0.5, `rgba(96, 198, 230, ${baseAlpha * 0.5})`);
      glassGrad.addColorStop(1, `rgba(56, 152, 190, ${baseAlpha * 0.85})`);
      ctx.fillStyle = glassGrad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Subtle shimmer only strengthens as alignment is approached
      if (bridgeReveal > 0.05) {
        const shimmerX = p.x + ((time * 90) % (p.w + 80)) - 40;
        const shimGrad = ctx.createLinearGradient(shimmerX - 30, p.y, shimmerX + 30, p.y);
        shimGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
        shimGrad.addColorStop(0.5, `rgba(230, 252, 255, ${0.32 * bridgeReveal})`);
        shimGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = shimGrad;
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }

      // Glowing photoelastic stress lines only appear when correct polariscopic alignment is achieved
      if (stressReveal > 0.04) {
        const isSafe = p.safe !== false;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = stressReveal * (isSafe ? 0.92 : 0.85);
        ctx.shadowBlur = 12 * stressReveal;
        ctx.shadowColor = p.stressTarget ? POLARITIES[p.stressTarget === "west" ? 0 : 1].color : isSafe ? POLARITIES[0].color : COLORS.danger;
        ctx.strokeStyle = p.stressTarget
          ? POLARITIES[p.stressTarget === "west" ? 0 : 1].color
          : isSafe
            ? COLORS.prismEdge
            : COLORS.danger;
        ctx.lineWidth = 2.2;

        if (isSafe) {
          // Smooth, continuous load-bearing stress arcs (correct bridge path)
          const cy = p.y + p.h * 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x + 8, cy);
          for (let x = p.x + 16; x <= p.x + p.w - 8; x += 18) {
            const wave = Math.sin((x - p.x) * 0.06 + time * 4) * 3.2;
            ctx.lineTo(x, cy + wave);
          }
          ctx.stroke();
        } else {
          // Jagged, flickering fracture stress lines (unstable bridge)
          const cy = p.y + p.h * 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x + 8, cy);
          for (let x = p.x + 18, step = 0; x <= p.x + p.w - 8; x += 16, step++) {
            const jag = (step % 2 === 0 ? -4 : 4) + Math.sin(time * 18 + step) * 1.5;
            ctx.lineTo(x, cy + jag);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Faint ghostly edge when unaligned; crisp luminous rails & brass brackets when aligned
      ctx.strokeStyle = `rgba(180, 242, 255, ${0.14 + bridgeReveal * 0.62})`;
      ctx.lineWidth = 1.2 + bridgeReveal * 0.5;
      if (bridgeReveal < 0.25) ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 0.5);
      ctx.lineTo(p.x + p.w, p.y + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      if (bridgeReveal > 0.2) {
        ctx.globalAlpha = bridgeReveal;
        ctx.fillStyle = COLORS.brass;
        ctx.fillRect(p.x - 2, p.y - 2, 8, p.h + 4);
        ctx.fillRect(p.x + p.w - 6, p.y - 2, 8, p.h + 4);
      }
      ctx.restore();
    }

    _drawStressTarget(ctx, platform, target, alignment) {
      ctx.save();
      const width = Math.min(platform.w, 184);
      const x = platform.x + (platform.w - width) * 0.5;
      const y = platform.y - 28;
      ctx.fillStyle = "rgba(8, 19, 30, 0.82)";
      ctx.fillRect(x, y, width, 22);
      ctx.strokeStyle = alignment >= 0.8 ? POLARITIES[target.id === "west" ? 0 : 1].color : COLORS.panelBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, width, 22);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 9px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = alignment >= 0.8 ? COLORS.prismCore : COLORS.textPrimary;
      const state = alignment >= 0.8 ? "OPEN" : `ALIGN ${Math.round(alignment * 100)}%`;
      ctx.fillText(`${target.label} • ${state}`, x + width * 0.5, y + 11);
      ctx.restore();
    }

    _drawPortal(ctx, portal, accent, time) {
      ctx.save();
      const cx = portal.x + portal.w * 0.5;
      const cy = portal.y + portal.h * 0.5;
      const pulse = 0.65 + 0.35 * Math.sin(time * 3.4);

      // Soft archway glow
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, portal.h * 0.7);
      grad.addColorStop(0, `rgba(140, 235, 255, ${0.28 * pulse})`);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(portal.x - 16, portal.y - 16, portal.w + 32, portal.h + 32);

      // Brass archway frame
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, portal.y + 20, portal.w * 0.44, Math.PI, 0);
      ctx.lineTo(cx + portal.w * 0.44, portal.y + portal.h);
      ctx.moveTo(cx - portal.w * 0.44, portal.y + 20);
      ctx.lineTo(cx - portal.w * 0.44, portal.y + portal.h);
      ctx.stroke();

      // Room sign label
      ctx.fillStyle = accent;
      ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = cx < WIDTH * 0.5 ? "left" : "right";
      ctx.fillText(portal.label, cx < WIDTH * 0.5 ? portal.x : portal.x + portal.w, portal.y - 10);
      ctx.restore();
    }
  }

  App.GameMap = GameMap;
  App.ROOMS = ROOMS;
})(window);

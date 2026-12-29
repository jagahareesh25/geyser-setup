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
    basin: {
      id: "basin",
      name: "SUNLIT SINTER BASIN",
      subtitle: "Central Geothermal Valley",
      accent: POLARITIES[0].color,
      ventXs: [160, 390, 640, 890, 1120],
      platforms: [
        // Lower lane: main sinter terrace
        { x: 60, y: GROUND_WALK_Y, w: 1160, h: 20, type: "rock", lane: "lower" },
        // Mid lane: left & right rock ledges connected by a transparent glass bridge
        { x: 110, y: 470, w: 230, h: 16, type: "rock", lane: "mid" },
        { x: 340, y: 470, w: 260, h: 12, type: "glass_bridge", lane: "mid" },
        { x: 680, y: 470, w: 260, h: 12, type: "glass_bridge", lane: "mid" },
        { x: 940, y: 470, w: 230, h: 16, type: "rock", lane: "mid" },
        // Upper lane: central transparent observation bridge
        { x: 430, y: 335, w: 420, h: 12, type: "glass_bridge", lane: "upper" },
      ],
      portals: [
        { x: 64, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "obsidian", spawnX: 1150, label: "← OBSIDIAN GLASSWAY" },
        { x: WIDTH - 110, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "sanctuary", spawnX: 130, label: "PRISMATIC SANCTUARY →" },
      ],
    },

    obsidian: {
      id: "obsidian",
      name: "OBSIDIAN GLASSWAY",
      subtitle: "Western Chasm Bridges",
      accent: POLARITIES[1].color,
      ventXs: [280, 640, 1000],
      platforms: [
        // Lower lane: split basalt ledges with a transparent bridge over the center chasm
        { x: 60, y: GROUND_WALK_Y, w: 360, h: 20, type: "rock", lane: "lower" },
        { x: 420, y: GROUND_WALK_Y, w: 440, h: 12, type: "glass_bridge", lane: "lower" },
        { x: 860, y: GROUND_WALK_Y, w: 360, h: 20, type: "rock", lane: "lower" },
        // Mid lane: staggered transparent bridges
        { x: 180, y: 475, w: 310, h: 12, type: "glass_bridge", lane: "mid" },
        { x: 790, y: 475, w: 310, h: 12, type: "glass_bridge", lane: "mid" },
        // Upper lane: high basalt outcrop & glass span
        { x: 470, y: 340, w: 340, h: 12, type: "glass_bridge", lane: "upper" },
      ],
      portals: [
        { x: WIDTH - 110, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "basin", spawnX: 130, label: "SINTER BASIN →" },
      ],
    },

    sanctuary: {
      id: "sanctuary",
      name: "PRISMATIC SANCTUARY",
      subtitle: "Eastern Multi-Tier Observatory",
      accent: COLORS.prismEdge,
      ventXs: [240, 510, 770, 1040],
      platforms: [
        // Lower lane
        { x: 60, y: GROUND_WALK_Y, w: 1160, h: 20, type: "rock", lane: "lower" },
        // Mid lane: full-width dual transparent bridges flanking a central rock pier
        { x: 140, y: 475, w: 330, h: 12, type: "glass_bridge", lane: "mid" },
        { x: 470, y: 475, w: 340, h: 16, type: "rock", lane: "mid" },
        { x: 810, y: 475, w: 330, h: 12, type: "glass_bridge", lane: "mid" },
        // Upper lane: twin high crystal walkways
        { x: 220, y: 338, w: 280, h: 12, type: "glass_bridge", lane: "upper" },
        { x: 780, y: 338, w: 280, h: 12, type: "glass_bridge", lane: "upper" },
      ],
      portals: [
        { x: 64, y: GROUND_WALK_Y - 76, w: 46, h: 76, targetRoom: "basin", spawnX: 1150, label: "← SINTER BASIN" },
      ],
    },
  };

  class GameMap {
    constructor() {
      this.currentRoomId = "basin";
      this.roomBannerTimer = 2.4;
    }

    getRoom() {
      return ROOMS[this.currentRoomId] || ROOMS.basin;
    }

    setRoom(roomId) {
      if (ROOMS[roomId]) {
        this.currentRoomId = roomId;
        this.roomBannerTimer = 2.4;
      }
    }

    reset() {
      this.setRoom("basin");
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
    resolveCollisions(player, prevFeetY, dropHeld) {
      const room = this.getRoom();
      player.grounded = false;

      if (player.vy < 0) return; // rising

      for (const p of room.platforms) {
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

    draw(renderer, time) {
      const ctx = renderer.ctx;
      const room = this.getRoom();

      // Draw platforms & transparent bridges
      for (const p of room.platforms) {
        if (p.type === "glass_bridge") {
          this._drawTransparentBridge(ctx, p, time);
        } else {
          this._drawRockPlatform(ctx, p);
        }
      }

      // Draw room transition archways
      for (const portal of room.portals) {
        this._drawPortal(ctx, portal, room.accent, time);
      }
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

    _drawTransparentBridge(ctx, p, time) {
      ctx.save();
      // Translucent optical-glass deck so mountains, steam & plumes show through
      const glassGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      glassGrad.addColorStop(0, "rgba(170, 238, 255, 0.34)");
      glassGrad.addColorStop(0.5, "rgba(96, 198, 230, 0.16)");
      glassGrad.addColorStop(1, "rgba(56, 152, 190, 0.28)");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Subtle animated light refraction shimmer across the glass
      const shimmerX = p.x + ((time * 90) % (p.w + 80)) - 40;
      const shimGrad = ctx.createLinearGradient(shimmerX - 30, p.y, shimmerX + 30, p.y);
      shimGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      shimGrad.addColorStop(0.5, "rgba(230, 252, 255, 0.35)");
      shimGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = shimGrad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Crisp top & bottom optical edge rails
      ctx.strokeStyle = "rgba(180, 242, 255, 0.72)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 0.5);
      ctx.lineTo(p.x + p.w, p.y + 0.5);
      ctx.stroke();

      ctx.strokeStyle = "rgba(110, 200, 230, 0.45)";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + p.h - 0.5);
      ctx.lineTo(p.x + p.w, p.y + p.h - 0.5);
      ctx.stroke();

      // Brass anchor brackets at both ends of the transparent bridge
      ctx.fillStyle = COLORS.brass;
      ctx.fillRect(p.x - 2, p.y - 2, 8, p.h + 4);
      ctx.fillRect(p.x + p.w - 6, p.y - 2, 8, p.h + 4);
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

(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const { WIDTH, HEIGHT, GROUND_Y, COLORS, POLARITIES } = App.CONFIG;

  /**
   * Deterministic PRNG (Mulberry32) so mountain silhouettes, rocks, stars,
   * sinter rings, and pine groves look thoughtfully composed on every load.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Procedural geothermal geyser valley environment.
   * Bakes static sky, snow-capped volcanic mountains, foothills, conifer groves,
   * mineral sinter terraces, and foreground rock formations onto an offscreen canvas,
   * while rendering animated clouds, fumaroles, drifting valley mist, shimmering
   * hot-spring water, and floating sunlit mist motes each frame.
   */
  class GeothermalEnvironment {
    constructor() {
      const rng = createRng(42071);

      this.clouds = this._createClouds(rng);
      this.fumaroles = [
        { x: 185, y: 512, scale: 0.58, phase: 0.4, speed: 0.55 },
        { x: 356, y: 526, scale: 0.45, phase: 2.1, speed: 0.48 },
        { x: 642, y: 498, scale: 0.66, phase: 1.2, speed: 0.6 },
        { x: 922, y: 516, scale: 0.52, phase: 3.7, speed: 0.5 },
        { x: 1110, y: 504, scale: 0.6, phase: 5.0, speed: 0.57 },
      ];
      this.mistBands = [
        { y: 478, h: 95, speed: 12, alpha: 0.14, phase: 0.0, tint: "198, 228, 238" },
        { y: 522, h: 80, speed: -8, alpha: 0.17, phase: 2.4, tint: "212, 232, 232" },
        { y: 572, h: 52, speed: 16, alpha: 0.16, phase: 4.1, tint: "190, 236, 238" },
      ];
      this.motes = this._createMotes(rng);
      this.waterRipples = this._createRipples(rng);

      // Subtle rocky crest silhouette points reused for mist clipping / reflections
      this.staticBackdrop = this._buildStaticBackdrop();
      this.foregroundMask = this._buildForegroundFraming();
    }

    _createClouds(rng) {
      const list = [];
      for (let i = 0; i < 6; i++) {
        list.push({
          x: rng() * (WIDTH + 240) - 120,
          y: 66 + rng() * 145,
          w: 150 + rng() * 190,
          h: 20 + rng() * 24,
          speed: 5 + rng() * 7,
          alpha: 0.08 + rng() * 0.09,
          puffs: 4 + Math.floor(rng() * 3),
        });
      }
      return list;
    }

    _createMotes(rng) {
      const list = [];
      for (let i = 0; i < 34; i++) {
        list.push({
          x: rng() * WIDTH,
          y: 120 + rng() * (GROUND_Y - 160),
          r: 1 + rng() * 2.1,
          speedY: -5 - rng() * 11,
          swayAmp: 8 + rng() * 16,
          swayFreq: 0.4 + rng() * 0.7,
          phase: rng() * Math.PI * 2,
          alpha: 0.12 + rng() * 0.25,
          warm: rng() > 0.62,
        });
      }
      return list;
    }

    _createRipples(rng) {
      const list = [];
      for (let i = 0; i < 18; i++) {
        list.push({
          x: 80 + rng() * (WIDTH - 160),
          y: GROUND_Y + 24 + rng() * 56,
          w: 36 + rng() * 88,
          phase: rng() * Math.PI * 2,
          speed: 1.1 + rng() * 1.3,
        });
      }
      return list;
    }

    _buildStaticBackdrop() {
      const off = document.createElement("canvas");
      off.width = WIDTH;
      off.height = HEIGHT;
      const c = off.getContext("2d");
      const rng = createRng(9817);

      // 1. Arctic twilight-to-warm-geothermal-dawn sky
      const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0.0, "#091727");
      sky.addColorStop(0.28, "#10283d");
      sky.addColorStop(0.56, "#1b4057");
      sky.addColorStop(0.78, "#2d5c6c");
      sky.addColorStop(0.92, "#4f7276");
      sky.addColorStop(1.0, "#757e76");
      c.fillStyle = sky;
      c.fillRect(0, 0, WIDTH, HEIGHT);

      // Subtle low dawn glow behind the central-right mountain saddle
      const sunX = 760;
      const sunY = 392;
      const sunGlow = c.createRadialGradient(sunX, sunY, 12, sunX, sunY, 520);
      sunGlow.addColorStop(0.0, "rgba(255, 224, 174, 0.34)");
      sunGlow.addColorStop(0.22, "rgba(235, 174, 128, 0.18)");
      sunGlow.addColorStop(0.52, "rgba(116, 170, 188, 0.08)");
      sunGlow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
      c.fillStyle = sunGlow;
      c.fillRect(0, 0, WIDTH, HEIGHT);

      // Delicate upper-sky twilight stars
      c.save();
      for (let i = 0; i < 72; i++) {
        const sx = rng() * WIDTH;
        const sy = rng() * 255;
        const fade = Math.max(0, 1 - sy / 255);
        const r = 0.6 + rng() * 1.2;
        c.globalAlpha = (0.2 + rng() * 0.55) * fade;
        c.fillStyle = rng() > 0.3 ? "#dff3ff" : "#ffe8c6";
        c.beginPath();
        c.arc(sx, sy, r, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      // Faint polariscope optical calibration ring (delicate observatory motif)
      c.save();
      const cx = WIDTH * 0.5;
      const cy = HEIGHT * 0.43;
      c.strokeStyle = "rgba(182, 230, 245, 0.055)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(cx, cy, 248, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, 308, 0, Math.PI * 2);
      c.stroke();

      c.strokeStyle = "rgba(222, 188, 128, 0.11)";
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const inner = deg % 45 === 0 ? 295 : 302;
        c.beginPath();
        c.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
        c.lineTo(cx + Math.cos(rad) * 308, cy + Math.sin(rad) * 308);
        c.stroke();
      }
      c.restore();

      // 2. Distant towering snow-capped volcanic peaks (atmospheric haze)
      const farPeaks = [
        [0, 392], [68, 350], [138, 366], [224, 294], [286, 326],
        [368, 258], [430, 302], [508, 344], [588, 316], [662, 358],
        [744, 348], [826, 286], [898, 314], [978, 242], [1052, 286],
        [1132, 266], [1206, 316], [1280, 288],
      ];
      this._drawMountainRange(c, farPeaks, {
        topColor: "#314b60",
        bottomColor: "#254052",
        lightFace: "rgba(255, 224, 184, 0.18)",
        shadowFace: "rgba(10, 22, 36, 0.34)",
        snowLineY: 325,
        snowColor: "rgba(224, 238, 245, 0.34)",
        snowHighlight: "rgba(255, 240, 220, 0.42)",
        sunDir: 1, // warm glow on right side of peaks facing saddle/sun
      });

      // Soft atmospheric mist veil separating far & mid ranges
      const haze1 = c.createLinearGradient(0, 310, 0, 480);
      haze1.addColorStop(0, "rgba(106, 150, 166, 0)");
      haze1.addColorStop(0.65, "rgba(130, 174, 182, 0.18)");
      haze1.addColorStop(1, "rgba(110, 154, 162, 0.08)");
      c.fillStyle = haze1;
      c.fillRect(0, 310, WIDTH, 180);

      // 3. Midground volcanic ridges & geothermal caldera walls
      const midPeaks = [
        [0, 442], [90, 386], [174, 412], [258, 378], [344, 434],
        [436, 404], [522, 448], [608, 424], [704, 456], [790, 414],
        [878, 432], [964, 374], [1054, 402], [1142, 368], [1228, 398],
        [1280, 382],
      ];
      this._drawMountainRange(c, midPeaks, {
        topColor: "#243b4a",
        bottomColor: "#142633",
        lightFace: "rgba(232, 198, 156, 0.12)",
        shadowFace: "rgba(6, 14, 22, 0.44)",
        snowLineY: 412,
        snowColor: "rgba(186, 214, 222, 0.16)",
        snowHighlight: "rgba(246, 228, 200, 0.22)",
        sunDir: 1,
      });

      // Mineral scree bands & subtle volcanic stratification on mid ridges
      c.save();
      c.strokeStyle = "rgba(186, 164, 126, 0.08)";
      c.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const startX = 40 + i * 165;
        const startY = 445 + rng() * 35;
        c.beginPath();
        c.moveTo(startX, startY);
        c.quadraticCurveTo(startX + 60, startY + 24, startX + 120, startY + 12);
        c.stroke();
      }
      c.restore();

      // 4. Lower dark basalt foothills framing the geothermal basin
      const footHills = [
        [0, 502], [110, 466], [220, 488], [330, 476], [440, 514],
        [560, 496], [680, 520], [800, 498], [920, 510], [1040, 474],
        [1156, 486], [1280, 462],
      ];
      this._drawRidgeFill(c, footHills, "#182b37", "#0d1c26");

      // Distant conifer silhouettes clinging to left & right slopes
      this._drawPineGrove(c, footHills, 10, 320, 26, rng);
      this._drawPineGrove(c, footHills, 955, 1268, 28, rng);

      // Sparse rocky outcrops in midground valley floor
      this._drawValleyFloor(c, rng);

      // 5. Geothermal mineral sinter terraces & turquoise hot-spring basin
      this._drawHotSpringBasin(c, rng);

      return off;
    }

    _drawMountainRange(c, peaks, opts) {
      // Base polygon fill
      const minY = Math.min(...peaks.map((p) => p[1]));
      const grad = c.createLinearGradient(0, minY, 0, GROUND_Y);
      grad.addColorStop(0, opts.topColor);
      grad.addColorStop(1, opts.bottomColor);

      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(0, HEIGHT);
      for (const [x, y] of peaks) c.lineTo(x, y);
      c.lineTo(WIDTH, HEIGHT);
      c.closePath();
      c.fill();

      // Faceted directional lighting (left/right slopes of each peak)
      for (let i = 1; i < peaks.length - 1; i++) {
        const [px, py] = peaks[i];
        const [lx, ly] = peaks[i - 1];
        const [rx, ry] = peaks[i + 1];
        if (py < ly && py < ry) {
          const ridgeX = px + (lx - rx) * 0.04;
          const baseY = Math.max(ly, ry) + 95;

          // Left shadow facet
          c.fillStyle = opts.shadowFace;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(lx, ly);
          c.lineTo(lx, baseY);
          c.lineTo(ridgeX, baseY);
          c.closePath();
          c.fill();

          // Right warm dawn-lit facet
          c.fillStyle = opts.lightFace;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(rx, ry);
          c.lineTo(rx, baseY);
          c.lineTo(ridgeX, baseY);
          c.closePath();
          c.fill();

          // Snow cap draping down both faces when peak rises above snow line
          if (py < opts.snowLineY) {
            const drop = opts.snowLineY - py;
            const leftCut = py + drop * 0.72;
            const rightCut = py + drop * 0.85;
            const lT = (leftCut - py) / Math.max(1, ly - py);
            const rT = (rightCut - py) / Math.max(1, ry - py);
            const lsx = px + (lx - px) * Math.min(0.9, Math.max(0.15, lT));
            const lsy = py + (ly - py) * Math.min(0.9, Math.max(0.15, lT));
            const rsx = px + (rx - px) * Math.min(0.9, Math.max(0.15, rT));
            const rsy = py + (ry - py) * Math.min(0.9, Math.max(0.15, rT));

            // Shadowed snow face
            c.fillStyle = opts.snowColor;
            c.beginPath();
            c.moveTo(px, py);
            c.lineTo(lsx, lsy);
            c.lineTo(px + (lsx - px) * 0.42, lsy + 14);
            c.lineTo(px - 2, py + drop * 0.68);
            c.closePath();
            c.fill();

            // Sunlit snow face
            c.fillStyle = opts.snowHighlight;
            c.beginPath();
            c.moveTo(px, py);
            c.lineTo(rsx, rsy);
            c.lineTo(px + (rsx - px) * 0.48, rsy + 10);
            c.lineTo(px - 2, py + drop * 0.68);
            c.closePath();
            c.fill();
          }
        }
      }
    }

    _drawRidgeFill(c, points, topColor, bottomColor) {
      const minY = Math.min(...points.map((p) => p[1]));
      const grad = c.createLinearGradient(0, minY, 0, HEIGHT);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, bottomColor);
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(0, HEIGHT);
      for (const [x, y] of points) c.lineTo(x, y);
      c.lineTo(WIDTH, HEIGHT);
      c.closePath();
      c.fill();

      // Subtle mist rim along ridge crest
      c.strokeStyle = "rgba(182, 212, 220, 0.14)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
      c.stroke();
    }

    _sampleRidgeY(points, x) {
      for (let i = 0; i < points.length - 1; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[i + 1];
        if (x >= x1 && x <= x2) {
          const t = (x - x1) / Math.max(1, x2 - x1);
          return y1 + (y2 - y1) * t;
        }
      }
      return points[points.length - 1][1];
    }

    _drawPineGrove(c, ridgePoints, startX, endX, count, rng) {
      c.save();
      for (let i = 0; i < count; i++) {
        const tx = startX + rng() * (endX - startX);
        const ty = this._sampleRidgeY(ridgePoints, tx) + 2 + rng() * 14;
        const h = 16 + rng() * 24;
        const w = h * (0.42 + rng() * 0.12);

        c.fillStyle = i % 3 === 0 ? "#0f232c" : "#132c33";
        for (let tier = 0; tier < 3; tier++) {
          const tierTop = ty - h + tier * (h * 0.28);
          const tierBottom = tierTop + h * 0.44;
          const tierHalf = w * (0.45 + tier * 0.28);
          c.beginPath();
          c.moveTo(tx, tierTop);
          c.lineTo(tx - tierHalf, tierBottom);
          c.lineTo(tx + tierHalf, tierBottom);
          c.closePath();
          c.fill();
        }
      }
      c.restore();
    }

    _drawValleyFloor(c, rng) {
      // Gently sloping geothermal sinter plain leading to the hot-spring shelf
      const plainGrad = c.createLinearGradient(0, 515, 0, GROUND_Y + 6);
      plainGrad.addColorStop(0, "#1d3039");
      plainGrad.addColorStop(0.42, "#24373c");
      plainGrad.addColorStop(0.82, "#394846");
      plainGrad.addColorStop(1, "#4e564d");
      c.fillStyle = plainGrad;
      c.beginPath();
      c.moveTo(0, 540);
      c.bezierCurveTo(220, 520, 420, 548, 640, 534);
      c.bezierCurveTo(860, 520, 1060, 544, WIDTH, 528);
      c.lineTo(WIDTH, HEIGHT);
      c.lineTo(0, HEIGHT);
      c.closePath();
      c.fill();

      // Distant mineral ochre / cream sinter streaks across the plain
      c.save();
      for (let i = 0; i < 12; i++) {
        const sx = rng() * WIDTH;
        const sy = 538 + rng() * 54;
        const sw = 80 + rng() * 190;
        const sh = 6 + rng() * 10;
        c.fillStyle =
          rng() > 0.45 ? "rgba(196, 174, 134, 0.14)" : "rgba(178, 128, 72, 0.12)";
        c.beginPath();
        c.ellipse(sx, sy, sw * 0.5, sh * 0.5, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      // Subtle low volcanic boulders scattered along the rear plain
      for (let i = 0; i < 18; i++) {
        const bx = 24 + rng() * (WIDTH - 48);
        const by = 548 + rng() * 44;
        const bw = 18 + rng() * 34;
        const bh = 8 + rng() * 14;
        this._drawRockBlob(c, bx, by, bw, bh, "#21333d", "#3d4f55", "rgba(218, 198, 162, 0.18)");
      }
    }

    _drawHotSpringBasin(c, rng) {
      // Back mineral travertine lip (cream, pale sulfur, and iron-rust edge)
      const lipGrad = c.createLinearGradient(0, GROUND_Y - 18, 0, GROUND_Y + 26);
      lipGrad.addColorStop(0, "#6e6552");
      lipGrad.addColorStop(0.45, "#8b7b5f");
      lipGrad.addColorStop(0.8, "#565347");
      lipGrad.addColorStop(1, "#2a3538");
      c.fillStyle = lipGrad;
      c.beginPath();
      c.moveTo(0, GROUND_Y + 4);
      c.bezierCurveTo(180, GROUND_Y - 14, 340, GROUND_Y - 10, 510, GROUND_Y - 13);
      c.bezierCurveTo(680, GROUND_Y - 16, 860, GROUND_Y - 8, 1060, GROUND_Y - 14);
      c.bezierCurveTo(1160, GROUND_Y - 17, 1230, GROUND_Y - 8, WIDTH, GROUND_Y);
      c.lineTo(WIDTH, HEIGHT);
      c.lineTo(0, HEIGHT);
      c.closePath();
      c.fill();

      // Subtle glowing turquoise-emerald hot-spring shelf water across the foreground basin
      const poolGrad = c.createLinearGradient(0, GROUND_Y + 12, 0, HEIGHT);
      poolGrad.addColorStop(0.0, "#1c6b78");
      poolGrad.addColorStop(0.32, "#15596a");
      poolGrad.addColorStop(0.68, "#0f3f52");
      poolGrad.addColorStop(1.0, "#09212f");
      c.fillStyle = poolGrad;
      c.fillRect(0, GROUND_Y + 14, WIDTH, HEIGHT - (GROUND_Y + 14));

      // Mineral ochre/amber bacterial mat edge ringing the pool shoreline
      const matGrad = c.createLinearGradient(0, GROUND_Y + 8, 0, GROUND_Y + 34);
      matGrad.addColorStop(0, "rgba(186, 134, 68, 0.56)");
      matGrad.addColorStop(0.45, "rgba(196, 178, 114, 0.28)");
      matGrad.addColorStop(1, "rgba(28, 120, 132, 0)");
      c.fillStyle = matGrad;
      c.beginPath();
      c.moveTo(0, GROUND_Y + 14);
      for (let x = 0; x <= WIDTH; x += 64) {
        c.lineTo(x, GROUND_Y + 13 + Math.sin(x * 0.017) * 5);
      }
      c.lineTo(WIDTH, GROUND_Y + 36);
      c.lineTo(0, GROUND_Y + 36);
      c.closePath();
      c.fill();

      // Soft warm silica rim highlight
      c.strokeStyle = "rgba(232, 214, 174, 0.32)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, GROUND_Y + 4);
      c.bezierCurveTo(180, GROUND_Y - 14, 340, GROUND_Y - 10, 510, GROUND_Y - 13);
      c.bezierCurveTo(680, GROUND_Y - 16, 860, GROUND_Y - 8, 1060, GROUND_Y - 14);
      c.bezierCurveTo(1160, GROUND_Y - 17, 1230, GROUND_Y - 8, WIDTH, GROUND_Y);
      c.stroke();

      // Smooth mineral pebbles along the pool ledge
      for (let i = 0; i < 24; i++) {
        const px = 20 + rng() * (WIDTH - 40);
        const py = GROUND_Y + 4 + rng() * 14;
        const pw = 8 + rng() * 16;
        const ph = 4 + rng() * 6;
        this._drawRockBlob(
          c,
          px,
          py,
          pw,
          ph,
          "#3b3c35",
          "#6a6453",
          "rgba(228, 210, 170, 0.25)"
        );
      }
    }

    /**
     * Pre-renders subtle foreground basalt boulders & alpine sedge tufts at the bottom
     * left and right edges to naturally frame the geyser basin without obstructing play.
     */
    _buildForegroundFraming() {
      const off = document.createElement("canvas");
      off.width = WIDTH;
      off.height = HEIGHT;
      const c = off.getContext("2d");

      // Bottom-left volcanic boulder cluster
      this._drawRockBlob(c, 34, HEIGHT - 28, 118, 66, "#0d1b24", "#243944", "rgba(186, 170, 134, 0.22)");
      this._drawRockBlob(c, 98, HEIGHT - 12, 82, 40, "#10212b", "#2f444c", "rgba(186, 170, 134, 0.16)");

      // Bottom-right volcanic boulder cluster
      this._drawRockBlob(c, WIDTH - 42, HEIGHT - 32, 132, 72, "#0d1b24", "#233742", "rgba(196, 178, 140, 0.22)");
      this._drawRockBlob(c, WIDTH - 114, HEIGHT - 12, 78, 36, "#10212b", "#2e4148", "rgba(196, 178, 140, 0.16)");

      // Hardy alpine tussock grass / golden sedge blades tucked beside boulders
      this._drawGrassTuft(c, 64, HEIGHT - 50, 9, "#485e46", "#8c9a68");
      this._drawGrassTuft(c, 18, HEIGHT - 42, 7, "#3a4f3d", "#748658");
      this._drawGrassTuft(c, WIDTH - 66, HEIGHT - 54, 10, "#465a44", "#949f6c");
      this._drawGrassTuft(c, WIDTH - 20, HEIGHT - 44, 7, "#374b3a", "#788858");

      return off;
    }

    _drawRockBlob(c, x, y, w, h, dark, mid, rim) {
      c.save();
      const grad = c.createLinearGradient(x, y - h * 0.65, x, y + h * 0.4);
      grad.addColorStop(0, mid);
      grad.addColorStop(1, dark);
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(x - w * 0.5, y + h * 0.18);
      c.lineTo(x - w * 0.36, y - h * 0.36);
      c.lineTo(x - w * 0.08, y - h * 0.55);
      c.lineTo(x + w * 0.24, y - h * 0.42);
      c.lineTo(x + w * 0.48, y - h * 0.08);
      c.lineTo(x + w * 0.52, y + h * 0.28);
      c.lineTo(x - w * 0.42, y + h * 0.3);
      c.closePath();
      c.fill();

      c.strokeStyle = rim;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x - w * 0.34, y - h * 0.34);
      c.lineTo(x - w * 0.08, y - h * 0.54);
      c.lineTo(x + w * 0.24, y - h * 0.41);
      c.lineTo(x + w * 0.45, y - h * 0.1);
      c.stroke();
      c.restore();
    }

    _drawGrassTuft(c, x, y, blades, baseColor, tipColor) {
      c.save();
      c.lineCap = "round";
      for (let i = 0; i < blades; i++) {
        const spread = (i / Math.max(1, blades - 1) - 0.5) * 2;
        const h = 16 + Math.abs(Math.sin(i * 2.1)) * 16;
        const sway = spread * 14;
        const g = c.createLinearGradient(x, y, x + sway, y - h);
        g.addColorStop(0, baseColor);
        g.addColorStop(1, tipColor);
        c.strokeStyle = g;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x + spread * 5, y);
        c.quadraticCurveTo(x + sway * 0.5, y - h * 0.55, x + sway, y - h);
        c.stroke();
      }
      c.restore();
    }

    drawBackdrop(ctx) {
      ctx.drawImage(this.staticBackdrop, 0, 0);
    }

    drawAnimatedSkyAndMist(ctx, time) {
      // Slow-drifting high altitude clouds lit softly by the geothermal dawn
      ctx.save();
      for (const cl of this.clouds) {
        const span = WIDTH + 360;
        const cx = ((cl.x + time * cl.speed) % span + span) % span - 180;
        ctx.globalAlpha = cl.alpha;
        for (let p = 0; p < cl.puffs; p++) {
          const t = p / Math.max(1, cl.puffs - 1);
          const px = cx + (t - 0.5) * cl.w;
          const py = cl.y + Math.sin(t * Math.PI * 2) * 4;
          const rx = cl.w * (0.28 - Math.abs(t - 0.5) * 0.16);
          const ry = cl.h * (1 - Math.abs(t - 0.5) * 0.65);

          const grad = ctx.createRadialGradient(px, py - ry * 0.15, 2, px, py, Math.max(rx, ry));
          grad.addColorStop(0, "rgba(255, 232, 208, 0.72)");
          grad.addColorStop(0.55, "rgba(182, 214, 226, 0.42)");
          grad.addColorStop(1, "rgba(120, 170, 190, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Distant valley fumaroles softly puffing pale steam plumes
      ctx.save();
      for (const f of this.fumaroles) {
        for (let i = 0; i < 6; i++) {
          const cycle = (time * f.speed * 0.35 + f.phase + i / 6) % 1;
          const drift = Math.sin(cycle * Math.PI * 2 + f.phase) * 14 + cycle * 32;
          const px = f.x + drift;
          const py = f.y - cycle * 110 * f.scale;
          const r = (10 + cycle * 36) * f.scale;
          const alpha = Math.sin(cycle * Math.PI) * 0.22;

          ctx.globalAlpha = alpha;
          const sg = ctx.createRadialGradient(px, py, 2, px, py, r);
          sg.addColorStop(0, "rgba(232, 240, 242, 0.85)");
          sg.addColorStop(0.6, "rgba(190, 220, 228, 0.36)");
          sg.addColorStop(1, "rgba(160, 200, 212, 0)");
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Horizontal rolling valley mist banks
      ctx.save();
      for (const band of this.mistBands) {
        for (let i = 0; i < 5; i++) {
          const span = WIDTH + 480;
          const mx =
            ((i * (span / 5) + time * band.speed + band.phase * 70) % span + span) % span - 240;
          const my = band.y + Math.sin(time * 0.35 + i + band.phase) * 8;
          const rx = 210 + (i % 2) * 80;
          const ry = band.h * 0.52;

          const mg = ctx.createRadialGradient(mx, my, 10, mx, my, rx);
          mg.addColorStop(0, `rgba(${band.tint}, ${band.alpha})`);
          mg.addColorStop(0.6, `rgba(${band.tint}, ${band.alpha * 0.4})`);
          mg.addColorStop(1, `rgba(${band.tint}, 0)`);
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    /**
     * Renders shimmering turquoise hot-spring reflections beneath active geysers
     * plus drifting surface ripples across the basin pool.
     */
    drawPoolReflections(ctx, vents, time) {
      ctx.save();

      // Gentle horizontal shimmer ripples across the geothermal pool
      ctx.lineCap = "round";
      for (const rp of this.waterRipples) {
        const pulse = 0.5 + 0.5 * Math.sin(time * rp.speed + rp.phase);
        ctx.globalAlpha = 0.08 + pulse * 0.14;
        ctx.strokeStyle = "#88e6ea";
        ctx.lineWidth = 1.6;
        const shift = Math.sin(time * 0.7 + rp.phase) * 14;
        ctx.beginPath();
        ctx.moveTo(rp.x - rp.w * 0.5 + shift, rp.y);
        ctx.lineTo(rp.x + rp.w * 0.5 + shift, rp.y);
        ctx.stroke();
      }

      // Colored reflections cast onto the water from telegraphing or erupting vents
      ctx.globalCompositeOperation = "screen";
      for (const vent of vents) {
        if (vent.state !== "erupting" && vent.state !== "telegraph") continue;
        const band = POLARITIES[vent.polarity];
        const strength = vent.state === "erupting" ? 0.36 : 0.14;
        const w = vent.state === "erupting" ? 72 : 44;

        const rg = ctx.createRadialGradient(vent.x, GROUND_Y + 34, 4, vent.x, GROUND_Y + 46, w);
        rg.addColorStop(0, band.color);
        rg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = strength * (0.85 + 0.15 * Math.sin(time * 16 + vent.seed));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(vent.x, GROUND_Y + 44, w, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    drawAtmosphereMotes(ctx, time) {
      ctx.save();
      for (const m of this.motes) {
        const hSpan = GROUND_Y - 120;
        const my = GROUND_Y - 30 - (((-time * m.speedY) + (GROUND_Y - m.y)) % hSpan);
        const mx = m.x + Math.sin(time * m.swayFreq + m.phase) * m.swayAmp;
        const twinkle = 0.65 + 0.35 * Math.sin(time * 2.2 + m.phase);
        ctx.globalAlpha = m.alpha * twinkle;
        ctx.fillStyle = m.warm ? "#ffebc2" : "#cdf6ff";
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawForegroundFraming(ctx) {
      ctx.drawImage(this.foregroundMask, 0, 0);
    }
  }

  App.GeothermalEnvironment = GeothermalEnvironment;
})(window);

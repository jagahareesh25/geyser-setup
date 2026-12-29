(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});

  App.CONFIG = Object.freeze({
    TITLE: "GEYSER POLARISCOPE",
    STORAGE_KEY_BEST: "geyser_polariscope_best_v1",

    // Fixed virtual world space fitted responsively into the viewport
    WIDTH: 1280,
    HEIGHT: 720,
    GROUND_Y: 616,
    GROUND_WALK_Y: 620,
    HUD_TOP_PAD: 24,
    PLAY_MARGIN_X: 90,
    PLAY_MIN_Y: 86,
    PLAY_MAX_Y: 548,

    // Timing safeguards
    MAX_DT: 0.05,
    GAME_OVER_LOCK: 0.55,

    // Game states
    STATES: Object.freeze({
      MENU: "MENU",
      INSTRUCTIONS: "INSTRUCTIONS",
      PLAYING: "PLAYING",
      PAUSED: "PAUSED",
      GAME_OVER: "GAME_OVER",
      VICTORY: "VICTORY",
    }),

    // Two orthogonal polarization bands (colorblind-friendly via angle + pattern)
    POLARITIES: Object.freeze([
      Object.freeze({
        id: 0,
        name: "CYAN",
        angleLabel: "0°",
        angleRad: 0,
        color: "#38e8ff",
        glow: "rgba(56, 232, 255, 0.45)",
        soft: "rgba(56, 232, 255, 0.16)",
        core: "#e8fcff",
        deep: "#0d5c78",
      }),
      Object.freeze({
        id: 1,
        name: "AMBER",
        angleLabel: "90°",
        angleRad: Math.PI / 2,
        color: "#ffb340",
        glow: "rgba(255, 179, 64, 0.45)",
        soft: "rgba(255, 179, 64, 0.16)",
        core: "#fff6df",
        deep: "#7a440d",
      }),
    ]),

    COLORS: Object.freeze({
      bgTop: "#091521",
      bgMid: "#0e2234",
      bgBottom: "#122b3e",
      gridLine: "rgba(130, 210, 240, 0.055)",
      basaltTop: "#1a2f40",
      basaltMid: "#101e2b",
      basaltDark: "#081119",
      brass: "#c8a363",
      brassSoft: "rgba(200, 163, 99, 0.42)",
      textPrimary: "#eaf6fc",
      textMuted: "#8fb0c7",
      prismCore: "#fff8d6",
      prismEdge: "#ffd966",
      danger: "#ff5c77",
      panelBg: "rgba(8, 19, 30, 0.84)",
      panelBorder: "rgba(148, 218, 240, 0.24)",
    }),

    PLAYER: Object.freeze({
      radius: 28,
      accel: 2900,
      turnBoost: 1.5,
      maxSpeed: 460,
      friction: 9.2,
      jumpVel: -690,
      gravity: 1480,
      coyoteTime: 0.1,
      maxShields: 3,
      invulnDuration: 1.4,
      flipCooldown: 0.09,
    }),

    VENTS: Object.freeze({
      count: 5,
      width: 96,
      plumeWidth: 82,
      minTelegraph: 0.92,
      baseTelegraph: 1.38,
      baseEruptDuration: 1.55,
      maxEruptDuration: 2.05,
      cooldownDuration: 0.75,
      baseInterval: 1.55,
      minInterval: 0.62,
    }),

    PRISMS: Object.freeze({
      radius: 17,
      baseSpawnInterval: 3.1,
      minSpawnInterval: 1.75,
      lifetime: 7.5,
      scoreValue: 180,
      resonanceGain: 22,
    }),

    SCORING: Object.freeze({
      refractTickScore: 140, // per second inside a matching plume
      resonancePerSecond: 38,
      harmonicBurstBonus: 500,
      comboTimeout: 3.2,
      maxCombo: 8,
    }),
  });
})(window);

(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      throw new Error("Game canvas element (#gameCanvas) not found.");
    }

    const game = new App.Game(canvas);
    game.start();

    // Expose instance for convenient debugging / extension in DevTools
    global.geyserGame = game;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
  } else {
    bootstrap();
  }
})(window);

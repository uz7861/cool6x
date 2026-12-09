/* Player page: loads one game from the manifest into the iframe. */
(function () {
  "use strict";

  const games = Array.isArray(window.GAMES) ? window.GAMES : [];
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const game = games.find((g) => g.id === id);

  const frame = document.getElementById("frame");
  const frameWrap = document.getElementById("frame-wrap");
  const missing = document.getElementById("missing");
  const titleEl = document.getElementById("game-title");
  const catEl = document.getElementById("game-cat");
  const actions = document.getElementById("playbar-actions");
  const favBtn = document.getElementById("fav-btn");

  const FAV_KEY = "ggzone.favorites";
  const RECENT_KEY = "ggzone.recent";

  if (!game) {
    frameWrap.hidden = true;
    actions.hidden = true;
    missing.hidden = false;
    titleEl.textContent = "Game not found";
    catEl.textContent = "";
    document.title = "Game not found — Cool6x";
    return;
  }

  document.title = game.title + " — Cool6x";
  titleEl.textContent = game.title;
  catEl.textContent = game.category || "";
  frame.title = game.title;

  /* Keep every game inside this page: the frame may run scripts, store data and
     go fullscreen, but it may not open tabs or navigate the site away. */
  frame.setAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock " +
      "allow-orientation-lock allow-presentation allow-downloads"
  );

  /* Admin-added games are raw HTML; srcdoc runs them without a URL. */
  const isInline = Boolean(game.html);
  let gameSrc = game.path || "";

  if (isInline) {
    frame.removeAttribute("src");
    frame.srcdoc = game.html;
  } else if (/gamedistribution\.com/i.test(gameSrc)) {
    /* GameDistribution embeds need our page as the SDK referrer. */
    const url = new URL(gameSrc);
    url.searchParams.set("gd_sdk_referrer_url", window.location.href);
    gameSrc = url.toString();
    frame.src = gameSrc;
  } else {
    frame.src = gameSrc;
  }

  /* remember what was played */
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    const next = [game.id].concat(recent.filter((entry) => entry !== game.id)).slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — ignore */
  }

  /* favorites */
  const readFavorites = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
    } catch {
      return new Set();
    }
  };

  let favorites = readFavorites();

  function paintFav() {
    const isFav = favorites.has(game.id);
    favBtn.textContent = isFav ? "★" : "☆";
    favBtn.classList.toggle("is-on", isFav);
    favBtn.setAttribute("aria-pressed", String(isFav));
  }

  favBtn.addEventListener("click", () => {
    if (favorites.has(game.id)) favorites.delete(game.id);
    else favorites.add(game.id);

    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...favorites]));
    } catch {
      /* storage unavailable — ignore */
    }
    paintFav();
  });

  paintFav();

  /* controls */
  document.getElementById("reload-btn").addEventListener("click", () => {
    if (isInline) {
      frame.srcdoc = game.html;
      return;
    }
    frame.src = frame.src;
  });

  if (isInline) document.getElementById("open-btn").hidden = true;
  else document.getElementById("open-btn").href = gameSrc;

  const fsBtn = document.getElementById("fs-btn");
  const fsExit = document.getElementById("fs-exit");

  fsBtn.addEventListener("click", () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else if (frameWrap.requestFullscreen) {
      frameWrap.requestFullscreen().catch(() => {});
    }
  });

  fsExit.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
  });

  /* keep the toolbar button label in step with the actual state */
  document.addEventListener("fullscreenchange", () => {
    const on = Boolean(document.fullscreenElement);
    fsBtn.textContent = on ? "Exit fullscreen" : "Fullscreen";
    fsBtn.setAttribute("aria-label", on ? "Exit fullscreen" : "Enter fullscreen");
  });
})();

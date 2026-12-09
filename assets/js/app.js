/* Home page: renders the library, search, category filters, favorites, recents. */
(function () {
  "use strict";

  let games = Array.isArray(window.GAMES) ? window.GAMES : [];

  const $ = (sel) => document.querySelector(sel);
  const grid = $("#grid");
  const chipsEl = $("#chips");
  const countEl = $("#count");
  const emptyEl = $("#empty");
  const searchEl = $("#search");
  const recentGrid = $("#recent-grid");
  const recentSection = $("#recent-section");

  const FAV_KEY = "ggzone.favorites";
  const RECENT_KEY = "ggzone.recent";
  const FAV_FILTER = "__favorites";

  const readStore = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const writeStore = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable — ignore */
    }
  };

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));

  const rgba = (hex, alpha) => {
    const raw = String(hex || "#7c5cff").replace("#", "");
    const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
    const n = parseInt(full, 16);
    if (full.length !== 6 || Number.isNaN(n)) return "rgba(124, 92, 255, " + alpha + ")";
    return "rgba(" + ((n >> 16) & 255) + ", " + ((n >> 8) & 255) + ", " + (n & 255) + ", " + alpha + ")";
  };

  const favorites = new Set(readStore(FAV_KEY, []));
  const state = { category: "All", query: "" };

  let categories = [...new Set(games.map((g) => g.category).filter(Boolean))].sort();

  function cardHTML(game) {
    const isFav = favorites.has(game.id);
    const accent = game.accent || "#7c5cff";
    const art = game.image
      ? '<img class="thumb-img" src="' + esc(game.image) + '" alt="" loading="lazy"' +
        (game.imagePosition ? ' style="object-position:' + esc(game.imagePosition) + '"' : "") +
        " />"
      : '<span class="thumb-emoji">' + esc(game.emoji || "🎮") + "</span>";

    return (
      '<article class="card">' +
        '<a class="card-link" href="game?id=' + encodeURIComponent(game.id) + '">' +
          '<div class="thumb" style="--accent:' + esc(accent) + ";--accent-soft:" + rgba(accent, 0.4) + '">' +
            art +
            '<span class="play-overlay"><span class="play-btn">▶</span></span>' +
          "</div>" +
          '<div class="card-body">' +
            '<h3 class="card-title">' + esc(game.title) + "</h3>" +
            '<div class="card-meta">' +
              '<span class="tag">' + esc(game.category || "Game") + "</span>" +
              (game.description ? '<span class="card-desc">' + esc(game.description) + "</span>" : "") +
            "</div>" +
          "</div>" +
        "</a>" +
        '<button class="fav-btn' + (isFav ? " is-on" : "") + '" type="button" data-fav="' + esc(game.id) + '" ' +
          'aria-label="' + (isFav ? "Remove " : "Add ") + esc(game.title) + ' from favorites" aria-pressed="' + isFav + '">' +
          (isFav ? "★" : "☆") +
        "</button>" +
      "</article>"
    );
  }

  /* Typing "pokemon" must find "Pokémon": strip accents on both sides. */
  function fold(value) {
    return String(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function visibleGames() {
    const q = fold(state.query.trim());

    return games.filter((game) => {
      if (state.category === FAV_FILTER && !favorites.has(game.id)) return false;
      if (state.category !== "All" && state.category !== FAV_FILTER && game.category !== state.category) return false;
      if (!q) return true;

      const haystack = fold([game.title, game.category, game.description].filter(Boolean).join(" "));
      return haystack.includes(q);
    });
  }

  function renderGrid() {
    const list = visibleGames();
    grid.innerHTML = list.map(cardHTML).join("");
    countEl.textContent = list.length ? list.length + (list.length === 1 ? " game" : " games") : "";
    emptyEl.hidden = list.length > 0;
  }

  function renderChips() {
    const items = [["All", "All"]]
      .concat(categories.map((c) => [c, c]))
      .concat([[FAV_FILTER, "★ Favorites"]]);

    chipsEl.innerHTML = items
      .map(([value, label]) =>
        '<button class="chip' + (state.category === value ? " is-active" : "") + '" type="button" ' +
        'data-cat="' + esc(value) + '" aria-pressed="' + (state.category === value) + '">' + esc(label) + "</button>"
      )
      .join("");
  }

  function renderRecent() {
    const ids = readStore(RECENT_KEY, []);
    const recent = ids.map((id) => games.find((g) => g.id === id)).filter(Boolean).slice(0, 6);

    recentSection.hidden = recent.length === 0;
    recentGrid.innerHTML = recent.map(cardHTML).join("");
  }

  /* interactions */
  document.addEventListener("click", (event) => {
    const favBtn = event.target.closest("[data-fav]");
    if (!favBtn) return;

    const id = favBtn.dataset.fav;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);

    writeStore(FAV_KEY, [...favorites]);
    renderGrid();
    renderRecent();

    if (state.category === FAV_FILTER) renderChips();
  });

  chipsEl.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-cat]");
    if (!chip) return;

    state.category = chip.dataset.cat;
    renderChips();
    renderGrid();
  });

  searchEl.addEventListener("input", () => {
    state.query = searchEl.value;
    renderGrid();
  });

  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);

    if (event.key === "/" && !typing) {
      event.preventDefault();
      searchEl.focus();
    }

    if (event.key === "Escape" && document.activeElement === searchEl) {
      searchEl.blur();
    }
  });

  $("#random-btn").addEventListener("click", () => {
    if (!games.length) return;
    const pick = games[Math.floor(Math.random() * games.length)];
    window.location.href = "game?id=" + encodeURIComponent(pick.id);
  });

  /* hero "Play" points at the featured game, or the first one */
  const heroPlay = $("#hero-play");

  function updateHero() {
    const featured = games.find((g) => g.featured) || games[0];

    if (!featured) {
      heroPlay.hidden = true;
      return;
    }

    heroPlay.hidden = false;
    heroPlay.href = "game?id=" + encodeURIComponent(featured.id);
    heroPlay.textContent = "▶ Play " + featured.title;
  }

  /* admin.js calls this after adding or removing a custom game */
  function refreshLibrary() {
    games = Array.isArray(window.GAMES) ? window.GAMES : [];
    categories = [...new Set(games.map((g) => g.category).filter(Boolean))].sort();

    updateHero();
    renderChips();
    renderGrid();
    renderRecent();
  }

  window.GGZoneApp = { refresh: refreshLibrary };

  refreshLibrary();
})();

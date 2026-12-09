/* ============================================================
   Cool6x admin
   Password gate, site shutdown, site banner and custom games.
   Everything lives in this browser's localStorage.
   ============================================================ */
(function () {
  "use strict";

  const STORE_KEY = "ggzone.admin.v1";
  const DEFAULT_PASSWORD = "letmein";

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));

  const blankStore = () => ({ password: DEFAULT_PASSWORD, lockdown: false, announcement: "", games: [] });

  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== "object") return blankStore();

      return {
        /* One password for the whole site. A saved copy in one browser must
           not change it for everybody else. */
        password: DEFAULT_PASSWORD,
        lockdown: Boolean(parsed.lockdown),
        announcement: typeof parsed.announcement === "string" ? parsed.announcement : "",
        games: Array.isArray(parsed.games) ? parsed.games.filter((g) => g && g.id && g.title) : [],
      };
    } catch {
      return blankStore();
    }
  }

  function writeStore(next) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  let store = readStore();

  /* ---- custom games merged into the library --------------------------- */
  const builtins = Array.isArray(window.GAMES) ? window.GAMES.slice() : [];

  function mergedGames() {
    const ids = new Set(builtins.map((g) => g.id));
    return store.games.filter((g) => !ids.has(g.id)).concat(builtins);
  }

  window.GAMES = mergedGames();

  function syncGames() {
    window.GAMES = mergedGames();

    if (window.GGZoneApp && typeof window.GGZoneApp.refresh === "function") {
      window.GGZoneApp.refresh();
    }
    paintBanner();
  }

  /* ---- site banner ---------------------------------------------------- */
  function paintBanner() {
    const holder = document.getElementById("site-banner");
    if (!holder) return;

    const text = store.announcement.trim();
    holder.hidden = !text;
    holder.textContent = text ? "📣 " + text : "";
  }

  /* ---- site password switch ------------------------------------------- */
  /* gate.json in the repo decides this for every visitor. The panel writes
     that file with a GitHub token the admin saves in this browser once. */
  const GH_REPO = "uz7861/cool6x";
  const GH_BRANCH = "main";
  const TOKEN_KEY = "cool6x.gh.token";
  const GH_API = "https://api.github.com/repos/" + GH_REPO + "/contents/gate.json";

  /* null = not known yet, true = password screen on, false = site open */
  let gateOn = null;

  function readToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveToken(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      return true;
    } catch {
      return false;
    }
  }

  function readGate() {
    return fetch("gate.json?cb=" + Date.now(), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg) => {
        gateOn = cfg ? !!(cfg.enabled !== false && cfg.sha256) : null;
        return gateOn;
      })
      .catch(() => {
        gateOn = null;
        return null;
      });
  }

  const encodeB64 = (text) => btoa(unescape(encodeURIComponent(text)));
  const decodeB64 = (text) => decodeURIComponent(escape(atob(String(text).replace(/\s/g, ""))));

  function ghHeaders() {
    return {
      Authorization: "Bearer " + readToken(),
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };
  }

  function writeGate(enabled) {
    if (!readToken()) return Promise.reject(new Error("Save a GitHub token first."));

    return fetch(GH_API + "?ref=" + GH_BRANCH, { headers: ghHeaders() })
      .then((res) => {
        if (res.status === 401 || res.status === 403) {
          throw new Error("The token was refused. It needs Contents: read and write on this repo.");
        }
        if (!res.ok) throw new Error("GitHub did not answer (" + res.status + ").");
        return res.json();
      })
      .then((file) => {
        const cfg = JSON.parse(decodeB64(file.content));
        cfg.enabled = !!enabled;

        return fetch(GH_API, {
          method: "PUT",
          headers: ghHeaders(),
          body: JSON.stringify({
            message: enabled ? "Turn the entry password on" : "Turn the entry password off",
            content: encodeB64(JSON.stringify(cfg, null, 2) + "\n"),
            sha: file.sha,
            branch: GH_BRANCH,
          }),
        });
      })
      .then((res) => {
        if (res.status === 401 || res.status === 403) {
          throw new Error("The token was refused. It needs Contents: read and write on this repo.");
        }
        if (!res.ok) throw new Error("GitHub did not save the change (" + res.status + ").");
        gateOn = !!enabled;
        return true;
      });
  }

  /* ---- password prompt for the header button -------------------------- */
  function askPassword() {
    return new Promise((resolve) => {
      const modal = document.createElement("div");
      modal.className = "admin-lock admin-lock--soft";
      modal.innerHTML =
        '<form class="admin-lock-card" autocomplete="off">' +
          '<div class="admin-lock-icon" aria-hidden="true">⚙️</div>' +
          "<h2>Admin sign-in</h2>" +
          "<p>Enter the admin password to open settings.</p>" +
          '<input class="admin-input" type="password" name="pw" placeholder="Admin password" aria-label="Admin password" autocomplete="current-password" />' +
          '<p class="admin-lock-error" role="alert" hidden>Wrong password — try again.</p>' +
          '<div class="admin-actions">' +
            '<button class="btn btn-primary btn-sm" type="submit">Sign in</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-cancel>Cancel</button>' +
          "</div>" +
        "</form>";

      document.body.appendChild(modal);
      document.documentElement.classList.add("is-locked");

      const form = modal.querySelector("form");
      const input = modal.querySelector("input");
      const error = modal.querySelector(".admin-lock-error");

      const close = (result) => {
        document.documentElement.classList.remove("is-locked");
        modal.remove();
        document.removeEventListener("keydown", onKey);
        resolve(result);
      };

      const onKey = (event) => {
        if (event.key === "Escape") close(false);
      };

      form.addEventListener("submit", (event) => {
        event.preventDefault();

        if (input.value === store.password) {
          close(true);
          return;
        }

        error.hidden = false;
        input.value = "";
        input.focus();
        modal.classList.add("is-shaking");
        setTimeout(() => modal.classList.remove("is-shaking"), 400);
      });

      modal.querySelector("[data-cancel]").addEventListener("click", () => close(false));
      modal.addEventListener("click", (event) => {
        if (event.target === modal) close(false);
      });
      document.addEventListener("keydown", onKey);

      setTimeout(() => input.focus(), 60);
    });
  }

  /* ---- yes / no confirmation ------------------------------------------ */
  function askConfirm(options) {
    const opts = options || {};

    return new Promise((resolve) => {
      const modal = document.createElement("div");
      modal.className = "admin-lock admin-lock--soft";
      modal.innerHTML =
        '<form class="admin-lock-card admin-confirm" autocomplete="off">' +
          '<div class="admin-lock-icon" aria-hidden="true">' + esc(opts.icon || "❓") + "</div>" +
          "<h2>" + esc(opts.title || "Are you sure?") + "</h2>" +
          "<p>" + esc(opts.message || "Are you sure you want to perform this action?") + "</p>" +
          '<div class="admin-actions">' +
            '<button class="btn btn-primary btn-sm" type="submit">' + esc(opts.confirmLabel || "Yes") + "</button>" +
            '<button class="btn btn-ghost btn-sm" type="button" data-no>No</button>' +
          "</div>" +
        "</form>";

      document.body.appendChild(modal);
      document.documentElement.classList.add("is-locked");

      const finish = (result) => {
        document.documentElement.classList.remove("is-locked");
        modal.remove();
        document.removeEventListener("keydown", onKey);
        resolve(result);
      };

      const onKey = (event) => {
        if (event.key === "Escape") finish(false);
      };

      modal.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        finish(true);
      });

      modal.querySelector("[data-no]").addEventListener("click", () => finish(false));
      modal.addEventListener("click", (event) => {
        if (event.target === modal) finish(false);
      });
      document.addEventListener("keydown", onKey);

      setTimeout(() => modal.querySelector('button[type="submit"]').focus(), 50);
    });
  }

  /* ---- helpers -------------------------------------------------------- */
  const slugify = (value) =>
    String(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "custom-game";

  function uniqueId(base) {
    const taken = new Set((window.GAMES || []).map((g) => g.id));
    if (!taken.has(base)) return base;

    let n = 2;
    while (taken.has(base + "-" + n)) n += 1;
    return base + "-" + n;
  }

  /* Uploaded thumbnails are cropped to card size and compressed so a
     handful of them still fit in localStorage. */
  function thumbnailFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        const W = 640;
        const H = 400;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;

        const ctx = canvas.getContext("2d");
        const scale = Math.max(W / img.width, H / img.height);
        const w = img.width * scale;
        const h = img.height * scale;

        ctx.fillStyle = "#12121d";
        ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("That file isn't an image."));
      };

      img.src = url;
    });
  }

  /* ---- admin panel ---------------------------------------------------- */
  let panelEl = null;
  let resetThumb = () => {};

  function closePanel() {
    if (!panelEl) return;
    panelEl.remove();
    panelEl = null;
    document.removeEventListener("keydown", onPanelKey);
  }

  function onPanelKey(event) {
    if (event.key === "Escape") closePanel();
  }

  function paintAdminState() {
    if (!panelEl) return;

    const gateSwitch = panelEl.querySelector("#adm-gate");
    const status = panelEl.querySelector("#adm-status");
    const notice = panelEl.querySelector("#adm-notice");

    if (gateSwitch) gateSwitch.checked = gateOn === true;
    if (notice) notice.value = store.announcement;

    if (status) {
      const on = gateOn === true;
      status.textContent = on
        ? "Password screen is on — every visitor must enter the password."
        : "Site is open — anyone can browse.";
      status.className = "admin-status" + (on ? " is-off" : " is-live");
    }

    renderGameList();
  }

  function renderGameList() {
    if (!panelEl) return;

    const list = panelEl.querySelector("#adm-games");
    if (!store.games.length) {
      list.innerHTML = '<li class="admin-empty">No custom games yet.</li>';
      return;
    }

    list.innerHTML = store.games
      .map((game) =>
        "<li>" +
          (game.image
            ? '<img src="' + esc(game.image) + '" alt="" />'
            : '<span class="admin-emoji" aria-hidden="true">' + esc(game.emoji || "🎮") + "</span>") +
          '<span class="admin-name">' + esc(game.title) +
            "<em>" + esc(game.category || "Game") + (game.html ? " · HTML" : " · link") + "</em>" +
          "</span>" +
          '<button class="icon-btn" type="button" data-del="' + esc(game.id) + '" aria-label="Remove ' + esc(game.title) + '">✕</button>' +
        "</li>"
      )
      .join("");
  }

  function openPanel() {
    if (panelEl) return;

    store = readStore();

    panelEl = document.createElement("div");
    panelEl.className = "admin-modal";
    panelEl.innerHTML =
      '<div class="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-title">' +
        '<header class="admin-head">' +
          '<div><h2 id="admin-title">Admin settings</h2><p id="adm-status" class="admin-status is-live"></p></div>' +
          '<button class="icon-btn" type="button" data-close aria-label="Close settings">✕</button>' +
        "</header>" +

        '<section class="admin-card">' +
          '<div class="admin-row">' +
            "<div>" +
              "<h3>Password to enter</h3>" +
              "<p>While this is on, every visitor must enter the password before the site opens. Off means the site opens straight away.</p>" +
            "</div>" +
            '<label class="switch"><input type="checkbox" id="adm-gate" aria-label="Ask every visitor for the password" /><span></span></label>' +
          "</div>" +
          '<p class="admin-hint" data-gate-msg>Checking the switch…</p>' +
          '<p class="admin-hint">This switch changes the site for everyone. It needs a GitHub token saved in this browser once. ' +
            '<a href="https://github.com/settings/tokens/new?description=Cool6x%20admin&scopes=repo" target="_blank" rel="noopener">Create a token</a> ' +
            "for <code>" + GH_REPO + "</code> with the repo scope, then paste it below.</p>" +
          '<label class="admin-label" for="adm-token">GitHub token</label>' +
          '<input class="admin-input" id="adm-token" type="password" placeholder="github_pat_…" autocomplete="off" spellcheck="false" />' +
          '<div class="admin-actions"><button class="btn btn-ghost btn-sm" type="button" data-save-token>Save token</button></div>' +
        "</section>" +

        '<section class="admin-card">' +
          "<h3>Site banner</h3>" +
          "<p>A one-line announcement across the top of the library. Leave it empty to hide it.</p>" +
          '<input class="admin-input" id="adm-notice" maxlength="160" placeholder="e.g. New games every Friday" />' +
          '<div class="admin-actions"><button class="btn btn-ghost btn-sm" type="button" data-save-notice>Save banner</button></div>' +
        "</section>" +

        '<section class="admin-card">' +
          "<h3>Add a game</h3>" +
          "<p>Paste single-file HTML, upload an .html file, or point at an embed URL. Thumbnails can be a URL or an upload.</p>" +
          '<form id="adm-add" autocomplete="off">' +
            '<div class="admin-grid-2">' +
              '<input class="admin-input" name="title" placeholder="Game title" maxlength="60" required />' +
              '<input class="admin-input" name="category" placeholder="Category (Arcade)" maxlength="24" />' +
            "</div>" +
            '<input class="admin-input" name="description" placeholder="One-line description" maxlength="120" />' +
            '<div class="admin-grid-2">' +
              '<input class="admin-input" name="accent" type="color" value="#7c5cff" aria-label="Accent colour" />' +
              '<input class="admin-input" name="emoji" placeholder="Emoji (optional)" maxlength="4" />' +
            "</div>" +
            '<label class="admin-label" for="adm-html">Game HTML</label>' +
            '<textarea class="admin-input admin-textarea" id="adm-html" name="html" placeholder="Paste a complete HTML game here…" spellcheck="false"></textarea>' +
            '<label class="admin-file">Upload an .html file<input type="file" accept=".html,.htm,text/html" /></label>' +
            '<input class="admin-input" name="path" placeholder="…or an embed URL (https://…)" />' +
            '<label class="admin-label" for="adm-image">Thumbnail</label>' +
            '<input class="admin-input" id="adm-image" name="image" placeholder="https://…/thumb.jpg" />' +
            '<label class="admin-file">Upload a thumbnail<input type="file" accept="image/*" /></label>' +
            '<div class="admin-thumb" data-preview hidden><img alt="" /></div>' +
            '<p class="admin-error" data-error hidden></p>' +
            '<div class="admin-actions"><button class="btn btn-primary btn-sm" type="submit">Add to library</button></div>' +
          "</form>" +
        "</section>" +

        '<section class="admin-card">' +
          "<h3>Custom games</h3>" +
          '<ul class="admin-list" id="adm-games"></ul>' +
        "</section>" +

        '<section class="admin-card">' +
          "<h3>Admin password</h3>" +
          "<p>One password for the whole site. Every visitor uses the same one.</p>" +
          '<p class="admin-hint">It is set in <code>assets/js/admin.js</code> and cannot be changed from this panel.</p>' +
        "</section>" +

        '<section class="admin-card">' +
          "<h3>Backup</h3>" +
          "<p>Download or restore settings and custom games as a JSON file.</p>" +
          '<div class="admin-actions">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-export>Export settings</button>' +
            '<label class="admin-file admin-file--inline">Import<input type="file" accept="application/json,.json" /></label>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-reset>Reset everything</button>' +
          "</div>" +
        "</section>" +
      "</div>";

    document.body.appendChild(panelEl);
    document.addEventListener("keydown", onPanelKey);

    const form = panelEl.querySelector("#adm-add");
    const errorEl = form.querySelector("[data-error]");
    const imageInput = form.elements.image;
    const preview = form.querySelector("[data-preview]");
    const previewImg = preview.querySelector("img");
    let pendingThumb = "";

    const showError = (message) => {
      errorEl.textContent = message;
      errorEl.hidden = false;
    };

    const paintPreview = (src) => {
      if (src) {
        previewImg.src = src;
        preview.hidden = false;
      } else {
        previewImg.removeAttribute("src");
        preview.hidden = true;
      }
    };

    resetThumb = () => {
      pendingThumb = "";
      paintPreview("");
    };

    imageInput.addEventListener("input", () => {
      pendingThumb = "";
      paintPreview(imageInput.value.trim());
    });

    form.querySelector('input[type="file"][accept="image/*"]').addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      try {
        pendingThumb = await thumbnailFromFile(file);
        paintPreview(pendingThumb);
      } catch (err) {
        showError(err.message || "That image could not be read.");
      }
    });

    form.querySelector('input[type="file"][accept*="html"]').addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      form.elements.html.value = await file.text();
      if (!form.elements.title.value.trim()) {
        form.elements.title.value = file.name.replace(/\.html?$/i, "").replace(/[-_]+/g, " ").trim();
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorEl.hidden = true;

      const title = form.elements.title.value.trim();
      const html = form.elements.html.value.trim();
      const path = form.elements.path.value.trim();

      if (!title) return showError("Give the game a title.");
      if (!html && !path) return showError("Add the game's HTML, upload an .html file, or paste an embed URL.");
      if (path && !/^https?:\/\//i.test(path) && !/^[\w][\w./-]*$/.test(path)) {
        return showError("That path doesn't look right. Use https://… or games/<folder>/index.html.");
      }

      const confirmed = await askConfirm({
        icon: "🎮",
        title: "Add this game?",
        message: '"' + title + '" will be added to the library and playable right away.',
        confirmLabel: "Yes, add it",
      });
      if (!confirmed) return;

      const game = {
        id: uniqueId(slugify(title)),
        title,
        category: form.elements.category.value.trim() || "Arcade",
        description: form.elements.description.value.trim(),
        accent: form.elements.accent.value || "#7c5cff",
        emoji: form.elements.emoji.value.trim() || "🎮",
      };

      if (html) game.html = html;
      else game.path = path;

      const thumb = pendingThumb || imageInput.value.trim();
      if (thumb) game.image = thumb;

      store.games.unshift(game);

      if (!writeStore(store)) {
        store.games.shift();
        return showError("Browser storage is full — try a smaller thumbnail or a shorter game file.");
      }

      form.reset();
      resetThumb();
      syncGames();
      paintAdminState();
    });

    const gateMsg = panelEl.querySelector("[data-gate-msg]");
    const setGateMsg = (text, bad) => {
      gateMsg.textContent = text;
      gateMsg.style.color = bad ? "#ff8fa8" : "";
    };

    readGate().then((on) => {
      paintAdminState();
      if (on === null) {
        setGateMsg("Could not read the setting. Check your internet connection.", true);
      } else if (on) {
        setGateMsg("On for everyone. Every visitor must enter the password.", false);
      } else {
        setGateMsg("Off for everyone. The site opens straight away.", false);
      }
    });

    panelEl.querySelector("#adm-gate").addEventListener("change", async (event) => {
      const wanted = event.target.checked;

      const confirmed = await askConfirm({
        icon: wanted ? "🔒" : "🔓",
        title: wanted ? "Ask every visitor for the password?" : "Open the site for everyone?",
        message: wanted
          ? "Every visitor will have to type the password before the games show."
          : "Every visitor will go straight to the games again.",
        confirmLabel: wanted ? "Yes, turn it on" : "Yes, turn it off",
      });

      if (!confirmed) {
        paintAdminState();
        return;
      }

      event.target.disabled = true;
      setGateMsg("Saving for everyone…", false);

      try {
        await writeGate(wanted);
        setGateMsg(wanted ? "Saved. Visitors get the password screen in about a minute." : "Saved. The site opens for everyone in about a minute.", false);
      } catch (err) {
        setGateMsg(err.message || "That did not save.", true);
      }

      event.target.disabled = false;
      paintAdminState();
    });

    panelEl.querySelector("[data-save-token]").addEventListener("click", () => {
      const input = panelEl.querySelector("#adm-token");
      const token = input.value.trim();
      if (!token) return setGateMsg("Paste a GitHub token first.", true);

      input.value = "";
      const saved = saveToken(token);
      setGateMsg(saved ? "Token saved in this browser." : "This browser will not save the token.", !saved);
    });

    panelEl.querySelector("[data-save-notice]").addEventListener("click", async () => {
      const noticeInput = panelEl.querySelector("#adm-notice");
      const value = noticeInput.value.trim();

      const confirmed = await askConfirm({
        icon: "📣",
        title: value ? "Save this banner?" : "Clear the banner?",
        message: value
          ? 'Show "' + value + '" at the top of the library?'
          : "The banner will be removed from the library.",
        confirmLabel: "Yes, save",
      });
      if (!confirmed) return;

      store.announcement = value;
      writeStore(store);
      paintBanner();
    });

    panelEl.addEventListener("click", async (event) => {
      const del = event.target.closest("[data-del]");
      if (!del) return;

      const target = store.games.find((game) => game.id === del.dataset.del);

      const confirmed = await askConfirm({
        icon: "🗑️",
        title: "Delete this game?",
        message: '"' + (target ? target.title : "This game") + '" will be removed from the library. Built-in games are not affected.',
        confirmLabel: "Yes, delete it",
      });
      if (!confirmed) return;

      store.games = store.games.filter((game) => game.id !== del.dataset.del);
      writeStore(store);
      syncGames();
      paintAdminState();
    });

    panelEl.querySelector("[data-close]").addEventListener("click", closePanel);
    panelEl.addEventListener("click", (event) => {
      if (event.target === panelEl) closePanel();
    });

    panelEl.querySelector("[data-export]").addEventListener("click", async () => {
      const confirmed = await askConfirm({
        icon: "💾",
        title: "Download a backup?",
        message: "A JSON file with your settings and custom games will be saved to this computer.",
        confirmLabel: "Yes, download",
      });
      if (!confirmed) return;

      const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "cool6x-admin-backup.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });

    panelEl.querySelector('input[type="file"][accept*="json"]').addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      try {
        const data = JSON.parse(await file.text());
        if (!data || typeof data !== "object" || !Array.isArray(data.games)) throw new Error("bad backup");
        const confirmed = await askConfirm({
          icon: "📥",
          title: "Restore this backup?",
          message: "Your current settings and custom games will be replaced by the ones in the file.",
          confirmLabel: "Yes, restore",
        });
        if (!confirmed) return;

        store = {
          password: typeof data.password === "string" && data.password ? data.password : DEFAULT_PASSWORD,
          lockdown: Boolean(data.lockdown),
          announcement: typeof data.announcement === "string" ? data.announcement : "",
          games: data.games.filter((game) => game && game.id && game.title),
        };

        writeStore(store);
        syncGames();
        paintAdminState();
      } catch {
        window.alert("That file isn't a Cool6x admin backup.");
      }
    });

    panelEl.querySelector("[data-reset]").addEventListener("click", async () => {
      const confirmed = await askConfirm({
        icon: "⚠️",
        title: "Reset everything?",
        message: "All admin settings and custom games will be deleted. Built-in games stay, and the password goes back to letmein.",
        confirmLabel: "Yes, reset it all",
      });
      if (!confirmed) return;

      try {
        localStorage.removeItem(STORE_KEY);
      } catch {
        /* storage unavailable — ignore */
      }

      window.location.reload();
    });

    paintAdminState();
  }

  /* ---- boot ----------------------------------------------------------- */
  paintBanner();

  const adminBtn = document.getElementById("admin-btn");
  if (adminBtn) {
    /* Never remembered: the password is asked on every single visit. */
    adminBtn.addEventListener("click", async () => {
      const ok = await askPassword();
      if (!ok) return;
      openPanel();
    });
  }
})();

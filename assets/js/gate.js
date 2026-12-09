/* ============================================================
   Cool6x gate
   One password for the whole site. Every visitor gets this screen
   because the settings come from gate.json in the repo, not from
   this browser. Edit gate.json to turn the gate off or change the
   password hash.
   ============================================================ */

(function () {
  var CONFIG_URL = "gate.json";
  var UNLOCK_KEY = "cool6x.gate.v1";
  var root = document.documentElement;
  var wantHash = "";

  function isUnlocked() {
    try {
      return sessionStorage.getItem(UNLOCK_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function remember() {
    try {
      sessionStorage.setItem(UNLOCK_KEY, "1");
    } catch (e) {
      /* Private mode: the gate asks again on the next page. */
    }
  }

  function sha256(text) {
    if (!(window.crypto && window.crypto.subtle)) return Promise.resolve("");
    var bytes = new TextEncoder().encode(text);
    return window.crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      return Array.prototype.map
        .call(new Uint8Array(buf), function (b) {
          return b.toString(16).padStart(2, "0");
        })
        .join("");
    });
  }

  function open() {
    root.classList.remove("gate-pending");
    root.classList.remove("gate-locked");
    var old = document.getElementById("gate");
    if (old) old.remove();
  }

  function build(attempt) {
    root.classList.add("gate-locked");

    var box = document.createElement("div");
    box.id = "gate";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "gate-title");

    var card = document.createElement("form");
    card.className = "gate-card";

    var mark = document.createElement("div");
    mark.className = "gate-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "🔒";

    var title = document.createElement("h1");
    title.id = "gate-title";
    title.textContent = "Cool6x is private";

    var text = document.createElement("p");
    text.className = "gate-text";
    text.textContent = "Enter the site password to open the games.";

    var label = document.createElement("label");
    label.className = "gate-label";
    label.setAttribute("for", "gate-pw");
    label.textContent = "Password";

    var input = document.createElement("input");
    input.id = "gate-pw";
    input.className = "gate-input";
    input.type = "password";
    input.autocomplete = "current-password";
    input.placeholder = "Site password";
    input.required = true;

    var error = document.createElement("p");
    error.className = "gate-error";
    error.setAttribute("role", "alert");
    error.textContent = "Wrong password — try again.";
    error.hidden = !attempt;

    var submit = document.createElement("button");
    submit.className = "gate-btn";
    submit.type = "submit";
    submit.textContent = "Enter";

    card.appendChild(mark);
    card.appendChild(title);
    card.appendChild(text);
    card.appendChild(label);
    card.appendChild(input);
    card.appendChild(error);
    card.appendChild(submit);
    box.appendChild(card);

    card.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value.trim();
      if (!value) {
        input.focus();
        return;
      }
      submit.disabled = true;
      sha256(value).then(function (hash) {
        submit.disabled = false;
        if (hash && hash === wantHash) {
          remember();
          open();
          window.dispatchEvent(new Event("gate:unlocked"));
          return;
        }
        box.remove();
        build(true);
        var again = document.getElementById("gate-pw");
        if (again) again.focus();
      });
    });

    var existing = document.getElementById("gate");
    if (existing) existing.remove();
    root.appendChild(box);
    input.focus();
  }

  function start() {
    fetch(CONFIG_URL, { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("no config");
        return res.json();
      })
      .then(function (cfg) {
        var enabled = cfg && cfg.enabled !== false && !!cfg.sha256;
        if (!enabled || isUnlocked()) {
          open();
          return;
        }
        wantHash = String(cfg.sha256).toLowerCase();
        build(false);
      })
      .catch(function () {
        /* No config file: leave the site open. */
        open();
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();

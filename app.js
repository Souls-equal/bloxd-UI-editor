/*
 * Bloxd UI Editor — app.js
 * Éditeur visuel : aperçu déplaçable/redimensionnable des meshes Bloxd,
 * gestion d'écrans illimités, propriétés, historique et export du code.
 */
(function () {
  "use strict";

  var presets = window.BloxdPresets;
  var codegen = window.BloxdCodegen;

  var VIEW_W = 11;
  var VIEW_H = 6.2;
  var STORAGE_KEY = "bloxd-ui-editor-project-v1";
  var GRID_STEP = 0.25;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v, fallback) { var n = parseFloat(v); return isFinite(n) ? n : (fallback || 0); }
  function round3(n) { return Math.round(n * 1000) / 1000; }
  function validHex(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || "")); }
  function snapVal(v) { return Math.round(v / GRID_STEP) * GRID_STEP; }

  /* ---------------- État ---------------- */

  function loadProject() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = presets.normalizeProject(JSON.parse(raw));
        if (parsed) return parsed;
      }
    } catch (e) { /* stockage indisponible : on repart du preset */ }
    return presets.createDefaultProject();
  }

  var project = loadProject();
  var currentScreenId = project.startScreenId;
  var selectedId = null;
  var rightTab = "element";
  var zoom = 1;
  var snapEnabled = true;
  var ghostEnabled = false;
  var playerMode = false;
  var playerScreenId = null;
  var playerStarted = false;
  var playerClicks = 0;
  var playerTransitionTimer = null;
  var playerLogEntries = [];
  var PLAYER_ID = "joueur-test";
  var playerMouseX = 0, playerMouseY = 0;
  var playerMouseTX = 0, playerMouseTY = 0;
  var playerAnimFrame = null;
  var playerAuto = false;
  var playerAutoTimer = null;
  var playerAutoIndex = 0;
  var inlineEditing = null; // {id, input, original} pendant un double-clic d'édition
  var contextTarget = null;  // cible du menu clic-droit courant
  var DOUBLE_CLICK_MS = 700; // fenêtre du double-clic (délai OS souvent ~500 ms)
  var lastClickEl = { id: null, time: 0, x: 0, y: 0 };   // dernier pointerdown sur le canevas
  var lastLayerClick = { id: null, time: 0 }; // dernier clic dans la liste des calques
  var scale = 80;
  var dragging = null;
  var history = [];
  var historyIndex = -1;
  var saveTimer = null;
  var commitTimer = null;
  var toastTimer = null;
  var currentCode = "";

  function currentScreen() {
    for (var i = 0; i < project.screens.length; i++) {
      if (project.screens[i].id === currentScreenId) return project.screens[i];
    }
    return project.screens[0];
  }
  function screenById(id) {
    for (var i = 0; i < project.screens.length; i++) if (project.screens[i].id === id) return project.screens[i];
    return null;
  }
  function selectedElement() {
    var s = currentScreen();
    if (!s) return null;
    for (var i = 0; i < s.elements.length; i++) if (s.elements[i].id === selectedId) return s.elements[i];
    return null;
  }
  function findElement(id) {
    var s = currentScreen();
    if (!s) return null;
    for (var i = 0; i < s.elements.length; i++) if (s.elements[i].id === id) return s.elements[i];
    return null;
  }
  function ensureState() {
    if (!screenById(currentScreenId)) currentScreenId = (currentScreen() || {}).id || project.startScreenId;
    if (!screenById(project.startScreenId)) project.startScreenId = currentScreenId;
    if (selectedId && !findElement(selectedId)) selectedId = null;
  }

  /* ---------------- Sauvegarde / historique ---------------- */

  function saveNow() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(project)); } catch (e) {}
    var el = $("#saveState");
    var d = new Date();
    var hh = ("0" + d.getHours()).slice(-2), mm = ("0" + d.getMinutes()).slice(-2);
    el.textContent = "Enregistré à " + hh + ":" + mm;
    el.classList.remove("is-dirty");
  }
  function saveSoon() {
    $("#saveState").textContent = "Modifications…";
    $("#saveState").classList.add("is-dirty");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 350);
  }

  function snapshot() { return JSON.stringify(project); }
  function pushHistory() {
    var snap = snapshot();
    if (history[historyIndex] === snap) return;
    history = history.slice(0, historyIndex + 1);
    history.push(snap);
    if (history.length > 80) history.shift();
    historyIndex = history.length - 1;
    updateUndoButtons();
  }
  function commit() { pushHistory(); saveSoon(); }
  function scheduleCommit() {
    clearTimeout(commitTimer);
    commitTimer = setTimeout(commit, 550);
  }
  function resetHistory() {
    history = [snapshot()];
    historyIndex = 0;
    updateUndoButtons();
  }
  function restoreSnapshot(snap) {
    var parsed = presets.normalizeProject(JSON.parse(snap));
    if (!parsed) return;
    project = parsed;
    selectedId = null;
    ensureState();
    $("#projectName").value = project.name;
    renderAll();
    saveSoon();
  }
  function undo() {
    if (historyIndex > 0) { historyIndex--; restoreSnapshot(history[historyIndex]); updateUndoButtons(); }
  }
  function redo() {
    if (historyIndex < history.length - 1) { historyIndex++; restoreSnapshot(history[historyIndex]); updateUndoButtons(); }
  }
  function updateUndoButtons() {
    $("#undoBtn").disabled = historyIndex <= 0;
    $("#redoBtn").disabled = historyIndex >= history.length - 1;
  }

  function toast(message) {
    var t = $("#toast");
    t.textContent = message;
    t.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-show"); }, 2400);
  }

  /* ---------------- Aperçu (canevas) ---------------- */

  function computeScale() {
    var vp = $("#viewport");
    var frame = $("#canvasFrame");
    var availW = Math.max(280, vp.clientWidth - 56);
    var availH = Math.max(220, vp.clientHeight - 56);
    var base = Math.min(availW / VIEW_W, availH / VIEW_H);
    scale = base * zoom;
    var w = Math.round(VIEW_W * scale);
    var h = Math.round(VIEW_H * scale);
    frame.style.width = w + "px";
    frame.style.height = h + "px";
    frame.style.setProperty("--gridpx", Math.max(6, GRID_STEP * scale) + "px");
    frame.style.marginTop = (h < vp.clientHeight - 48) ? Math.max(24, (vp.clientHeight - h) / 2) + "px" : "24px";
  }

  function labelFontPx(el) {
    return Math.max(8, (num(el.labelSize, 38)) * scale * 0.011);
  }

  function buildElementNode(el, index, isGhost, opts) {
    var isPlayer = !!(opts && opts.player);
    var node = document.createElement("div");
    node.className = "el type-" + el.type;
    node.dataset.id = el.id;
    node.style.left = ((el.x - el.w / 2) + VIEW_W / 2) * scale + "px";
    node.style.top = ((VIEW_H / 2) - (el.y + el.h / 2)) * scale + "px";
    node.style.width = Math.max(2, el.w * scale) + "px";
    node.style.height = Math.max(2, el.h * scale) + "px";
    node.style.zIndex = String(index + 1);

    var isSelected = !isGhost && !isPlayer && el.id === selectedId;
    if (isSelected) node.classList.add("is-selected");
    if (isGhost) node.classList.add("is-ghost");
    if (isPlayer && el.type === "button") node.classList.add("is-player-button");
    if (isPlayer) {
      node.classList.add("is-player");
      node.dataset.px = el.x;
      node.dataset.py = el.y;
      node.dataset.pz = round3(num((project.settings || {}).planeZ, 8) + 0.55 - index * 0.18);
    }
    var outside = Math.abs(el.x) + el.w / 2 > VIEW_W / 2 + 0.01 ||
                  Math.abs(el.y) + el.h / 2 > VIEW_H / 2 + 0.01;
    if (outside && !isGhost && !isPlayer) node.classList.add("is-outside");

    if (el.editorHidden && !isGhost && !isPlayer) {
      node.classList.add("is-hidden-preview");
      var tag = document.createElement("div");
      tag.className = "el-hidden-tag";
      tag.textContent = el.name || el.type;
      node.appendChild(tag);
      return node;
    }

    if (el.type === "text") {
      var t = document.createElement("div");
      t.className = "el-label centered-full";
      t.textContent = el.label || "";
      t.style.color = el.labelColor || "#f4f8ff";
      t.style.fontSize = labelFontPx(el) + "px";
      t.style.fontWeight = el.labelBold === false ? "400" : "800";
      if (isPlayer) t.style.animationDelay = (index * 45) + "ms";
      node.appendChild(t);
      return node;
    }

    var wrap = document.createElement("div");
    wrap.className = "el-borderwrap";
    var pad = el.borderEnabled ? num(el.borderSize, 0) * scale : 0;
    wrap.style.background = el.borderEnabled ? (el.borderColor || "#273e5e") : "transparent";
    wrap.style.padding = pad + "px";
    if (isPlayer) wrap.style.animationDelay = (index * 45) + "ms";
    var fill = document.createElement("div");
    fill.className = "el-fill";
    fill.style.background = el.fill || "#0c1b33";
    wrap.appendChild(fill);
    node.appendChild(wrap);

    if (String(el.label || "").trim() && (el.type === "button" || el.type === "panel")) {
      var lab = document.createElement("div");
      lab.className = "el-label";
      lab.textContent = el.label;
      lab.style.left = "50%";
      lab.style.top = "calc(50% - " + (num(el.labelOffsetY, 0) * scale) + "px)";
      lab.style.transform = "translate(-50%, -50%)";
      lab.style.color = el.labelColor || "#f4f8ff";
      lab.style.fontSize = labelFontPx(el) + "px";
      lab.style.fontWeight = el.labelBold === false ? "400" : "800";
      if (isPlayer) lab.style.animationDelay = (index * 45) + "ms";
      node.appendChild(lab);
    }

    if (isPlayer && el.type === "button") {
      // Zone cliquable du joueur : visuel + marge clickPad (comme le raycast Bloxd).
      var zoneEl = document.createElement("div");
      zoneEl.className = "player-click-zone";
      zoneEl.dataset.id = el.id;
      var zp = num(el.clickPad, 0) * scale;
      zoneEl.style.left = (-zp) + "px";
      zoneEl.style.top = (-zp) + "px";
      zoneEl.style.width = "calc(100% + " + (zp * 2) + "px)";
      zoneEl.style.height = "calc(100% + " + (zp * 2) + "px)";
      node.appendChild(zoneEl);
    }

    if (isSelected) {
      if (el.type === "button" && num(el.clickPad, 0) > 0) {
        var zone = document.createElement("div");
        var cp = num(el.clickPad, 0) * scale;
        zone.style.cssText = "position:absolute;pointer-events:none;border:1.5px dashed rgba(125,188,245,0.75);border-radius:4px;" +
          "left:" + (-cp) + "px;top:" + (-cp) + "px;width:calc(100% + " + (cp * 2) + "px);height:calc(100% + " + (cp * 2) + "px);";
        node.appendChild(zone);
      }
      var handleNW = document.createElement("div");
      handleNW.className = "resize-handle handle-nw";
      handleNW.title = "Glisser pour redimensionner";
      node.appendChild(handleNW);
      var handle = document.createElement("div");
      handle.className = "resize-handle";
      handle.title = "Glisser pour redimensionner";
      node.appendChild(handle);
    }
    return node;
  }

  function renderPreview() {
    ensureState();
    computeScale();
    var layer = $("#elementsLayer");
    layer.innerHTML = "";

    var settings = project.settings || {};
    var gameView = $("#playerGameView");
    var scr;
    if (playerMode) {
      scr = screenById(playerScreenId) || screenById(project.startScreenId) || currentScreen();
      if (scr) playerScreenId = scr.id;
      if (!playerStarted) {
        (scr ? scr.elements : []).forEach(function (el, i) {
          layer.appendChild(buildElementNode(el, i, false, { player: true }));
        });
        if (scr && scr.elements.length) applyPlayerPerspective();
      }
      $("#emptyHint").hidden = true;
      var showGame = playerStarted;
      gameView.hidden = !showGame;
      if (showGame) {
        $("#playerSpawnInfo").textContent =
          "spawn ≈ [" + (settings.spawnPos || []).join(", ") + "] • HUD restauré";
      }
      $("#frameLabel").textContent = playerStarted
        ? "Vue jeu (simulation) — le menu est masqué"
        : "Joueur — écran « " + scr.name + " »";
      var pState = $("#playerState");
      if (pState) {
        pState.textContent = playerStarted
          ? "Partie démarrée • " + playerClicks + " clic(s)"
          : "Écran : " + scr.name + " • " + playerClicks + " clic(s)";
      }
      $("#selectionInfo").textContent = playerStarted
        ? "Mode jeu : clique « Revenir au menu » pour rouvrir l’UI"
        : "Mode joueur : clique les boutons pour tester ta navigation";
    } else {
      gameView.hidden = true;
      if (ghostEnabled) {
        project.screens.forEach(function (s) {
          if (s.id === currentScreenId) return;
          s.elements.forEach(function (el, i) {
            if (!el.editorHidden) layer.appendChild(buildElementNode(el, i, true));
          });
        });
      }
      scr = currentScreen();
      (scr ? scr.elements : []).forEach(function (el, i) {
        layer.appendChild(buildElementNode(el, i, false));
      });
      $("#emptyHint").hidden = !!(scr && scr.elements.length);
      var visArea = codegen.visibleArea ? codegen.visibleArea(project) : null;
      $("#frameLabel").textContent =
        "Écran « " + scr.name + " » • plan UI " + VIEW_W + " × " + VIEW_H +
        " • Y ≈ " + num(settings.planeY, 9) + " • Z ≈ " + num(settings.planeZ, 8) +
          (visArea ? " • visible Bloxd ≈ " + visArea.width.toFixed(1) + " × " + visArea.height.toFixed(1) + " u" : "");
      var sel = selectedElement();
      if (sel) {
        $("#selectionInfo").textContent =
          sel.name + " — x " + round3(sel.x) + ", y " + round3(sel.y) +
          " • " + round3(sel.w) + " × " + round3(sel.h) + " unités";
      } else {
        $("#selectionInfo").textContent = "Aucun élément sélectionné — clique un élément pour le modifier";
      }
    }
    $("#zoomInfo").textContent = Math.round(zoom * 100) + " %";
  }

  /* ---------------- Déplacements / redimensionnement ---------------- */

  function applySnap(v) { return snapEnabled ? round3(snapVal(v)) : round3(v); }

  function onCanvasPointerDown(e) {
    if (playerMode) {
      var pz = e.target.closest ? e.target.closest(".player-click-zone") : null;
      if (pz) {
        var pel = pz.closest(".el");
        if (pel) pel.classList.add("is-pressed");
      }
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var node = e.target.closest ? e.target.closest(".el") : null;
    if (!node || node.classList.contains("is-ghost")) {
      if (!e.target.closest(".resize-handle")) selectElement(null);
      return;
    }
    var id = node.dataset.id;
    if (id !== selectedId || rightTab !== "element") selectElement(id);
    var el = findElement(id);
    if (!el) return;
    // Détection du double-clic dès le pointerdown : le re-render au premier clic
    // remplace le nœud sous le curseur, ce qui empêche l'événement dblclick natif
    // d'atteindre l'élément dans les vrais navigateurs (surtout pour les textes).
    var nowClick = Date.now();
    var clickDist = Math.hypot(e.clientX - lastClickEl.x, e.clientY - lastClickEl.y);
    var isDoubleClick = lastClickEl.id === id && (nowClick - lastClickEl.time) < DOUBLE_CLICK_MS && clickDist < 40;
    lastClickEl = { id: id, time: nowClick, x: e.clientX, y: e.clientY };
    if (isDoubleClick) {
      e.preventDefault();
      lastClickEl = { id: null, time: 0, x: 0, y: 0 };
      if (el.type === "decor") selectElement(id, true);
      else startInlineEdit(id);
      return;
    }
    e.preventDefault();
    var isHandle = !!(e.target.closest && e.target.closest(".resize-handle"));
    dragging = {
      mode: isHandle ? "resize" : "move",
      corner: (e.target.closest && e.target.closest(".handle-nw")) ? "nw" : "se",
      id: id,
      startX: e.clientX,
      startY: e.clientY,
      orig: { x: el.x, y: el.y, w: el.w, h: el.h },
      moved: false
    };
  }

  function onPointerMove(e) {
    if (!dragging) return;
    var el = findElement(dragging.id);
    if (!el) return;
    var dx = (e.clientX - dragging.startX) / scale;
    var dy = (e.clientY - dragging.startY) / scale;
    var o = dragging.orig;
    if (dragging.mode === "move") {
      el.x = applySnap(o.x + dx);
      el.y = applySnap(o.y - dy);
    } else if (dragging.corner === "nw") {
      // Coin haut-gauche : le coin opposé (bas-droite) reste fixe.
      var newW2 = Math.max(0.02, o.w - dx);
      var newH2 = Math.max(0.02, o.h - dy);
      if (snapEnabled) { newW2 = Math.max(0.02, snapVal(newW2)); newH2 = Math.max(0.02, snapVal(newH2)); }
      var rightX = o.x + o.w / 2;
      var bottomY = o.y - o.h / 2;
      el.w = round3(newW2);
      el.h = round3(newH2);
      el.x = applySnap(rightX - newW2 / 2);
      el.y = applySnap(bottomY + newH2 / 2);
    } else {
      var newW = Math.max(0.02, o.w + dx);
      var newH = Math.max(0.02, o.h + dy);
      if (snapEnabled) { newW = Math.max(0.02, snapVal(newW)); newH = Math.max(0.02, snapVal(newH)); }
      var leftX = o.x - o.w / 2;
      var topY = o.y + o.h / 2;
      el.w = round3(newW);
      el.h = round3(newH);
      el.x = applySnap(leftX + newW / 2);
      el.y = applySnap(topY - newH / 2);
    }
    dragging.moved = true;
    renderPreview();
    syncPropValues();
  }

  function onPointerUp() {
    $$(".el.is-pressed").forEach(function (n) { n.classList.remove("is-pressed"); });
    if (!dragging) return;
    var wasMoved = dragging.moved;
    dragging = null;
    if (wasMoved) {
      commit();
      renderProps();
      renderLayers();
    }
  }

  /* ---------------- Mode aperçu joueur ---------------- */

  function playerNow() {
    var d = new Date();
    function p2(n) { return ("0" + n).slice(-2); }
    return p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
  }

  function playerLog(text, kind) {
    playerLogEntries.push({ text: String(text), kind: kind || "info", time: playerNow() });
    if (playerLogEntries.length > 200) playerLogEntries.shift();
    renderPlayerLog();
  }

  function renderPlayerLog() {
    var body = $("#playerLog");
    if (!body) return;
    body.innerHTML = "";
    playerLogEntries.forEach(function (entry) {
      var line = document.createElement("div");
      line.className = "player-log-line kind-" + entry.kind;
      var time = document.createElement("span");
      time.className = "log-time";
      time.textContent = entry.time;
      line.appendChild(time);
      line.appendChild(document.createTextNode(entry.text));
      body.appendChild(line);
    });
    body.scrollTop = body.scrollHeight;
  }

  function formatLogArg(v) {
    if (typeof v === "string") return v;
    if (v === null) return "null";
    if (v === undefined) return "undefined";
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  /* Faux `api` pour exécuter les snippets custom dans le navigateur :
     api.log() va dans la console joueur, les autres appels sont journalisés. */
  function createPlayerApi() {
    var settings = project.settings || {};
    var target = {};
    return new Proxy(target, {
      get: function (t, prop) {
        if (typeof prop === "symbol") return undefined;
        if (prop === "log") {
          return function () {
            playerLog(Array.prototype.map.call(arguments, formatLogArg).join(" "), "api");
          };
        }
        return function () {
          var args = Array.prototype.map.call(arguments, formatLogArg);
          if (prop === "getPlayerIds") return [PLAYER_ID];
          if (prop === "getPosition") return (settings.playerPos || [0, 0, 0]).slice();
          if (prop === "getPlayerFacingInfo") return null;
          if (prop === "getEntityName") return project.name || "Joueur";
          if (prop === "getEntitiesInRect") return [];
          playerLog("api." + String(prop) + "(" + args.join(", ") + ")", "api");
          return null;
        };
      }
    });
  }

  function executePlayerCustom(el) {
    var code = String(el.customCode || "");
    if (!code.trim()) {
      playerLog("Action custom vide pour « " + (el.label || el.name) + " ».", "error");
      return;
    }
    playerLog("Exécution du code custom de « " + (el.label || el.name) + " »…", "action");
    try {
      var fn = new Function("p", "api", "\"use strict\";\n" + code);
      fn(PLAYER_ID, createPlayerApi());
    } catch (err) {
      playerLog("Erreur dans le code custom : " + (err && err.message ? err.message : err), "error");
    }
  }

  function playerGoTo(screenId) {
    var target = screenById(screenId);
    if (!target) {
      playerLog("Écran de destination introuvable (id " + screenId + ").", "error");
      return;
    }
    clearTimeout(playerTransitionTimer);
    var layer = $("#elementsLayer");
    layer.classList.add("is-transitioning");
    var blend = num((project.settings || {}).blendMs, 700);
    var delay = Math.max(120, Math.min(350, blend / 2));
    playerTransitionTimer = setTimeout(function () {
      playerScreenId = target.id;
      layer.classList.remove("is-transitioning");
      renderPreview();
      playerLog("Écran affiché : « " + target.name + " ».", "action");
      if (!target.elements.length) playerLog("Attention : cet écran est vide.", "error");
    }, delay);
  }

  function playerStartGame() {
    if (playerAuto) setPlayerAuto(false, true);
    playerStarted = true;
    var spawn = ((project.settings || {}).spawnPos || []).join(", ");
    playerLog("Démarrage de la partie — téléport au spawn [" + spawn + "], HUD physique inventaire restaurés.", "action");
    renderPreview();
  }

  function handlePlayerButton(el) {
    if (!el || el.type !== "button") return;
    playerClicks++;
    var label = el.label || el.name || "Bouton";
    if (el.actionType === "goto") {
      var target = screenById(el.actionTarget);
      playerLog("Clic « " + label + " » → écran « " + (target ? target.name : "?") + " ».", "action");
      renderPreview();
      playerGoTo(el.actionTarget);
    } else if (el.actionType === "start") {
      playerLog("Clic « " + label + " » → démarrage de la partie.", "action");
      playerStartGame();
    } else if (el.actionType === "custom") {
      executePlayerCustom(el);
      renderPreview();
    } else {
      playerLog("Clic « " + label + " » → aucune action (juste décoratif).", "info");
      renderPreview();
    }
  }

  function onCanvasClick(e) {
    if (!playerMode || playerStarted) return;
    if (!e.target.closest) return;
    if (playerAuto) {
      setPlayerAuto(false, true);
      playerLog("Démo auto arrêtée — clic manuel.", "info");
    }
    if (e.target.closest("#playerBackBtn")) return; // géré par son propre bouton
    var zone = e.target.closest(".player-click-zone");
    if (!zone) return;
    var scr = screenById(playerScreenId);
    if (!scr) return;
    var el = null;
    scr.elements.forEach(function (candidate) {
      if (candidate.id === zone.dataset.id) el = candidate;
    });
    if (el) handlePlayerButton(el);
  }

  function resetPlayerSimulation(announce) {
    setPlayerAuto(false, true);
    playerMouseX = playerMouseY = playerMouseTX = playerMouseTY = 0;
    clearTimeout(playerTransitionTimer);
    var layer = $("#elementsLayer");
    if (layer) layer.classList.remove("is-transitioning");
    playerScreenId = project.startScreenId;
    playerStarted = false;
    playerClicks = 0;
    if (announce) {
      var home = screenById(playerScreenId);
      playerLog("Simulation recommencée — écran d’accueil : « " + (home ? home.name : "?") + " ».", "action");
    }
    renderPreview();
  }

  function setPlayerMode(on) {
    playerMode = !!on;
    document.body.classList.toggle("player-mode", playerMode);
    $("#playerModeIcon").textContent = playerMode ? "✎" : "▶";
    $("#playerModeLabel").textContent = playerMode ? "Mode édition" : "Aperçu joueur";
    $("#playerBar").hidden = !playerMode;
    $("#playerLogPanel").hidden = !playerMode;
    if (playerMode) {
      setPlayerAuto(false, true);
      playerMouseX = playerMouseY = playerMouseTX = playerMouseTY = 0;
      clearTimeout(playerTransitionTimer);
      playerScreenId = project.startScreenId;
      playerStarted = false;
      playerClicks = 0;
      playerLogEntries = [];
      renderPlayerLog();
      var home = screenById(playerScreenId);
      playerLog("Aperçu joueur démarré — tu arrives sur l’écran d’accueil « " + (home ? home.name : "?") + " ».", "action");
      playerLog("Clique les boutons (leur zone élargie est prise en compte) et bouge ta souris : la caméra suit ton curseur. Les actions personnalisées s’exécutent avec un faux api qui écrit dans cette console.");
      if (home && !home.elements.some(function (e2) { return e2.type === "button"; })) {
        playerLog("Attention : l’écran d’accueil ne contient aucun bouton.", "error");
      }
    } else {
      setPlayerAuto(false, true);
      clearTimeout(playerTransitionTimer);
      var layer = $("#elementsLayer");
      if (layer) layer.classList.remove("is-transitioning");
      playerStarted = false;
    }
    renderPreview();
    // La taille du canevas change avec les panneaux masqués : recalcule après layout.
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () { renderPreview(); });
    }
  }


  /* --- Caméra dynamique : perspective projetée depuis les réglages Bloxd --- */

  function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vecCross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function vecNorm(a) {
    var len = Math.sqrt(vecDot(a, a));
    if (!len) return [0, 0, 1];
    return [a[0] / len, a[1] / len, a[2] / len];
  }

  /* Projette chaque élément joueur selon la caméra (position, visée, FOV du projet)
     tournée vers le curseur — comme le `playerFacing: "cursor"` de Bloxd.
     Léger, sans reconstruction du DOM : on translate/échelonne les nœuds. */
  function applyPlayerPerspective() {
    if (!playerMode || playerStarted) return;
    var settings = project.settings || {};
    var cam = settings.camera || [0, 9, 0];
    var look = settings.lookAt || [0, 9, 8];
    var planeY = num(settings.planeY, 9);
    var f0 = vecNorm(vecSub(look, cam));
    var r0 = vecNorm(vecCross([0, 1, 0], f0));
    if (!vecDot(r0, r0)) r0 = [1, 0, 0];
    var u0 = vecCross(f0, r0);
    var yaw = playerMouseX * 0.18;
    var pitch = -playerMouseY * 0.12;
    var f = vecNorm([
      f0[0] + r0[0] * yaw + u0[0] * pitch,
      f0[1] + r0[1] * yaw + u0[1] * pitch,
      f0[2] + r0[2] * yaw + u0[2] * pitch
    ]);
    var r = vecNorm(vecCross([0, 1, 0], f));
    if (!vecDot(r, r)) r = r0;
    var u = vecCross(f, r);
    // Projection réelle : le FOV Bloxd est vertical, le cadre du joueur EST l'écran.
    // À FOV 65 et distance ~8, la zone visible fait ~10 unités de haut (pas 6,2).
    var fov = Math.max(20, Math.min(120, num(settings.fov, 65)));
    var focal = (VIEW_H * scale / 2) / Math.tan(fov / 2 * Math.PI / 180);
    var centerX = VIEW_W * scale / 2;
    var centerY = VIEW_H * scale / 2;
    var nodes = $("#elementsLayer").querySelectorAll(".el.is-player");
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var wx = num(node.dataset.px, 0);
      var wy = planeY + num(node.dataset.py, 0);
      var wz = num(node.dataset.pz, num(settings.planeZ, 8));
      var v = vecSub([wx, wy, wz], cam);
      var cz = Math.max(0.2, vecDot(v, f));
      var projX = centerX + (vecDot(v, r) / cz) * focal;
      var projY = centerY - (vecDot(v, u) / cz) * focal;
      var baseX = (wx + VIEW_W / 2) * scale;
      var baseY = (VIEW_H / 2 - num(node.dataset.py, 0)) * scale;
      var ratio = focal / (cz * scale);
      node.style.transform =
        "translate(" + (projX - baseX).toFixed(1) + "px," + (projY - baseY).toFixed(1) + "px)" +
        " scale(" + ratio.toFixed(4) + ")";
    }
  }

  function schedulePlayerPerspective() {
    if (playerAnimFrame !== null) return;
    var step = function () {
      playerAnimFrame = null;
      var dx = playerMouseTX - playerMouseX;
      var dy = playerMouseTY - playerMouseY;
      if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) {
        playerMouseX = playerMouseTX;
        playerMouseY = playerMouseTY;
        applyPlayerPerspective();
        return;
      }
      playerMouseX += dx * 0.16;
      playerMouseY += dy * 0.16;
      applyPlayerPerspective();
      playerAnimFrame = window.requestAnimationFrame(step);
    };
    if (window.requestAnimationFrame) playerAnimFrame = window.requestAnimationFrame(step);
    else { playerMouseX = playerMouseTX; playerMouseY = playerMouseTY; applyPlayerPerspective(); }
  }

  function onCanvasPointerMovePlayer(e) {
    if (!playerMode || playerStarted) return;
    var frame = $("#canvasFrame");
    var rect = frame.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    var mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    var my = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    playerMouseTX = Math.max(-1, Math.min(1, mx));
    playerMouseTY = Math.max(-1, Math.min(1, my));
    schedulePlayerPerspective();
  }

  /* --- Démo automatique : l'aperçu clique les boutons tout seul --- */

  function setPlayerAuto(on, silent) {
    playerAuto = !!on;
    var btn = $("#playerAutoBtn");
    if (btn) {
      btn.textContent = playerAuto ? "⏸ Démo auto" : "▶ Démo auto";
      btn.classList.toggle("is-active", playerAuto);
      btn.setAttribute("aria-pressed", String(playerAuto));
    }
    clearTimeout(playerAutoTimer);
    playerAutoTimer = null;
    if (playerAuto) {
      playerLog("Démo auto démarrée — je clique les boutons pour tester ton parcours.", "action");
      playerAutoStep();
    } else if (!silent) {
      playerLog("Démo auto arrêtée.", "info");
    }
  }

  function playerAutoStep() {
    if (!playerAuto || !playerMode) return;
    if (playerStarted) { setPlayerAuto(false, true); return; }
    var scr = screenById(playerScreenId) || screenById(project.startScreenId);
    if (!scr) { setPlayerAuto(false, true); return; }
    var buttons = scr.elements.filter(function (e2) { return e2.type === "button"; });
    if (!buttons.length) {
      var idx = project.screens.indexOf(scr);
      var next = project.screens[(idx + 1) % project.screens.length];
      if (next && next.id !== scr.id) playerGoTo(next.id);
      else { playerLog("Démo auto : aucun autre écran à montrer.", "error"); setPlayerAuto(false, true); return; }
    } else {
      var gotos = buttons.filter(function (b) {
        return b.actionType === "goto" && screenById(b.actionTarget) && b.actionTarget !== scr.id;
      });
      var pool = gotos.length ? gotos : buttons;
      var choice = pool[playerAutoIndex % pool.length];
      playerAutoIndex++;
      handlePlayerButton(choice);
    }
    if (playerAuto && playerMode && !playerStarted) {
      playerAutoTimer = setTimeout(playerAutoStep, 1750);
    }
  }


  /* --- Édition inline du texte au double-clic (directement sur l'élément) --- */

  function finishInlineEdit(save) {
    if (!inlineEditing) return;
    var ed = inlineEditing;
    inlineEditing = null;
    lastClickEl = { id: null, time: 0, x: 0, y: 0 };
    lastLayerClick = { id: null, time: 0 };
    var el = findElement(ed.id);
    if (save && el && el.label !== ed.input.value) {
      el.label = ed.input.value;
      commit();
    }
    renderPreview();
    renderLayers();
    renderProps();
  }

  function startInlineEdit(id) {
    var el = findElement(id);
    if (!el) return;
    if (el.type === "decor") { selectElement(id, true); return; }
    if (inlineEditing && inlineEditing.id === id) {
      inlineEditing.input.focus();
      if (inlineEditing.input.select) inlineEditing.input.select();
      return;
    }
    if (inlineEditing) finishInlineEdit(true);
    selectElement(id);
    el = findElement(id);
    if (!el) return;
    var node = $("#canvasFrame .el[data-id='" + id + "']");
    if (!node) return;
    var lab = node.querySelector(".el-label");
    if (lab) lab.style.visibility = "hidden";
    var inp = document.createElement("input");
    inp.type = "text";
    inp.className = "inline-text-edit";
    inp.value = el.label || "";
    inp.placeholder = "Texte…";
    inp.spellcheck = false;
    inp.style.color = el.labelColor || "#f4f8ff";
    inp.style.fontSize = labelFontPx(el) + "px";
    inp.style.fontWeight = el.labelBold === false ? "400" : "800";
    inp.style.left = "50%";
    if (el.type === "text") {
      inp.style.top = "50%";
      inp.style.width = Math.max(180, node.offsetWidth) + "px";
    } else {
      inp.style.top = "calc(50% - " + (num(el.labelOffsetY, 0) * scale) + "px)";
      inp.style.width = Math.max(150, node.offsetWidth * 0.95) + "px";
    }
    inlineEditing = { id: id, input: inp, original: el.label || "" };
    ["pointerdown", "mousedown", "click", "dblclick"].forEach(function (evName) {
      inp.addEventListener(evName, function (ev) { ev.stopPropagation(); });
    });
    inp.addEventListener("input", function () {
      if (lab) lab.textContent = inp.value;
    });
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); finishInlineEdit(true); }
      else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finishInlineEdit(false); }
    });
    inp.addEventListener("blur", function () {
      if (inlineEditing && inlineEditing.input === inp) finishInlineEdit(true);
    });
    node.appendChild(inp);
    inp.focus();
    inp.select();
  }

  /* --- Menu contextuel (clic droit) avec les raccourcis --- */

  function hideContextMenu() {
    var m = $("#contextMenu");
    if (m) m.hidden = true;
    contextTarget = null;
  }

  function showContextMenu(x, y, title, items) {
    var menu = $("#contextMenu");
    if (!menu) return;
    $("#contextMenuTitle").textContent = title;
    var box = $("#contextMenuItems");
    box.innerHTML = "";
    items.forEach(function (it) {
      if (it.sep) {
        var sep = document.createElement("div");
        sep.className = "context-sep";
        box.appendChild(sep);
        return;
      }
      var b = document.createElement("button");
      b.type = "button";
      b.className = "context-item" + (it.danger ? " danger" : "");
      b.setAttribute("role", "menuitem");
      var lab = document.createElement("span");
      lab.textContent = it.label;
      b.appendChild(lab);
      if (it.shortcut) {
        var sc = document.createElement("span");
        sc.className = "shortcut";
        sc.textContent = it.shortcut;
        b.appendChild(sc);
      }
      if (it.disabled) b.disabled = true;
      b.addEventListener("click", function () {
        hideContextMenu();
        if (it.action) it.action();
      });
      box.appendChild(b);
    });
    menu.hidden = false;
    var rect = menu.getBoundingClientRect();
    var nx = Math.min(x, window.innerWidth - rect.width - 8);
    var ny = Math.min(y, window.innerHeight - rect.height - 8);
    menu.style.left = Math.max(8, nx) + "px";
    menu.style.top = Math.max(8, ny) + "px";
  }

  function openElementContextMenu(el, x, y) {
    contextTarget = { kind: "element", id: el.id };
    var scr = currentScreen();
    var idx = scr ? scr.elements.indexOf(el) : -1;
    var items = [];
    if (el.type !== "decor") {
      items.push({ label: "Éditer le texte", shortcut: "Double-clic", action: function () { startInlineEdit(el.id); } });
    }
    items.push({ label: "Dupliquer", shortcut: "Ctrl+D", action: function () { duplicateElement(el.id); } });
    items.push({ sep: true });
    items.push({
      label: "Premier plan", disabled: !(idx >= 0 && idx < scr.elements.length - 1),
      action: function () { moveInOrder(el, 1); }
    });
    items.push({
      label: "Arrière-plan", disabled: !(idx > 0),
      action: function () { moveInOrder(el, -1); }
    });
    items.push({
      label: el.editorHidden ? "Afficher dans l’aperçu" : "Masquer dans l’aperçu",
      action: function () { el.editorHidden = !el.editorHidden; commit(); renderPreview(); renderLayers(); }
    });
    items.push({ sep: true });
    items.push({ label: "Supprimer", shortcut: "Suppr", danger: true, action: function () { deleteElement(el.id); } });
    showContextMenu(x, y, el.name || (TYPE_LABELS[el.type] || "Élément"), items);
  }

  function openEmptyContextMenu(wx, wy, x, y) {
    contextTarget = { kind: "empty" };
    var at = { x: wx, y: wy };
    showContextMenu(x, y, "Ajouter ici", [
      { label: "Panneau", action: function () { addElement("panel", at); } },
      { label: "Bouton", action: function () { addElement("button", at); } },
      { label: "Texte", action: function () { addElement("text", at); } },
      { label: "Barre décorative", action: function () { addElement("decor", at); } },
      { sep: true },
      { label: "Enregistrer le projet", shortcut: "Ctrl+S", action: function () { commit(); saveNow(); toast("Projet enregistré ✓ (Ctrl+S)"); } },
      { label: "Annuler", shortcut: "Ctrl+Z", disabled: historyIndex <= 0, action: function () { undo(); } },
      { label: "Rétablir", shortcut: "Ctrl+Y", disabled: historyIndex >= history.length - 1, action: function () { redo(); } }
    ]);
  }

  function openPlayerContextMenu(x, y) {
    contextTarget = { kind: "player" };
    showContextMenu(x, y, "Aperçu joueur", [
      { label: "Recommencer", shortcut: "R", action: function () { resetPlayerSimulation(true); } },
      {
        label: playerAuto ? "Arrêter la démo auto" : "Démarrer la démo auto",
        action: function () { setPlayerAuto(!playerAuto); }
      },
      { sep: true },
      { label: "Quitter l’aperçu", shortcut: "Échap", action: function () { setPlayerMode(false); } }
    ]);
  }

  function onCanvasContextMenu(e) {
    if (e.target.closest && e.target.closest("#playerBackBtn")) { e.preventDefault(); return; }
    e.preventDefault();
    if (playerMode) { openPlayerContextMenu(e.clientX, e.clientY); return; }
    var node = e.target.closest ? e.target.closest(".el") : null;
    if (node && !node.classList.contains("is-ghost")) {
      var el = findElement(node.dataset.id);
      if (el) {
        selectElement(el.id);
        openElementContextMenu(el, e.clientX, e.clientY);
        return;
      }
    }
    var frame = $("#canvasFrame");
    var rect = frame.getBoundingClientRect();
    var wx = 0, wy = 0;
    if (rect && rect.width && rect.height) {
      wx = ((e.clientX - rect.left) / rect.width - 0.5) * VIEW_W;
      wy = (0.5 - (e.clientY - rect.top) / rect.height) * VIEW_H;
      if (snapEnabled) { wx = snapVal(wx); wy = snapVal(wy); }
    }
    openEmptyContextMenu(round3(wx), round3(wy), e.clientX, e.clientY);
  }

  function onLayersContextMenu(e) {
    var item = e.target.closest ? e.target.closest(".layer-item") : null;
    if (!item) return;
    e.preventDefault();
    var el = findElement(item.dataset.id);
    if (!el) return;
    selectElement(el.id);
    openElementContextMenu(el, e.clientX, e.clientY);
  }

  function syncPropValues() {
    var el = selectedElement();
    if (!el) return;
    $$("#propPanel [data-el-field]").forEach(function (inp) {
      if (document.activeElement === inp) return;
      var f = inp.dataset.elField;
      if (inp.type === "checkbox") { inp.checked = !!el[f]; return; }
      if (inp.type === "color") { if (validHex(el[f])) inp.value = el[f]; return; }
      if (typeof el[f] === "number") inp.value = el[f];
      else if (inp.type !== "textarea" && inp.tagName !== "SELECT") inp.value = el[f];
    });
  }

  /* ---------------- Sélection ---------------- */

  function selectElement(id, focusLabel) {
    if (inlineEditing && inlineEditing.id !== id) finishInlineEdit(true);
    selectedId = id;
    if (id) rightTab = "element";
    renderPreview();
    renderLayers();
    renderProps();
    if (focusLabel && id) {
      setTimeout(function () {
        var inp = $("#propPanel [data-el-field='label']") || $("#propPanel [data-el-field='name']");
        if (inp) { inp.focus(); if (inp.select) inp.select(); }
      }, 30);
    }
  }

  function selectScreen(id) {
    if (inlineEditing) finishInlineEdit(true);
    if (!screenById(id)) return;
    currentScreenId = id;
    selectedId = null;
    renderAll();
  }

  /* ---------------- Onglets d'écrans ---------------- */

  function renderScreenTabs() {
    var c = $("#screenTabs");
    c.innerHTML = "";
    project.screens.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "screen-tab" + (s.id === currentScreenId ? " is-active" : "");
      b.dataset.screenId = s.id;
      b.setAttribute("role", "tab");
      b.title = s.name + (s.id === project.startScreenId ? " (écran d'accueil)" : "");
      var star = document.createElement("span");
      star.className = "home-star";
      star.textContent = s.id === project.startScreenId ? "★" : "";
      var label = document.createElement("span");
      label.textContent = s.name;
      b.appendChild(star);
      b.appendChild(label);
      c.appendChild(b);
    });
  }

  /* ---------------- Liste des calques ---------------- */

  var TYPE_LABELS = { panel: "Panneau", button: "Bouton", text: "Texte", decor: "Barre décor" };
  var TYPE_ICONS = { panel: "▭", button: "▬", text: "T", decor: "━" };

  function renderLayers() {
    var scr = currentScreen();
    var list = $("#layersList");
    var els = scr ? scr.elements : [];
    $("#layersCount").textContent = String(els.length);
    if (!els.length) {
      list.innerHTML = '<div class="layers-empty">Aucun élément sur cet écran.<br>Ajoute un panneau pour commencer.</div>';
      return;
    }
    list.innerHTML = "";
    // Ordre d'affichage inversé : le premier plan en haut.
    for (var i = els.length - 1; i >= 0; i--) {
      (function (el, idx) {
        var item = document.createElement("div");
        item.className = "layer-item" + (el.id === selectedId ? " is-selected" : "");
        item.dataset.id = el.id;

        var icon = document.createElement("div");
        icon.className = "layer-icon type-" + el.type;
        icon.textContent = TYPE_ICONS[el.type] || "▭";

        var meta = document.createElement("div");
        meta.className = "layer-meta";
        var nm = document.createElement("span");
        nm.className = "layer-name";
        nm.textContent = el.name || TYPE_LABELS[el.type];
        var sub = document.createElement("span");
        sub.className = "layer-sub";
        var detail = TYPE_LABELS[el.type] || el.type;
        if (el.type === "button") detail += " • " + actionSummary(el);
        else if (String(el.label || "").trim()) detail += " • « " + el.label + " »";
        if (el.editorHidden) detail += " • masqué (aperçu)";
        sub.textContent = detail;
        meta.appendChild(nm);
        meta.appendChild(sub);

        var actions = document.createElement("div");
        actions.className = "layer-actions";
        actions.innerHTML =
          '<button class="layer-btn" data-layer-action="front" data-id="' + el.id + '" title="Premier plan" ' + (idx === els.length - 1 ? "disabled style=\"opacity:.3\"" : "") + '>↑</button>' +
          '<button class="layer-btn" data-layer-action="back" data-id="' + el.id + '" title="Arrière-plan" ' + (idx === 0 ? "disabled style=\"opacity:.3\"" : "") + '>↓</button>' +
          '<button class="layer-btn ' + (el.editorHidden ? "is-off" : "") + '" data-layer-action="eye" data-id="' + el.id + '" title="' + (el.editorHidden ? "Afficher dans l’aperçu" : "Masquer dans l’aperçu") + '">' + (el.editorHidden ? "◌" : "◉") + '</button>' +
          '<button class="layer-btn" data-layer-action="dup" data-id="' + el.id + '" title="Dupliquer (Ctrl+D)">⧉</button>' +
          '<button class="layer-btn danger" data-layer-action="del" data-id="' + el.id + '" title="Supprimer">×</button>';

        item.appendChild(icon);
        item.appendChild(meta);
        item.appendChild(actions);
        list.appendChild(item);
      })(els[i], i);
    }
  }

  function actionSummary(el) {
    if (el.actionType === "goto") {
      var t = screenById(el.actionTarget);
      return "→ " + (t ? t.name : "(écran supprimé)");
    }
    if (el.actionType === "start") return "démarrer la partie";
    if (el.actionType === "custom") return "code custom";
    return "sans action";
  }

  function moveInOrder(el, dir) {
    var scr = currentScreen();
    var idx = scr.elements.indexOf(el);
    if (idx < 0) return;
    var swap = idx + dir;
    if (swap < 0 || swap >= scr.elements.length) return;
    var tmp = scr.elements[idx];
    scr.elements[idx] = scr.elements[swap];
    scr.elements[swap] = tmp;
    commit();
    renderLayers();
    renderPreview();
    renderProps();
  }

  function duplicateElement(id) {
    var scr = currentScreen();
    var src = null, idx = -1;
    scr.elements.forEach(function (e, i) { if (e.id === id) { src = e; idx = i; } });
    if (!src) return;
    var copy = JSON.parse(JSON.stringify(src));
    copy.id = presets.uid("el");
    copy.name = (src.name || "Élément") + " copie";
    copy.x = round3(src.x + 0.3);
    copy.y = round3(src.y - 0.3);
    scr.elements.splice(idx + 1, 0, copy);
    commit();
    selectElement(copy.id);
    toast("Élément dupliqué");
  }

  function deleteElement(id) {
    var scr = currentScreen();
    var before = scr.elements.length;
    scr.elements = scr.elements.filter(function (e) { return e.id !== id; });
    if (scr.elements.length === before) return;
    if (selectedId === id) selectedId = null;
    commit();
    renderAll();
  }

  /* ---------------- Panneau de propriétés ---------------- */

  function sliderField(label, field, value, min, max, step) {
    return '<div class="field"><label>' + esc(label) + '</label>' +
      '<div class="slider-row">' +
      '<input type="range" data-el-field="' + field + '" data-kind="float" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(value) + '">' +
      '<input type="number" data-el-field="' + field + '" data-kind="float" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(value) + '">' +
      '</div></div>';
  }
  function textField(label, field, value, placeholder) {
    return '<div class="field"><label>' + esc(label) + '</label>' +
      '<input class="text-input" type="text" data-el-field="' + field + '" value="' + esc(value) + '" placeholder="' + esc(placeholder || "") + '" spellcheck="false"></div>';
  }
  function colorField(label, field, value) {
    var v = validHex(value) ? value : "#000000";
    return '<div class="field"><label>' + esc(label) + '</label>' +
      '<div class="color-row">' +
      '<input class="color-swatch" type="color" data-el-field="' + field + '" value="' + v + '">' +
      '<input class="text-input color-hex" type="text" data-el-field="' + field + '" value="' + esc(v.toUpperCase()) + '" spellcheck="false">' +
      '</div></div>';
  }
  function checkField(label, field, checked) {
    return '<label class="check-row"><input type="checkbox" data-el-field="' + field + '" ' + (checked ? "checked" : "") + '> ' + esc(label) + '</label>';
  }

  function renderProps() {
    $$(".right-tab").forEach(function (t) {
      t.classList.toggle("is-active", t.dataset.rightTab === rightTab);
    });
    var panel = $("#propPanel");
    if (rightTab === "screen") { panel.innerHTML = screenPropsHtml(); return; }
    if (rightTab === "project") { panel.innerHTML = projectPropsHtml(); return; }

    var el = selectedElement();
    if (!el) {
      panel.innerHTML =
        '<div class="prop-empty"><strong>Rien de sélectionné</strong>' +
        'Clique un élément sur l’aperçu (ou dans la liste de gauche) pour modifier ses propriétés ici.<br><br>' +
        'Astuce : onglet <strong>Projet</strong> pour la caméra et les positions.</div>';
      return;
    }

    var html = "";
    html += '<div class="prop-section">';
    html += '<span class="type-badge">' + esc(TYPE_LABELS[el.type] || el.type) + '</span>';
    html += textField("Nom (sert dans le code généré)", "name", el.name || "", "Nom de l’élément");
    html += sliderField("Position X", "x", el.x, -5.5, 5.5, 0.05);
    html += sliderField("Position Y", "y", el.y, -3.1, 3.1, 0.05);
    if (el.type !== "text") {
      html += sliderField("Largeur", "w", el.w, 0.1, 10, 0.05);
      html += sliderField("Hauteur", "h", el.h, 0.05, 6, 0.05);
      html += sliderField("Profondeur (épaisseur)", "depth", el.depth, 0.02, 0.6, 0.01);
    }
    html += '</div>';

    if (el.type !== "text") {
      html += '<div class="prop-section"><h3>Style</h3>';
      html += colorField("Couleur de remplissage", "fill", el.fill);
      if (el.type !== "decor") {
        html += checkField("Bordure décorative", "borderEnabled", !!el.borderEnabled);
        if (el.borderEnabled) {
          html += colorField("Couleur de bordure", "borderColor", el.borderColor);
          html += sliderField("Épaisseur de bordure", "borderSize", el.borderSize, 0, 0.4, 0.01);
        }
      }
      html += sliderField("Émissif (0 = éteint, 1 = très lumineux)", "emissive", el.emissive, 0, 1, 0.05);
      html += '<p class="sub-note">Le rendu exact dans Bloxd = <strong>diffuseColor</strong> + <strong>emissiveColor</strong> calculés à partir de ces couleurs.</p>';
      html += '</div>';
    }

    if (el.type === "text" || el.type === "button" || el.type === "panel") {
      html += '<div class="prop-section"><h3>Texte</h3>';
      html += textField(el.type === "text" ? "Contenu du texte" : "Libellé affiché", "label", el.label || "", el.type === "text" ? "Ton texte…" : "Texte du bouton…");
      html += sliderField("Taille de police (px du nametag)", "labelSize", el.labelSize, 10, 90, 1);
      html += colorField("Couleur du texte", "labelColor", el.labelColor);
      if (el.type !== "text") {
        html += sliderField("Décalage vertical du texte", "labelOffsetY", el.labelOffsetY, -2, 2, 0.05);
      }
      html += '</div>';
    }

    if (el.type === "button") {
      html += '<div class="prop-section"><h3>Action au clic</h3>';
      html += '<div class="field"><label>Que se passe-t-il au clic ?</label>' +
        '<select class="select-input" data-el-field="actionType">' +
        '<option value="none"' + (el.actionType === "none" ? " selected" : "") + '>Aucune (simple décor interactif)</option>' +
        '<option value="goto"' + (el.actionType === "goto" ? " selected" : "") + '>Aller vers un écran…</option>' +
        '<option value="start"' + (el.actionType === "start" ? " selected" : "") + '>Démarrer la partie (ferme le menu)</option>' +
        '<option value="custom"' + (el.actionType === "custom" ? " selected" : "") + '>Exécuter mon code personnalisé…</option>' +
        '</select></div>';
      if (el.actionType === "goto") {
        html += '<div class="field"><label>Écran de destination</label><select class="select-input" data-el-field="actionTarget">';
        project.screens.forEach(function (s) {
          html += '<option value="' + esc(s.id) + '"' + (el.actionTarget === s.id ? " selected" : "") + '>' + esc(s.name) + '</option>';
        });
        html += '</select></div>';
      }
      if (el.actionType === "custom") {
        html += '<div class="field"><label>Code exécuté au clic (variable <code>p</code> = joueur)</label>' +
          '<textarea class="textarea-input" data-el-field="customCode" rows="4" spellcheck="false" placeholder="api.log(&quot;Bouton cliqué !&quot;)">' +
          esc(el.customCode || "") + '</textarea>' +
          '<p class="sub-note">Ce snippet est injecté tel quel dans la fonction <code>activateAction</code> du code généré.</p></div>';
      }
      html += sliderField("Zone de clic élargie (marge en unités)", "clickPad", el.clickPad, 0, 2, 0.05);
      html += '<p class="sub-note">Astuce reprise de ton menu d’origine : une zone plus grande que le visuel rend le clic tolérant, même si le joueur vise à côté du bouton.</p>';
      html += '</div>';
    }

    html += '<div class="prop-section"><h3>Organisation</h3>';
    html += checkField("Masquer dans l’aperçu uniquement", "editorHidden", !!el.editorHidden);
    html += '<p class="sub-note">L’élément reste présent dans le code généré : ce réglage ne sert qu’à travailler dans l’éditeur.</p>';
    html += '<div class="field" style="margin-top:12px"><div class="btn-row">' +
      '<button class="btn btn-ghost btn-small" data-prop-action="front">↑ Premier plan</button>' +
      '<button class="btn btn-ghost btn-small" data-prop-action="back">↓ Arrière-plan</button>' +
      '</div></div>';
    html += '<div class="btn-row">' +
      '<button class="btn btn-ghost btn-small" data-prop-action="duplicate">⧉ Dupliquer</button>' +
      '<button class="btn btn-danger-ghost btn-small" data-prop-action="delete">Supprimer</button>' +
      '</div>';
    html += '</div>';

    panel.innerHTML = html;
  }

  function screenPropsHtml() {
    var s = currentScreen();
    if (!s) return "";
    var html = '<div class="prop-section"><h3>Écran courant</h3>';
    html += '<div class="field"><label>Nom de l’écran</label>' +
      '<input class="text-input" type="text" data-screen-field="name" value="' + esc(s.name) + '" spellcheck="false"></div>';
    html += '<p class="sub-note">' + s.elements.length + ' élément(s) sur cet écran. ' +
      (s.id === project.startScreenId ? "C’est l’écran affiché à l’arrivée du joueur." : "Le joueur arrive sur l’écran d’accueil (★).") + '</p>';
    html += '<div class="field" style="margin-top:12px"><div class="btn-row">';
    if (s.id !== project.startScreenId) {
      html += '<button class="btn btn-primary btn-small" data-prop-action="screen-home">★ Écran d’accueil</button>';
    }
    html += '<button class="btn btn-ghost btn-small" data-prop-action="screen-duplicate">⧉ Dupliquer l’écran</button>';
    html += '</div></div>';
    html += '<div class="btn-row"><button class="btn btn-danger-ghost btn-small" data-prop-action="screen-delete">Supprimer cet écran</button></div>';
    html += '</div>';

    html += '<div class="prop-section"><h3>Boutons de cet écran</h3>';
    var buttons = s.elements.filter(function (e) { return e.type === "button"; });
    if (!buttons.length) {
      html += '<p class="sub-note" style="margin-top:0">Aucun bouton sur cet écran. Ajoute un bouton depuis la colonne de gauche, puis choisis son action dans ses propriétés.</p>';
    } else {
      html += '<ul class="action-summary">';
      buttons.forEach(function (b) {
        html += '<li><span class="as-name">' + esc(b.label || b.name) + '</span><span class="as-arrow">→</span><span class="as-target">' + esc(actionSummary(b)) + '</span></li>';
      });
      html += '</ul>';
    }
    html += '</div>';
    return html;
  }

  function vecFieldHtml(label, field, vec) {
    var names = ["X", "Y", "Z"];
    var inner = "";
    for (var i = 0; i < 3; i++) {
      inner += '<input class="number-input" type="number" step="0.1" data-vec-field="' + field + '" data-vec-index="' + i + '" value="' + esc(vec[i]) + '" aria-label="' + esc(label + " " + names[i]) + '">';
    }
    return '<div class="field"><span class="field-label">' + esc(label) + '</span><div class="field-grid-3">' + inner + '</div></div>';
  }
  function projSlider(label, field, value, min, max, step) {
    return '<div class="field"><label>' + esc(label) + '</label><div class="slider-row">' +
      '<input type="range" data-proj-field="' + field + '" data-kind="float" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(value) + '">' +
      '<input type="number" data-proj-field="' + field + '" data-kind="float" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(value) + '">' +
      '</div></div>';
  }

  function projectPropsHtml() {
    var st = project.settings;
    var html = '<div class="prop-section"><h3>Projet</h3>';
    html += '<div class="field"><label>Nom du projet</label>' +
      '<input class="text-input" type="text" data-proj-field="name" value="' + esc(project.name) + '" spellcheck="false"></div>';
    html += '<div class="field"><label>Écran d’accueil (à la connexion)</label><select class="select-input" data-proj-field="startScreenId">';
    project.screens.forEach(function (s) {
      html += '<option value="' + esc(s.id) + '"' + (project.startScreenId === s.id ? " selected" : "") + '>' + esc(s.name) + '</option>';
    });
    html += '</select></div>';
    html += '<div class="field"><label>Style de rendu du code généré</label><select class="select-input" data-proj-field="renderStyle">';
    html += '<option value="boxes"' + (st.renderStyle === "textboxes" ? "" : " selected") + '>Boîtes 3D (meshes Box portés par carriers)</option>';
    html += '<option value="textboxes"' + (st.renderStyle === "textboxes" ? " selected" : "") + '>Boîtes texte (multilineTextBox, style Knight Fall)</option>';
    html += '</select></div>';
    html += '<p class="sub-note">Le style « Boîtes texte » dessine chaque panneau/bouton avec un <code>multilineTextBox</code> sur une ancre invisible : aucun mesh Box (1 ancre minuscule par boîte). La correction verticale des textes ci-dessous ne concerne que le style Boîtes 3D (nametags).</p>';
    html += '<p class="sub-note">Ces réglages correspondent aux valeurs Bloxd de ton menu d’origine : caméra fixe, joueur figé devant l’UI, puis téléporté au lancement.</p>';
    html += '</div>';

    html += '<div class="prop-section"><h3>Caméra & positions</h3>';
    html += vecFieldHtml("Caméra (position)", "camera", st.camera);
    html += vecFieldHtml("Caméra (point visé)", "lookAt", st.lookAt);
    html += vecFieldHtml("Joueur pendant le menu", "playerPos", st.playerPos);
    html += vecFieldHtml("Joueur au lancement", "spawnPos", st.spawnPos);
    html += '</div>';

    html += '<div class="prop-section"><h3>Plan de l’UI</h3>';
    html += '<div class="field-grid-2">' +
      '<div class="field"><label>Centre Y du plan</label><input class="number-input" style="width:100%" type="number" step="0.1" data-proj-field="planeY" data-kind="float" value="' + esc(st.planeY) + '"></div>' +
      '<div class="field"><label>Profondeur Z du plan</label><input class="number-input" style="width:100%" type="number" step="0.1" data-proj-field="planeZ" data-kind="float" value="' + esc(st.planeZ) + '"></div>' +
      '</div>';
    html += projSlider("Champ de vision (FOV)", "fov", st.fov, 40, 100, 1);
    html += '<div class="field"><label>Transition caméra (ms)</label><input class="number-input" style="width:100%" type="number" step="50" min="0" data-proj-field="blendMs" data-kind="float" value="' + esc(st.blendMs) + '"></div>';
    html += '<label class="check-row"><input type="checkbox" data-proj-field="hideHud" ' + (st.hideHud ? "checked" : "") + '> Masquer le HUD pendant le menu</label>';
    html += projSlider("Correction verticale des textes (unités, à 38 px)", "textLift", (st.textLift == null ? -0.55 : st.textLift), -1.2, 0.6, 0.01);
    html += '<p class="sub-note">Dans Bloxd, les textes (nametags) flottent environ <strong>0,5 unité au-dessus</strong> de la position de leur mesh : sans correction, ils apparaissent trop haut sur leur bouton. Ce réglage place les meshes plus bas dans le code généré (valeur négative par défaut) pour que le texte final soit centré, comme dans l’aperçu. Augmente la valeur si tes textes restent trop hauts en jeu, diminue-la s’ils sont trop bas ; l’ajustement fin par élément reste possible avec « Décalage vertical du texte ».</p>';
    html += '<p class="sub-note">Les éléments sont placés en coordonnées monde : <code>x = leur X</code>, <code>y = centre Y + leur Y</code>, autour de <code>Z ≈ plan</code>. L’aperçu est centré en (0, 0).</p>';
    html += '</div>';
    return html;
  }

  /* Entrées du panneau : délégation (le HTML est régénéré à chaque rendu) */
  function onPropInput(e) {
    var t = e.target;

    if (t.matches("[data-screen-field]")) {
      var scr = currentScreen();
      if (scr) { scr.name = t.value; renderScreenTabs(); saveSoon(); }
      return;
    }

    if (t.matches("[data-vec-field]")) {
      var f = t.dataset.vecField, idx = parseInt(t.dataset.vecIndex, 10);
      if (project.settings[f]) project.settings[f][idx] = num(t.value, 0);
      renderPreview();
      saveSoon();
      return;
    }

    if (t.matches("[data-proj-field]")) {
      var pf = t.dataset.projField;
      if (t.type === "checkbox") project.settings[pf] = t.checked;
      else if (pf === "name") {
        project.name = t.value;
        $("#projectName").value = t.value;
      } else if (pf === "startScreenId") {
        project.startScreenId = t.value;
        renderScreenTabs();
      } else if (pf === "renderStyle") {
        project.settings.renderStyle = (t.value === "textboxes" ? "textboxes" : "boxes");
      } else {
        project.settings[pf] = num(t.value, 0);
      }
      $$('#propPanel [data-proj-field="' + pf + '"]').forEach(function (inp) {
        if (inp !== t && inp.type !== "checkbox") inp.value = t.value;
      });
      renderPreview();
      saveSoon();
      return;
    }

    if (t.matches("[data-el-field]")) {
      var el = selectedElement();
      if (!el) return;
      var field = t.dataset.elField;
      if (t.type === "checkbox") el[field] = t.checked;
      else if (t.dataset.kind === "float") el[field] = num(t.value, 0);
      else el[field] = t.value;

      $$('#propPanel [data-el-field="' + field + '"]').forEach(function (inp) {
        if (inp === t || inp.type === "checkbox") return;
        if (inp.type === "color" && !validHex(t.value)) return;
        inp.value = t.value;
      });

      renderPreview();
      if (field === "name" || field === "label") renderLayers();
      if (field === "actionType" || field === "borderEnabled") renderProps();
      saveSoon();
    }
  }

  function onPropChange(e) {
    var t = e.target;
    if (!t.matches("[data-el-field],[data-proj-field],[data-vec-field],[data-screen-field]")) return;
    commit();
    renderLayers();
    renderScreenTabs();
    // Re-rendu complet pour les contrôles dont l'effet change la structure du formulaire.
    if (t.tagName === "SELECT" || t.type === "checkbox" || t.type === "range" || t.type === "color") {
      renderProps();
    }
  }

  /* ---------------- Actions (boutons dynamiques) ---------------- */

  function uniqueScreenName(base) {
    var names = {};
    project.screens.forEach(function (s) { names[s.name] = true; });
    if (!names[base]) return base;
    var i = 2;
    while (names[base + " " + i]) i++;
    return base + " " + i;
  }

  function addElement(type, atPos) {
    if (inlineEditing) finishInlineEdit(true);
    var scr = currentScreen();
    if (!scr) return;
    var n = scr.elements.length;
    var off = (n % 4) * 0.25;
    var overrides = { x: round3(off - 0.3), y: round3(0.2 - (n % 3) * 0.3) };
    if (type === "text") { overrides.y = 1.0; overrides.label = "Nouveau texte"; overrides.name = "Texte"; }
    if (type === "panel") { overrides.x = 0; overrides.y = 0; }
    if (type === "decor") { overrides.y = 0.95; }
    if (atPos) { overrides.x = round3(atPos.x); overrides.y = round3(atPos.y); }
    var el = presets.makeElement(type, overrides);
    scr.elements.push(el);
    commit();
    selectElement(el.id);
    toast((TYPE_LABELS[type] || "Élément") + " ajouté — glisse-le à sa place");
  }

  function addScreen() {
    var s = presets.makeScreen(uniqueScreenName("Nouvel écran"));
    s.elements = [
      presets.makeElement("text", { name: "Titre", x: 0, y: 1.1, label: "Nouvel écran", labelSize: 48 }),
      presets.makeElement("decor", { name: "Accent", x: 0, y: 0.72, w: 0.9, h: 0.04 }),
      presets.makeElement("button", {
        name: "Retour", x: 0, y: -0.6, w: 2.2, h: 0.7, label: "RETOUR", labelSize: 28,
        actionType: "goto", actionTarget: project.startScreenId, clickPad: 0.4
      })
    ];
    project.screens.push(s);
    commit();
    selectScreen(s.id);
    rightTab = "element";
    renderAll();
    toast("Écran « " + s.name + " » créé");
  }

  function duplicateScreen(id) {
    var src = screenById(id);
    if (!src) return;
    var copy = JSON.parse(JSON.stringify(src));
    var oldId = copy.id;
    copy.id = presets.uid("screen");
    copy.name = uniqueScreenName(src.name + " copie");
    var idMap = {};
    copy.elements.forEach(function (el) {
      var nid = presets.uid("el");
      idMap[el.id] = nid;
      el.id = nid;
      if (el.actionTarget === oldId) el.actionTarget = copy.id;
    });
    var at = project.screens.indexOf(src);
    project.screens.splice(at + 1, 0, copy);
    commit();
    selectScreen(copy.id);
    toast("Écran dupliqué : " + copy.name);
  }

  function deleteScreen(id) {
    if (project.screens.length <= 1) { toast("Impossible : il faut garder au moins un écran."); return; }
    var s = screenById(id);
    if (!s) return;
    if (!window.confirm("Supprimer l’écran « " + s.name + " » et tous ses éléments ?")) return;
    project.screens = project.screens.filter(function (x) { return x.id !== id; });
    if (project.startScreenId === id) project.startScreenId = project.screens[0].id;
    currentScreenId = project.screens[0].id;
    selectedId = null;
    commit();
    renderAll();
    toast("Écran supprimé");
  }

  function loadFreshProject(fresh, selectFirstButton) {
    project = presets.normalizeProject(fresh);
    currentScreenId = project.startScreenId;
    var scr = currentScreen();
    selectedId = null;
    if (scr) {
      var target = null;
      if (selectFirstButton) {
        for (var i = 0; i < scr.elements.length; i++) if (scr.elements[i].type === "button") { target = scr.elements[i]; break; }
      }
      if (!target && scr.elements.length) target = scr.elements[0];
      if (target) selectedId = target.id;
    }
    $("#projectName").value = project.name;
    resetHistory();
    saveNow();
    renderAll();
  }

  function appendTemplate(kind) {
    var screens = presets.createTemplateScreens(kind, project.startScreenId);
    if (!screens.length) return;
    if (kind === "knight") project.settings.renderStyle = "textboxes";
    screens.forEach(function (s) {
      s.name = uniqueScreenName(s.name);
      project.screens.push(s);
    });
    commit();
    selectScreen(screens[0].id);
    toast(kind === "knight" ? "Menu Knight Fall ajouté (style boîtes texte activé)" : "Écran ajouté au projet");
  }

  /* ---------------- Modale de code ---------------- */

  function renderCode() {
    currentCode = codegen.generateBloxdCode(project);
    $("#codeOut").textContent = currentCode;
    var lines = currentCode.split("\n").length;
    $("#codeMeta").textContent =
      project.screens.length + " écran(s) • " +
      project.screens.reduce(function (a, s) { return a + s.elements.length; }, 0) + " élément(s) • " +
      lines + " lignes";
    var warnings = codegen.validateProject(project);
    var box = $("#codeWarnings");
    if (warnings.length) {
      box.hidden = false;
      box.innerHTML = "<strong>Points à vérifier avant de jouer :</strong><ul></ul>";
      var ul = box.querySelector("ul");
      warnings.forEach(function (w) {
        var li = document.createElement("li");
        li.textContent = w;
        ul.appendChild(li);
      });
    } else {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  function openCode() {
    renderCode();
    $("#codeModal").hidden = false;
  }
  function closeCode() { $("#codeModal").hidden = true; }
  function isCodeOpen() { return !$("#codeModal").hidden; }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  function fileBaseName() {
    return presets.slugify(project.name || "menu-bloxd", "menu-bloxd");
  }

  function copyCode() {
    function done() { toast("Code copié — colle-le dans ton bloc Bloxd !"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(currentCode).then(done, function () { fallbackCopy(done); });
    } else {
      fallbackCopy(done);
    }
  }
  function fallbackCopy(done) {
    var ta = document.createElement("textarea");
    ta.value = currentCode;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("Copie impossible : sélectionne le code et copie-le manuellement."); }
    ta.remove();
  }

  /* ---------------- Rendu global ---------------- */

  function renderAll() {
    ensureState();
    renderScreenTabs();
    renderLayers();
    renderPreview();
    renderProps();
    updateUndoButtons();
    if (isCodeOpen()) renderCode();
  }

  /* ---------------- Événements ---------------- */

  function bindEvents() {
    // Nom du projet dans l'entête
    $("#projectName").addEventListener("input", function (e) {
      project.name = e.target.value;
      var propName = $("#propPanel [data-proj-field='name']");
      if (propName && document.activeElement !== propName) propName.value = project.name;
      saveSoon();
    });
    $("#projectName").addEventListener("change", function () { commit(); });

    $("#undoBtn").addEventListener("click", undo);
    $("#redoBtn").addEventListener("click", redo);

    // Import / export JSON
    $("#importFile").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = presets.normalizeProject(JSON.parse(String(reader.result)));
          if (!parsed) throw new Error("format");
          loadFreshProject(parsed, true);
          toast("Projet importé : " + project.name);
        } catch (err) {
          toast("Fichier invalide : ce n’est pas un projet Bloxd UI Editor.");
        }
      };
      reader.readAsText(file);
    });
    $("#exportJsonBtn").addEventListener("click", function () {
      download(fileBaseName() + ".json", JSON.stringify(project, null, 2), "application/json");
      toast("Projet téléchargé en JSON (pense à le garder !)");
    });

    // Code
    $("#openCodeBtn").addEventListener("click", openCode);
    $("#closeCodeBtn").addEventListener("click", closeCode);
    $("#copyCodeBtn").addEventListener("click", copyCode);
    $("#downloadCodeBtn").addEventListener("click", function () {
      download(fileBaseName() + ".js", currentCode, "text/javascript");
      toast("Fichier .js téléchargé");
    });
    $("#codeModal").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) closeCode();
    });

    // Barre des écrans
    $("#addScreenBtn").addEventListener("click", addScreen);
    $("#screenTabs").addEventListener("click", function (e) {
      var tab = e.target.closest("[data-screen-id]");
      if (tab) selectScreen(tab.dataset.screenId);
    });
    $("#viewport").addEventListener("scroll", hideContextMenu);
    $("#snapToggle").addEventListener("change", function (e) { snapEnabled = e.target.checked; renderPreview(); });
    $("#ghostToggle").addEventListener("change", function (e) { ghostEnabled = e.target.checked; renderPreview(); });

    function setZoom(v) {
      zoom = Math.max(0.55, Math.min(2.2, v));
      $("#zoomRange").value = String(Math.round(zoom * 100));
      renderPreview();
    }
    $("#zoomRange").addEventListener("input", function (e) { setZoom(num(e.target.value, 100) / 100); });
    $("#zoomInBtn").addEventListener("click", function () { setZoom(zoom + 0.15); });
    $("#zoomOutBtn").addEventListener("click", function () { setZoom(zoom - 0.15); });
    $("#zoomFitBtn").addEventListener("click", function () { setZoom(1); });

    // Onglets de droite
    $$(".right-tab").forEach(function (t) {
      t.addEventListener("click", function () { rightTab = t.dataset.rightTab; renderProps(); });
    });

    // Canevas
    $("#canvasFrame").addEventListener("pointerdown", onCanvasPointerDown);
    $("#canvasFrame").addEventListener("dblclick", function (e) {
      if (playerMode) return;
      var node = e.target.closest ? e.target.closest(".el") : null;
      if (node && !node.classList.contains("is-ghost")) { startInlineEdit(node.dataset.id); return; }
      if (lastClickEl.id && Date.now() - lastClickEl.time < DOUBLE_CLICK_MS) {
        var fbEl = findElement(lastClickEl.id);
        if (fbEl && fbEl.type !== "decor") startInlineEdit(fbEl.id);
      }
    });
    $("#canvasFrame").addEventListener("click", onCanvasClick);
    $("#canvasFrame").addEventListener("pointermove", onCanvasPointerMovePlayer);
    $("#canvasFrame").addEventListener("contextmenu", onCanvasContextMenu);
    document.addEventListener("pointerdown", function (e) {
      if (!e.target.closest || !e.target.closest("#contextMenu")) hideContextMenu();
    }, true);
    window.addEventListener("blur", hideContextMenu);

    // Mode aperçu joueur
    $("#playerModeBtn").addEventListener("click", function () { setPlayerMode(!playerMode); });
    $("#playerAutoBtn").addEventListener("click", function () { setPlayerAuto(!playerAuto); });
    $("#playerExitBtn").addEventListener("click", function () { setPlayerMode(false); });
    $("#playerRestartBtn").addEventListener("click", function () { resetPlayerSimulation(true); });
    $("#playerBackBtn").addEventListener("click", function () {
      playerStarted = false;
      playerScreenId = project.startScreenId;
      playerLog("Retour au menu depuis la partie (simulation).", "action");
      renderPreview();
    });
    $("#playerClearLogBtn").addEventListener("click", function () {
      playerLogEntries = [];
      renderPlayerLog();
    });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    // Liste des calques (délégation)
    $("#layersList").addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-layer-action]") : null;
      if (btn) {
        e.stopPropagation();
        var id = btn.dataset.id;
        var el = findElement(id);
        if (!el) return;
        var act = btn.dataset.layerAction;
        if (act === "del") { selectElement(id); deleteElement(id); }
        else if (act === "dup") duplicateElement(id);
        else if (act === "eye") { el.editorHidden = !el.editorHidden; commit(); renderPreview(); renderLayers(); }
        else if (act === "front") { selectElement(id); moveInOrder(el, 1); }
        else if (act === "back") { selectElement(id); moveInOrder(el, -1); }
        return;
      }
      var item = e.target.closest ? e.target.closest(".layer-item") : null;
      if (item) {
        var nowLayer = Date.now();
        var layerId = item.dataset.id;
        var isDoubleLayer = lastLayerClick.id === layerId && (nowLayer - lastLayerClick.time) < DOUBLE_CLICK_MS;
        lastLayerClick = { id: layerId, time: nowLayer };
        if (isDoubleLayer) startInlineEdit(layerId);
        else selectElement(layerId);
      }
    });

    $("#layersList").addEventListener("dblclick", function (e) {
      var item = e.target.closest ? e.target.closest(".layer-item") : null;
      if (item) startInlineEdit(item.dataset.id);
    });
    $("#layersList").addEventListener("contextmenu", onLayersContextMenu);

    // Panneau de propriétés (délégation)
    var propPanel = $("#propPanel");
    propPanel.addEventListener("input", onPropInput);
    propPanel.addEventListener("change", onPropChange);

    // Boutons ajoutés dynamiquement (ajout d'élément, templates, actions du panneau)
    document.addEventListener("click", function (e) {
      var add = e.target.closest ? e.target.closest("[data-add]") : null;
      if (add) { addElement(add.dataset.add); return; }

      var tpl = e.target.closest ? e.target.closest("[data-template]") : null;
      if (tpl) { appendTemplate(tpl.dataset.template); return; }

      var pa = e.target.closest ? e.target.closest("[data-prop-action]") : null;
      if (!pa) return;
      var el = selectedElement();
      switch (pa.dataset.propAction) {
        case "duplicate": if (el) duplicateElement(el.id); break;
        case "delete": if (el) deleteElement(el.id); break;
        case "front": if (el) moveInOrder(el, 1); break;
        case "back": if (el) moveInOrder(el, -1); break;
        case "screen-home":
          project.startScreenId = currentScreenId;
          commit(); renderAll(); renderProps();
          toast("Écran d’accueil mis à jour");
          break;
        case "screen-duplicate": duplicateScreen(currentScreenId); break;
        case "screen-delete": deleteScreen(currentScreenId); break;
      }
    });

    $("#loadExampleBtn").addEventListener("click", function () {
      if (window.confirm("Recréer le menu exemple ? Ton projet actuel sera remplacé (exporte-le en JSON avant si besoin).")) {
        loadFreshProject(presets.createDefaultProject(), true);
        toast("Menu exemple chargé — PLAY démarre la partie, CREDITS ouvre l’écran de crédits");
      }
    });
    $("#newProjectBtn").addEventListener("click", function () {
      if (window.confirm("Créer un nouveau projet vide ? Ton projet actuel sera remplacé.")) {
        loadFreshProject(presets.createEmptyProject(), false);
        toast("Nouveau projet prêt");
      }
    });

    // Clavier
    window.addEventListener("keydown", function (e) {
      var key = e.key;
      var mod = e.ctrlKey || e.metaKey;

      if (isCodeOpen() && key === "Escape") { closeCode(); return; }

      if (key === "Escape" && !$("#contextMenu").hidden) { e.preventDefault(); hideContextMenu(); return; }

      if (mod && (key === "s" || key === "S")) {
        e.preventDefault();
        if (isCodeOpen()) {
          download(fileBaseName() + ".js", currentCode, "text/javascript");
          toast("Code téléchargé ✓ (Ctrl+S)");
        } else {
          commit();
          saveNow();
          toast("Projet enregistré ✓ (Ctrl+S)");
        }
        return;
      }

      if (playerMode) {
        if (mod && (key === "d" || key === "D")) { e.preventDefault(); toast("Quitte l’aperçu joueur pour dupliquer (Ctrl+D)"); return; }
        if (key === "Escape") { e.preventDefault(); setPlayerMode(false); }
        else if ((key === "r" || key === "R") && !mod) {
          var tag0 = document.activeElement && document.activeElement.tagName;
          if (tag0 !== "INPUT" && tag0 !== "TEXTAREA" && tag0 !== "SELECT") resetPlayerSimulation(true);
        }
        return;
      }

      if (mod && (key === "z" || key === "Z")) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if (mod && (key === "y" || key === "Y")) { e.preventDefault(); redo(); return; }

      if (mod && (key === "d" || key === "D")) {
        e.preventDefault();
        if (inlineEditing) finishInlineEdit(true);
        var dupEl = selectedElement();
        if (dupEl) duplicateElement(dupEl.id);
        else toast("Sélectionne un élément pour le dupliquer (Ctrl+D)");
        return;
      }

      var active = document.activeElement;
      var typing = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" ||
        active.tagName === "SELECT" || active.isContentEditable);
      if (typing) return;

      var el = selectedElement();
      if (!el) {
        if (key === "Escape") selectElement(null);
        return;
      }
      if (key === "Delete" || key === "Backspace") {
        e.preventDefault();
        deleteElement(el.id);
        return;
      }
      var step = e.shiftKey ? 0.25 : 0.05;
      var handled = true;
      if (key === "ArrowLeft") el.x = round3(el.x - step);
      else if (key === "ArrowRight") el.x = round3(el.x + step);
      else if (key === "ArrowUp") el.y = round3(el.y + step);
      else if (key === "ArrowDown") el.y = round3(el.y - step);
      else if (key === "Escape") { selectElement(null); handled = false; }
      else handled = false;

      if (handled) {
        e.preventDefault();
        renderPreview();
        syncPropValues();
        scheduleCommit();
      }
    });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      hideContextMenu();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderPreview, 120);
    });
  }

  /* ---------------- Démarrage ---------------- */

  function init() {
    $("#projectName").value = project.name;
    ensureState();
    var scr = currentScreen();
    if (scr) {
      var first = null;
      for (var i = 0; i < scr.elements.length; i++) {
        if (scr.elements[i].type === "button") { first = scr.elements[i]; break; }
      }
      if (!first && scr.elements.length) first = scr.elements[0];
      if (first) selectedId = first.id;
    }
    bindEvents();
    resetHistory();
    renderAll();
    saveNow();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

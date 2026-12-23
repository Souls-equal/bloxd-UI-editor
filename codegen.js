/*
 * Bloxd UI Editor — codegen.js
 * Génère le code JS Bloxd à partir du modèle du projet.
 * Le code produit reprend les API utilisées dans l'exemple de l'utilisateur
 * (getPlayerFacingInfo, setOtherEntitySetting, gameCamera fixe…), généralisées
 * à un nombre illimité d'écrans et de boutons.
 */
(function (global) {
  "use strict";

  var presets = (typeof global !== "undefined" && global.BloxdPresets) || null;
  if (!presets && typeof require !== "undefined") {
    try { presets = require("./presets.js"); } catch (e) { presets = null; }
  }
  function slugify(text, fallback) {
    if (presets && presets.slugify) return presets.slugify(text, fallback);
    var s = String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return s || fallback || "element";
  }

  function hexToRgb(hex) {
    var h = String(hex || "#000000").replace("#", "");
    if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join("");
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = "000000";
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function emissiveOf(hex, factor) {
    var f = Math.max(0, Math.min(1, parseFloat(factor) || 0));
    return hexToRgb(hex).map(function (v) { return Math.round(v * f); });
  }

  function arr3(v, fallback) {
    if (!Array.isArray(v)) return fallback.slice();
    var out = [];
    for (var i = 0; i < 3; i++) {
      var n = parseFloat(v[i]);
      out.push(isFinite(n) ? Math.round(n * 100) / 100 : fallback[i]);
    }
    return out;
  }

  function fmt(n) {
    var v = Math.round((parseFloat(n) || 0) * 1000) / 1000;
    return String(v);
  }

  function fmtArr(a) { return "[" + a.map(fmt).join(",") + "]"; }

  function jsStr(s) {
    return JSON.stringify(String(s == null ? "" : s));
  }

  function uniqueKey(base, used) {
    var key = base, i = 2;
    while (used[key]) { key = base + "_" + i; i++; }
    used[key] = true;
    return key;
  }

  function indentSnippet(code, prefix) {
    return String(code || "").split("\n").map(function (line) {
      return line.trim() ? prefix + line.replace(/\s+$/, "") : "";
    }).join("\n");
  }

  var VIEW_W = 11, VIEW_H = 6.2;

    /* Zone réellement visible par la caméra Bloxd au plan de l'UI (FOV vertical),
       pour un écran au ratio du cadre 11 x 6.2. */
    function visibleArea(project) {
      var settings = (project && project.settings) || {};
      var cam = arr3(settings.camera, [0, 9, 0]);
      var look = arr3(settings.lookAt, [0, 9, 8]);
      var vx = look[0] - cam[0], vy = look[1] - cam[1], vz = look[2] - cam[2];
      var len = Math.sqrt(vx * vx + vy * vy + vz * vz);
      var fov = parseFloat(settings.fov);
      if (!isFinite(fov)) fov = 65;
      fov = Math.max(20, Math.min(120, fov));
      if (!len) return { width: VIEW_W, height: VIEW_H, centerX: cam[0], centerY: cam[1], depth: 8, fov: fov };
      var fx = vx / len, fy = vy / len, fz = vz / len;
      var planeZ = parseFloat(settings.planeZ != null ? settings.planeZ : 8);
      if (!isFinite(planeZ)) planeZ = 8;
      var t = Math.abs(fz) > 1e-6 ? (planeZ - cam[2]) / fz : len;
      if (!(t > 0)) t = Math.abs(planeZ - cam[2]) || len || 8;
      var height = 2 * t * Math.tan(fov / 2 * Math.PI / 180);
      var width = height * (VIEW_W / VIEW_H);
      return {
        width: width, height: height,
        centerX: cam[0] + fx * t, centerY: cam[1] + fy * t,
        depth: t, fov: fov
      };
    }

    function validateProject(project) {
    var warnings = [];
    if (!project || !Array.isArray(project.screens) || !project.screens.length) {
      warnings.push("Le projet ne contient aucun écran.");
      return warnings;
    }
    var screenIds = {};
    project.screens.forEach(function (s) { screenIds[s.id] = true; });
    var vis = visibleArea(project);
      var planeYVal = parseFloat((project.settings || {}).planeY != null ? (project.settings || {}).planeY : 9) || 0;
    project.screens.forEach(function (s) {
      if (!s.elements || !s.elements.length) {
        warnings.push("L'écran « " + s.name + " » est vide.");
      }
      (s.elements || []).forEach(function (el) {
        if (el.type === "button") {
          if (el.actionType === "goto" && !screenIds[el.actionTarget]) {
            warnings.push("Le bouton « " + (el.name || el.label || "?") + " » (" + s.name + ") pointe vers un écran supprimé.");
          }
          if (el.actionType === "custom" && !String(el.customCode || "").trim()) {
            warnings.push("Le bouton « " + (el.name || "?") + " » a une action personnalisée vide.");
          }
        }
        if (el.type === "text" && !String(el.label || "").trim()) {
          warnings.push("Un texte de l'écran « " + s.name + " » est vide.");
        }
        var outside = Math.abs(el.x - vis.centerX) + el.w / 2 > vis.width / 2 + 0.01 ||
                          Math.abs((planeYVal + el.y) - vis.centerY) + el.h / 2 > vis.height / 2 + 0.01;
        if (outside) {
          warnings.push("« " + (el.name || el.type) + " » dépasse la zone visible de la caméra Bloxd (FOV " + vis.fov + " ≈ " + (Math.round(vis.width * 10) / 10) + " × " + (Math.round(vis.height * 10) / 10) + " unités au plan de l’UI, écran " + s.name + ").");
        }
      });
    });
    var seen = {};
    project.screens.forEach(function (s) {
      if (seen[s.name]) warnings.push("Deux écrans portent le même nom « " + s.name + " ».");
      seen[s.name] = true;
    });
    return warnings;
  }

  function generateBloxdCode(project) {
    var settings = project.settings || {};
    var planeY = parseFloat(settings.planeY != null ? settings.planeY : 9) || 0;
    var planeZ = parseFloat(settings.planeZ != null ? settings.planeZ : 8);
    if (!isFinite(planeZ)) planeZ = 8;
    var camera = arr3(settings.camera, [0, 9, 0]);
    var lookAt = arr3(settings.lookAt, [0, 9, 8]);
    var playerPos = arr3(settings.playerPos, [0, 7.4, 0]);
    var spawnPos = arr3(settings.spawnPos, [0, 5, 0]);
    var fov = Math.round(parseFloat(settings.fov) || 65);
    var blendMs = Math.round(parseFloat(settings.blendMs == null ? 700 : settings.blendMs) || 0);
    var hideHud = settings.hideHud !== false;
    // Les nametags Bloxd flottent environ 0,5 unité au-dessus de la position de
    // leur mesh (mesuré en jeu : sans correction, la ligne de base du texte se
    // retrouve ~0,5 unité au-dessus du centre visé). On place donc les meshes
    // en dessous de la position voulue (textLift négatif par défaut) pour que
    // le texte apparaisse centré verticalement, comme dans l'aperçu. L'essentiel
    // du décalage est fixe ; seule une petite partie suit la hauteur du glyphe,
    // d'où le facteur 0,8 + 0,2 * taille/38.
    var textLift = parseFloat(settings.textLift);
    if (!isFinite(textLift)) textLift = -0.55;
    textLift = Math.max(-1.2, Math.min(0.6, textLift));
    function liftFor(sizePx) {
      var ratio = (parseFloat(sizePx) || 38) / 38;
      return textLift * (0.8 + 0.2 * ratio);
    }

    var screens = project.screens || [];
    var screenById = {};
    screens.forEach(function (s) { screenById[s.id] = s; });
    var startId = screenById[project.startScreenId] ? project.startScreenId : (screens[0] && screens[0].id);

    // Clés stables et lisibles dans le code généré.
    var usedScreenKeys = {};
    var screenKeyById = {};
    screens.forEach(function (s) {
      screenKeyById[s.id] = uniqueKey(slugify(s.name, "ecran"), usedScreenKeys);
    });

    var usedElKeys = {};
    var elKeyById = {};
    screens.forEach(function (s) {
      (s.elements || []).forEach(function (el) {
        var base = slugify(el.name || el.label || el.type, "element");
        elKeyById[el.id] = uniqueKey(base, usedElKeys);
      });
    });

    function worldPos(el, extraY) {
      return [fmt(el.x), fmt(planeY + el.y + (extraY || 0))];
    }

    // ---- Nettoyage : rectangle englobant tous les éléments + marge ----
    var minX = -4, maxX = 4, minY = planeY - 2.5, maxY = planeY + 2.5;
    var hasAny = false;
    screens.forEach(function (s) {
      (s.elements || []).forEach(function (el) {
        hasAny = true;
        minX = Math.min(minX, el.x - el.w / 2 - 0.6);
        maxX = Math.max(maxX, el.x + el.w / 2 + 0.6);
        minY = Math.min(minY, planeY + el.y - el.h / 2 - 0.6);
        maxY = Math.max(maxY, planeY + el.y + el.h / 2 + 0.6);
      });
    });
    if (!hasAny) { minX = -4; maxX = 4; minY = planeY - 2.5; maxY = planeY + 2.5; }

    // ---- Structures runtime : actions, boutons par écran, zones de clic ----
    var buttonActions = {};
    var screenButtons = {};
    var bounds = {};
    var customButtons = []; // {key, name, code}
    screens.forEach(function (s) {
      var sKey = screenKeyById[s.id];
      screenButtons[sKey] = [];
      (s.elements || []).forEach(function (el, idx) {
        if (el.type !== "button") return;
        var key = elKeyById[el.id];
        screenButtons[sKey].push(key);
        var zFill = planeZ + 0.55 - idx * 0.18;
        var pad = Math.max(0, parseFloat(el.clickPad) || 0);
        bounds[key] = {
          z: Math.round(zFill * 1000) / 1000,
          minX: Math.round((el.x - el.w / 2 - pad) * 1000) / 1000,
          maxX: Math.round((el.x + el.w / 2 + pad) * 1000) / 1000,
          minY: Math.round((planeY + el.y - el.h / 2 - pad) * 1000) / 1000,
          maxY: Math.round((planeY + el.y + el.h / 2 + pad) * 1000) / 1000
        };
        if (el.actionType === "goto") {
          var targetKey = screenKeyById[el.actionTarget] || screenKeyById[startId] || sKey;
          buttonActions[key] = { type: "goto", target: targetKey };
        } else if (el.actionType === "start") {
          buttonActions[key] = { type: "start" };
        } else if (el.actionType === "custom") {
          buttonActions[key] = { type: "custom" };
          customButtons.push({ key: key, name: el.name || key, code: el.customCode || "" });
        } else {
          buttonActions[key] = { type: "none" };
        }
      });
    });

    function objLiteral(obj) {
      var parts = [];
      Object.keys(obj || {}).forEach(function (k) {
        parts.push("    " + jsStr(k) + ": " + JSON.stringify(obj[k]));
      });
      return parts.length ? "{\n" + parts.join(",\n") + "\n  }" : "{}";
    }

    var out = [];
    out.push("// ============================================================");
    out.push("//  UI Bloxd générée par Bloxd UI Editor");
    out.push("//  Projet : " + String(project.name || "Mon Menu Bloxd").replace(/\n/g, " "));
    out.push("//  Ecrans : " + screens.map(function (s) { return s.name; }).join(", "));
    out.push("//  Colle ce code dans un bloc de script Bloxd (//s).");
    out.push("//  Les boutons reconnaissent: aller a un ecran, demarrer,");
    out.push("//  ou du code personnalise (cherche \"Code personnalise\").");
    out.push("//  Textes : meshes decales de " + fmt(textLift) + " unites a 38px");
    out.push("//  (les nametags Bloxd flottent au-dessus de leur mesh, voir menu.textLift).");
      out.push("//  Meshes Box : dans Bloxd, la position correspond au bas du mesh,");
      out.push("//  les Y des boites sont donc decales de -hauteur/2 (centrage editeur).");
    out.push("// ============================================================");
    out.push("");
    out.push("let menu = {");
    out.push("  camera: " + fmtArr(camera) + ",");
    out.push("  lookAt: " + fmtArr(lookAt) + ",");
    out.push("  playerPos: " + fmtArr(playerPos) + ",");
    out.push("  spawnPos: " + fmtArr(spawnPos) + ",");
    out.push("  fov: " + fov + ",");
    out.push("  blendMs: " + blendMs + ",");
    out.push("  hideHud: " + (hideHud ? "true" : "false") + ",");
    out.push("  textLift: " + fmt(textLift) + ", // correction verticale des textes (deja appliquee aux positions ci-dessous)");
    out.push("  refs: {},");
    out.push("  buttons: {},");
    out.push("  buttonActions: " + objLiteral(buttonActions) + ",");
    out.push("  screenButtons: " + objLiteral(screenButtons) + ",");
    out.push("  bounds: " + objLiteral(bounds) + ",");
    out.push("  screenMeshes: {},");
    out.push("  labels: [],");
    out.push("  allMeshes: [],");
    out.push("  active: {},");
    out.push("  screen: {},");
    out.push("  lastClick: {}");
    out.push("};");
    out.push("");
    out.push("let makeMesh = (opts, pos) => {");
    out.push("  let id = api.attemptCreateMeshEntity(\"Box\", opts)");
    out.push("  if (id !== null) {");
    out.push("    api.setPosition(id, pos)");
    out.push("    menu.allMeshes.push(id)");
    out.push("  }");
    out.push("  return id");
    out.push("};");
    out.push("");
    out.push("let setLabel = (id, str, size, color) => {");
    out.push("  if (id === null) return");
    out.push("  api.setTargetedPlayerSettingForEveryone(id, \"nameTagInfo\", {");
    out.push("    content: [{ str: str, style: { fontSize: size, fontWeight: \"bold\", color: color } }],");
    out.push("    backgroundColor: \"#00000000\",");
    out.push("    minLighting: 1");
    out.push("  }, true)");
    out.push("};");
    out.push("");
    out.push("let addToScreen = (screen, id) => {");
    out.push("  if (id !== null) menu.screenMeshes[screen].push(id)");
    out.push("};");
    out.push("");
    out.push("let addLabel = (id, str, size, color) => {");
    out.push("  if (id === null) return");
    out.push("  setLabel(id, str, size, color)");
    out.push("  menu.labels.push([id, str, size, color])");
    out.push("};");
    out.push("");
    out.push("let makeButtonMesh = (meshId, key) => {");
    out.push("  if (meshId !== null) menu.buttons[meshId] = key");
    out.push("};");
    out.push("");
    out.push("let setVisible = (p, ids, visible) => {");
    out.push("  for (let i = 0; i < ids.length; i++) {");
    out.push("    if (ids[i] !== null) api.setOtherEntitySetting(p, ids[i], \"canSee\", visible)");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let applyButtonSettings = (p) => {");
    out.push("  for (let i = 0; i < menu.allMeshes.length; i++) {");
    out.push("    let id = menu.allMeshes[i]");
    out.push("    let clickable = !!menu.buttons[id]");
    out.push("    api.setOtherEntitySetting(p, id, \"canAttack\", clickable)");
    out.push("    api.setOtherEntitySetting(p, id, \"interactable\", clickable)");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let applyLabels = (p) => {");
    out.push("  for (let i = 0; i < menu.labels.length; i++) {");
    out.push("    let l = menu.labels[i]");
    out.push("    api.setOtherEntitySetting(p, l[0], \"nameTagInfo\", {");
    out.push("      content: [{ str: l[1], style: { fontSize: l[2], fontWeight: \"bold\", color: l[3] } }],");
    out.push("      backgroundColor: \"#00000000\",");
    out.push("      minLighting: 1");
    out.push("    })");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let syncPlayerVisibility = () => {");
    out.push("  let ids = api.getPlayerIds()");
    out.push("  for (let i = 0; i < ids.length; i++) {");
    out.push("    let viewer = ids[i]");
    out.push("    for (let j = 0; j < ids.length; j++) {");
    out.push("      let target = ids[j]");
    out.push("      api.setOtherEntitySetting(viewer, target, \"canSee\", !menu.active[target])");
    out.push("    }");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let cleanMenu = () => {");
    out.push("  let ids = api.getEntitiesInRect([" + fmt(minX) + "," + fmt(minY) + "," + fmt(planeZ - 1.2) + "],[" + fmt(maxX) + "," + fmt(maxY) + "," + fmt(planeZ + 1.2) + "])");
    out.push("  for (let i = 0; i < ids.length; i++) api.deleteMeshEntity(ids[i])");
    out.push("};");
    out.push("");
    out.push("let createMenu = () => {");

    screens.forEach(function (s) {
      var sKey = screenKeyById[s.id];
      out.push("");
      out.push("  // ----- Ecran : " + String(s.name).replace(/\n/g, " ") + " (" + sKey + ") -----");
      out.push("  menu.screenMeshes[" + jsStr(sKey) + "] = []");
      (s.elements || []).forEach(function (el, idx) {
        var key = elKeyById[el.id];
        var zBase = planeZ + 0.55 - idx * 0.18;
        var zBorder = Math.round((zBase + 0.1) * 1000) / 1000;
        var zFill = Math.round(zBase * 1000) / 1000;
        var zText = Math.round((zBase - 0.16) * 1000) / 1000;
        var wp = worldPos(el, 0);
        var typeLabel = { panel: "Panneau", button: "Bouton", text: "Texte", decor: "Decoration" }[el.type] || el.type;
        out.push("");
        out.push("  // " + typeLabel + " : " + String(el.name || key).replace(/\n/g, " "));

        if (el.type === "text") {
          var tp = worldPos(el, (el.labelOffsetY || 0) + liftFor(el.labelSize));
          out.push("  menu.refs[" + jsStr(key) + "] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [" + tp[0] + "," + tp[1] + "," + fmt(zText) + "])");
          out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key) + "])");
          out.push("  addLabel(menu.refs[" + jsStr(key) + "], " + jsStr(el.label || "") + ", " + jsStr(Math.round(parseFloat(el.labelSize) || 38) + "px") + ", " + jsStr(el.labelColor || "#f4f8ff") + ")");
          return;
        }

        var borderSize = el.borderEnabled ? Math.max(0, parseFloat(el.borderSize) || 0) : 0;
        var fillW = Math.max(0.02, el.w - borderSize * 2);
        var fillH = Math.max(0.02, el.h - borderSize * 2);
        var depth = Math.max(0.01, parseFloat(el.depth) || 0.1);

        if (borderSize > 0) {
          out.push("  menu.refs[" + jsStr(key + "_border") + "] = makeMesh({");
          out.push("    width: " + fmt(el.w) + ", height: " + fmt(el.h) + ", depth: " + fmt(depth + 0.04) + ",");
          out.push("    diffuseColor: " + fmtArr(hexToRgb(el.borderColor)) + ",");
          out.push("    emissiveColor: " + fmtArr(emissiveOf(el.borderColor, (parseFloat(el.emissive) || 0) * 0.5)));
          out.push("  }, [" + wp[0] + "," + fmt(planeY + el.y - el.h / 2) + "," + fmt(zBorder) + "])");
          out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key + "_border") + "])");
          if (el.type === "button") out.push("  makeButtonMesh(menu.refs[" + jsStr(key + "_border") + "], " + jsStr(key) + ")");
        }

        out.push("  menu.refs[" + jsStr(key) + "] = makeMesh({");
        out.push("    width: " + fmt(fillW) + ", height: " + fmt(fillH) + ", depth: " + fmt(depth) + ",");
        out.push("    diffuseColor: " + fmtArr(hexToRgb(el.fill)) + ",");
        out.push("    emissiveColor: " + fmtArr(emissiveOf(el.fill, el.emissive)));
        out.push("  }, [" + wp[0] + "," + fmt(planeY + el.y - fillH / 2) + "," + fmt(zFill) + "])");
        out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key) + "])");
        if (el.type === "button") out.push("  makeButtonMesh(menu.refs[" + jsStr(key) + "], " + jsStr(key) + ")");

        if ((el.type === "button" || el.type === "panel") && String(el.label || "").trim()) {
          var lp = worldPos(el, (el.labelOffsetY || 0) + liftFor(el.labelSize));
          out.push("  menu.refs[" + jsStr(key + "_text") + "] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [" + lp[0] + "," + lp[1] + "," + fmt(zText) + "])");
          out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key + "_text") + "])");
          out.push("  addLabel(menu.refs[" + jsStr(key + "_text") + "], " + jsStr(el.label) + ", " + jsStr(Math.round(parseFloat(el.labelSize) || 38) + "px") + ", " + jsStr(el.labelColor || "#f4f8ff") + ")");
        }
      });
    });

    out.push("};");
    out.push("");
    out.push("let raycastMenu = (p, hitX, hitY, hitZ) => {");
    out.push("  let info = api.getPlayerFacingInfo(p)");
    out.push("  let keys = menu.screenButtons[menu.screen[p]] || []");
    out.push("  let origin = info && info.camPos ? info.camPos : null");
    out.push("  // Point clique precis fourni par Bloxd (x, y, z de l'evenement) :");
    out.push("  // fiable meme si la direction de visee ne suit pas le curseur.");
    out.push("  if (typeof hitX === \"number\" && typeof hitY === \"number\" && typeof hitZ === \"number\") {");
    out.push("    let hitResult = null");
    out.push("    let hitClosest = Infinity");
    out.push("    for (let i = 0; i < keys.length; i++) {");
    out.push("      let b = menu.bounds[keys[i]]");
    out.push("      if (!b) continue");
    out.push("      let px = hitX");
    out.push("      let py = hitY");
    out.push("      if (Math.abs(hitZ - b.z) >= 1.2) {");
    out.push("        if (!origin || Math.abs(hitZ - origin[2]) < 0.000001) continue");
    out.push("        let t = (b.z - origin[2]) / (hitZ - origin[2])");
    out.push("        if (t <= 0) continue");
    out.push("        px = origin[0] + (hitX - origin[0]) * t");
    out.push("        py = origin[1] + (hitY - origin[1]) * t");
    out.push("      }");
    out.push("      if (px < b.minX || px > b.maxX || py < b.minY || py > b.maxY) continue");
    out.push("      let dist = Math.abs(b.z - hitZ)");
    out.push("      if (dist < hitClosest) { hitClosest = dist; hitResult = keys[i] }");
    out.push("    }");
    out.push("    if (hitResult) return hitResult");
    out.push("  }");
    out.push("  if (!info || !info.camPos || !info.dir) return null");
    out.push("  let dir = info.dir");
    out.push("  if (Math.abs(dir[2]) < 0.000001) return null");
    out.push("  let closest = Infinity");
    out.push("  let result = null");
    out.push("  for (let i = 0; i < keys.length; i++) {");
    out.push("    let b = menu.bounds[keys[i]]");
    out.push("    if (!b) continue");
    out.push("    let t = (b.z - origin[2]) / dir[2]");
    out.push("    if (t <= 0) continue");
    out.push("    let x = origin[0] + dir[0] * t");
    out.push("    let y = origin[1] + dir[1] * t");
    out.push("    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue");
    out.push("    if (t < closest) { closest = t; result = keys[i] }");
    out.push("  }");
    out.push("  return result");
    out.push("};");
    out.push("");
    out.push("let setMenuCamera = (p) => {");
    out.push("  api.setClientOption(p, \"gameCamera\", {");
    out.push("    mode: \"fixed\",");
    out.push("    position: menu.camera,");
    out.push("    lookAt: menu.lookAt,");
    out.push("    fov: menu.fov,");
    out.push("    playerFacing: \"cursor\",");
    out.push("    blendInMs: menu.blendMs,");
    out.push("    hideHud: menu.hideHud");
    out.push("  })");
    out.push("};");
    out.push("");
    out.push("let showScreen = (p, screen) => {");
    out.push("  menu.screen[p] = screen");
    out.push("  for (let key in menu.screenMeshes) {");
    out.push("    setVisible(p, menu.screenMeshes[key], key === screen)");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let startGame = (p) => {");
    out.push("  menu.active[p] = false");
    out.push("  menu.screen[p] = \"game\"");
    out.push("  setVisible(p, menu.allMeshes, false)");
    out.push("  api.setClientOption(p, \"gameCamera\", { mode: \"default\", blendInMs: 600 })");
    out.push("  api.setClientOption(p, \"gravityMultiplier\", 1)");
    out.push("  api.setClientOption(p, \"speedMultiplier\", 1)");
    out.push("  api.setClientOption(p, \"canChange\", true)");
    out.push("  api.setClientOption(p, \"canAltAction\", true)");
    out.push("  api.setClientOption(p, \"useInventory\", true)");
    out.push("  api.setClientOption(p, \"useFullInventory\", true)");
    out.push("  api.setPosition(p, menu.spawnPos)");
    out.push("  api.setVelocity(p, 0, 0, 0)");
    out.push("  syncPlayerVisibility()");
    out.push("};");
    out.push("");
    out.push("let activateAction = (p, key) => {");
    out.push("  let action = menu.buttonActions[key]");
    out.push("  if (!action || action.type === \"none\") return");
    out.push("  let now = Date.now()");
    out.push("  if (menu.lastClick[p] && now - menu.lastClick[p] < 400) return");
    out.push("  menu.lastClick[p] = now");
    out.push("  if (action.type === \"goto\") {");
    out.push("    showScreen(p, action.target)");
    out.push("  } else if (action.type === \"start\") {");
    out.push("    startGame(p)");
    out.push("  } else if (action.type === \"custom\") {");
    if (customButtons.length) {
      customButtons.forEach(function (cb, i) {
        out.push("    // Code personnalise : " + String(cb.name).replace(/\n/g, " ") + " (" + cb.key + ")");
        out.push("    if (key === " + jsStr(cb.key) + ") {");
        var snippet = indentSnippet(cb.code, "      ");
        if (snippet.trim()) out.push.apply(out, snippet.split("\n").map(function (l) { return l; }));
        else out.push("      // (aucun code — ajoute ton action ici)");
        out.push("    }");
      });
    } else {
      out.push("    // Aucun bouton n'utilise d'action personnalisee pour le moment.");
    }
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let handleClick = (p, targetEId, hitX, hitY, hitZ) => {");
    out.push("  if (!menu.active[p]) return");
    out.push("  if (targetEId !== null && targetEId !== undefined) {");
    out.push("    let key = menu.buttons[targetEId]");
    out.push("    if (key) { activateAction(p, key); return }");
    out.push("  }");
    out.push("  let key = raycastMenu(p, hitX, hitY, hitZ)");
    out.push("  if (key) activateAction(p, key)");
    out.push("};");
    out.push("");
    out.push("let setupPlayer = (p) => {");
    out.push("  menu.active[p] = true");
    out.push("  menu.screen[p] = " + jsStr(screenKeyById[startId] || "main"));
    out.push("  api.setClientOption(p, \"middleTextLower\", \"\")");
    out.push("  api.setClientOption(p, \"middleTextUpper\", \"\")");
    out.push("  api.setClientOption(p, \"useInventory\", false)");
    out.push("  api.setClientOption(p, \"useFullInventory\", false)");
    out.push("  api.setClientOption(p, \"gravityMultiplier\", 0)");
    out.push("  api.setClientOption(p, \"speedMultiplier\", 0)");
    out.push("  api.setClientOption(p, \"blockReach\", 20)");
    out.push("  api.setClientOption(p, \"canChange\", false)");
    out.push("  api.setClientOption(p, \"canAltAction\", true)");
    out.push("  api.setPosition(p, menu.playerPos)");
    out.push("  api.setVelocity(p, 0, 0, 0)");
    out.push("  applyButtonSettings(p)");
    out.push("  applyLabels(p)");
    out.push("  setMenuCamera(p)");
    out.push("  showScreen(p, menu.screen[p])");
    out.push("  syncPlayerVisibility()");
    out.push("};");
    out.push("");
    out.push("onPlayerJoin = (p) => { setupPlayer(p) };");
    out.push("");
    out.push("tick = () => {");
    out.push("  let ids = api.getPlayerIds()");
    out.push("  for (let i = 0; i < ids.length; i++) {");
    out.push("    let p = ids[i]");
    out.push("    if (menu.active[p]) {");
    out.push("      api.setPosition(p, menu.playerPos)");
    out.push("      api.setVelocity(p, 0, 0, 0)");
    out.push("    }");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("onPlayerDamagingMeshEntity = (p, e, damage, item) => {");
    out.push("  if (menu.buttons[e]) handleClick(p, e)");
    out.push("};");
    out.push("");
    out.push("onPlayerClick = (p, alt, x, y, z, block, targetEId) => {");
    out.push("  if (alt) return");
    out.push("  handleClick(p, targetEId, x, y, z)");
    out.push("};");
    out.push("");
    out.push("onPlayerClickUp = (p, alt, x, y, z, block, targetEId) => {");
    out.push("  if (alt) return");
    out.push("  handleClick(p, targetEId, x, y, z)");
    out.push("};");
    out.push("");
    out.push("onPlayerAltAction = (p, x, y, z, block, targetEId) => {");
    out.push("  handleClick(p, targetEId, x, y, z)");
    out.push("};");
    out.push("");
    out.push("onPlayerLeave = (p) => {");
    out.push("  delete menu.active[p]");
    out.push("  delete menu.screen[p]");
    out.push("  delete menu.lastClick[p]");
    out.push("};");
    out.push("");
    out.push("cleanMenu()");
    out.push("createMenu()");
    out.push("");
    out.push("let currentPlayers = api.getPlayerIds()");
    out.push("for (let i = 0; i < currentPlayers.length; i++) setupPlayer(currentPlayers[i])");
    out.push("");

    return out.join("\n");
  }

  var apiExport = {
    generateBloxdCode: generateBloxdCode,
    validateProject: validateProject,
    hexToRgb: hexToRgb,
    emissiveOf: emissiveOf,
    visibleArea: visibleArea
  };

  global.BloxdCodegen = apiExport;
  if (typeof module !== "undefined" && module.exports) module.exports = apiExport;
})(typeof window !== "undefined" ? window : globalThis);

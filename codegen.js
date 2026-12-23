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

  // Bibliothèque « carriers » fournie par l'utilisateur : un mesh Person
  // minuscule porte jusqu'à 6 meshes attachés à ses nœuds, qui ne comptent
  // pas individuellement dans la limite de meshes Bloxd (6x plus de meshes).
  // Recopiée telle quelle dans le code généré (fonctions meshCreate & co).
  var MESH_LIBRARY = `const carrier_size = 0.000001
const carrier_size_cap = 0.0001
const max_offset_units = 100000000
const attach_center_origin = true
const db_prefix = "mc_"
const node_table = [["TorsoNode", 0, 0.75, 0], ["HeadMesh", 0, 1.4375, 0], ["ArmLeftMesh", 0.3125, 1.3125, 0], ["ArmRightMesh", -0.3125, 1.3125, 0], ["LegLeftMesh", 0.125, 0.75, 0], ["LegRightMesh", -0.125, 0.75, 0]]
let carriers = null
let carrier_index = []

function meshJson(raw, fallback) {
    try { return typeof raw === "string" ? JSON.parse(raw) : fallback } catch (e) { return fallback }
}
function meshDbSave(id) { api.setLobbyDbValue(db_prefix + id, JSON.stringify(carriers[id])) }
function meshIndexSave() { api.setLobbyDbValue(db_prefix + "idx", JSON.stringify(carrier_index)) }
function meshAlive(id) {
    try { return !!api.checkValid(id) && !!api.getPosition(id) } catch (e) { return false }
}
function meshKill(id) {
    try { api.deleteMeshEntity(id) } catch (e) {}
    api.deleteLobbyDbValue(db_prefix + id)
}
function meshDrop(id) {
    meshKill(id)
    delete carriers[id]
    carrier_index = carrier_index.filter((v) => v !== id)
    meshIndexSave()
}

function meshLoad() {
    if (carriers) return
    carriers = {}
    carrier_index = meshJson(api.getLobbyDbValue(db_prefix + "idx"), [])
    const keep = []
    for (const id of carrier_index) {
        const rec = meshJson(api.getLobbyDbValue(db_prefix + id), null)
        if (!rec || !meshAlive(id)) { meshKill(id); continue }
        carriers[id] = rec
        keep.push(id)
        const p = api.getPosition(id)
        if (Math.abs(p[0] - rec.p[0]) + Math.abs(p[1] - rec.p[1]) + Math.abs(p[2] - rec.p[2]) > 0.01) api.setPosition(id, rec.p)
    }
    if (keep.length !== carrier_index.length) { carrier_index = keep; meshIndexSave() }
}

function meshAttach(id, c, ni) {
    const [type, opts, x, y, z, rot] = c.n[ni]
    const nd = node_table[ni]
    const k = 1 / c.s
    const o = Object.assign({}, opts)
    if (type === "Box") { o.width *= k; o.height *= k; o.depth *= k }
    else if (type === "BloxdBlock") o.size = Array.isArray(o.size) ? o.size.map((v) => v * k) : o.size * k
    else {
        o.size = (o.size === undefined ? 1 : o.size) * k
        if (type === "Leaderboard") {
            if (o.width) o.width *= k
            if (o.height) o.height *= k
        }
    }
    const half = attach_center_origin && type === "Box" ? opts.height / 2 : 0
    api.updateEntityNodeMeshAttachment(id, nd[0], type, o, [(x - c.p[0]) * k - nd[1], (y + half - c.p[1]) * k - nd[2], (z - c.p[2]) * k - nd[3]], rot)
}

function meshFit(id, c, x, y, z) {
    const need = Math.max(Math.abs(x - c.p[0]), Math.abs(y - c.p[1]), Math.abs(z - c.p[2])) / max_offset_units
    if (need <= c.s) return 0
    if (need > carrier_size_cap) return -1
    c.s = Math.min(carrier_size_cap, need * 2)
    api.updateMeshEntity(id, "Person", { size: c.s, pose: "standing" })
    for (let i = 0; i < 6; i++) if (c.n[i]) meshAttach(id, c, i)
    return 1
}

function meshParse(handle) {
    const i = typeof handle === "string" ? handle.lastIndexOf("|") : -1
    return i < 0 ? null : { id: handle.slice(0, i), ni: +handle.slice(i + 1) }
}

function meshGet(handle) {
    const h = meshParse(handle)
    meshLoad()
    const c = carriers[h.id]
    const alive = c && meshAlive(h.id)
    if (c && !alive) meshDrop(h.id)
    if (alive && c.n[h.ni]) return { h, c }
    throw new Error("Mesh handle " + handle + " was not found. Its carrier was lost or the mesh was deleted. Create the mesh again.")
}

function meshCreate(type, opts, x, y, z, rot, key, name, physics_options, initiator_id) {
    if (!key) {
        if (rot && (rot[0] || rot[1] || rot[2])) throw new Error("meshCreate got a rotation but no key. Plain mesh entities cannot be rotated. Pass a key to use a carrier, or remove the rotation.")
        const plain_id = api.attemptCreateMeshEntity(type, opts, name, physics_options, initiator_id)
        if (plain_id) api.setPosition(plain_id, x, y, z)
        return plain_id
    }
    if (!["Box", "BloxdBlock", "Person", "Leaderboard"].includes(type)) throw new Error("meshCreate got type " + type + " with a key. Only Box, BloxdBlock, Person and Leaderboard can be attached to carriers. Use one of those, or omit the key.")
    meshLoad()
    let id = carrier_index.find((cid) => carriers[cid].k === key && carriers[cid].n.includes(null) && meshFit(cid, carriers[cid], x, y, z) >= 0)
    if (id === undefined) {
        id = api.attemptCreateMeshEntity("Person", { size: carrier_size, pose: "standing" }, "", { doPhysics: false })
        if (!id) throw new Error("meshCreate could not make a carrier because the world is at the mesh entity limit. Delete unused meshes or carriers, then try again.")
        api.setPosition(id, x, y, z)
        carriers[id] = { k: key, s: carrier_size, p: [x, y, z], n: [null, null, null, null, null, null] }
        meshDbSave(id)
        carrier_index.push(id)
        meshIndexSave()
    }
    const c = carriers[id]
    const ni = c.n.indexOf(null)
    c.n[ni] = [type, opts, x, y, z, rot || [0, 0, 0]]
    meshDbSave(id)
    meshAttach(id, c, ni)
    return id + "|" + ni
}

function meshMove(handle, x, y, z) {
    if (!meshParse(handle)) return api.setPosition(handle, x, y, z)
    const { h, c } = meshGet(handle)
    const m = c.n[h.ni]
    const old = m.slice(2, 5)
    m.splice(2, 3, x, y, z)
    const r = meshFit(h.id, c, x, y, z)
    if (r < 0) {
        m.splice(2, 3, ...old)
        throw new Error("meshMove target is too far from the carrier of " + handle + ". The limit is about " + carrier_size_cap * max_offset_units + " blocks. Delete the mesh and create it at the new position.")
    }
    meshDbSave(h.id)
    if (r === 0) meshAttach(h.id, c, h.ni)
}

function meshUpdate(handle, type, opts) {
    if (!meshParse(handle)) return api.updateMeshEntity(handle, type, opts)
    const { h, c } = meshGet(handle)
    c.n[h.ni].splice(0, 2, type, opts)
    meshDbSave(h.id)
    meshAttach(h.id, c, h.ni)
}

function meshDelete(handle) {
    const h = meshParse(handle)
    if (!h) return api.deleteMeshEntity(handle)
    meshLoad()
    const c = carriers[h.id]
    if (!c || !c.n[h.ni]) return false
    if (meshAlive(h.id)) api.updateEntityNodeMeshAttachment(h.id, node_table[h.ni][0], null)
    c.n[h.ni] = null
    if (c.n.every((m) => !m)) meshDrop(h.id)
    else meshDbSave(h.id)
    return true
}

function meshDeleteKey(key) {
    meshLoad()
    carrier_index.filter((cid) => carriers[cid].k === key).forEach(meshDrop)
}

function meshOnEntityDeleted(eId) {
    meshLoad()
    if (carriers[eId]) meshDrop(eId)
}

function meshRefreshAll() {
    meshLoad()
    for (const cid of carrier_index) {
        const c = carriers[cid]
        api.setPosition(cid, c.p)
        for (let i = 0; i < 6; i++) if (c.n[i]) meshAttach(cid, c, i)
    }
}`;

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
    out.push("//  Meshes Box portes par des carriers Person (bibliotheque meshCreate");
    out.push("//  ci-dessous : 6 meshes par carrier, une cle par ecran) pour rester");
    out.push("//  sous la limite de meshes Bloxd. Les textes restent des meshes simples.");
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
    out.push("  carrierButtons: {},");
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
    out.push("// ----- Bibliotheque carriers : 6 meshes portes par carrier Person -----");
    MESH_LIBRARY.split("\n").forEach(function (line) { out.push(line); });
    out.push("");
    out.push("let meshKey = null; // cle carrier courante : un ecran = une cle (visibilite par carrier)");
    out.push("let entityIdOf = (h) => {");
    out.push("  let p = meshParse(h);");
    out.push("  return p ? p.id : h;");
    out.push("};");
    out.push("");
    out.push("// Cree une boite en la portant sur un carrier si possible (6 meshes par");
    out.push("// carrier, donc bien moins d'entites que la limite Bloxd). centerPos est");
    out.push("// le CENTRE de la boite : la bibliotheque attache les Box par leur centre,");
    out.push("// et le repli en mesh simple recalcule le bas de boite (origine Bloxd).");
    out.push("let makeMesh = (opts, centerPos) => {");
    out.push("  let id = null;");
    out.push("  let bottomY = centerPos[1] - ((opts && opts.height) || 0) / 2;");
    out.push("  if (meshKey) {");
    out.push("    try { id = meshCreate(\"Box\", opts, centerPos[0], centerPos[1], centerPos[2], null, meshKey); } catch (e) { id = null; }");
    out.push("  }");
    out.push("  if (id === null || id === undefined) {");
    out.push("    try { id = meshCreate(\"Box\", opts, centerPos[0], bottomY, centerPos[2], null, null); }");
    out.push("    catch (e) { id = api.attemptCreateMeshEntity(\"Box\", opts); if (id !== null) api.setPosition(id, [centerPos[0], bottomY, centerPos[2]]); }");
    out.push("  }");
    out.push("  if (id !== null && id !== undefined) menu.allMeshes.push(id);");
    out.push("  return id === undefined ? null : id;");
    out.push("};");
    out.push("");
    out.push("// Les textes restent des meshes simples : nameTagInfo se regle sur l'entite");
    out.push("// porteuse du texte, donc un mesh par texte (pas de carrier partage).");
    out.push("let makeLabelMesh = (pos) => {");
    out.push("  let id = null;");
    out.push("  try { id = meshCreate(\"Box\", { width: 0.001, height: 0.001, depth: 0.001 }, pos[0], pos[1], pos[2], null, null); }");
    out.push("  catch (e) { id = api.attemptCreateMeshEntity(\"Box\", { width: 0.001, height: 0.001, depth: 0.001 }); if (id !== null) api.setPosition(id, pos); }");
    out.push("  if (id !== null && id !== undefined) menu.allMeshes.push(id);");
    out.push("  return id === undefined ? null : id;");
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
    out.push("// Un bouton porte par un carrier partage l'entite du carrier avec d'autres");
    out.push("// meshes : il est identifie par les coordonnees du clic (handleClick).");
    out.push("let makeButtonMesh = (meshId, key) => {");
    out.push("  if (meshId === null || meshId === undefined) return");
    out.push("  if (meshParse(meshId)) menu.carrierButtons[entityIdOf(meshId)] = key;");
    out.push("  else menu.buttons[entityIdOf(meshId)] = key;");
    out.push("};");
    out.push("");
    out.push("let setVisible = (p, ids, visible) => {");
    out.push("  let seen = {};");
    out.push("  for (let i = 0; i < ids.length; i++) {");
    out.push("    if (ids[i] === null || ids[i] === undefined) continue");
    out.push("    let eid = entityIdOf(ids[i]); // un carrier = une entite pour tous ses meshes");
    out.push("    if (seen[eid]) continue");
    out.push("    seen[eid] = true;");
    out.push("    api.setOtherEntitySetting(p, eid, \"canSee\", visible)");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("let applyButtonSettings = (p) => {");
    out.push("  let seen = {};");
    out.push("  for (let i = 0; i < menu.allMeshes.length; i++) {");
    out.push("    let eid = entityIdOf(menu.allMeshes[i]);");
    out.push("    if (seen[eid]) continue");
    out.push("    seen[eid] = true;");
    out.push("    let clickable = !!menu.buttons[eid] || !!menu.carrierButtons[eid];");
    out.push("    api.setOtherEntitySetting(p, eid, \"canAttack\", clickable)");
    out.push("    api.setOtherEntitySetting(p, eid, \"interactable\", clickable)");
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
    out.push("  // Anciens carriers de cette UI (supprimes avant recreation)");
    screens.forEach(function (s) {
      out.push("  try { meshDeleteKey(" + jsStr("bloxd-ui-" + screenKeyById[s.id]) + ") } catch (e) {}");
    });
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
      out.push("  meshKey = " + jsStr("bloxd-ui-" + sKey) + " // boites de cet ecran portees par des carriers");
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
          out.push("  menu.refs[" + jsStr(key) + "] = makeLabelMesh([" + tp[0] + "," + tp[1] + "," + fmt(zText) + "])");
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
          out.push("  }, [" + wp[0] + "," + fmt(planeY + el.y) + "," + fmt(zBorder) + "])");
          out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key + "_border") + "])");
          if (el.type === "button") out.push("  makeButtonMesh(menu.refs[" + jsStr(key + "_border") + "], " + jsStr(key) + ")");
        }

        out.push("  menu.refs[" + jsStr(key) + "] = makeMesh({");
        out.push("    width: " + fmt(fillW) + ", height: " + fmt(fillH) + ", depth: " + fmt(depth) + ",");
        out.push("    diffuseColor: " + fmtArr(hexToRgb(el.fill)) + ",");
        out.push("    emissiveColor: " + fmtArr(emissiveOf(el.fill, el.emissive)));
        out.push("  }, [" + wp[0] + "," + fmt(planeY + el.y) + "," + fmt(zFill) + "])");
        out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key) + "])");
        if (el.type === "button") out.push("  makeButtonMesh(menu.refs[" + jsStr(key) + "], " + jsStr(key) + ")");

        if ((el.type === "button" || el.type === "panel") && String(el.label || "").trim()) {
          var lp = worldPos(el, (el.labelOffsetY || 0) + liftFor(el.labelSize));
          out.push("  menu.refs[" + jsStr(key + "_text") + "] = makeLabelMesh([" + lp[0] + "," + lp[1] + "," + fmt(zText) + "])");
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
    out.push("  // Les meshes portes par un carrier partagent l'entite du carrier :");
    out.push("  // targetEId ne dit pas quel bouton a ete touche. Les coordonnees");
    out.push("  // precises du clic tranchent d'abord ; le mesh touche ne sert que");
    out.push("  // de repli pour les meshes simples.");
    out.push("  if (typeof hitX === \"number\" && typeof hitY === \"number\" && typeof hitZ === \"number\") {");
    out.push("    let hitKey = raycastMenu(p, hitX, hitY, hitZ)");
    out.push("    if (hitKey) { activateAction(p, hitKey); return }");
    out.push("  }");
    out.push("  if (targetEId !== null && targetEId !== undefined) {");
    out.push("    let key = menu.buttons[entityIdOf(targetEId)]");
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
    out.push("  if (menu.buttons[e] || menu.carrierButtons[e]) handleClick(p, e)");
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

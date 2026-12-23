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

  function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vUnit(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function vCross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  // Moteur « boîtes texte » (multilineTextBox sur ancres invisibles, style
  // Knight Fall) : recopié dans le code généré quand renderStyle vaut
  // "textboxes". Aucun mesh Box dans ce mode.
  var TB_ENGINE = `// ----- Moteur boites texte : multilineTextBox sur ancres Person invisibles -----
// Chaque boite (panneau, bouton, decor, texte) est une ancre minuscule portant
// un multilineTextBox : le fond colore dessine la boite, le contenu (espaces +
// caracteres de hauteur) est dimensionne pour remplir la boite. Aucun mesh Box.
const tbRef = 3, tbPx = 1 / 320, tbRightOffset = 0.6, tbUpOffset = 2.1 // decalages uiLib : cote 0.6, haut du contenu a tbUpOffset au-dessus de l'ancre
let tbUnit = (a) => { let l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
let tbAdd = (a, b, k) => [a[0] + b[0] * (k || 1), a[1] + b[1] * (k || 1), a[2] + b[2] * (k || 1)]
menu.tbEye = menu.camera.slice()
menu.tbF = tbUnit([menu.lookAt[0] - menu.camera[0], menu.lookAt[1] - menu.camera[1], menu.lookAt[2] - menu.camera[2]])
menu.tbR = tbUnit([menu.tbF[2], 0, -menu.tbF[0]])
menu.tbU = [menu.tbF[1] * menu.tbR[2] - menu.tbF[2] * menu.tbR[1], menu.tbF[2] * menu.tbR[0] - menu.tbF[0] * menu.tbR[2], menu.tbF[0] * menu.tbR[1] - menu.tbF[1] * menu.tbR[0]]
let tbMiddle = (b) => {
  let k = b.d / tbRef
  return tbAdd(tbAdd(tbAdd(menu.tbEye, menu.tbF, b.d), menu.tbR, b.x * k * tbPx), menu.tbU, b.y * k * tbPx)
}
let tbPlace = (b) => {
  // Placement uiLib 1.1.0 (shapeBox) : le billboard est oriente face a la
  // camera, donc l'ancre subit la rotation inverse autour de l'oeil de
  // tan(theta) = (0.6 + moitie)/sqrt(milieu^2 + d^2 - cote^2). Le haut du
  // contenu est a tbUpOffset = 2.1 au-dessus de l'ancre.
  let k = b.d / tbRef
  let half = ((b.w * k + 90) * tbPx) / 2
  let u = b.x * k * tbPx, v = b.d // centre vise dans la base camera (R, F)
  let side = tbRightOffset + half
  let turn = side / Math.sqrt(Math.max(1e-6, u * u + v * v - side * side))
  let inv = 1 / (1 + turn * turn)
  let p = tbAdd(tbAdd(tbAdd(menu.tbEye, menu.tbR, (u - turn * v) * inv), menu.tbF, (v + turn * u) * inv), menu.tbU, b.y * k * tbPx + (b.h * k * tbPx) / 2)
  return [p[0], p[1] - tbUpOffset, p[2]].map((v) => Math.round(v * 1000) / 1000)
}
let tbSizeOf = (v) => Math.round(v * 100) / 100 + "px"
let tbSpaces = (n, s) => ({ str: " ".repeat(n), style: { fontSize: tbSizeOf(s) } })
let tbTall = (s) => ({ str: "\\u200b", style: { fontSize: tbSizeOf(s) } })
let tbGap = (wide, cap) => { let n = Math.ceil(wide / (0.6 * cap)); return wide > 0.5 ? [tbSpaces(n, wide / (0.6 * n))] : [] }
let tbInked = (line, f) => line.map((e) => ({ str: e[0], style: { color: e[1], fontSize: tbSizeOf(f) } }))
let tbChars = (line) => line.reduce((n, e) => n + e[0].length, 0)
let tbContent = (b) => {
  // Modele uiLib 1.1.0 traduit dans nos unites (320 unites/ecran, police en px
  // du rendu) : lettres de 0.6*font de large, pas de ligne font+30, premier
  // trait a 0.365*font sous la boite, descendance jusqu'a 52px du bas.
  let k = b.d / tbRef, w = b.w * k, h = b.h * k, f = (b.size || 30) * k
  let room = Math.max(0, w - 90)
  if (!b.lines) return (room > 0.5 ? [tbSpaces(31, room / 18.6)] : []).concat(tbTall(h - 52))
  if (b.lines.length === 1) {
    let wide = 0.6 * f * tbChars(b.lines[0])
    let lead = room / 2 + 30 - wide / 2
    let base = h / 2 + 0.365 * f - (b.dy || 0) * k
    let two = base <= h - 67 && base - 16 >= f
    let cap = Math.max(f * 0.8, two ? base - 16 : h - 52)
    let line = tbGap(lead, cap).concat(tbInked(b.lines[0], f), tbGap(room - lead - wide, cap), tbTall(cap))
    return two ? line.concat({ str: "\\n" }, tbTall(Math.max(0, h - 82 - cap))) : line
  }
  let first = f + Math.max(0, h - 22 - b.lines.length * (f + 30))
  let out = []
  b.lines.forEach((line, i) => {
    if (i) out.push({ str: "\\n" })
    let pad = b.centerLines ? Math.max(0, (room - 0.6 * f * tbChars(line)) / 2) : 25
    out = out.concat(tbGap(pad, f), tbInked(line, f))
    if (!i) out = out.concat(tbGap(Math.max(0, room - pad - 0.6 * f * tbChars(line)), f), tbTall(first))
  })
  return out
}
let tbBoxObj = (b, bg) => ({ content: tbContent(b), backgroundColor: bg || b.bg, visibleThroughWalls: true })
let makeTbBox = (b) => {
  let e = api.attemptCreateMeshEntity("Person", { size: 0.000001, pose: "sleeping" }, "", { doPhysics: false })
  if (!e) return null
  api.setTargetedPlayerSettingForEveryone(e, "canSee", false, true)
  api.setPosition(e, tbPlace(b))
  b.eid = e
  menu.tbBoxes.push(b)
  menu.allMeshes.push(e)
  menu.tbIds.push(e)
  menu.tbIdsChanged = true
  return e
}
let tbLighten = (hex, f) => {
  let m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""))
  if (!m) return hex
  let n = parseInt(m[1], 16)
  let chan = (v) => Math.min(255, Math.round(v * f)).toString(16).padStart(2, "0")
  return "#" + chan((n >> 16) & 255) + chan((n >> 8) & 255) + chan(n & 255)
}
let tbPaint = (p, b, hot) => {
  let bg = b.bg
  if (hot) bg = b.role === "border" ? "#ffffff" : tbLighten(b.bg, 1.45)
  api.setOtherEntitySetting(p, b.eid, "multilineTextBox", tbBoxObj(b, bg))
}
let tbQueueClick = (p, targetEId) => {
  if (!menu.active[p]) return
  menu.tbPending[p] = { at: menu.tbTick + 2, target: targetEId }
}
let tbResolvePending = (p) => {
  let pend = menu.tbPending[p]
  if (!pend || menu.tbTick < pend.at) return
  delete menu.tbPending[p]
  let info = api.getPlayerFacingInfo(p)
  if (info && info.dir) {
    let o = info.camPos || menu.camera
    let hit = [o[0] + info.dir[0] * 50, o[1] + info.dir[1] * 50, o[2] + info.dir[2] * 50]
    let key = raycastMenu(p, hit[0], hit[1], hit[2])
    if (key) { activateAction(p, key); return }
  }
  if (pend.target !== null && pend.target !== undefined) {
    let key = menu.buttons[entityIdOf(pend.target)]
    if (key) activateAction(p, key)
  }
}
let tbHover = (p) => {
  if (menu.tbTick % 2) return
  let key = raycastMenu(p)
  if (key === menu.hover[p]) return
  let old = menu.hover[p]
  menu.hover[p] = key
  menu.tbBoxes.forEach((b) => { if (b.btn && (b.btn === old || b.btn === key)) tbPaint(p, b, b.btn === key) })
}
let tbTickPlayer = (p) => { tbResolvePending(p); tbHover(p) }`;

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

    function validateProject(project, lang) {
    var isFr = lang !== "en";
    var warnings = [];
    if (!project || !Array.isArray(project.screens) || !project.screens.length) {
      warnings.push(isFr ? "Le projet ne contient aucun écran." : "The project has no screen.");
      return warnings;
    }
    var screenIds = {};
    project.screens.forEach(function (s) { screenIds[s.id] = true; });
    var vis = visibleArea(project);
      var planeYVal = parseFloat((project.settings || {}).planeY != null ? (project.settings || {}).planeY : 9) || 0;
    project.screens.forEach(function (s) {
      if (!s.elements || !s.elements.length) {
        warnings.push(isFr ? "L'écran « " + s.name + " » est vide." : "Screen “" + s.name + "” is empty.");
      }
      (s.elements || []).forEach(function (el) {
        if (el.type === "button") {
          if (el.actionType === "goto" && !screenIds[el.actionTarget]) {
            warnings.push(isFr ? "Le bouton « " + (el.name || el.label || "?") + " » (" + s.name + ") pointe vers un écran supprimé." : "Button “" + (el.name || el.label || "?") + "” (" + s.name + ") points to a deleted screen.");
          }
          if (el.actionType === "custom" && !String(el.customCode || "").trim()) {
            warnings.push(isFr ? "Le bouton « " + (el.name || "?") + " » a une action personnalisée vide." : "Button “" + (el.name || "?") + "” has an empty custom action.");
          }
        }
        if (el.type === "text" && !String(el.label || "").trim()) {
          warnings.push(isFr ? "Un texte de l'écran « " + s.name + " » est vide." : "A text on screen “" + s.name + "” is empty.");
        }
        var outside = Math.abs(el.x - vis.centerX) + el.w / 2 > vis.width / 2 + 0.01 ||
                          Math.abs((planeYVal + el.y) - vis.centerY) + el.h / 2 > vis.height / 2 + 0.01;
        if (outside) {
          warnings.push(isFr ? "« " + (el.name || el.type) + " » dépasse la zone visible de la caméra Bloxd (FOV " + vis.fov + " ≈ " + (Math.round(vis.width * 10) / 10) + " × " + (Math.round(vis.height * 10) / 10) + " unités au plan de l’UI, écran " + s.name + ")." : "“" + (el.name || el.type) + "” exceeds the Bloxd camera visible area (FOV " + vis.fov + " ≈ " + (Math.round(vis.width * 10) / 10) + " × " + (Math.round(vis.height * 10) / 10) + " units at the UI plane, screen " + s.name + ").");
        }
      });
    });
    var seen = {};
    project.screens.forEach(function (s) {
      if (seen[s.name]) warnings.push(isFr ? "Deux écrans portent le même nom « " + s.name + " »." : "Two screens share the same name “" + s.name + "”.");
      seen[s.name] = true;
    });
    return warnings;
  }

    /* Commentaires émis dans le code généré : traduction ligne par ligne
     (clés = lignes françaises exactes). Les commentaires internes des
     bibliothèques copiées (MESH_LIBRARY, TB_ENGINE) restent tels quels. */
  var COMMENTS_EN = {
    "//  UI Bloxd générée par Bloxd UI Editor": "//  UI generated by Bloxd UI Editor",
    "//  Colle ce code dans un bloc de script Bloxd (//s).": "//  Paste this code into a Bloxd script block (//s).",
    "//  Les boutons reconnaissent: aller a un ecran, demarrer,": "//  Buttons support: go to a screen, start the game,",
    "//  ou du code personnalise (cherche \"Code personnalise\").": "//  or custom code (search \"Custom code\").",
    "//  Style boites texte : chaque panneau/bouton/decor/texte est dessine": "//  Text box style: each panel/button/decor/text is drawn",
    "//  par un multilineTextBox sur ancre Person invisible (aucun mesh Box,": "//  by a multilineTextBox on an invisible Person anchor (no Box mesh,",
    "//  une ancre minuscule par boite). Survol et clics par visee du curseur.": "//  one tiny anchor per box). Hover and clicks use cursor facing.",
    "//  (les nametags Bloxd flottent au-dessus de leur mesh, voir menu.textLift).": "//  (Bloxd nametags float above their mesh, see menu.textLift).",
    "//  Meshes Box : dans Bloxd, la position correspond au bas du mesh,": "//  Box meshes: in Bloxd, position is the bottom of the mesh,",
    "//  les Y des boites sont donc decales de -hauteur/2 (centrage editeur).": "//  so box Y values are shifted by -height/2 (editor centering).",
    "//  Meshes Box portes par des carriers Person (bibliotheque meshCreate": "//  Box meshes carried by Person carriers (meshCreate library",
    "//  ci-dessous : 6 meshes par carrier, une cle par ecran) pour rester": "//  below: 6 meshes per carrier, one key per screen) to stay",
    "//  sous la limite de meshes Bloxd. Les textes restent des meshes simples.": "//  under the Bloxd mesh limit. Texts stay plain meshes.",
    "// ----- Bibliotheque carriers : 6 meshes portes par carrier Person -----": "// ----- Carrier library: 6 meshes per Person carrier -----",
    "// Cree une boite en la portant sur un carrier si possible (6 meshes par": "// Creates a box carried by a carrier when possible (6 meshes per",
    "// carrier, donc bien moins d'entites que la limite Bloxd). centerPos est": "// carrier, far fewer entities than the Bloxd limit). centerPos is",
    "// le CENTRE de la boite : la bibliotheque attache les Box par leur centre,": "// the CENTER of the box: the library attaches Boxes by their center,",
    "// et le repli en mesh simple recalcule le bas de boite (origine Bloxd).": "// and the plain-mesh fallback recomputes the box bottom (Bloxd origin).",
    "// Les textes restent des meshes simples : nameTagInfo se regle sur l'entite": "// Texts stay plain meshes: nameTagInfo is set on the entity",
    "// porteuse du texte, donc un mesh par texte (pas de carrier partage).": "// carrying the text, so one mesh per text (no shared carrier).",
    "// Un bouton porte par un carrier partage l'entite du carrier avec d'autres": "// A button on a shared carrier shares the carrier entity with other",
    "// meshes : il est identifie par les coordonnees du clic (handleClick).": "// meshes: it is identified by the click coordinates (handleClick).",
    "let meshKey = null; // cle carrier courante : un ecran = une cle (visibilite par carrier)": "let meshKey = null; // current carrier key: one screen = one key (per-carrier visibility)",
    "    let eid = entityIdOf(ids[i]); // un carrier = une entite pour tous ses meshes": "    let eid = entityIdOf(ids[i]); // one carrier = one entity for all its meshes",
    "  // Anciennes ancres de cette UI (ids memorises en lobby DB au tick)": "  // Previous anchors of this UI (ids stored in lobby DB on tick)",
    "  // Anciens carriers de cette UI (supprimes avant recreation)": "  // Previous carriers of this UI (deleted before recreation)",
    "  // Point clique precis fourni par Bloxd (x, y, z de l'evenement) :": "  // Precise clicked point provided by Bloxd (event x, y, z):",
    "  // fiable meme si la direction de visee ne suit pas le curseur.": "  // reliable even if the aim direction does not follow the cursor.",
    "      // (aucun code — ajoute ton action ici)": "      // (no code — add your action here)",
    "    // Aucun bouton n'utilise d'action personnalisee pour le moment.": "    // No button uses a custom action yet.",
    "  // Les meshes portes par un carrier partagent l'entite du carrier :": "  // Meshes on a carrier share the carrier entity:",
    "  // targetEId ne dit pas quel bouton a ete touche. Les coordonnees": "  // targetEId cannot tell which button was touched. The click",
    "  // precises du clic tranchent d'abord ; le mesh touche ne sert que": "  // coordinates decide first; the touched mesh is only a",
    "  // de repli pour les meshes simples.": "  // fallback for plain meshes."
  };

function generateBloxdCode(project, lang) {
    var isFr = lang !== "en";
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

    // Mode « boîtes texte » (renderStyle: "textboxes") : les boîtes sont dessinées
    // par des multilineTextBox sur ancres invisibles (style Knight Fall), sans
    // meshes Box. Conversion des coordonnées éditeur (unités monde au plan de
    // l'UI) vers le système du moteur généré (pixels à la profondeur réf. 3).
    var tbStyle = settings.renderStyle === "textboxes";
    var tbEye = camera.slice();
    var tbF = vUnit(vSub(lookAt, camera));
    var tbR = vUnit([tbF[2], 0, -tbF[0]]);
    var tbU = vCross(tbF, tbR);
    // Profondeur de référence UNIQUE : distance caméra -> centre du plan de l'UI.
    // Toutes les boîtes texte vivent sur ce plan, comme dans l'éditeur : une
    // profondeur propre à chaque élément les décalerait en perspective en jeu
    // (les boutons, plus proches, dériveraient par rapport aux panneaux).
    var tbPlaneDist = vDot(vSub([0, planeY, planeZ], tbEye), tbF);
    if (!(tbPlaneDist > 0.1)) tbPlaneDist = Math.max(1, Math.abs(planeZ - camera[2]) || 8);
    var tbSeq = 0;
    function tbConvert(center, wWorld, hWorld) {
      var rel = vSub(center, tbEye);
      var factor = 960 / tbPlaneDist; // 3 / (tbPlaneDist * (1/320)) : échelle unique du plan
      tbSeq++;
      var d = tbPlaneDist - tbSeq * 0.002; // micro-décalage pour l'ordre de dessin seulement
      return { x: vDot(rel, tbR) * factor, y: vDot(rel, tbU) * factor, w: wWorld * factor, h: hWorld * factor, d: d, factor: factor };
    }
    function tbSizeFor(labelSize, d) {
      // Proportionnel à l'aperçu éditeur, à la profondeur de référence du plan.
      return Math.round(((parseFloat(labelSize) || 38) * 10.56 / tbPlaneDist) * 100) / 100;
    }
    function tbLinesOf(label, color) {
      return String(label || "").split("\n").map(function (l) { return [[l, color]]; });
    }
    function emitTbBox(refKey, conv, o) {
      var parts = [];
      parts.push("screen: " + jsStr(o.screen));
      parts.push("role: " + jsStr(o.role));
      parts.push("btn: " + (o.btn ? jsStr(o.btn) : "null"));
      parts.push("x: " + fmt(conv.x) + ", y: " + fmt(conv.y) + ", w: " + fmt(conv.w) + ", h: " + fmt(conv.h) + ", d: " + fmt(conv.d));
      parts.push("bg: " + jsStr(o.bg));
      if (o.size) parts.push("size: " + fmt(o.size));
      if (o.dy) parts.push("dy: " + fmt(o.dy));
      if (o.lines && o.lines.length) parts.push("lines: " + JSON.stringify(o.lines));
      if (o.centerLines) parts.push("centerLines: true");
      out.push("  menu.refs[" + jsStr(refKey) + "] = makeTbBox({ " + parts.join(", ") + " })");
    }

    // Tuilage anti-plafond : mesure en jeu, la largeur rendue d'un
    // multilineTextBox plafonne vers 1501 px equiv. (320/u), soit ~4.28u :
    // un panneau de 7u rendait ~4.3u de large et les boutons debordaient.
    // Les grandes boites sans texte sont emises en bandes adjacentes
    // (legers recouvrements pour masquer les joints).
    function emitTbBoxTiled(refKey, center, wWorld, hWorld, o, tileOk) {
      var n = 1, m = 1;
      if (tileOk && !o.lines) {
        n = Math.max(1, Math.ceil((350.6 * wWorld) / 1501));
        m = Math.max(1, Math.ceil((320 * hWorld - 6.7) / 1730));
      }
      var sw = wWorld / n, sh = hWorld / m, idx = 0;
      for (var j = 0; j < m; j++) {
        for (var i = 0; i < n; i++) {
          idx++;
          var cx = center[0] + (i - (n - 1) / 2) * sw;
          var cy = center[1] + ((m - 1) / 2 - j) * sh;
          var wE = sw * (n > 1 ? 1.05 : 1), hE = sh * (m > 1 ? 1.02 : 1);
          var stripKey = (n * m > 1) ? refKey + "_" + idx : refKey;
          emitTbBox(stripKey, tbConvert([cx, cy, center[2]], wE, hE), o);
          out.push("  addToScreen(" + jsStr(o.screen) + ", menu.refs[" + jsStr(stripKey) + "])");
          if (o.btn) out.push("  makeButtonMesh(menu.refs[" + jsStr(stripKey) + "], " + jsStr(o.btn) + ")");
        }
      }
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
          z: Math.round((tbStyle ? tbPlaneDist : zFill) * 1000) / 1000,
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
    out.push((isFr ? "//  Projet : " : "//  Project: ") + String(project.name || (isFr ? "Mon Menu Bloxd" : "My Bloxd Menu")).replace(/\n/g, " "));
    out.push((isFr ? "//  Ecrans : " : "//  Screens: ") + screens.map(function (s) { return s.name; }).join(", "));
    out.push("//  Colle ce code dans un bloc de script Bloxd (//s).");
    out.push("//  Les boutons reconnaissent: aller a un ecran, demarrer,");
    out.push("//  ou du code personnalise (cherche \"Code personnalise\").");
    if (tbStyle) {
      out.push("//  Style boites texte : chaque panneau/bouton/decor/texte est dessine");
      out.push("//  par un multilineTextBox sur ancre Person invisible (aucun mesh Box,");
      out.push("//  une ancre minuscule par boite). Survol et clics par visee du curseur.");
    } else {
      out.push(isFr ? "//  Textes : meshes decales de " + fmt(textLift) + " unites a 38px" : "//  Texts: meshes shifted by " + fmt(textLift) + " units at 38px");
      out.push("//  (les nametags Bloxd flottent au-dessus de leur mesh, voir menu.textLift).");
      out.push("//  Meshes Box : dans Bloxd, la position correspond au bas du mesh,");
      out.push("//  les Y des boites sont donc decales de -hauteur/2 (centrage editeur).");
      out.push("//  Meshes Box portes par des carriers Person (bibliotheque meshCreate");
      out.push("//  ci-dessous : 6 meshes par carrier, une cle par ecran) pour rester");
      out.push("//  sous la limite de meshes Bloxd. Les textes restent des meshes simples.");
    }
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
    out.push("  lastClick: {},");
    out.push("  tbBoxes: [],");
    out.push("  tbIds: [],");
    out.push("  tbIdsChanged: false,");
    out.push("  tbTick: 0,");
    out.push("  tbPending: {},");
    out.push("  hover: {}");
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
    if (tbStyle) {
      TB_ENGINE.split("\n").forEach(function (line) { out.push(line); });
      out.push("");
    }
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
    if (tbStyle) {
      out.push("let applyLabels = (p) => {");
      out.push("  for (let i = 0; i < menu.tbBoxes.length; i++) {");
      out.push("    let b = menu.tbBoxes[i]");
      out.push("    api.setOtherEntitySetting(p, b.eid, \"multilineTextBox\", tbBoxObj(b))");
      out.push("  }");
      out.push("};");
    } else {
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
    }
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
    if (tbStyle) {
      out.push("  // Anciennes ancres de cette UI (ids memorises en lobby DB au tick)");
      out.push("  try {");
      out.push("    let oldTbIds = api.getLobbyDbValue(\"tbuiIds\")");
      out.push("    if (oldTbIds) {");
      out.push("      let parsed = typeof oldTbIds === \"string\" ? JSON.parse(oldTbIds) : oldTbIds");
      out.push("      for (let i = 0; i < parsed.length; i++) { try { api.deleteMeshEntity(parsed[i]) } catch (e) {} }");
      out.push("      api.deleteLobbyDbValue(\"tbuiIds\")");
      out.push("    }");
      out.push("  } catch (e) {}");
    } else {
      out.push("  // Anciens carriers de cette UI (supprimes avant recreation)");
      screens.forEach(function (s) {
        out.push("  try { meshDeleteKey(" + jsStr("bloxd-ui-" + screenKeyById[s.id]) + ") } catch (e) {}");
      });
    }
    out.push("  let ids = api.getEntitiesInRect([" + fmt(minX) + "," + fmt(minY) + "," + fmt(planeZ - 1.2) + "],[" + fmt(maxX) + "," + fmt(maxY) + "," + fmt(planeZ + 1.2) + "])");
    out.push("  for (let i = 0; i < ids.length; i++) api.deleteMeshEntity(ids[i])");
    out.push("};");
    out.push("");
    out.push("let createMenu = () => {");

    screens.forEach(function (s) {
      var sKey = screenKeyById[s.id];
      out.push("");
      out.push("  // ----- " + (isFr ? "Ecran" : "Screen") + " : " + String(s.name).replace(/\n/g, " ") + " (" + sKey + ") -----");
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
          if (tbStyle) {
            var convT = tbConvert([el.x, planeY + el.y + (el.labelOffsetY || 0), zText], el.w, el.h);
            var linesT = tbLinesOf(el.label || "", el.labelColor || "#f4f8ff");
            emitTbBox(key, convT, { screen: sKey, role: "text", btn: null, bg: "#00000000", size: tbSizeFor(el.labelSize, convT.d), lines: linesT[0][0][0] ? linesT : null, centerLines: linesT.length > 1 });
            out.push("  addToScreen(" + jsStr(sKey) + ", menu.refs[" + jsStr(key) + "])");
            return;
          }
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

        if (tbStyle) {
          var isBtn = el.type === "button";
          var lblTxt = String(el.label || "").trim();
          var lblLines = lblTxt ? tbLinesOf(el.label, el.labelColor || "#f4f8ff") : null;
          var tileOk = !lblLines;
          if (borderSize > 0) {
            emitTbBoxTiled(key + "_border", [el.x, planeY + el.y, zBorder], el.w, el.h, { screen: sKey, role: "border", btn: isBtn ? key : null, bg: el.borderColor }, tileOk);
          }
          var convF = tbConvert([el.x, planeY + el.y, zFill], fillW, fillH);
          emitTbBoxTiled(key, [el.x, planeY + el.y, zFill], fillW, fillH, {
            screen: sKey, role: "fill", btn: isBtn ? key : null, bg: el.fill,
            size: lblTxt ? tbSizeFor(el.labelSize, convF.d) : null,
            dy: lblTxt ? (el.labelOffsetY || 0) * convF.factor : 0,
            lines: lblLines, centerLines: lblLines && lblLines.length > 1
          }, tileOk);
          return;
        }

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
        out.push((isFr ? "    // Code personnalise : " : "    // Custom code: ") + String(cb.name).replace(/\n/g, " ") + " (" + cb.key + ")");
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
    if (tbStyle) {
      out.push("  menu.tbTick++");
      out.push("  if (menu.tbIdsChanged) {");
      out.push("    menu.tbIdsChanged = false");
      out.push("    try { api.setLobbyDbValue(\"tbuiIds\", JSON.stringify(menu.tbIds)) } catch (e) {}");
      out.push("  }");
    }
    out.push("  let ids = api.getPlayerIds()");
    out.push("  for (let i = 0; i < ids.length; i++) {");
    out.push("    let p = ids[i]");
    out.push("    if (menu.active[p]) {");
    out.push("      api.setPosition(p, menu.playerPos)");
    out.push("      api.setVelocity(p, 0, 0, 0)");
    if (tbStyle) out.push("      tbTickPlayer(p)");
    out.push("    }");
    out.push("  }");
    out.push("};");
    out.push("");
    out.push("onPlayerDamagingMeshEntity = (p, e, damage, item) => {");
    out.push("  if (menu.buttons[e] || menu.carrierButtons[e]) " + (tbStyle ? "tbQueueClick(p, e)" : "handleClick(p, e)"));
    out.push("};");
    out.push("");
    out.push("onPlayerClick = (p, alt, x, y, z, block, targetEId) => {");
    out.push("  if (alt) return");
    out.push("  " + (tbStyle ? "tbQueueClick(p, targetEId)" : "handleClick(p, targetEId, x, y, z)"));
    out.push("};");
    out.push("");
    out.push("onPlayerClickUp = (p, alt, x, y, z, block, targetEId) => {");
    out.push("  if (alt) return");
    out.push("  " + (tbStyle ? "tbQueueClick(p, targetEId)" : "handleClick(p, targetEId, x, y, z)"));
    out.push("};");
    out.push("");
    out.push("onPlayerAltAction = (p, x, y, z, block, targetEId) => {");
    out.push("  " + (tbStyle ? "tbQueueClick(p, targetEId)" : "handleClick(p, targetEId, x, y, z)"));
    out.push("};");
    out.push("");
    out.push("onPlayerLeave = (p) => {");
    out.push("  delete menu.active[p]");
    out.push("  delete menu.screen[p]");
    out.push("  delete menu.lastClick[p]");
    out.push("  delete menu.tbPending[p]");
    out.push("  delete menu.hover[p]");
    out.push("};");
    out.push("");
    out.push("cleanMenu()");
    out.push("createMenu()");
    out.push("");
    out.push("let currentPlayers = api.getPlayerIds()");
    out.push("for (let i = 0; i < currentPlayers.length; i++) setupPlayer(currentPlayers[i])");
    out.push("");

    var code = out.join("\n");
    if (!isFr) {
      code = code.split("\n").map(function (line) { return COMMENTS_EN[line] || line; }).join("\n");
    }
    return code;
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

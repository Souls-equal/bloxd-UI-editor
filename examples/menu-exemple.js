// ============================================================
//  UI Bloxd générée par Bloxd UI Editor
//  Projet : Mon Menu Bloxd
//  Ecrans : Principal, Crédits
//  Colle ce code dans un bloc de script Bloxd (//s).
//  Les boutons reconnaissent: aller a un ecran, demarrer,
//  ou du code personnalise (cherche "Code personnalise").
//  Textes : meshes decales de -0.55 unites a 38px
//  (les nametags Bloxd flottent au-dessus de leur mesh, voir menu.textLift).
//  Meshes Box : dans Bloxd, la position correspond au bas du mesh,
//  les Y des boites sont donc decales de -hauteur/2 (centrage editeur).
//  Meshes Box portes par des carriers Person (bibliotheque meshCreate
//  ci-dessous : 6 meshes par carrier, une cle par ecran) pour rester
//  sous la limite de meshes Bloxd. Les textes restent des meshes simples.
// ============================================================

let menu = {
  camera: [0,9,0],
  lookAt: [0,9,8],
  playerPos: [0,7.4,0],
  spawnPos: [0,5,0],
  fov: 65,
  blendMs: 700,
  hideHud: true,
  textLift: -0.55, // correction verticale des textes (deja appliquee aux positions ci-dessous)
  refs: {},
  buttons: {},
  carrierButtons: {},
  buttonActions: {
    "bouton_play": {"type":"start"},
    "bouton_credits": {"type":"goto","target":"credits"},
    "bouton_back": {"type":"goto","target":"principal"}
  },
  screenButtons: {
    "principal": ["bouton_play","bouton_credits"],
    "credits": ["bouton_back"]
  },
  bounds: {
    "bouton_play": {"z":8.19,"minX":-2.075,"maxX":2.075,"minY":8.92,"maxY":10.48},
    "bouton_credits": {"z":8.01,"minX":-2.075,"maxX":2.075,"minY":7.62,"maxY":9.18},
    "bouton_back": {"z":7.83,"minX":-1.225,"maxX":1.225,"minY":7.21,"maxY":8.39}
  },
  screenMeshes: {},
  labels: [],
  allMeshes: [],
  active: {},
  screen: {},
  lastClick: {},
  tbBoxes: [],
  tbIds: [],
  tbIdsChanged: false,
  tbTick: 0,
  tbPending: {},
  hover: {}
};

// ----- Bibliotheque carriers : 6 meshes portes par carrier Person -----
const carrier_size = 0.000001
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
}

let meshKey = null; // cle carrier courante : un ecran = une cle (visibilite par carrier)
let entityIdOf = (h) => {
  let p = meshParse(h);
  return p ? p.id : h;
};

// Cree une boite en la portant sur un carrier si possible (6 meshes par
// carrier, donc bien moins d'entites que la limite Bloxd). centerPos est
// le CENTRE de la boite : la bibliotheque attache les Box par leur centre,
// et le repli en mesh simple recalcule le bas de boite (origine Bloxd).
let makeMesh = (opts, centerPos) => {
  let id = null;
  let bottomY = centerPos[1] - ((opts && opts.height) || 0) / 2;
  if (meshKey) {
    try { id = meshCreate("Box", opts, centerPos[0], centerPos[1], centerPos[2], null, meshKey); } catch (e) { id = null; }
  }
  if (id === null || id === undefined) {
    try { id = meshCreate("Box", opts, centerPos[0], bottomY, centerPos[2], null, null); }
    catch (e) { id = api.attemptCreateMeshEntity("Box", opts); if (id !== null) api.setPosition(id, [centerPos[0], bottomY, centerPos[2]]); }
  }
  if (id !== null && id !== undefined) menu.allMeshes.push(id);
  return id === undefined ? null : id;
};

// Les textes restent des meshes simples : nameTagInfo se regle sur l'entite
// porteuse du texte, donc un mesh par texte (pas de carrier partage).
let makeLabelMesh = (pos) => {
  let id = null;
  try { id = meshCreate("Box", { width: 0.001, height: 0.001, depth: 0.001 }, pos[0], pos[1], pos[2], null, null); }
  catch (e) { id = api.attemptCreateMeshEntity("Box", { width: 0.001, height: 0.001, depth: 0.001 }); if (id !== null) api.setPosition(id, pos); }
  if (id !== null && id !== undefined) menu.allMeshes.push(id);
  return id === undefined ? null : id;
};

let setLabel = (id, str, size, color) => {
  if (id === null) return
  api.setTargetedPlayerSettingForEveryone(id, "nameTagInfo", {
    content: [{ str: str, style: { fontSize: size, fontWeight: "bold", color: color } }],
    backgroundColor: "#00000000",
    minLighting: 1
  }, true)
};

let addToScreen = (screen, id) => {
  if (id !== null) menu.screenMeshes[screen].push(id)
};

let addLabel = (id, str, size, color) => {
  if (id === null) return
  setLabel(id, str, size, color)
  menu.labels.push([id, str, size, color])
};

// Un bouton porte par un carrier partage l'entite du carrier avec d'autres
// meshes : il est identifie par les coordonnees du clic (handleClick).
let makeButtonMesh = (meshId, key) => {
  if (meshId === null || meshId === undefined) return
  if (meshParse(meshId)) menu.carrierButtons[entityIdOf(meshId)] = key;
  else menu.buttons[entityIdOf(meshId)] = key;
};

let setVisible = (p, ids, visible) => {
  let seen = {};
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] === null || ids[i] === undefined) continue
    let eid = entityIdOf(ids[i]); // un carrier = une entite pour tous ses meshes
    if (seen[eid]) continue
    seen[eid] = true;
    api.setOtherEntitySetting(p, eid, "canSee", visible)
  }
};

let applyButtonSettings = (p) => {
  let seen = {};
  for (let i = 0; i < menu.allMeshes.length; i++) {
    let eid = entityIdOf(menu.allMeshes[i]);
    if (seen[eid]) continue
    seen[eid] = true;
    let clickable = !!menu.buttons[eid] || !!menu.carrierButtons[eid];
    api.setOtherEntitySetting(p, eid, "canAttack", clickable)
    api.setOtherEntitySetting(p, eid, "interactable", clickable)
  }
};

let applyLabels = (p) => {
  for (let i = 0; i < menu.labels.length; i++) {
    let l = menu.labels[i]
    api.setOtherEntitySetting(p, l[0], "nameTagInfo", {
      content: [{ str: l[1], style: { fontSize: l[2], fontWeight: "bold", color: l[3] } }],
      backgroundColor: "#00000000",
      minLighting: 1
    })
  }
};

let syncPlayerVisibility = () => {
  let ids = api.getPlayerIds()
  for (let i = 0; i < ids.length; i++) {
    let viewer = ids[i]
    for (let j = 0; j < ids.length; j++) {
      let target = ids[j]
      api.setOtherEntitySetting(viewer, target, "canSee", !menu.active[target])
    }
  }
};

let cleanMenu = () => {
  // Anciens carriers de cette UI (supprimes avant recreation)
  try { meshDeleteKey("bloxd-ui-principal") } catch (e) {}
  try { meshDeleteKey("bloxd-ui-credits") } catch (e) {}
  let ids = api.getEntitiesInRect([-4,6.5,6.8],[4,11.95,9.2])
  for (let i = 0; i < ids.length; i++) api.deleteMeshEntity(ids[i])
};

let createMenu = () => {

  // ----- Ecran : Principal (principal) -----
  menu.screenMeshes["principal"] = []
  meshKey = "bloxd-ui-principal" // boites de cet ecran portees par des carriers

  // Texte : Titre
  menu.refs["titre"] = makeLabelMesh([0,10.359,8.39])
  addToScreen("principal", menu.refs["titre"])
  addLabel(menu.refs["titre"], "Placeholder", "52px", "#edf5ff")

  // Decoration : Accent titre
  menu.refs["accent_titre"] = makeMesh({
    width: 0.9, height: 0.035, depth: 0.025,
    diffuseColor: [75,151,218],
    emissiveColor: [41,83,120]
  }, [0,10.42,8.37])
  addToScreen("principal", menu.refs["accent_titre"])

  // Bouton : Bouton PLAY
  menu.refs["bouton_play_border"] = makeMesh({
    width: 3.55, height: 0.96, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,9.7,8.29])
  addToScreen("principal", menu.refs["bouton_play_border"])
  makeButtonMesh(menu.refs["bouton_play_border"], "bouton_play")
  menu.refs["bouton_play"] = makeMesh({
    width: 3.3, height: 0.71, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,9.7,8.19])
  addToScreen("principal", menu.refs["bouton_play"])
  makeButtonMesh(menu.refs["bouton_play"], "bouton_play")
  menu.refs["bouton_play_text"] = makeLabelMesh([0,9.15,8.03])
  addToScreen("principal", menu.refs["bouton_play_text"])
  addLabel(menu.refs["bouton_play_text"], "PLAY", "38px", "#f4f8ff")

  // Bouton : Bouton CREDITS
  menu.refs["bouton_credits_border"] = makeMesh({
    width: 3.55, height: 0.96, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,8.4,8.11])
  addToScreen("principal", menu.refs["bouton_credits_border"])
  makeButtonMesh(menu.refs["bouton_credits_border"], "bouton_credits")
  menu.refs["bouton_credits"] = makeMesh({
    width: 3.3, height: 0.71, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,8.4,8.01])
  addToScreen("principal", menu.refs["bouton_credits"])
  makeButtonMesh(menu.refs["bouton_credits"], "bouton_credits")
  menu.refs["bouton_credits_text"] = makeLabelMesh([0,7.856,7.85])
  addToScreen("principal", menu.refs["bouton_credits_text"])
  addLabel(menu.refs["bouton_credits_text"], "CREDITS", "36px", "#f4f8ff")

  // ----- Ecran : Crédits (credits) -----
  menu.screenMeshes["credits"] = []
  meshKey = "bloxd-ui-credits" // boites de cet ecran portees par des carriers

  // Panneau : Panneau crédits
  menu.refs["panneau_credits_border"] = makeMesh({
    width: 5.15, height: 3.55, depth: 0.24,
    diffuseColor: [39,64,96],
    emissiveColor: [9,14,22]
  }, [0,9.05,8.65])
  addToScreen("credits", menu.refs["panneau_credits_border"])
  menu.refs["panneau_credits"] = makeMesh({
    width: 4.95, height: 3.35, depth: 0.2,
    diffuseColor: [8,20,41],
    emissiveColor: [4,9,18]
  }, [0,9.05,8.55])
  addToScreen("credits", menu.refs["panneau_credits"])
  menu.refs["panneau_credits_text"] = makeLabelMesh([0,9.433,8.39])
  addToScreen("credits", menu.refs["panneau_credits_text"])
  addLabel(menu.refs["panneau_credits_text"], "Placeholder", "44px", "#edf5ff")

  // Decoration : Accent crédits
  menu.refs["accent_credits"] = makeMesh({
    width: 0.85, height: 0.035, depth: 0.025,
    diffuseColor: [75,151,218],
    emissiveColor: [41,83,120]
  }, [0,9.52,8.37])
  addToScreen("credits", menu.refs["accent_credits"])

  // Texte : Texte crédits 1
  menu.refs["texte_credits_1"] = makeLabelMesh([0,8.512,8.03])
  addToScreen("credits", menu.refs["texte_credits_1"])
  addLabel(menu.refs["texte_credits_1"], "Merci de jouer !", "34px", "#d7e6f7")

  // Texte : Texte crédits 2
  menu.refs["texte_credits_2"] = makeLabelMesh([0,8.135,7.85])
  addToScreen("credits", menu.refs["texte_credits_2"])
  addLabel(menu.refs["texte_credits_2"], "Menu créé avec Bloxd UI Editor", "26px", "#9db8d6")

  // Bouton : Bouton BACK
  menu.refs["bouton_back_border"] = makeMesh({
    width: 1.95, height: 0.68, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,7.8,7.93])
  addToScreen("credits", menu.refs["bouton_back_border"])
  makeButtonMesh(menu.refs["bouton_back_border"], "bouton_back")
  menu.refs["bouton_back"] = makeMesh({
    width: 1.7, height: 0.43, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,7.8,7.83])
  addToScreen("credits", menu.refs["bouton_back"])
  makeButtonMesh(menu.refs["bouton_back"], "bouton_back")
  menu.refs["bouton_back_text"] = makeLabelMesh([0,7.279,7.67])
  addToScreen("credits", menu.refs["bouton_back_text"])
  addLabel(menu.refs["bouton_back_text"], "BACK", "28px", "#f4f8ff")
};

let raycastMenu = (p, hitX, hitY, hitZ) => {
  let info = api.getPlayerFacingInfo(p)
  let keys = menu.screenButtons[menu.screen[p]] || []
  let origin = info && info.camPos ? info.camPos : null
  // Point clique precis fourni par Bloxd (x, y, z de l'evenement) :
  // fiable meme si la direction de visee ne suit pas le curseur.
  if (typeof hitX === "number" && typeof hitY === "number" && typeof hitZ === "number") {
    let hitResult = null
    let hitClosest = Infinity
    for (let i = 0; i < keys.length; i++) {
      let b = menu.bounds[keys[i]]
      if (!b) continue
      let px = hitX
      let py = hitY
      if (Math.abs(hitZ - b.z) >= 1.2) {
        if (!origin || Math.abs(hitZ - origin[2]) < 0.000001) continue
        let t = (b.z - origin[2]) / (hitZ - origin[2])
        if (t <= 0) continue
        px = origin[0] + (hitX - origin[0]) * t
        py = origin[1] + (hitY - origin[1]) * t
      }
      if (px < b.minX || px > b.maxX || py < b.minY || py > b.maxY) continue
      let dist = Math.abs(b.z - hitZ)
      if (dist < hitClosest) { hitClosest = dist; hitResult = keys[i] }
    }
    if (hitResult) return hitResult
  }
  if (!info || !info.camPos || !info.dir) return null
  let dir = info.dir
  if (Math.abs(dir[2]) < 0.000001) return null
  let closest = Infinity
  let result = null
  for (let i = 0; i < keys.length; i++) {
    let b = menu.bounds[keys[i]]
    if (!b) continue
    let t = (b.z - origin[2]) / dir[2]
    if (t <= 0) continue
    let x = origin[0] + dir[0] * t
    let y = origin[1] + dir[1] * t
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue
    if (t < closest) { closest = t; result = keys[i] }
  }
  return result
};

let setMenuCamera = (p) => {
  api.setClientOption(p, "gameCamera", {
    mode: "fixed",
    position: menu.camera,
    lookAt: menu.lookAt,
    fov: menu.fov,
    playerFacing: "cursor",
    blendInMs: menu.blendMs,
    hideHud: menu.hideHud
  })
};

let showScreen = (p, screen) => {
  menu.screen[p] = screen
  for (let key in menu.screenMeshes) {
    setVisible(p, menu.screenMeshes[key], key === screen)
  }
};

let startGame = (p) => {
  menu.active[p] = false
  menu.screen[p] = "game"
  setVisible(p, menu.allMeshes, false)
  api.setClientOption(p, "gameCamera", { mode: "default", blendInMs: 600 })
  api.setClientOption(p, "gravityMultiplier", 1)
  api.setClientOption(p, "speedMultiplier", 1)
  api.setClientOption(p, "canChange", true)
  api.setClientOption(p, "canAltAction", true)
  api.setClientOption(p, "useInventory", true)
  api.setClientOption(p, "useFullInventory", true)
  api.setPosition(p, menu.spawnPos)
  api.setVelocity(p, 0, 0, 0)
  syncPlayerVisibility()
};

let activateAction = (p, key) => {
  let action = menu.buttonActions[key]
  if (!action || action.type === "none") return
  let now = Date.now()
  if (menu.lastClick[p] && now - menu.lastClick[p] < 400) return
  menu.lastClick[p] = now
  if (action.type === "goto") {
    showScreen(p, action.target)
  } else if (action.type === "start") {
    startGame(p)
  } else if (action.type === "custom") {
    // Aucun bouton n'utilise d'action personnalisee pour le moment.
  }
};

let handleClick = (p, targetEId, hitX, hitY, hitZ) => {
  if (!menu.active[p]) return
  // Les meshes portes par un carrier partagent l'entite du carrier :
  // targetEId ne dit pas quel bouton a ete touche. Les coordonnees
  // precises du clic tranchent d'abord ; le mesh touche ne sert que
  // de repli pour les meshes simples.
  if (typeof hitX === "number" && typeof hitY === "number" && typeof hitZ === "number") {
    let hitKey = raycastMenu(p, hitX, hitY, hitZ)
    if (hitKey) { activateAction(p, hitKey); return }
  }
  if (targetEId !== null && targetEId !== undefined) {
    let key = menu.buttons[entityIdOf(targetEId)]
    if (key) { activateAction(p, key); return }
  }
  let key = raycastMenu(p, hitX, hitY, hitZ)
  if (key) activateAction(p, key)
};

let setupPlayer = (p) => {
  menu.active[p] = true
  menu.screen[p] = "principal"
  api.setClientOption(p, "middleTextLower", "")
  api.setClientOption(p, "middleTextUpper", "")
  api.setClientOption(p, "useInventory", false)
  api.setClientOption(p, "useFullInventory", false)
  api.setClientOption(p, "gravityMultiplier", 0)
  api.setClientOption(p, "speedMultiplier", 0)
  api.setClientOption(p, "blockReach", 20)
  api.setClientOption(p, "canChange", false)
  api.setClientOption(p, "canAltAction", true)
  api.setPosition(p, menu.playerPos)
  api.setVelocity(p, 0, 0, 0)
  applyButtonSettings(p)
  applyLabels(p)
  setMenuCamera(p)
  showScreen(p, menu.screen[p])
  syncPlayerVisibility()
};

onPlayerJoin = (p) => { setupPlayer(p) };

tick = () => {
  let ids = api.getPlayerIds()
  for (let i = 0; i < ids.length; i++) {
    let p = ids[i]
    if (menu.active[p]) {
      api.setPosition(p, menu.playerPos)
      api.setVelocity(p, 0, 0, 0)
    }
  }
};

onPlayerDamagingMeshEntity = (p, e, damage, item) => {
  if (menu.buttons[e] || menu.carrierButtons[e]) handleClick(p, e)
};

onPlayerClick = (p, alt, x, y, z, block, targetEId) => {
  if (alt) return
  handleClick(p, targetEId, x, y, z)
};

onPlayerClickUp = (p, alt, x, y, z, block, targetEId) => {
  if (alt) return
  handleClick(p, targetEId, x, y, z)
};

onPlayerAltAction = (p, x, y, z, block, targetEId) => {
  handleClick(p, targetEId, x, y, z)
};

onPlayerLeave = (p) => {
  delete menu.active[p]
  delete menu.screen[p]
  delete menu.lastClick[p]
  delete menu.tbPending[p]
  delete menu.hover[p]
};

cleanMenu()
createMenu()

let currentPlayers = api.getPlayerIds()
for (let i = 0; i < currentPlayers.length; i++) setupPlayer(currentPlayers[i])

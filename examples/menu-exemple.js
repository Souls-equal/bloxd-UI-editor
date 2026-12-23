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
  lastClick: {}
};

let makeMesh = (opts, pos) => {
  let id = api.attemptCreateMeshEntity("Box", opts)
  if (id !== null) {
    api.setPosition(id, pos)
    menu.allMeshes.push(id)
  }
  return id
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

let makeButtonMesh = (meshId, key) => {
  if (meshId !== null) menu.buttons[meshId] = key
};

let setVisible = (p, ids, visible) => {
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] !== null) api.setOtherEntitySetting(p, ids[i], "canSee", visible)
  }
};

let applyButtonSettings = (p) => {
  for (let i = 0; i < menu.allMeshes.length; i++) {
    let id = menu.allMeshes[i]
    let clickable = !!menu.buttons[id]
    api.setOtherEntitySetting(p, id, "canAttack", clickable)
    api.setOtherEntitySetting(p, id, "interactable", clickable)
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
  let ids = api.getEntitiesInRect([-4,6.5,6.8],[4,11.95,9.2])
  for (let i = 0; i < ids.length; i++) api.deleteMeshEntity(ids[i])
};

let createMenu = () => {

  // ----- Ecran : Principal (principal) -----
  menu.screenMeshes["principal"] = []

  // Texte : Titre
  menu.refs["titre"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,10.359,8.39])
  addToScreen("principal", menu.refs["titre"])
  addLabel(menu.refs["titre"], "Placeholder", "52px", "#edf5ff")

  // Decoration : Accent titre
  menu.refs["accent_titre"] = makeMesh({
    width: 0.9, height: 0.035, depth: 0.025,
    diffuseColor: [75,151,218],
    emissiveColor: [41,83,120]
  }, [0,10.403,8.37])
  addToScreen("principal", menu.refs["accent_titre"])

  // Bouton : Bouton PLAY
  menu.refs["bouton_play_border"] = makeMesh({
    width: 3.55, height: 0.96, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,9.22,8.29])
  addToScreen("principal", menu.refs["bouton_play_border"])
  makeButtonMesh(menu.refs["bouton_play_border"], "bouton_play")
  menu.refs["bouton_play"] = makeMesh({
    width: 3.3, height: 0.71, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,9.345,8.19])
  addToScreen("principal", menu.refs["bouton_play"])
  makeButtonMesh(menu.refs["bouton_play"], "bouton_play")
  menu.refs["bouton_play_text"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,9.15,8.03])
  addToScreen("principal", menu.refs["bouton_play_text"])
  addLabel(menu.refs["bouton_play_text"], "PLAY", "38px", "#f4f8ff")

  // Bouton : Bouton CREDITS
  menu.refs["bouton_credits_border"] = makeMesh({
    width: 3.55, height: 0.96, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,7.92,8.11])
  addToScreen("principal", menu.refs["bouton_credits_border"])
  makeButtonMesh(menu.refs["bouton_credits_border"], "bouton_credits")
  menu.refs["bouton_credits"] = makeMesh({
    width: 3.3, height: 0.71, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,8.045,8.01])
  addToScreen("principal", menu.refs["bouton_credits"])
  makeButtonMesh(menu.refs["bouton_credits"], "bouton_credits")
  menu.refs["bouton_credits_text"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,7.856,7.85])
  addToScreen("principal", menu.refs["bouton_credits_text"])
  addLabel(menu.refs["bouton_credits_text"], "CREDITS", "36px", "#f4f8ff")

  // ----- Ecran : Crédits (credits) -----
  menu.screenMeshes["credits"] = []

  // Panneau : Panneau crédits
  menu.refs["panneau_credits_border"] = makeMesh({
    width: 5.15, height: 3.55, depth: 0.24,
    diffuseColor: [39,64,96],
    emissiveColor: [9,14,22]
  }, [0,7.275,8.65])
  addToScreen("credits", menu.refs["panneau_credits_border"])
  menu.refs["panneau_credits"] = makeMesh({
    width: 4.95, height: 3.35, depth: 0.2,
    diffuseColor: [8,20,41],
    emissiveColor: [4,9,18]
  }, [0,7.375,8.55])
  addToScreen("credits", menu.refs["panneau_credits"])
  menu.refs["panneau_credits_text"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,9.433,8.39])
  addToScreen("credits", menu.refs["panneau_credits_text"])
  addLabel(menu.refs["panneau_credits_text"], "Placeholder", "44px", "#edf5ff")

  // Decoration : Accent crédits
  menu.refs["accent_credits"] = makeMesh({
    width: 0.85, height: 0.035, depth: 0.025,
    diffuseColor: [75,151,218],
    emissiveColor: [41,83,120]
  }, [0,9.503,8.37])
  addToScreen("credits", menu.refs["accent_credits"])

  // Texte : Texte crédits 1
  menu.refs["texte_credits_1"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,8.512,8.03])
  addToScreen("credits", menu.refs["texte_credits_1"])
  addLabel(menu.refs["texte_credits_1"], "Merci de jouer !", "34px", "#d7e6f7")

  // Texte : Texte crédits 2
  menu.refs["texte_credits_2"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,8.135,7.85])
  addToScreen("credits", menu.refs["texte_credits_2"])
  addLabel(menu.refs["texte_credits_2"], "Menu créé avec Bloxd UI Editor", "26px", "#9db8d6")

  // Bouton : Bouton BACK
  menu.refs["bouton_back_border"] = makeMesh({
    width: 1.95, height: 0.68, depth: 0.2,
    diffuseColor: [39,62,94],
    emissiveColor: [11,17,26]
  }, [0,7.46,7.93])
  addToScreen("credits", menu.refs["bouton_back_border"])
  makeButtonMesh(menu.refs["bouton_back_border"], "bouton_back")
  menu.refs["bouton_back"] = makeMesh({
    width: 1.7, height: 0.43, depth: 0.16,
    diffuseColor: [12,27,51],
    emissiveColor: [7,15,28]
  }, [0,7.585,7.83])
  addToScreen("credits", menu.refs["bouton_back"])
  makeButtonMesh(menu.refs["bouton_back"], "bouton_back")
  menu.refs["bouton_back_text"] = makeMesh({ width: 0.001, height: 0.001, depth: 0.001 }, [0,7.279,7.67])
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
  if (targetEId !== null && targetEId !== undefined) {
    let key = menu.buttons[targetEId]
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
  if (menu.buttons[e]) handleClick(p, e)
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
};

cleanMenu()
createMenu()

let currentPlayers = api.getPlayerIds()
for (let i = 0; i < currentPlayers.length; i++) setupPlayer(currentPlayers[i])

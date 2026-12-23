/*
 * Tests du générateur de code et des presets.
 * Lancement : node tests/codegen.test.js
 */
"use strict";

const assert = require("assert");
const vm = require("vm");
const presets = require("../presets.js");
const codegen = require("../codegen.js");

function compiles(code, label) {
  new vm.Script(code); // lève une erreur si la syntaxe est invalide
  return true;
}

// 1. Le projet par défaut (menu d'exemple de l'utilisateur) génère un code valide.
{
  const project = presets.createDefaultProject();
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code par défaut invalide");
  assert(code.includes('"PLAY"'), "libellé PLAY absent");
  assert(code.includes('"CREDITS"'), "libellé CREDITS absent");
  assert(code.includes('"start"'), "action start (PLAY) absente");
  assert(code.includes('"goto"'), "action goto (CREDITS -> crédits) absente");
  assert.deepStrictEqual(codegen.validateProject(project), []);
}

// 2. Les templates ajoutent des écrans fonctionnels avec des cibles valides.
{
  const project = presets.createDefaultProject();
  const home = project.startScreenId;
  ["shop", "settings", "pause"].forEach((kind) => {
    project.screens.push(...presets.createTemplateScreens(kind, home));
  });
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code avec templates invalide");
  assert(code.includes("Achat : Épée en diamant"), "snippet custom boutique absent");
  assert.deepStrictEqual(codegen.validateProject(project), []);
}

// 3. Le code custom d'un bouton est injecté dans activateAction.
{
  const project = presets.createEmptyProject();
  project.screens[0].elements.push(
    presets.makeElement("button", {
      name: "Bouton test", label: "TEST", actionType: "custom",
      customCode: "api.log(\"ping \" + p)"
    })
  );
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code custom invalide");
  assert(code.includes('api.log("ping " + p)'), "snippet custom non injecté");
}

// 4. Les noms d'écrans/éléments dupliqués produisent des clés uniques.
{
  const project = presets.createDefaultProject();
  const dupe = JSON.parse(JSON.stringify(project.screens[0]));
  dupe.id = presets.uid("screen");
  dupe.name = project.screens[0].name; // même nom que l'écran d'accueil
  dupe.elements.forEach((el) => { el.id = presets.uid("el"); });
  project.screens.push(dupe);
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code avec doublons invalide");
  assert(code.includes('"principal_2"'), "clé d'écran dédupliquée absente");
  assert(codegen.validateProject(project).some((w) => w.includes("même nom")), "avertissement doublon absent");
}

// 5. normalizeProject complète les champs manquants (import tolérant).
{
  const minimal = { name: "Importé", screens: [{ name: "Accueil", elements: [{ type: "button", label: "OK" }] }] };
  const norm = presets.normalizeProject(minimal);
  assert(norm && norm.screens.length === 1, "normalisation échouée");
  const el = norm.screens[0].elements[0];
  assert(el.id && el.w > 0 && el.fill, "champs par défaut non complétés");
  assert(norm.startScreenId === norm.screens[0].id, "écran d'accueil non défini");
  assert(compiles(codegen.generateBloxdCode(norm)), "code du projet importé invalide");
}

// 6. Un bouton qui pointe vers un écran supprimé déclenche un avertissement.
{
  const project = presets.createDefaultProject();
  project.screens = project.screens.filter((s) => s.name !== "Crédits");
  project.startScreenId = project.screens[0].id;
  const warnings = codegen.validateProject(project);
  assert(warnings.some((w) => w.includes("écran supprimé")), "avertissement cible supprimée absent");
}

// 7. Correction verticale des textes : les meshes des labels sont abaissés dans
//    le code généré (les nametags Bloxd flottent ~0,5 unité au-dessus de leur mesh).
{
  const project = presets.createDefaultProject();
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code avec correction verticale invalide");
  assert(code.includes("textLift: -0.55"), "textLift absent du menu généré");
  // PLAY : centre bouton y=9.7, police 38px -> abaissement de 0.55 => 9.15
  assert(code.includes("[0,9.15,"), "label PLAY non abaissé de 0.55");
  // Titre : centre y=10.95, police 52px -> abaissement de 0.55 * (0,8 + 0,2*52/38) ≈ 0.59 => 10.359
  assert(code.includes("[0,10.359,"), "titre non abaissé avec le facteur de police");
  // Avec une correction à 0, les labels restent à leur position d'origine.
  project.settings.textLift = 0;
  const codeZero = codegen.generateBloxdCode(project);
  assert(codeZero.includes("[0,9.7,"), "avec textLift=0 le label PLAY devrait rester à 9.7");
  assert(!codeZero.includes("[0,9.15,"), "avec textLift=0 aucun abaissement ne devrait subsister");
}

// 8. Origine des meshes Box Bloxd : la position correspond au BAS de la boîte.
//    Les boîtes portées par un carrier sont attachées par leur centre
//    (bibliothèque) : le générateur passe donc le CENTRE, et le repli en mesh
//    simple recalcule le bas (centerPos.y - hauteur/2) dans makeMesh.
{
  const project = presets.createDefaultProject();
  const code = codegen.generateBloxdCode(project);
  // PLAY : centre y=9.7 pour la bordure (z=8.29) comme pour le remplissage (z=8.19)
  assert(code.includes("[0,9.7,8.29]"), "bordure PLAY non centrée");
  assert(code.includes("[0,9.7,8.19]"), "remplissage PLAY non centré");
  // Panneau crédits : centre y=9.05
  assert(code.includes("[0,9.05,8.65]"), "bordure panneau non centrée");
  assert(code.includes("[0,9.05,8.55]"), "remplissage panneau non centré");
  assert(code.includes("bottomY = centerPos[1] - ((opts && opts.height) || 0) / 2"), "repli mesh simple sans conversion bas de boîte");
}

// 9. Zone visible réelle de la caméra Bloxd au plan de l'UI (FOV vertical 65 à
//    distance 8 : ~10,2 de haut x ~18,1 de large en 16:9, centrée sur la visée).
{
  const project = presets.createDefaultProject();
  const vis = codegen.visibleArea(project);
  assert(Math.abs(vis.depth - 8) < 0.01, "profondeur visible incorrecte : " + vis.depth);
  assert(Math.abs(vis.height - 10.2) < 0.05, "hauteur visible incorrecte : " + vis.height);
  assert(Math.abs(vis.width - 18.1) < 0.1, "largeur visible incorrecte : " + vis.width);
  assert(Math.abs(vis.centerX) < 0.01 && Math.abs(vis.centerY - 9) < 0.01, "centre visible incorrect");

  // Un élément très à droite doit déclencher l'avertissement de zone visible.
  project.screens[0].elements[0].x = 20;
  const warnings = codegen.validateProject(project);
  assert(warnings.some((w) => w.includes("zone visible de la caméra Bloxd")), "avertissement zone visible absent");

  // Migration v1 -> v3 : l'ancien textLift 0.13 (positif) devient la compensation
  // négative mesurée en jeu ; un projet v2 resté à +0,05 est migré de la même façon.
  const migrated = presets.normalizeProject({
    version: 1, name: "Vieux projet",
    settings: { camera: [0, 9, 0], lookAt: [0, 9, 8], playerPos: [0, 7.4, 0], spawnPos: [0, 5, 0], planeY: 9, planeZ: 8, fov: 65, blendMs: 700, hideHud: true, textLift: 0.13 },
    screens: [{ id: "s1", name: "Accueil", elements: [] }]
  });
  assert(migrated.version === 3, "migration de version absente");
  assert(migrated.settings.textLift === -0.55, "textLift migré incorrect : " + migrated.settings.textLift);
  const migratedV2 = presets.normalizeProject({
    version: 2, name: "Projet v2",
    settings: { camera: [0, 9, 0], lookAt: [0, 9, 8], playerPos: [0, 7.4, 0], spawnPos: [0, 5, 0], planeY: 9, planeZ: 8, fov: 65, blendMs: 700, hideHud: true, textLift: 0.05 },
    screens: [{ id: "s1", name: "Accueil", elements: [] }]
  });
  assert(migratedV2.version === 3, "migration v2 -> v3 absente");
  assert(migratedV2.settings.textLift === -0.55, "textLift v2 migré incorrect : " + migratedV2.settings.textLift);
}

// 10. Clic sur un bouton excentré : la détection doit utiliser les coordonnées
//     précises du clic (x, y, z) fournies par Bloxd, pas seulement la direction
//     de visée — qui reste au centre quand on clique un bouton en bas à droite.
{
  function loadGeneratedWithFacing(dir) {
    const code = codegen.generateBloxdCode(presets.createDefaultProject());
    const calls = { options: [], positions: [], visibility: [] };
    let nextId = 100;
    const api = {
      attemptCreateMeshEntity: () => ++nextId,
      setPosition: (id, pos) => calls.positions.push([id, pos]),
      getEntitiesInRect: () => [],
      deleteMeshEntity: () => {},
      setTargetedPlayerSettingForEveryone: () => {},
      getPlayerIds: () => [1],
      setOtherEntitySetting: (p, id, k, v) => calls.visibility.push([id, k, v]),
      setClientOption: (p, k, v) => calls.options.push([p, k, v]),
      setVelocity: () => {},
      getPosition: () => [0, 7.4, 0],
      // La visée est volontairement à côté (elle ne suit pas le curseur) :
      getPlayerFacingInfo: () => ({ camPos: [0, 9, 0], dir: dir })
    };
    const sandbox = { api: api, console: console };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    calls.options.length = 0;
    calls.positions.length = 0;
    calls.visibility.length = 0;
    return {
      sandbox: sandbox,
      started: () => calls.options.some((c) => c[1] === "gameCamera" && c[2] && c[2].mode === "default")
    };
  }
  const wrongDir = [-0.45, 0.25, 0.86];

  // Clic direct sur la face avant de PLAY (0, 9.7, ~8.11), sans targetEId.
  let env = loadGeneratedWithFacing(wrongDir);
  env.sandbox.onPlayerClick(1, false, 0, 9.7, 8.11, null, null);
  assert(env.started(), "clic direct détecté via les coordonnées du clic");

  // Clic lointain sur le même rayon caméra -> PLAY (point projeté sur le plan du bouton).
  env = loadGeneratedWithFacing(wrongDir);
  env.sandbox.onPlayerClick(1, false, 0, 10.37, 16, null, null);
  assert(env.started(), "clic projeté sur le plan du bouton détecté");

  // Clic dans le vide : rien ne doit se passer.
  env = loadGeneratedWithFacing(wrongDir);
  env.sandbox.onPlayerClick(1, false, -8, 14, 20, null, null);
  assert(!env.started(), "un clic dans le vide ne démarre pas la partie");
}

// 11. Bibliothèque carriers : les boîtes sont attachées à des Person carriers
//     (6 par carrier, une clé par écran) pour contourner la limite de meshes
//     Bloxd ; les textes restent des meshes simples. Le clic sur un carrier
//     (entité partagée) est résolu par les coordonnées précises du clic.
{
  const code = codegen.generateBloxdCode(presets.createDefaultProject());
  assert(code.includes("function meshCreate"), "bibliothèque carriers absente du code généré");
  assert(code.includes("carrierButtons"), "carrierButtons absent du code généré");
  assert(code.includes('meshDeleteKey("bloxd-ui-principal")'), "nettoyage des anciens carriers absent");
  const db = new Map();
  const created = [];
  const positions = new Map();
  const attachments = [];
  const settings = [];
  const options = [];
  const alive = new Set();
  let nextId = 500;
  const api = {
    attemptCreateMeshEntity: (type) => { const id = ++nextId; created.push({ id: id, type: type }); alive.add(id); positions.set(id, [0, 0, 0]); return id; },
    setPosition: (id, x, y, z) => { positions.set(id, Array.isArray(x) ? x.slice() : [x, y, z]); },
    getPosition: (id) => alive.has(id) ? (positions.get(id) || [0, 0, 0]) : null,
    checkValid: (id) => alive.has(id),
    getEntitiesInRect: () => [],
    deleteMeshEntity: (id) => { alive.delete(id); },
    updateEntityNodeMeshAttachment: (carrier, node, type, opts, off, rot) => attachments.push({ carrier: carrier, node: node, type: type, opts: opts, off: off, rot: rot }),
    updateMeshEntity: () => {},
    getLobbyDbValue: (k) => db.has(k) ? db.get(k) : null,
    setLobbyDbValue: (k, v) => db.set(k, v),
    deleteLobbyDbValue: (k) => db.delete(k),
    setTargetedPlayerSettingForEveryone: () => {},
    getPlayerIds: () => [1],
    setOtherEntitySetting: (p, id, k, v) => settings.push([p, id, k, v]),
    setClientOption: (p, k, v) => options.push([p, k, v]),
    setVelocity: () => {},
    getPlayerFacingInfo: () => ({ camPos: [0, 9, 0], dir: [-0.45, 0.25, 0.86] })
  };
  const sandbox = { api: api, console: console };
  vm.createContext(sandbox);
  vm.runInContext(code + "\n;globalThis.__menu = menu;", sandbox);
  const menu = sandbox.__menu;
  const carriersCreated = created.filter((c) => c.type === "Person");
  const plainBoxes = created.filter((c) => c.type === "Box");
  // Projet par défaut : 10 boîtes (bordures+remplissages+décors) sur 2 carriers
  // (un par écran) + 7 meshes simples de texte, au lieu de 17 entités avant.
  assert(carriersCreated.length === 2, "2 carriers attendus (un par écran), obtenu " + carriersCreated.length);
  assert(attachments.length === 10, "10 meshes attachés attendus, obtenu " + attachments.length);
  assert(plainBoxes.length === 7, "7 meshes de texte simples attendus, obtenu " + plainBoxes.length);
  const playHandle = menu.refs["bouton_play"];
  assert(typeof playHandle === "string" && playHandle.indexOf("|") > 0, "PLAY doit être porté par un carrier, obtenu " + playHandle);
  const playCarrier = playHandle.slice(0, playHandle.lastIndexOf("|"));
  assert(menu.carrierButtons[playCarrier], "carrier de PLAY non marqué cliquable");
  assert(settings.some((c) => String(c[1]) === playCarrier && c[2] === "canSee" && c[3] === true), "visibilité du carrier principal non activée au démarrage");
  // Clic avec pour cible l'entité carrier (partagée, ambiguë) mais des
  // coordonnées précises sur PLAY : le départ doit se déclencher.
  options.length = 0;
  sandbox.onPlayerClick(1, false, 0, 9.7, 8.11, null, Number(playCarrier));
  assert(options.some((c) => c[1] === "gameCamera" && c[2] && c[2].mode === "default"), "clic sur carrier non résolu par les coordonnées");
}


// 12. Style « boîtes texte » (multilineTextBox, façon Knight Fall) : aucune
//     boîte Box n'est créée, chaque élément devient une ancre Person invisible
//     portant un multilineTextBox ; le clic est résolu par la visée au tick.
{
  const proj = presets.createDefaultProject();
  proj.settings.renderStyle = "textboxes";
  const code = codegen.generateBloxdCode(proj);
  assert(compiles(code), "code textboxes invalide");
  assert(code.includes("multilineTextBox"), "multilineTextBox absent du code généré");
  assert(code.includes("makeTbBox"), "makeTbBox absent du code généré");
  assert(code.includes("tbuiIds"), "persistance des ids d'ancres absente");
  const created = [];
  const settings = [];
  const options = [];
  let nextId = 900;
  const v = [0, 0.7, 8.19];
  const vl = Math.hypot(v[0], v[1], v[2]);
  const dirPlay = v.map((x) => x / vl);
  const api = {
    attemptCreateMeshEntity: (type) => { created.push(type); return ++nextId; },
    setPosition: () => {},
    getEntitiesInRect: () => [],
    deleteMeshEntity: () => {},
    setTargetedPlayerSettingForEveryone: () => {},
    getLobbyDbValue: () => null,
    setLobbyDbValue: () => {},
    deleteLobbyDbValue: () => {},
    getPlayerIds: () => [1],
    setOtherEntitySetting: (p, id, k, val) => settings.push([p, id, k, val]),
    setClientOption: (p, k, val) => options.push([p, k, val]),
    setVelocity: () => {},
    getPlayerFacingInfo: () => ({ camPos: [0, 9, 0], dir: dirPlay })
  };
  const sandbox = { api: api, console: console };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  assert(created.every((type) => type === "Person"), "aucun mesh Box en mode textboxes, obtenu " + created.join(","));
  assert(created.length === 13, "13 ancres attendues pour le projet exemple, obtenu " + created.length);
  const ml = settings.filter((s) => s[2] === "multilineTextBox");
  assert(ml.length >= 13, "multilineTextBox non appliqué aux boîtes au démarrage");
  const playBox = ml.find((s) => s[3] && s[3].backgroundColor === "#0c1b33" && Array.isArray(s[3].content) && s[3].content.some((c) => String(c.str || "").includes("PLAY")));
  assert(playBox, "boîte texte PLAY introuvable dans les multilineTextBox");
  options.length = 0;
  sandbox.onPlayerClick(1, false, 0, 0, 0, null, null);
  sandbox.tick();
  sandbox.tick();
  sandbox.tick();
  assert(options.some((c) => c[1] === "gameCamera" && c[2] && c[2].mode === "default"), "clic visé sur PLAY non résolu au tick");

  // Le template Knight Fall génère un code valide dans les deux styles.
  const knight = presets.createTemplateScreens("knight", null);
  assert(knight.length === 5, "template Knight : 5 écrans attendus, obtenu " + knight.length);
  const kproj = presets.createDefaultProject();
  kproj.screens = kproj.screens.concat(knight);
  kproj.settings.renderStyle = "textboxes";
  assert(compiles(codegen.generateBloxdCode(kproj)), "projet Knight en textboxes invalide");
  kproj.settings.renderStyle = "boxes";
  assert(compiles(codegen.generateBloxdCode(kproj)), "projet Knight en boxes invalide");
}

/* ---------- 13. Internationalisation (EN par défaut, FR conservé) ---------- */
{
  const projEn = presets.createDefaultProject("en");
  assert(projEn.name === "My Bloxd Menu", "projet EN : nom traduit attendu");
  assert(projEn.screens[0].name === "Main", "projet EN : écran principal traduit");
  assert(projEn.screens[1].elements[2].label === "Thanks for playing!", "projet EN : libellé crédits traduit");
  const projFr = presets.createDefaultProject();
  assert(projFr.name === "Mon Menu Bloxd", "projet FR par défaut inchangé");

  const codeEn = codegen.generateBloxdCode(projEn, "en");
  assert(codeEn.includes("//  UI generated by Bloxd UI Editor"), "code EN : en-tête traduit");
  assert(codeEn.includes("//  Project: My Bloxd Menu"), "code EN : nom de projet dans l'en-tête");
  assert(!codeEn.includes("Bibliotheque carriers"), "code EN : commentaires de section traduits");
  assert(compiles(codeEn), "code généré EN invalide");

  const codeFr = codegen.generateBloxdCode(projFr);
  assert(codeFr.includes("//  UI Bloxd générée par Bloxd UI Editor"), "code FR par défaut inchangé");

  const bad = presets.createDefaultProject("en");
  bad.screens[0].elements = [];
  const wEn = codegen.validateProject(bad, "en");
  assert(wEn.length === 1 && wEn[0] === "Screen “Main” is empty.", "avertissements EN : " + JSON.stringify(wEn));
  const wFr = codegen.validateProject(bad);
  assert(wFr.length === 1 && wFr[0].includes("est vide"), "avertissements FR par défaut");

  const shopEn = presets.createTemplateScreens("shop", "home", "en")[0];
  assert(shopEn.name === "Shop" && shopEn.elements[3].label === "Diamond sword", "template boutique EN");
  const knightEn = presets.createTemplateScreens("knight", null, "en");
  assert(knightEn[1].elements[0].name === "Window Locations", "template Knight EN : fenêtres");
  const emptyEn = presets.createEmptyProject("en");
  assert(emptyEn.name === "New project" && emptyEn.screens[0].elements[0].label === "My Menu", "projet vide EN");
}

// 14. Boîtes texte : profondeur de référence unique (plan de l'UI).
//     Une profondeur propre à chaque élément décale les boîtes en
//     perspective en jeu (boutons qui dérivent par rapport aux panneaux).
{
  const knight = presets.createTemplateScreens("knight", null);
  const proj = presets.createDefaultProject();
  proj.screens = knight;
  proj.settings.renderStyle = "textboxes";
  const code = codegen.generateBloxdCode(proj);
  const ds = [...code.matchAll(/makeTbBox\(\{[^}]*\bd: ([0-9.]+)/g)].map((m) => parseFloat(m[1]));
  assert(ds.length >= 40, "boîtes texte Knight insuffisantes : " + ds.length);
  const dMin = Math.min(...ds), dMax = Math.max(...ds);
  assert(dMin > 7.5 && dMax <= 8.001, "profondeurs hors plan de référence : " + dMin + ".." + dMax);
  assert(dMax - dMin < 0.25, "profondeurs trop dispersées : " + (dMax - dMin));
  const playLine = code.split("\n").find((l) => l.includes("knight_play") && l.includes("makeTbBox") && l.includes("PLAY"));
  assert(playLine, "boîte PLAY Knight introuvable");
  const mx = /x: (-?[0-9.]+)/.exec(playLine);
  const mw = /w: ([0-9.]+)/.exec(playLine);
  // PLAY : centre x=-3.7, largeur remplissage 3.6-2*0.055 (unités) ; facteur 960/8 = 120.
  assert(Math.abs(parseFloat(mx[1]) + 444) < 1, "PLAY x_px inattendu : " + mx[1]);
  assert(Math.abs(parseFloat(mw[1]) - 418.8) < 1, "PLAY w_px inattendu : " + mw[1]);
  const bz = /"z":\s*([0-9.]+)/.exec(code.split("bounds:")[1] || "");
  assert(bz && parseFloat(bz[1]) > 7.5, "bounds z hors plan : " + (bz && bz[1]));
  // Ancres : décalées en -x monde depuis le centre de la boîte, même plan (z).
  // L'ancien placement (rotation autour de l'œil) décalait les grandes boîtes.
  const positions = [];
  let nid = 5000;
  const apiMock = {
    attemptCreateMeshEntity: () => ++nid,
    setPosition: (id, pos) => positions.push(Array.isArray(pos) ? pos.slice() : [pos]),
    getEntitiesInRect: () => [],
    deleteMeshEntity: () => {},
    setTargetedPlayerSettingForEveryone: () => {},
    getLobbyDbValue: () => null,
    setLobbyDbValue: () => {},
    deleteLobbyDbValue: () => {},
    getPlayerIds: () => [],
    setOtherEntitySetting: () => {},
    setClientOption: () => {},
    setVelocity: () => {},
    getPlayerFacingInfo: () => null
  };
  const sb = { api: apiMock, console: console };
  vm.createContext(sb);
  vm.runInContext(code, sb);
  assert(positions.length >= 40, "ancres Knight insuffisantes : " + positions.length);
  // Panneau Knight tuilé : la largeur rendue d'un multilineTextBox plafonne
  // vers ~4.28u en jeu (mesuré sur captures), donc le panneau 7x6.2u est émis
  // en 4 bandes bordure + 4 bandes remplissage adjacentes.
  assert(code.includes("fond_knight_border_1") && code.includes("fond_knight_border_4"), "bandes bordure du panneau absentes");
  assert(code.includes("fond_knight_1") && code.includes("fond_knight_4"), "bandes remplissage du panneau absentes");
  // Premiere bande bordure : centre (-4.05, 11.55), demi-largeur emise 1.84 + offset 0.6 ;
  // ancre attendue x ≈ -6.49, y ≈ 9.35, z ≈ 8 (même plan, aucune rotation).
  const panelAnchor = positions.find((pos) => Math.abs(pos[0] + 6.49) < 0.06 && Math.abs(pos[2] - 8) < 0.06);
  assert(panelAnchor, "ancre du panneau Knight inattendue : " + JSON.stringify(positions.slice(0, 3)));
  // Décalage vertical calibré en jeu : l'ancre Y intègre tbUpOffset = 2.78
  // (mesuré sur captures : rendu ~0.68u au-dessus de la zone de clic à 2.1).
  assert(code.includes("tbUpOffset = 2.78"), "tbUpOffset calibré absent du code généré");
  assert(Math.abs(panelAnchor[1] - 9.35) < 0.08, "ancre panneau Y inattendue : " + panelAnchor[1]);
}

console.log("Tous les tests passent ✓");

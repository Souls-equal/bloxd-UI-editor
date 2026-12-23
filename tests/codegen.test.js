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

// 7. Correction verticale des textes : les labels sont relevés dans le code généré
//    (les nametags Bloxd s'affichent plus bas que leur position).
{
  const project = presets.createDefaultProject();
  const code = codegen.generateBloxdCode(project);
  assert(compiles(code), "code avec correction verticale invalide");
  assert(code.includes("textLift: 0.05"), "textLift absent du menu généré");
  // PLAY : centre bouton y=9.7, police 38px -> relevé de 0.05 => 9.75
  assert(code.includes("[0,9.75,"), "label PLAY non relevé de 0.05");
  // Titre : centre y=10.95, police 52px -> relevé de 0.05 * 52/38 ≈ 0.068 => 11.018
  assert(code.includes("[0,11.018,"), "titre non relevé proportionnellement");
  // Avec une correction à 0, les labels restent à leur position d'origine.
  project.settings.textLift = 0;
  const codeZero = codegen.generateBloxdCode(project);
  assert(codeZero.includes("[0,9.7,"), "avec textLift=0 le label PLAY devrait rester à 9.7");
  assert(!codeZero.includes("[0,9.75,"), "avec textLift=0 aucun relevé ne devrait subsister");
}

// 8. Origine des meshes Box Bloxd : la position correspond au BAS de la boîte.
//    Le générateur décale donc chaque boîte de -hauteur/2 pour la centrer comme
//    dans l'éditeur (bordure et remplissage séparément).
{
  const project = presets.createDefaultProject();
  const code = codegen.generateBloxdCode(project);
  // PLAY : centre y=9.7 ; bordure h=0.96 -> 9.22 ; remplissage h=0.71 -> 9.345
  assert(code.includes("[0,9.22,8.29]"), "bordure PLAY non décalée de -h/2");
  assert(code.includes("[0,9.345,8.19]"), "remplissage PLAY non décalé de -h/2");
  // Panneau crédits : centre y=9.05 ; bordure h=3.55 -> 7.275 ; remplissage h=3.35 -> 7.375
  assert(code.includes("[0,7.275,8.65]"), "bordure panneau non décalée de -h/2");
  assert(code.includes("[0,7.375,8.55]"), "remplissage panneau non décalé de -h/2");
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

  // Migration v1 -> v2 : l'ancien textLift 0.13 (pensé pour le bug de pivot) est réduit.
  const migrated = presets.normalizeProject({
    version: 1, name: "Vieux projet",
    settings: { camera: [0, 9, 0], lookAt: [0, 9, 8], playerPos: [0, 7.4, 0], spawnPos: [0, 5, 0], planeY: 9, planeZ: 8, fov: 65, blendMs: 700, hideHud: true, textLift: 0.13 },
    screens: [{ id: "s1", name: "Accueil", elements: [] }]
  });
  assert(migrated.version === 2, "migration de version absente");
  assert(migrated.settings.textLift === 0.05, "textLift migré incorrect : " + migrated.settings.textLift);
}

console.log("Tous les tests passent ✓");

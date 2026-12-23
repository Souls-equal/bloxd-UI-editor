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
  assert(code.includes("textLift: 0.13"), "textLift absent du menu généré");
  // PLAY : centre bouton y=9.7, police 38px -> relevé de 0.13 => 9.83
  assert(code.includes("[0,9.83,"), "label PLAY non relevé de 0.13");
  // Titre : centre y=10.95, police 52px -> relevé de 0.13 * 52/38 ≈ 0.178 => 11.128
  assert(code.includes("[0,11.128,"), "titre non relevé proportionnellement");
  // Avec une correction à 0, les labels restent à leur position d'origine.
  project.settings.textLift = 0;
  const codeZero = codegen.generateBloxdCode(project);
  assert(codeZero.includes("[0,9.7,"), "avec textLift=0 le label PLAY devrait rester à 9.7");
  assert(!codeZero.includes("[0,9.83,"), "avec textLift=0 aucun relevé ne devrait subsister");
}

console.log("Tous les tests passent ✓");
